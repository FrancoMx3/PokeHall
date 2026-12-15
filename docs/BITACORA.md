# Bitácora técnica de PokeHall

> Documento vivo para personas **y para otras IA** que trabajen en este repo.
> Registra decisiones, convenciones y el porqué de cada una. Actualízalo cuando cambies algo de lo que aquí se describe.

## 1. Resumen en 30 segundos

PokeHall es un buscador de equipos competitivos de Pokémon (top 5 de cada torneo) con perfiles automáticos de jugadores.
Costo $0: **sin servidor, sin base de datos con escrituras y sin login**.

```
GitHub Actions (cron 3 h) ──► scraper/ ──► data/ (BD versionada en Git) + web/public/data/ (índices JSON)
                                                     │
                     Cloudflare Pages (estática) ◄───┘──► Cloudflare Worker "pokehall-bot" (lee los JSON por URL)
```

## 2. Decisiones tomadas (con fecha)

| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-12-13 | Dominio: `https://pokehall.pages.dev` (subdominio gratuito de Cloudflare Pages). | Gratis, HTTPS y CDN incluidos. Cambiable en `config/site.json` + variable `DATA_BASE_URL`. |
| 2026-12-13 | Monorepo con npm workspaces: `packages/shared`, `scraper`, `web`, `bot`. | Un solo `npm ci`, tipos compartidos. |
| 2026-12-13 | `@pokehall/shared` se consume **como código fuente TS** (`exports: ./src/index.ts`), sin paso de build. | Vite, Wrangler (esbuild) y tsx lo compilan; menos piezas. |
| 2026-12-13 | Versiones: TypeScript ~6.0 (typescript-eslint aún no soporta TS 7), Vite 8, Vitest 5, React 19, React Router 7, Framer Motion 12, Tailwind 4, Zod 4. | Compatibilidad entre peers verificada con `npm view`. |
| 2026-12-13 | SHA-1 propio en JS puro (`shared/src/sha1.ts`). | Misma huella síncrona en Node, navegador y Workers. |
| 2026-12-13 | Fuente principal inicial: Sheet **VGCPastes** (Champions M-A…M-D), preset `vgcpastes`. | Lo eligió el usuario. Tiene jugador, torneo, puesto, PokéPaste y especies. |
| 2026-12-13 | ~~Formatos: VGC (Champions M-x y SV Reg A–I), Smogon OU y National Dex.~~ Sustituido el 2026-12-14: solo VGC, agrupado por juego (ver §12). | Lo pidió el usuario. Definidos en `config/formats.json`. |
| 2026-12-13 | La API de Limitless funciona **sin clave** (`/api/tournaments`, `/standings`, `/details`). Con `LIMITLESS_API_KEY` se envía `X-Access-Key`. Sin clave: aviso y acceso público (no se omite). | Verificado en vivo; el usuario confirmó que Limitless dice que no es necesaria. |
| 2026-12-13 | Contacto (solicitar/ocultar perfil): plantillas de **GitHub Issues** (`.github/ISSUE_TEMPLATE`). | Gratis y no expone el email del dueño. |
| 2026-12-13 | "Top 4" sin desempate se guarda como `puesto: 3` + `etiqueta_puesto: "Top 4"`. "Top 8", "Peak 1st", ladders y vídeos se descartan. | El modelo exige puesto 1–5 exacto. |
| 2026-12-13 | Las Megas/Primal/formas de combate/formas cosméticas se unifican a la especie base en `especie_id` (huella y búsqueda); `especie` conserva la forma a mostrar. Si una fuente da la base + megapiedra, se muestra la Mega (mapa de `requiredItem` de la Pokédex de Showdown). | Que "Charizard @ Charizardite Y" y "Charizard-Mega-Y" sean el mismo equipo. |
| 2026-12-13 | Torneos con nombre **sin números** que se repiten en fechas separadas por > 3 días se separan en eventos con id `<slug>-<fecha>`. | "Local Tour" / "Local Cup" son genéricos y mezclaban eventos. |
| 2026-12-13 | Ids de jugador = `toId(nombre)` (minúsculas sin signos), o el id del Sheet de jugadores normalizado igual. | Estables entre fuentes; los alias del Sheet y de `alias.json` apuntan a ese id. |
| 2026-12-13 | Privacidad: `oculto=TRUE` ⇒ "Jugador oculto" sin enlace en todos los equipos y sin placa. Junior/Senior ⇒ nombre visible en resultados, **sin placa detallada ni redes**. | Requisito del producto (menores). |
| 2026-12-13 | Alertas al webhook solo con errores de fuente o casos **nuevos** en `revisar.json`. | Evitar el mismo aviso cada 6 horas. |

## 3. Flujo del recolector (`scraper/src/pipeline.ts`)

1. Carga y valida `config/*.json` con Zod (un error de config **sí** detiene la ejecución).
2. Descarga la Pokédex de Showdown (`pokedex.json`, `moves.json`) → caché compacta en `data/cache/showdown-dex.json` (fallback si falla).
3. Lee el Sheet de jugadores (o `config/jugadores.csv` si no hay URL). Sus alias se suman a `alias.json`.
4. Ejecuta cada fuente activa (orden: Sheets → Limitless → PokéPaste). Cada una:
   - devuelve candidatos crudos → se validan con `CandidatoEquipoSchema`;
   - si **falla** (excepción o > 50 % inválidos) se **conserva** `data/fuentes/<id>.json` anterior y se reporta;
   - modo `reemplazar` (Sheets: el CSV trae todo) o `agregar` (incremental: Limitless/PokéPaste).
5. `mergeCandidates` (shared) deduplica/fusiona **todas** las fuentes desde cero en cada ejecución (determinista: un alias nuevo se aplica retroactivamente).
6. Detecta casos dudosos → `data/revisar.json` (nunca se fusionan solos).
7. Crea perfiles automáticos para jugadores sin fila en el Sheet.
8. Descarga solo los sprites que faltan (`web/public/sprites/{ani,gen5}`) y publica índices en `web/public/data/`.
9. Escribe `status.json`, `state.json` y envía alertas.

### Deduplicación y fusión
Garantía: **un resultado (persona + evento + equipo) se publica una sola vez**, aunque las fuentes discrepen en nombre del torneo, fecha, división, grafía del jugador o formas.
- **Resolución de eventos** (`events.ts`, antes de agrupar): identidad oficial (tipo + lugar + temporada Play!) y fusión por evidencia de torneos cercanos con resultados idénticos (salvo que una misma fuente los dé con ids externos distintos).
- `huella = sha1(especies base sin formas, ordenadas, unidas por "|")` (`identityFingerprint`).
- Clave = `torneo_id :: formato :: jugador_normalizado :: huella` (la división la fija la fuente con prioridad `division`).
- Misma clave en varias fuentes ⇒ se fusiona **campo a campo** según `prioridad` de `config/sources.json` (la primera fuente con dato gana; nunca se pierde un dato que solo trae una fuente).
- Mismo torneo + división + huella + puesto con nombres distintos y ninguna fuente que liste a los dos ⇒ es el mismo resultado: se fusiona y se anota `posible_alias` (con la sugerencia para `alias.json`).
- Mismo torneo + jugador con huella distinta ⇒ `equipo_distinto_mismo_jugador` (se publica el de mayor prioridad).
- Red de seguridad: misma persona + huella + fecha en torneos distintos ⇒ uno solo y `resultado_duplicado`.
- `scraper/test/datos.test.ts` comprueba estas invariantes sobre `data/db` en cada `npm run check`.
- Puestos repetidos (dos campeones) ⇒ `puesto_duplicado`. Mismo nombre con países distintos ⇒ `posible_homonimo`. Especie que no está en la Pokédex ⇒ `especie_desconocida`.

