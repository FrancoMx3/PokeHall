/**
 * PokeHall · Bot de Discord (Cloudflare Worker, interacciones HTTP).
 *
 * Flujo: Discord → POST firmado → verificamos Ed25519 → PING / autocompletado (respuesta directa)
 * o comando (respuesta diferida + edición del mensaje original con ctx.waitUntil). Así nunca
 * superamos los 3 s de Discord aunque la caché de datos esté fría, y la CPU usada es mínima.
 */
import { createLoader } from './data';
import { autocomplete, errorMessage, HANDLERS, langFromLocale, type Ctx, type MessageData, type Option } from './handlers';
import { verifyDiscordRequest } from './verify';

export interface Env {
  DISCORD_PUBLIC_KEY: string;
  DISCORD_APPLICATION_ID: string;
  DISCORD_BOT_TOKEN?: string;
  DATA_BASE_URL: string;
}

const enum InteractionType {
  Ping = 1,
  ApplicationCommand = 2,
  Autocomplete = 4,
}
const enum ResponseType {
  Pong = 1,
  ChannelMessage = 4,
  DeferredChannelMessage = 5,
  AutocompleteResult = 8,
}

interface Interaction {
  type: InteractionType;
  application_id: string;
  token: string;
  locale?: string;
  guild_locale?: string;
  data?: { name: string; options?: Option[] };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json;charset=UTF-8' } });

export function siteFromData(dataBaseUrl: string): string {
  return dataBaseUrl.replace(/\/+$/, '').replace(/\/data$/, '');
}

async function editOriginal(appId: string, token: string, data: MessageData) {
  const res = await fetch(`https://discord.com/api/v10/webhooks/${appId}/${token}/messages/@original`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) console.error('No se pudo editar la respuesta', res.status, await res.text());
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'GET') return new Response('PokeHall bot · Hall de la Fama ✔', { headers: { 'Content-Type': 'text/plain;charset=UTF-8' } });
    if (request.method !== 'POST') return new Response('Método no permitido', { status: 405 });

    const body = await request.text();
    const valid = await verifyDiscordRequest(
      body,
      request.headers.get('X-Signature-Ed25519'),
      request.headers.get('X-Signature-Timestamp'),
      env.DISCORD_PUBLIC_KEY,
    );
    if (!valid) return new Response('Firma inválida', { status: 401 });

    const interaction = JSON.parse(body) as Interaction;
    if (interaction.type === InteractionType.Ping) return json({ type: ResponseType.Pong });

    const hctx: Ctx = {
      load: createLoader(env.DATA_BASE_URL),
      siteUrl: siteFromData(env.DATA_BASE_URL),
      lang: langFromLocale(interaction.locale ?? interaction.guild_locale),
    };
    const name = interaction.data?.name ?? '';

    if (interaction.type === InteractionType.Autocomplete) {
      try {
        const choices = await autocomplete(hctx, name, interaction.data?.options);
        return json({ type: ResponseType.AutocompleteResult, data: { choices } });
      } catch {
        return json({ type: ResponseType.AutocompleteResult, data: { choices: [] } });
      }
    }

    if (interaction.type === InteractionType.ApplicationCommand) {
      const handler = HANDLERS[name];
      if (!handler) return json({ type: ResponseType.ChannelMessage, data: errorMessage(hctx) });
      const appId = env.DISCORD_APPLICATION_ID || interaction.application_id;
      ctx.waitUntil(
        handler(hctx, interaction.data?.options)
          .catch((err) => {
            console.error(`Error en /${name}`, err);
            return errorMessage(hctx);
          })
          .then((data) => editOriginal(appId, interaction.token, data)),
      );
      return json({ type: ResponseType.DeferredChannelMessage });
    }

    return new Response('Interacción no soportada', { status: 400 });
  },
} satisfies ExportedHandler<Env>;
