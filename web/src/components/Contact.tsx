import { useI18n } from '../i18n';
import { SITE } from '../lib/site';
import { CopyButton } from './CopyButton';
import { IconExternal } from './Icons';

/** Gmail elige la cuenta. El enlace de correo también funciona con otras aplicaciones. */
export function Contact({ perfil = false }: { perfil?: boolean }) {
  const es = useI18n().lang === 'es';
  const correo = SITE.contactoEmail;
  const asunto = perfil ? (es ? 'PokeHall · Mi perfil' : 'PokeHall · My profile') : 'PokeHall';
  const params = new URLSearchParams({ view: 'cm', fs: '1', to: correo, su: asunto });

  return (
    <div className={`flex min-w-0 flex-col gap-2 ${perfil ? 'items-center' : 'items-start'}`}>
      <div className={`flex flex-wrap items-center gap-2 ${perfil ? 'justify-center' : ''}`}>
        <a
          className="btn btn-primary"
          href={`https://mail.google.com/mail/?${params}`}
          target="_blank"
          rel="noopener noreferrer"
        >
          {es ? 'Escribir en Gmail' : 'Write in Gmail'} <IconExternal size={14} />
        </a>
        <CopyButton text={correo} label={es ? 'Copiar correo' : 'Copy email'} done={es ? 'Copiado' : 'Copied'} />
      </div>
      <a
        href={`mailto:${correo}?subject=${encodeURIComponent(asunto)}`}
        className="max-w-full text-sm break-all text-[var(--accent)] underline underline-offset-4"
      >
        {correo}
      </a>
    </div>
  );
}