## 4. Contrato de datos publicados (`web/public/data/`)
Tipos en `packages/shared/src/contract.ts` (`DATA_VERSION = 7`, historial en §12–16).

| Archivo | Contenido | Lo usa |
|---|---|---|
| `manifest.json` | juegos (con conteos), regulaciones con su juego y conteos, totales | web, bot |
| `status.json` | última ejecución, errores por fuente | web, bot |
| `recientes.json` | últimos campeones y torneos | web (portada) |
| `equipos/<reg>.json` | todos los equipos de una regulación | web (buscador) |
| `meta/<reg>.json` | estadísticas de uso, núcleos, evolución mensual | web (/meta) |
| `torneos.json`, `torneo/<id>.json` | resumen y detalle de torneos | web |
| `jugadores.json`, `jugador/<id>.json` | placas (solo Masters no ocultos tienen detalle) | web |
| `pokemon/<especie_id>.json` | refs compactas de equipos por especie (máx. 150) | web, bot |
| `dex.json` | tipos, movimientos y rutas de sprites de lo que aparece en los datos | web |
| `bot/*.json` | índices mínimos tipados en shared (`IndiceJugador` con país, `IndiceTorneo`, `IndiceEspecie`; últimos 200 por regulación) | bot (≤ 10 ms CPU), web (sugerencias del buscador) |

`data/db/*.json` (un objeto por línea para diffs legibles) es la "base de datos" completa versionada en Git.

## 5. Convenciones
- Código y comentarios en español; identificadores de dominio en español (`equipo`, `torneo`, `puesto`).
- Tests en `packages/*/test`, `scraper/test`, `web/src/**/*.test.ts`, `bot/test` (un solo `vitest.config.ts` en la raíz).
- `npm run check` = lint + typecheck + tests + build.
- `npm run collect:fixtures` corre el recolector completo **sin red** y escribe en `scraper/.out/` (ignorado por Git).

## 6. Fuentes externas verificadas (2026-12-13)
- Google Sheets: `docs.google.com/robots.txt` permite `/spreadsheet*` (y bloquea `/`). La URL de edición se convierte a `/export?format=csv&gid=…`.
- Limitless: `GET https://play.limitlesstcg.com/api/tournaments?game=VGC&format=M-C&limit=…&page=…`, `/tournaments/{id}/details`, `/tournaments/{id}/standings` (incluye `decklist` con especie, objeto, habilidad, movimientos, naturaleza y tera). Los torneos de M-D aparecen como `format: "CUSTOM"` con "Reg M-D" en el nombre.
- PokéPaste: `https://pokepast.es/<id>/raw` devuelve el texto Showdown. Sin robots.txt.
- Showdown: `https://play.pokemonshowdown.com/data/pokedex.json` y `moves.json`; sprites en `/sprites/ani/<id>.gif` y `/sprites/gen5/<id>.png`. Algunas Megas nuevas (p. ej. Tatsugiri-Curly-Mega) no tienen sprite: se usa la especie base.
- En Champions los "EVs" son puntos de stat (máx. 32 por stat): el parser no impone límites de 252/510.

## 7. Pendiente / ideas
Ver la sección "Pasos pendientes" del README y los issues del repo.

## 8. Web (Fase 2)
- React 19 + React Router 7 (modo librería, `BrowserRouter`) + Tailwind 4 (tokens en `web/src/styles/index.css`) + Framer Motion 12.
- Tipografías **autoalojadas** con `@fontsource` (desde el 2026-12-14: Cormorant Garamond = títulos; Instrument Sans = texto; ver §12). Sin Google Fonts para no filtrar visitas a terceros.
- Tema oscuro por defecto (`data-theme` en `<html>`, guardado en `localStorage: pokehall:tema`); claro = crema cálida + vino.
- Idioma: ES por defecto, EN opcional (`web/src/i18n`, `localStorage: pokehall:idioma`). Toda clave nueva va en `es.ts` y `en.ts` (el tipo obliga).
- Rutas: `/`, `/buscar`, `/equipo/:reg/:id` (la regulación en la URL evita cargar todas), `/jugador/:id`, `/jugadores`, `/torneo/:id`, `/torneos`, `/meta(/:reg)`, `/comparar`, `/acerca`.
- Los filtros del buscador viven en la URL (`filtersToParams`/`filtersFromParams` de shared): compartir una búsqueda = copiar el enlace.
- Arte 100 % propio (SVG/CSS): emblema (arco + trofeo), columnas, haces de luz, pedestales, medallas, laurel. Sprites de Showdown descargados al repo (sin hotlinking).
- `packages/shared` declara `sideEffects: false` para que Vite descarte Zod del bundle de la web.
- `public/_redirects` (`/* /index.html 200`) para la SPA y `public/_headers` con caché de `/data` (5 min) y `/sprites` (7 días).

## 9. Bot de Discord (Fase 4)
- Worker `pokehall-bot` (`bot/`), interacciones HTTP firmadas (Ed25519 con WebCrypto nativo, sin dependencias).
- Los comandos responden con **respuesta diferida** (tipo 5) y editan el mensaje original en `ctx.waitUntil`: nunca se superan los 3 s de Discord aunque la caché esté fría, y el tiempo de red no cuenta como CPU.
- Autocompletado (tipo 4 → 8) directo para `pokemon`, `regulacion`, `torneo` y `nombre`.
- Comandos: `/buscar`, `/equipo`, `/jugador`, `/meta` (extra) y `/estado`, con nombres localizados al inglés. El idioma de la respuesta sigue al `locale` del usuario (es por defecto).
- Datos: lee `DATA_BASE_URL` (por defecto `https://pokehall.pages.dev/data`) con caché en memoria (5 min) + caché del borde (`cf.cacheTtl`). Índices mínimos en `data/bot/*`.
- `deploy-bot.yml` hace dos pasos con `cloudflare/wrangler-action@v3`: `deploy --var DATA_BASE_URL:…` y luego la carga de secrets (`DISCORD_PUBLIC_KEY`, `DISCORD_APPLICATION_ID`, `DISCORD_BOT_TOKEN`). Se hace en dos pasos porque subir secrets a un Worker que aún no existe puede fallar en el primer despliegue.
- `register-commands.yml` (manual) registra los comandos globalmente o en un servidor (`guild_id`).

