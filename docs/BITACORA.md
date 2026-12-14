# Bitácora técnica de PokeHall

> Documento vivo para personas **y para otras IA** que trabajen en este repo.
> Registra decisiones, convenciones y el porqué de cada una. Actualízalo cuando cambies algo de lo que aquí se describe.

## 1. Resumen en 30 segundos

PokeHall es un buscador de equipos competitivos de Pokémon (top 5 de cada torneo) con perfiles automáticos de jugadores.
Costo $0: **sin servidor, sin base de datos con escrituras y sin login**.

```
GitHub Actions (cron 6 h) ──► scraper/ ──► data/ (BD versionada en Git) + web/public/data/ (índices JSON)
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
| 2026-12-13 | Formatos: VGC (Champions M-x y SV Reg A–I), Smogon OU (`gen9ou`) y National Dex (`gen9natdex`). | Lo pidió el usuario. Definidos en `config/formats.json`. |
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
- `huella = sha1(especie_id ordenados unidos por "|")`.
- Clave = `torneo_id :: formato :: division:jugador_normalizado :: huella`.
- Misma clave en varias fuentes ⇒ se fusiona **campo a campo** según `prioridad` de `config/sources.json` (la primera fuente con dato gana; nunca se pierde un dato que solo trae una fuente).
- Mismo torneo + jugador con huella distinta ⇒ `equipo_distinto_mismo_jugador` (se publica el de mayor prioridad).
- Mismo torneo + huella + puesto con nombres distintos ⇒ `posible_alias` (trae la sugerencia para `alias.json`).
- Puestos repetidos (dos campeones) ⇒ `puesto_duplicado`. Mismo nombre con países distintos ⇒ `posible_homonimo`. Especie que no está en la Pokédex ⇒ `especie_desconocida`.

## 4. Contrato de datos publicados (`web/public/data/`)
Tipos en `packages/shared/src/contract.ts` (`DATA_VERSION = 1`).

| Archivo | Contenido | Lo usa |
|---|---|---|
| `manifest.json` | formatos, regulaciones con conteos, totales | web |
| `status.json` | última ejecución, errores por fuente | web, bot |
| `recientes.json` | últimos campeones y torneos | web (portada) |
| `equipos/<reg>.json` | todos los equipos de una regulación | web (buscador) |
| `meta/<reg>.json` | estadísticas de uso, núcleos, evolución mensual | web (/meta) |
| `torneos.json`, `torneo/<id>.json` | resumen y detalle de torneos | web |
| `jugadores.json`, `jugador/<id>.json` | placas (solo Masters no ocultos tienen detalle) | web |
| `pokemon/<especie_id>.json` | refs compactas de equipos por especie (máx. 150) | web, bot |
| `dex.json` | tipos, movimientos y rutas de sprites de lo que aparece en los datos | web |
| `bot/*.json` | índices mínimos (jugadores, torneos, especies, últimos 200 por regulación) | bot (≤ 10 ms CPU) |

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
- Tipografías **autoalojadas** con `@fontsource` (Cinzel = inscripción/trofeo; Inter = texto; Silkscreen = detalles pixel). Sin Google Fonts para no filtrar visitas a terceros.
- Tema oscuro por defecto (`data-theme` en `<html>`, guardado en `localStorage: pokehall:tema`); claro = mármol claro + dorado.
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
| 2026-12-13 | Página **Meta**: ranking de uso (una sola serie → un solo tono dorado, sin leyenda, valores con color de texto), detalle por especie (objetos, habilidades, teras, movimientos, compañeros, uso mensual) y núcleos. Los ids de compañeros/núcleos son de especie base y se traducen con el propio ranking. | Guía de visualización: magnitud de una serie = barras horizontales de un tono. |
| 2026-12-13 | **Comparador** (hasta 3, `localStorage`) resalta los Pokémon presentes en ≥ 2 equipos. **Imagen para compartir** 1200×630 generada en el navegador con `html-to-image` (import dinámico). | Sin servidor; los sprites `loading="lazy"` se fuerzan a `eager` antes de capturar. |
| 2026-12-13 | Bot: añadido `/meta` además de los comandos pedidos. | Extra útil con datos ya precalculados. |

## 11. Despliegue (cierre)
- Cloudflare Pages: raíz del repo, build `npm run build:web`, salida `web/dist`, `NODE_VERSION=22`. Se usa `build:web` y no `build` para no compilar paquetes que Pages no necesita.
- Pasos manuales pendientes del propietario: ver README → "Configuración manual".
- Pendiente de datos: no hay Sheet de perfiles de jugador; se usa `config/jugadores.csv` (vacío). Plantilla de columnas en el README.
