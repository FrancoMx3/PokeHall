/**
 * Registra los slash commands de PokeHall en Discord.
 *   DISCORD_APPLICATION_ID=… DISCORD_BOT_TOKEN=… npm run register -w bot
 * Con DISCORD_GUILD_ID registra solo en ese servidor (instantáneo, útil para probar);
 * sin él, globalmente (puede tardar hasta 1 hora en aparecer).
 */
import { COMMANDS } from '../src/commands';

const appId = process.env.DISCORD_APPLICATION_ID;
const token = process.env.DISCORD_BOT_TOKEN;
const guild = process.env.DISCORD_GUILD_ID;

if (!appId || !token) {
  console.error('Faltan DISCORD_APPLICATION_ID o DISCORD_BOT_TOKEN (configúralos como GitHub Secrets).');
  process.exit(1);
}

const url = guild
  ? `https://discord.com/api/v10/applications/${appId}/guilds/${guild}/commands`
  : `https://discord.com/api/v10/applications/${appId}/commands`;

const res = await fetch(url, {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json', Authorization: `Bot ${token}` },
  body: JSON.stringify(COMMANDS),
});
if (!res.ok) {
  console.error(`Discord respondió HTTP ${res.status}:`, await res.text());
  process.exit(1);
}
const registered = (await res.json()) as { name: string }[];
console.log(`✔ ${registered.length} comandos registrados ${guild ? `en el servidor ${guild}` : 'globalmente'}: ${registered.map((c) => `/${c.name}`).join(', ')}`);