## 10. Adaptadores Limitless y PokéPaste, PWA y extras (Fase 5)
| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-12-13 | **Limitless** incremental (`modo: agregar`): lista torneos por formato (+ `CUSTOM`), filtra por `minJugadores`/`desde`, procesa como máximo `maxTorneosPorEjecucion` (150) del más reciente al más antiguo y marca cada id en `state.json`. | La API pública funciona sin clave; si existe `LIMITLESS_API_KEY` se envía como `X-Access-Key`. 150 torneos ≈ 6 min por ejecución: la primera carga histórica (~830 torneos) se completa en ~1,5 días. |
| 2026-12-13 | Torneos `CUSTOM`: la regulación se deduce del nombre (`detectRegulation`); si no se reconoce, se marcan como procesados y no se vuelven a mirar. | Las regulaciones nuevas (M-D) aparecen como CUSTOM en Limitless. |
| 2026-12-13 | Un torneo de los últimos 3 días sin clasificación final **no** se marca como procesado. | Está en curso; se reintenta en la siguiente ejecución. |
| 2026-12-13 | Especies de Limitless: se usa `decklist[].id` (convención Showdown: `ninetales-alola`), y el nombre visible solo si el id no está en la Pokédex. | El nombre visible ("Alolan Ninetales") no es normalizable. |
| 2026-12-13 | **PokéPaste** es un enriquecedor (`modo: reemplazar`): genera un candidato gemelo con el set completo para cada equipo con `pokepaste_url`. Descarta pastes cuya huella no coincide. Caché persistente en `data/cache/pokepaste.json` (texto bruto; se re-parsea en cada ejecución). | Determinista, sin volver a descargar; la caché está versionada porque Actions no conserva disco. |
| 2026-12-13 | PWA con `vite-plugin-pwa` (`generateSW`): precache solo del esqueleto (JS/CSS/HTML/fuentes/iconos); `/data/*` con StaleWhileRevalidate y `/sprites/*` con CacheFirst. | Funciona sin conexión con lo ya visto sin descargar 20 MB de datos al instalar. |
| 2026-12-13 | Iconos (`web/public/icons/*.svg`) y `og.png` (fuente `icons/og.html`) son arte original renderizado a PNG con Chrome sin interfaz. | Nada de assets oficiales. Para regenerarlos: abrir el SVG/HTML en Chrome y capturar al tamaño indicado. |
| 2026-12-13 | Página **Meta**: ranking de uso (una sola serie → un solo tono, sin leyenda, valores con color de texto), detalle por especie (objetos, habilidades, teras, movimientos, compañeros, uso mensual) y núcleos. Los ids de compañeros/núcleos son de especie base y se traducen con el propio ranking. | Guía de visualización: magnitud de una serie = barras horizontales de un tono. |
| 2026-12-13 | **Comparador** (hasta 3, `localStorage`) resalta los Pokémon presentes en ≥ 2 equipos. **Imagen para compartir** 1200×630 generada en el navegador con `html-to-image` (import dinámico). | Sin servidor; los sprites `loading="lazy"` se fuerzan a `eager` antes de capturar. |
| 2026-12-13 | Bot: añadido `/meta` además de los comandos pedidos. | Extra útil con datos ya precalculados. |

## 11. Despliegue (cierre)
- Cloudflare Pages: raíz del repo, build `npm run build:web`, salida `web/dist`, `NODE_VERSION=22`. Se usa `build:web` y no `build` para no compilar paquetes que Pages no necesita.
- Pasos manuales pendientes del propietario: ver README → "Configuración manual".
- Pendiente de datos: no hay Sheet de perfiles de jugador; se usa `config/jugadores.csv` (vacío). Plantilla de columnas en el README.

## 12. Rediseño «vino» y archivo histórico por juego (2026-12-14)
| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-12-14 | Se eliminan Smogon OU y National Dex. Solo VGC oficial. | No había equipos y el usuario lo pidió. |
| 2026-12-14 | **`DATA_VERSION = 2`.** `config/formats.json` pasa a `{ juegos, regulaciones }`: cada `JuegoDef` (`id, nombre, nombre_en, corto, generacion, orden`) y cada regulación lleva `juego` y `nombre_en`. El manifest publica `juegos` (solo los que tienen equipos) en lugar de `formatos`. `formato` sigue siendo `"vgc"` en equipos y torneos. | El usuario quiere filtrar primero por juego (Champions → M-A…M-D; Escarlata y Púrpura → Reg A…J; juegos anteriores con sus VGC de cada año). |
| 2026-12-14 | Juegos: champions, sv, swsh (VGC22), usum (VGC18-19), sm (VGC17), oras (VGC15-16), xy (VGC14), b2w2 (VGC13), bw (VGC11-12), hgss (VGC10), pt (VGC09). Ids de regulación nuevos: `sv-a`…`sv-j`, `vgc09`…`vgc22`. | VGC 2020 y 2021 no tuvieron Mundial ni circuito presencial. |
| 2026-12-14 | Filtro `juego` en shared (`TeamFilters.juego`, `JUEGO_TODOS`, `FilterContext.juegoDe`), parámetro de URL `juego` (sustituye a `formato`). | Un juego = unión de sus regulaciones. |
| 2026-12-14 | El buscador carga por defecto solo el juego actual (`manifest.juegos[0]`) y ofrece «ampliar a todos los juegos»; con regulaciones o juego elegidos carga solo esos. | No descargar varios MB de equipos históricos de golpe. |
| 2026-12-14 | **Nombres canónicos** de torneos oficiales (`canonicalTournamentName`): «Pokémon World Championships AAAA», «<Región> International AAAA», «<Ciudad> Regional AAAA». Al fusionar, la regulación del torneo se decide por mayoría y los equipos heredan fecha y regulación del torneo. | Cada fuente escribe los nombres a su manera; sin esto un mismo Mundial salía partido. |
| 2026-12-14 | **Calendario observado** (`scraper/src/calendar.ts`, `data/cache/calendario-regulaciones.json`): Limitless apunta los torneos grandes (≥ 32 jugadores) con formato explícito; `regulationOnDate` elige la regulación dominante en ±7 días (amplía a ±21), con ≥ 3 torneos y ≥ 60 % de los jugadores. | Deducir la regulación de eventos oficiales sin ella cuando la vigencia de `formats.json` no basta. |
| 2026-12-14 | Limitless: cursores por formato en `state.fuentes[id].cursores` (margen de 14 días); se añaden SVE, VGC23, 23S1-3 y VGC22 (`desde` 2022-01-01). Se respeta `Crawl-delay` de robots.txt en el throttle HTTP. | Ampliar el histórico sin repetir trabajo. |
| 2026-12-14 | Fuente **pokedata.ovh** (`adapters/pokedata.ts`): índice antiguo `/standingsVGC/<id>/<div>/<id>_<División>.json` (lista inline) e índice nuevo `/standings2/standings/<id>_<División>.json` + `/standings2/RosterData/<id>.json` (unión por nombre + país; puesto = orden del array). Regulación: nombre → vigencia de config → calendario. Espera 21 días tras el evento; máx. 40 eventos por ejecución; claves `antiguo:<id>` / `nuevo:<id>`. | Eventos oficiales (Regionales, Internacionales, Mundiales) con listas abiertas desde 2023, en las tres divisiones. |
| 2026-12-14 | Fuente **Bulbapedia** (`adapters/bulbapedia.ts`): tabla «World Champion VGC Teams» de la página «World Championships» vía API de MediaWiki (la tabla termina en la línea `\|}`). Solo especies, puesto 1, todas las divisiones; 2009-2010 «Senior (Masters Division Predecessor)» = masters. Formas con `scraper/src/forms.ts`. Contenido CC BY-NC-SA 2.5 (acreditado en README y /acerca). | Única fuente fiable de los campeones del Mundial antes de 2022. |
| 2026-12-14 | Bulbapedia está tras un **desafío de Cloudflare** que bloquea (403, `cf-mitigated: challenge`) al cliente HTTP de Node de forma intermitente. No se intenta sortearlo: las fechas y regulaciones de los Mundiales 2009-2025 van fijas en `sources.json → bulbapedia.mundiales` (la ficha anual solo se pide para años nuevos) y la tabla de campeones se guarda en `data/cache/bulbapedia.json` como respaldo. | Son datos históricos que no cambian; así basta una petición por ejecución y un bloqueo no borra nada. |
| 2026-12-14 | VGCPastes: archivo de Escarlata y Púrpura (Reg A…J) como fuentes `vgcpastes-sv-*`; se excluyen torneos «Battle Stadium» y «Ranked»; «(Seniors)»/«- Juniors» en el nombre fijan la división (`splitDivisionFromName`); el parser genérico descarta filas con una regulación explícita desconocida. | Ampliar el histórico de SV sin colar formatos ajenos. |
| 2026-12-14 | **Rediseño visual.** Paleta: vino (`#82213a`) como color principal, latón envejecido solo en detalles, fondo carbón cálido (`#110c0e`) y modo claro crema (`#f5efe5`). Tipografías Cormorant Garamond (títulos) + Instrument Sans (texto); fuera Cinzel, Inter y Silkscreen. Fondo con grano estático; sin haces de luz, destellos ni degradados dorados. | El usuario encontraba el diseño anterior «demasiado brillo, pretencioso, hecho por IA»; pidió elegancia con rojo vino. |
| 2026-12-14 | Sistema de clases en `index.css`: `panel`, `ink`, `ink-accent`, `rule`, `rule-diamond`, `eyebrow`, `num`, `btn-primary`, `btn-ghost`, `chip`, `input`, `label`; microinteracciones `lift`, `hop` (con `--i`), `link-grow`, `nudge` y `useTilt` (`lib/motion.ts`). Variantes de Tailwind `light:` y `hover-fine`. Todo respeta `prefers-reduced-motion`. | Animaciones al tocar sin coste de rendimiento (solo transform/opacity). |
| 2026-12-14 | **Logo nuevo**: arco de portal vino con una «H» de columnas y una estrella en la clave (sin alas). Favicon, iconos de la PWA y `og.png` regenerados con Chrome sin interfaz desde `web/public/icons/*.svg` y `og.html`. | Lo pidió el usuario. |
| 2026-12-14 | **Buscador principal** (`components/OmniSearch.tsx`, lógica en `lib/sugerencias.ts`): combobox ARIA que sugiere Pokémon y jugadores mientras se escribe (índices `bot/especies.json` y `bot/jugadores.json`, cargados al enfocar). Orden: empieza igual → empieza una palabra → contiene; desempate por usos o títulos. | Lo pidió el usuario («escribo Luca… y me sale Luca Ceribelli»). |
| 2026-12-14 | Bot: color de embeds vino (`COLOR = 0x82213a`), regulaciones con su etiqueta corta, autocompletado «Regulación · Juego» y opción `juego:<id>` en `/buscar` para buscar en un juego entero. | Coherencia con la web y el nuevo modelo de juegos. |

| 2026-12-14 | Una **regulación explícita en el nombre del torneo** («Sheep Cup [Reg M-D]») manda sobre la de la fuente: en `regulationForTournament` (Limitless) y, para todas las fuentes y lo ya guardado, en `applyRegulationFromName` antes de fusionar. Los torneos con el formato anterior y sin regulación en el nombre se dejan como los etiquetó el organizador. | Organizadores que dejan M-C en Limitless tras pasar a M-D. No se reetiqueta a ciegas por fecha: un torneo puede jugarse con una regulación anterior. |
| 2026-12-14 | Banderas con `country-flag-emoji-polyfill`: si el navegador no pinta emojis de bandera (Chrome/Edge en Windows), carga la fuente «Twemoji Country Flags» **autoalojada** (78 KB, `unicode-range` solo de indicadores regionales). | Windows mostraba «IN», «TW» en lugar de banderas. Sin CDN de terceros. |
| 2026-12-14 | Plurales en i18n: un texto «singular\|plural» elige la forma según `vars.n` («1 título», «3 títulos»). Claves de conteo compartidas `cuenta.titulos` y `cuenta.top5`. | Se leía «1 títulos» y «1 veces en el top 5». |
| 2026-12-14 | pokedata: si un JSON trae valores sin comillas (`"table":Bye`), se entrecomillan antes de parsear (`parseLenientJson`). Mundial 2024 = Reg G (equipos con Miraidon y Calyrex). | Errata real del «South Africa Special Event»; el dato fijo de 2024 estaba mal. |
| 2026-12-14 | **Identidad de un resultado = persona + evento + equipo**, con tres capas en `packages/shared` (`events.ts` y `merge.ts`). Capa 1: **identidad oficial** del evento (`parseOfficialEvent`): tipo (Regional, Special Event, International, Worlds) + lugar (tolera erratas: «Monterry») + **temporada Play!** (septiembre en adelante cuenta como el año siguiente). Nombre canónico «<Lugar> Regional <temporada>», «<Lugar> Special Event <temporada>», «<Región> International <temporada>», «Pokémon World Championships <año>»; el id sale del nombre (`stuttgart-regional-2026`). | Caso real: Luca Ceribelli salía dos veces porque pokedata llama «Stuttgart Regional 2026» (29 nov) a lo que VGCPastes llama «Stuttgart Regional» (30 nov): distinto nombre y fecha ⇒ dos torneos y todos sus equipos duplicados (71 casos en los datos). |
| 2026-12-14 | Capa 2: **fusión por evidencia** (union-find). Dos torneos a ≤ 3 días que comparten resultados idénticos (persona + especies base) son el mismo, salvo que una misma fuente los liste con ids externos distintos (**probadamente distintos**), que ambos sean oficiales distintos o que uno sea oficial y el otro un torneo comunitario («Prep», «Road to», «LCQ», «Cup»…). Con un solo resultado en común se exige además que los nombres sean compatibles. Capa 3: **red de seguridad**: misma persona + mismas especies + misma fecha en torneos distintos ⇒ se publica uno y se anota `resultado_duplicado` en revisar.json, salvo prueba de que son distintos. | Repetir equipo es legítimo (MatRodny ganó dos torneos distintos de Limitless el mismo día con el mismo equipo); fusionar solo por «misma fecha» borraría resultados reales. La prueba la da la propia fuente. |
| 2026-12-14 | La **huella de identidad** usa especies base sin formas (`identityFingerprint`: «Maushold-Four» = «Maushold», «Sinistcha-Masterpiece» = «Sinistcha»); los sets mantienen su forma. La **división** deja de formar parte de la clave de un resultado: la fija la fuente con prioridad `division`. Un mismo resultado con dos grafías del jugador («Kevin H.» / «Kevin Han», nombre real / usuario) se fusiona si ninguna fuente lista a los dos (si una los lista, son dos personas con equipo espejo); queda en revisar como `posible_alias` para unir perfiles. | Las fuentes discrepan en formas cosméticas, división y nombre; eso no debe crear dos resultados. |
| 2026-12-14 | Prioridades nuevas en `sources.json`: `regulacion` (VGCPastes y Limitless la declaran; pokedata la deduce) y `evento` (grafía del lugar: pokedata primero). Si dos fuentes escriben el lugar con y sin tildes, gana la versión con tildes («Gdańsk»). | Un torneo fusionado necesita una regulación y un nombre únicos. |
| 2026-12-14 | Los nombres numerados que se repiten cada año («VR September Challenge #2» en 2024, 2025 y 2026) se separan por fecha con ventana de 30 días; el id lleva el año (`vr-september-challenge-2-2025`). | Error previo: se asumía que «#2» identificaba un único evento y se mezclaban tres ediciones. |
| 2026-12-14 | **Invariantes sobre los datos publicados** (`scraper/test/datos.test.ts`, dentro de `npm run check`): nadie aparece dos veces en un torneo; el mismo equipo de la misma persona en la misma fecha solo una vez (salvo prueba de torneos distintos); nunca en dos eventos oficiales a ≤ 3 días; toda especie publicada existe en la Pokédex (Limitless escribe «Shadow Rider Calyrex»: alias a `Calyrex-Shadow`/`Calyrex-Ice`). `applySpeciesAliases` vuelve a normalizar antes de fusionar las especies guardadas que la Pokédex no reconoce, así que un alias nuevo también corrige lo ya descargado. | Que un duplicado no pueda volver a publicarse sin que falle la CI; una especie sin traducir rompería la huella entre fuentes. |

## 13. Autosuficiencia, alias automáticos, ranking por formatos y rediseño Pokémon (2026-12-14)

| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-12-14 | **Alias automáticos de jugador** (`packages/shared/src/player-alias.ts`, `mergeWithAutoAlias`). Tras la fusión, los casos `posible_alias` (mismo torneo, mismo equipo y mismo puesto con dos nombres, cada fuente con uno solo) se unen con union-find y se vuelve a fusionar hasta 4 rondas. El nombre visible se elige con `nameRank` (penaliza nombres abreviados, de una palabra, con dígitos/guion bajo y créditos tipo «A & B»). Cada unión deja un aviso `alias_automatico` en `revisar.json` que explica cómo deshacerla (`"variante": "variante"` en `config/alias.json`). Los alias manuales siempre mandan. Se publica `data/alias-detectados.json`. | El usuario pidió unir los alias de una misma persona aunque no se pudieran verificar en internet. Se verificaron a mano los que tenían fuentes públicas (p. ej. MichaelderBeste = Michael Kelsch). |
| 2026-12-14 | Un nombre de pila suelto es **ambiguo** si es el primer nombre de ≥ 2 personas distintas (`ambiguityChecker`): «Luca», «Mattia»… no se unen globalmente; su resultado concreto sí pasa al perfil específico. | Evitar fusionar a dos personas distintas que comparten nombre. |
| 2026-12-14 | Nombres sin caracteres latinos (japonés, coreano, chino) reciben id `u` + 10 hex de SHA-1 (`nonLatinPlayerId`). | Antes todos quedaban con id vacío y se mezclaban seis personas en un solo perfil. |
| 2026-12-14 | **Un solo nombre visible por perfil** (`unifyPlayerNames`): canónico de alias > `nameRank` > riqueza (tildes, mayúsculas) > frecuencia. Invariante nuevo en `datos.test.ts`. | El mismo jugador aparecía como «David Rodriguez» y «David Rodríguez». |
| 2026-12-14 | **Regulaciones mínimas** (`packages/shared/src/formats.ts`, `expandFormats`): basta `{ id, juego, desde }`; se deducen nombre, alias, código de Limitless (`juegos[].limitlessIgualCodigo`), `hasta` de la anterior y la regulación `actual`. La lista de formatos de Limitless se calcula de `formats.json`. | Que añadir M-E sea una línea (guía en `docs/AÑADIR-FORMATOS.md`). |
| 2026-12-14 | **Autodescubrimiento** (`scraper/src/discovery.ts`, `"descubrimiento": true` en `sources.json`): códigos de formato de Limitless y pestañas del Sheet de VGCPastes que encajan con `juegos[].descubrir`. Persiste en `data/regulaciones-detectadas.json` y `data/fuentes-detectadas.json`; `formats.json` siempre manda. Aviso `regulacion_nueva`. | Que el sitio se actualice solo cuando salgan regulaciones o pestañas nuevas. |
| 2026-12-14 | `collect.yml`: cron **cada 3 h** (minuto 17), también al hacer push en `config/**`; valida con `scraper/test/datos.test.ts` **antes** de publicar y avisa al webhook si algo falla. | Autosuficiencia: nunca publicar datos rotos; enterarse de los fallos sin mirar Actions. |
| 2026-12-14 | **`DATA_VERSION = 3`.** `JugadorResumen.por_reg: Record<reg, [títulos, podios, top5]>`; `RegResumen.top` (3 especies más usadas); `JuegoResumen.emblema` (especie más usada del juego). Nadie compara la versión en web ni bot: el cambio es compatible hacia atrás. | Ranking de jugadores por varias regulaciones y portada con el Pokémon de cada juego. |
| 2026-12-14 | **Ranking de jugadores** (`web/src/lib/ranking.ts`, tests en `ranking.test.ts`): filtros en la URL (`pais`, `div`, `regs`, `orden`, `q`); suma solo las regulaciones elegidas; orden por títulos, regulaciones ganadas o top 5. | Pedido: «qué jugador español ganó más formatos de M-B a M-D». |
| 2026-12-14 | **Se retira el comparador** de equipos (ruta, botón, `lib/compare.ts`, textos). `/comparar` redirige a `/buscar`. | Pedido del usuario. |
| 2026-12-14 | **Rediseño con identidad Pokémon:** emblema = Poké Ball de gala (mitad vino con corona de latón, mitad marfil, botón con anillo); fuente de títulos Fraunces (SOFT 100) en lugar de Cormorant; plataformas de combate (`.plate`) bajo los sprites; franja de colores de tipo en cada equipo (`useTypeStrip`); carga con Poké Ball que se balancea; portada con el último campeón como pantalla de equipo, top del meta actual como fichas de Pokédex, ranking de títulos y juegos con su Pokémon más usado. Favicon, iconos PWA y `og.png` regenerados (fuente en `web/public/icons/og.html`). | El usuario quería algo elegante pero «más Pokémon». |
| 2026-12-14 | **Textos sin clichés:** fuera «Hall de la Fama», «hicieron historia», «placas de honor», «ceremonia». Los textos describen datos concretos (n.º de equipos y torneos, fuentes, cada 3 h). | Pedido del usuario. |
| 2026-12-14 | La portada no usa `whileInView`: las secciones se animan al montarse. | Con el observador de intersección quedaban huecos en blanco (capturas, pestañas en segundo plano). |
| 2026-12-14 | Capas decorativas siempre **detrás**: contenedor `isolate`, capa `-z-10`, contenido `relative`. | Error reportado: un disco decorativo tapaba el sprite en Meta. |
| 2026-12-14 | Guías nuevas: `docs/GUIA-USUARIO.md` (despliegue desde cero y mantenimiento, para el propietario) y `docs/AÑADIR-FORMATOS.md` (regulaciones y juegos, también para otras IA). Se actualizan en cada cambio que afecte a despliegue o configuración. | Pedido del usuario. |
| 2026-12-14 | **Un torneo online nunca es un evento oficial presencial** (`resolveEvents`): ni se reconoce como oficial por el nombre ni se une por evidencia con uno presencial (`torneo.online` distinto). | «VGC 2024: Pittsburgh Regionals!» (práctica online de Limitless) se había fusionado con el Regional de Pittsburgh: el torneo mostraba dos campeones. |
| 2026-12-14 | **Mismo nombre y fecha no basta** (`splitConflicting` en `assignTournamentIds`): si una misma fuente da dos ids externos distintos, o dos personas distintas con el mismo puesto 1 o 2 en la misma división, son torneos distintos (`local-tour-2026-09-14`, `…-2`, `…-3`). | VGCPastes usa nombres genéricos («Local Tour», «Local Cup», «League Challenge») para torneos locales distintos del mismo día. |
| 2026-12-14 | **Clasificaciones contradictorias** (`mergeCandidates`): si dos listas (fuente + id externo del torneo) dan campeones distintos en el mismo evento y división, gana la de la fuente más fiable según la nueva prioridad `resultado` (`bulbapedia > pokedata > vgcpastes > sheets > pokepaste > limitless`) y la otra lista se descarta en esa división. Aviso `clasificacion_contradictoria` en `revisar.json`. Invariante nuevo: como mucho un campeón por torneo y división. | pokedata publica dos listas «2023 Pokémon VGC World Championships»; la 0000089 es la clasificación de la fase suiza (Emilio Forbes primero), no la final (Shohei Kimura campeón según Bulbapedia y VGCPastes). |
| 2026-12-14 | La división escrita al final del nombre sin separador también cuenta (`splitDivisionFromName`: «Orlando Regionals Senior» → Orlando Regionals, Senior). | VGCPastes listaba al campeón Senior de Orlando 2023 como segundo campeón de Masters. |
| 2026-12-14 | Las especies con gentilicio regional se traducen a la forma de Showdown (`normalizeSpecies`: «Paldean Tauros Aqua Breed» → Tauros-Paldea-Aqua; «Paldean Tauros» → Tauros-Paldea-Combat; «Alolan/Galarian/Hisuian X» → X-Alola/-Galar/-Hisui). | Torneos nuevos de Limitless traían esos nombres y la validación impidió publicarlos. |
| 2026-12-14 | **Una errata de una fuente no bloquea la publicación.** Especies desconocidas: se corrigen solas si hay una única especie de la Pokédex a distancia de edición ≤ 1 (≤ 2 con 7+ letras) (`closestSpecies`, p. ej. «Pellipper» → Pelipper); si no, solo ese equipo se aparta y queda en `revisar.json` (`especie_desconocida`). | La primera ejecución automática en Actions se detuvo (correctamente) en la validación por «Pellipper»: con la regla anterior, una sola errata habría frenado todas las actualizaciones. |
| 2026-12-14 | **Pestañas «Featured Teams» de VGCPastes.** El descubrimiento crea una fuente `vgcpastes-<reg>-destacados` por cada pestaña de destacados (`parseTabName`). Su columna «Category» marca la modalidad (In Person = presencial; Online Tour, Special Online Tour, Global/Grand Challenge = online) y descarta la ladder. «Local Tour» no afirma modalidad. Código de alquiler «None» → null. | Petición del usuario: cada regulación de VGCPastes tiene su pestaña de equipos de jugadores destacados. Aporta modalidad (separa online/presencial) y confirma resultados. |
| 2026-12-14 | **Pestaña nueva solo si ya tiene la tabla** («Team ID» en el CSV); si no, se reintenta en cada ejecución. | «Reg F Featured Teams» contiene solo `#REF!`: añadirla generaba un error en cada ejecución. |
| 2026-12-14 | **Juegos nuevos detectados solos** (`provisionalGame`, `data/juegos-detectados.json`). Código `Letra-Letra` que ningún juego reconoce → juego provisional con patrón `^P-[A-Z]$`; toma el nombre de Limitless («X - Regulation F-A») o de la pestaña de VGCPastes («X F-A»). En VGCPastes solo a partir de la regulación A. `orden` = el más reciente. | Petición del usuario: que un juego nuevo (p. ej. «Wind and Waves F-A») no obligue a tocar código. Lo único manual y opcional: nombre en español y generación. |
| 2026-12-14 | **Inicio de una regulación detectada = primer torneo conocido** (`adjustDetectedStart`, solo fuentes que declaran la regulación: Limitless y VGCPastes). | El día de detección puede ser posterior al inicio real; los eventos oficiales se asignan por fecha. |
| 2026-12-14 | **Eventos con puntos para el Mundial:** nuevos tipos oficiales `nationals` (incluye PJCS) y `global` (Global Challenge, oficial aunque online; identificado por su número I, II, #4…). Mundial, Internacionales, Nacionales y Global Challenge = uno por temporada (sin ventana de fechas). Regionales y Special Events: misma ciudad y ≤ 45 días. Lugares de menos de 5 letras deben coincidir exactos («US»≠«UK», «1»≠«2»). «qualifiers» en plural ya es comunitario. | Petición del usuario. Había duplicados reales: «2024 Japan Nationals» y «2024 Japan National Championships»; «Europe International 2026/2024», «Oceania International 2023», «Bogotá SPE 2023», «Milwaukee 2025» y «Pittsburgh 2026» partidos porque VGCPastes fecha los equipos cuando se comparten. |
| 2026-12-14 | **Torneos homónimos del mismo día con distinto campeón y distinto equipo = torneos distintos**, aunque vengan de fuentes distintas (solo torneos no oficiales). También se separan online/presencial y dos ids externos de una misma fuente (también en eventos oficiales: dos SPE de la misma ciudad). Mismo equipo con distinto nombre = misma persona, no se separa. | Petición del usuario: separar todo lo que no es el mismo torneo aunque coincida en día. En eventos oficiales una discrepancia de división (un junior anotado como senior en VGCPastes) partía el Mundial 2026: ahí manda la fiabilidad de las fuentes. |
| 2026-12-14 | **Una lista por fuente, torneo y división:** si pokedata publica dos listas del mismo evento, se queda la que más resultados comparte con otras fuentes (`clasificacion_contradictoria`). Se aplica después de descartar las listas que contradicen al campeón de la fuente más fiable. | Mundial 2023: pokedata tiene 0000083 y 0000089. Con el orden inverso se descartaban las dos listas junior. |
| 2026-12-14 | **Validación ampliada antes de publicar:** ningún torneo mezcla dos eventos de una fuente ni Limitless con pokedata; ningún torneo queda partido en dos; un solo Mundial/Internacional/Nacional/Global Challenge por temporada. | Comprobar en las dos direcciones (mezclar y partir) sin intervención. |
| 2026-12-14 | **Alertas sin repetir:** solo errores de fuente nuevos respecto a `data/status.json`; las novedades (🆕) van primero. | Una pestaña rota de un tercero avisaría cada 3 horas. |
| 2026-12-14 | **Diseño:** sin franja de colores encima de los equipos (el color de tipo va al costado de cada Pokémon); títulos en **Sora** (geométrica, cercana a Flexo, la de la marca Pokémon) en lugar de Fraunces; titular de la portada sin cursiva ni pesos mezclados y sin arcos detrás. | Feedback del usuario («AJUSTE NECESARIO», «ME SIGUE SIN CONVENCER»). |
| 2026-12-14 | **Contacto único:** `config/site.json → contactoUrl` (Instagram del autor) sustituye a los tres enlaces a issues (`solicitarPerfilUrl`, `ocultarPerfilUrl`, `reportarErrorUrl`). | Petición del usuario: los tres botones llevaban a lo mismo. |
| 2026-12-14 | **Filtro de país escribible y múltiple** en Jugadores (Combobox; busca sin tildes y en español o inglés: «espa», «spain», «ES»). URL `?pais=ES,IT`. | Petición del usuario: buscar en una lista larga era incómodo. |

## 14. Estadísticas fiables, sprites encuadrados y fondo vivo (2026-12-14)

| Fecha | Decisión | Motivo |
|---|---|---|
| 2026-12-14 | **Uso mensual del Meta corregido.** `MetaStats.timeline[].uso` ya es un porcentaje del mes; la web lo volvía a dividir entre los equipos del mes, así que la línea bajaba en los meses con más torneos aunque el uso subiera. Ahora se usa tal cual (`web/src/lib/meta-series.ts`, con tests). Se omiten los meses con menos de 10 equipos o del 5 % de la regulación (restos tras el cambio de regulación). | Observación del usuario: Rillaboom pasa de 46,9 % (M-C) a 48,4 % (M-D) y la flecha bajaba. Era un error de cálculo en la web. |
| 2026-12-14 | **Comparativa con la regulación anterior** en la ficha del Meta (M-C → M-D, en puntos porcentuales, con flecha y signo en el texto) y variación de la serie mensual. Si la especie no estaba entre las 60 más usadas de la anterior se dice así, sin inventar un 0 %. | Lo que el usuario quería saber con la flecha: si un Pokémon sube o baja de una regulación a otra. |
| 2026-12-14 | **`detectRegulation(texto, config, fecha)`**: descarta regulaciones que empiezan más de 30 días después de la fecha del torneo; un texto sin letras latinas no coincide con nada (antes el id vacío coincidía con cualquier regulación sin código de Showdown); normalización NFKC/NFKD de letras decorativas («𝗥𝗘𝗚 𝗗» = «REG D»). `tournamentId` nunca queda vacío (hash del nombre). | «𝗡𝗲𝗺𝗲 𝗪𝗲𝗲𝗸𝗹𝘆 𝗥𝗘𝗚 𝗗» de 2023 acababa en M-D con id vacío: metía un mes de junio de 2023 en la serie de M-D (de ahí la flecha hacia abajo) y 5 equipos de más (M-D: 48,4 % → 49,6 % real para Rillaboom). |
| 2026-12-14 | **Alias tolerantes con la grafía:** «Reg M-C» reconoce «REG MC», «reg m/c»; «Champions M-C» reconoce «Champions-MC». Un código suelto exige separador («MC» suelto no es M-C). | Limitless tenía torneos «REG MC» y «Champions-MC» marcados como M-B por el organizador: 15 equipos de M-C contaban en M-B. |
| 2026-12-14 | **Validaciones nuevas** (`scraper/test/datos.test.ts`): todo torneo y equipo con id; ningún equipo más de 30 días anterior al inicio de su regulación; si el nombre del torneo dice una regulación, el torneo está en ella. | Que estos errores no vuelvan a publicarse nunca sin aviso. |
| 2026-12-14 | **`DATA_VERSION = 4`.** `DexData.sprites[id]` añade `am`/`sm`: `[anchoLienzo, altoLienzo, x, y, ancho, alto, fotogramas]` de los píxeles visibles del sprite animado y del estático. Se calcula en el recolector con un decodificador GIF (LZW) y PNG propio (`scraper/src/sprite-meta.ts`, sin dependencias; validado contra la decodificación de Chrome). Compatible hacia atrás: sin geometría la web se comporta como antes. | Las megas nuevas de Champions (Raichu-Mega-Y y otras 20) son GIF de un solo fotograma con márgenes distintos: no se movían y quedaban descentradas sobre su plataforma. |
| 2026-12-14 | **Sprites encuadrados por lo visible:** `spriteLayout` escala por la caja visible, centra en horizontal y apoya los pies a la altura `suelo` del recuadro (plataformas, plintos). Los sprites estáticos con animación pedida reciben `sprite-idle` (respiración anclada en los pies, a destiempo por especie; desactivada con «reducir movimiento»). | Petición del usuario («ERROR NUEVO»). |
| 2026-12-14 | **Fondo vivo (`Backdrop`)**: capa fija detrás del contenido con (1) degradado (vino en oscuro; beige —arena, lino y un velo vino— en claro), (2) Poké Ball de línea fina que gira muy despacio y se desliza a otra posición en cada sección, (3) siluetas animadas de los Pokémon del meta vigente (máscara CSS del GIF de Showdown, tinta del tema) que entran y salen al navegar, y paralaje leve con el desplazamiento y el puntero. Solo transform/opacity, `aria-hidden`, sin eventos; con «reducir movimiento» queda estático. El fondo del `body` pasa a transparente (el degradado lo pinta el Backdrop). | Petición del usuario: degradado beige en el tema claro y un fondo con más vida y relación con Pokémon, sin perder elegancia ni sencillez. |
| 2026-12-14 | **Contacto público por correo.** `contactoEmail` sustituye a Instagram en «Acerca de» y los perfiles. El componente compartido abre la redacción de Gmail con el destinatario y el asunto, permite copiar la dirección y ofrece un enlace `mailto:`. | Facilitar el contacto desde móvil y escritorio sin requerir acceso de PokeHall a la cuenta del visitante. |

## 15. Precisión por forma y continuidad (2026-12-14)

- Respaldo version-claude en rama, etiqueta y bundle antes de intervenir. Procedimiento en RESTAURACION.md.
- v5 heredada quedó incompleta. DATA_VERSION 6 distingue siempre las formas en índices y estadísticas. Se conserva la huella de deduplicación, independiente del id de análisis. Recuento independiente desde los equipos publicados en datos.test.ts para impedir regresiones.
- Cada forma tiene serie y muestras propias. Se cortan las líneas en huecos temporales, se muestran proporciones si faltan periodos y se usa caché separada por versión.
- Los GIF provisionales esperan la animación de Showdown sin movimiento artificial. Se comprueban a partir de 20 h, faltantes a partir de 24 h, conservando lo último válido ante errores. Las pruebas usan copias fijas de los recursos acreditados.
- Especies provisionales solo con dos jugadores y dos torneos, señaladas sin tipos inventados. Rechazar caídas de más de 5 % en el tamaño de la Pokédex para evitar borrar especies por una respuesta parcial.

## 16. Búsqueda y estadísticas integradas · 2026-12-14

- El correo de contacto autorizado ya figura en README y en la web. Se verificó el README remoto de main. La etiqueta y la rama version-claude siguen intactas.
- Contrato v7 y caché de PWA v7. Los nuevos índices por regulación y vista viven en web/public/data/biblioteca por compatibilidad interna. El enlace antiguo redirige a Buscar. El buscador mantiene Top 5 como vista inicial. Meta agrupa las estadísticas por juego, regulación y muestra para evitar una página por proveedor.
- La ampliación se ejecuta después del recolector principal y reutiliza el cron de tres horas. Se conservan la última tabla válida y el historial de intentos. No hay claves nuevas. Se descargan también los sprites ausentes de equipos externos.
- Liberty Note aporta clasificaciones y artículos. Se exigen seis iconos identificados. Una coincidencia única de evento, regulación, jugador, equipo y puesto compatible permite completar la fila con los sets del artículo. El autor conserva su nombre. El léxico local de PokéAPI permite buscar movimientos y objetos en español e inglés.
- Una réplica solo figura una vez por código y regulación. Si el mismo código identifica dos composiciones, se omite el código en todas las vistas y se conservan los resultados. Las tablas de divisiones menores quedan excluidas.
- Se validan cobertura, unidades, recuento japonés independiente y unicidad por modalidad antes de publicar. Los porcentajes por forma sin correspondencia segura quedan sin comparación. Se unifican las diferencias de mayúsculas en objetos, habilidades, tipos y movimientos.
- Pruebas de navegación en Chrome, temas claro y oscuro, y verificación de anchos móviles. Ver FUENTES.md, METODOLOGIA.md y GUIA-USUARIO.md para repetir las comprobaciones.
- Los resúmenes públicos se dividen en bloques de 500 y los sets ampliados en grupos de hasta 200 con hash. La caché de Limitless se fragmenta por sufijo de evento para evitar un único archivo creciente en Git. Se redujo la cabecera por debajo de 360 px para eliminar el desbordamiento.

## 17. Herramientas estratégicas y prestigio · 2026-12-14

- Sin cambio de contrato: se conserva DATA_VERSION 7. Todo se calcula en la web con los JSON existentes. Las herramientas de sets y los tríos/cuartetos descargan una regulación al abrirlos; la calculadora y su motor van en un fragmento diferido.
- El Prestigio PokeHall puntúa 5 por primer puesto, 3 por segundo y 1 del tercero al quinto, usando los contadores acumulativos del Top 5. Todos los torneos pesan igual; es un índice propio, no un rating oficial. Los títulos y rankings previos permanecen intactos y se puede filtrar por juego, regulación, división y país.
- Los análisis separan siempre la forma. Los denominadores son independientes por dato; naturaleza desconocida no implica Serious. Champions conserva los repartos de 66 puntos (32 máximo por estadística) y SV valida los EV clásicos. No se mezclan ni convierten las dos escalas. La velocidad de Champions contrasta con data/mods/champions/scripts.ts de Showdown: base + 20 + inversión antes de naturaleza a nivel 50. Se indica la ausencia de efectos de combate y la interpretación de IV omitidos.
- Se eligió @smogon/calc 0.12.0 para daño de SV, a nivel 50 y en dobles, usando el objeto, habilidad, naturaleza, reparto e IV publicados. Sin Tera, campo inicial ni suposiciones de IV. Se excluyen ataques de estado, potencia cero y golpes múltiples; se informa del alcance. No se aplica genéricamente a Champions sin verificar toda su mecánica. El motor es MIT; su licencia se distribuye con la web. Cobertura defensiva usa solo tipos de novena generación.
- Se rechazan propiedades heredadas de los diccionarios del motor (por ejemplo `constructor`) para impedir que un texto malicioso se interprete como un Pokémon u objeto válido. Se guarda la licencia de dependencia y no se envían entradas de usuario a terceros. El análisis se alimenta de los 3.741 perfiles del archivo original; los resultados ampliados no alteran los rankings.

## 18. Consolidación v8 · 2026-12-15

- DATA_VERSION pasa a 8; contrato de datos publicado y caché PWA `pokehall-datos-v8`. Se eliminó `@pkmn/sim` y el fragmento experimental de 6,56 MB; el build real pesa ~1,47 MB en assets y el fragmento de Herramientas es ~30 KB. `npm audit` informa 0 vulnerabilidades.
- Buscar abre **Todos** por defecto (Top 5, Más puestos, Alquileres, Japón son filtros sin duplicados). `TournamentSearch` conserva los filtros avanzados del Top 5. Filtros de build exigen todos los criterios en el mismo integrante, incluidas builds compactas con detalle diferido. La URL comparte la consulta completa.
- Auditoría de deduplicación y códigos de alquiler: se distingue formas explícitamente contradictorias de listas sin objeto (que pueden omitir la mega). `validarCodigos` agrupa por regulación+código; códigos ambiguos o de longitud incorrecta (M-*: 10, SV-*: 6) se omiten de todas las vistas conservando los resultados. 44 códigos omitidos en esta pasada.
- Unificación de formas: Tatsugiri (Curly/Droopy/Stretchy) y Meowstic (M/F) se resuelven según la piedra compartida y la forma previa, en cualquier orden de Pokédex. 88 formas corregidas en clasificaciones de Limitless y 4 en el Top 5 sin cambiar la identidad de los resultados (huella de especies base).
- Descarga verificada de PokéPaste para las piedras ambiguas (32 pastes, 83 torneos de Limitless contrastados). Se completan listas de VGCPastes solo cuando el paste confirma las seis formas y objetos declarados.
- Junior/Senior excluidas del archivo público; jugadores ocultos mantienen el nombre sin perfil ni redes. Los códigos de alquiler de menores no se publican.
- Motor de Champions (gen 0 de Smogon Calc): filtra formas no pertenecientes a Espada/Escudo ni SV; no sustituye silenciosamente habilidades nuevas que el motor no reconoce (Water Compaction, Special Order). El constructor y la exportación validan megapiedras, Mega Rayquaza (solo Ascenso Draco, sin cristal Z), y objetos de forma previa.
- Meta muestra Top 5, Ladder y Japón por regulación, incluso sin datos verificados. Bo1 y Bo3 comparten vista sin promediar; las victorias de Limitless son de torneos. Enlaces de fichas pasan juego/regulación a Herramientas.
- Índices compactos: 5589 archivos, ~39,6 MB sin comprimir (~6,99 MB gzipped), bloques de hasta 200 sets con hash de contenido. 124.564 registros en biblioteca (Top 5, VGCPastes, Victory Road, Limitless, Liberty Note).
- 295 pruebas unitarias pasan; lint, tipos y build verificados. Recolección automática cada 3 horas sin claves nuevas. `npm.cmd run reindex -w scraper` regenera índices sin red.
- Ejecución del 15/12/2026: victory 1.306, liberty 1.144, limitless 105.483, vgcpastes 8.721 equipos; pikalytics 0 equipos (2 avisos de tiempo de espera).

## 19. Correcciones y funcionalidades pendientes · 2026-12-15

- **CI Lint fallido**: los commits `9150154e`, `122ab66d` rompieron el CI por imports/variables no usados en `TeamLab.tsx` y `BuildFilter.tsx`. Corregido y publicado en `baa5c8a1`. Verificar que el CI pase en verde.
- **Buscar**: el selector "Tipo de equipo" (todos/top5/ampliado/alquiler/japon) ahora es un filtro a la izquierda en `ExtendedSearch.tsx`, no tabs superiores.
- **Buscar**: nuevo componente `BuildFilter.tsx` con sugerencias ordenadas por uso para movimientos (máx 4), objeto, habilidad y tera del Pokémon seleccionado en la regulación. Naturaleza no incluida porque los datos publicados de Meta no tienen ese campo.
- **Herramientas**: `Tools.tsx` ahora acepta `'laboratorio'` como vista válida, haciendo accesible el Laboratorio de equipos (`TeamLab.tsx`).
- **Herramientas**: velocidad muestra resultado primero (estadística efectiva grande) antes de los formularios de entrada.
- **Pendiente crítico**: calculadora de daño "no se ve" según el usuario. Revisar `web/src/pages/Tools.tsx` sección `tool === 'damage'` y el render del resultado.
- **Pendiente**: comparador de velocidad sigue teniendo datos innecesarios según el usuario. Revisar `FieldEditor` y `SetEditor`.
- **Pendiente**: despliegue Cloudflare Pages (`pokehall.pages.dev` no resolvía `ENOTFOUND`). Configuración externa pendiente.
