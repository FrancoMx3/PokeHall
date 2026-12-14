# Añadir regulaciones, juegos y fuentes

Guía para mantener PokeHall al día cuando salga una regulación nueva (por ejemplo **M-E** de Pokémon Champions) o un juego nuevo. Está escrita para que la pueda seguir una persona o cualquier IA (otra versión de Claude, otro asistente…) sin conocer el proyecto.

> **Resumen corto:** en la mayoría de los casos **no hay que hacer nada**: el recolector detecta solo las regulaciones nuevas de Champions. Si quieres fijar la fecha exacta de inicio, añade **una línea** a `config/formats.json`. Ningún otro archivo (ni la web, ni el bot) tiene regulaciones escritas a mano.

---

## 1. Qué hace el sistema solo (autodescubrimiento)

Cada 3 horas, GitHub Actions ejecuta el recolector (`.github/workflows/collect.yml`). Antes de recolectar equipos, el paso de **autodescubrimiento** (`scraper/src/discovery.ts`) hace esto:

1. **Limitless.** Lee la lista de formatos de VGC de la API (`/api/games`). Si aparece un código que encaja con el patrón del juego (para Champions, `^M-[A-Z]$`) y no existe en `config/formats.json`, registra la regulación nueva.
2. **VGCPastes.** Lee los nombres de las pestañas de la hoja de cálculo pública. Si aparece una pestaña como `Champions M-E`, crea sola la fuente `vgcpastes-m-e` (copiando la configuración de una pestaña existente) y empieza a leerla.
3. Guarda lo detectado en dos archivos que **sí se suben al repositorio**:
   - `data/regulaciones-detectadas.json`: las regulaciones nuevas, con `desde` = el día en que se detectaron.
   - `data/fuentes-detectadas.json`: las pestañas nuevas de VGCPastes.
4. Deja un aviso de tipo `regulacion_nueva` en `data/revisar.json` y, si configuraste `ALERT_WEBHOOK_URL`, te llega un mensaje a Discord.

A partir de ese momento la regulación aparece en la web (filtros, meta, jugadores…) y en el bot sin tocar código.

**Lo único que el sistema no puede saber** es la fecha oficial de inicio: usa el día en que la vio por primera vez. Si quieres que sea exacta, sigue el apartado 2.

Para desactivar el autodescubrimiento: `"descubrimiento": false` en `config/sources.json`.

---

## 2. Añadir una regulación nueva a mano (1 línea)

Abre `config/formats.json` y añade al principio de `"regulaciones"`:

```json
{ "id": "m-e", "juego": "champions", "desde": "2027-03-04" },
```

Con eso basta. Al cargar la configuración, `expandFormats` (`packages/shared/src/formats.ts`) deduce el resto:

| Campo | Valor que se deduce | Ejemplo para `m-e` |
|---|---|---|
| `corto` | el id en mayúsculas | `M-E` |
| `nombre` / `nombre_en` | `Regulación X` / `Regulation X` | `Regulación M-E` |
| `alias` | variantes habituales con las que aparece en las fuentes | `M-E`, `Reg M-E`, `Regulation M-E`, `Regulation Set M-E`, `Champions M-E` |
| `formato` | `vgc` | `vgc` |
| `limitless` | el código, si el juego tiene `"limitlessIgualCodigo": true` | `M-E` |
| `hasta` de la regulación **anterior** | el día antes del `desde` de la nueva | M-D termina el `2027-03-03` |
| `actual` | la regulación ya empezada más reciente del juego más reciente | M-E desde el 4 de marzo |

Reglas:

- `id`: minúsculas, números y guiones (`^[a-z0-9-]+$`). Es el que aparece en las URL (`/meta/m-e`). **No lo cambies después**: rompería los enlaces.
- Puedes escribir a mano cualquiera de los campos de la tabla; lo que escribas tiene prioridad.
- Si una regulación detectada sola (apartado 1) ya existe en `data/regulaciones-detectadas.json`, la línea que añadas en `formats.json` **la sustituye**: no hace falta borrar nada.
- Si la regulación se juega en Showdown con un código propio, añade `"showdown": "gen9championsvgc2027rege"` (o el que sea). Se usa para reconocer equipos que solo traen el código del formato.

Después del cambio:

```bash
npm run check          # lint + tipos + tests + build: debe salir en verde
git add config/formats.json
git commit -m "config: regulación M-E"
git push
```

Al hacer push de algo en `config/`, el recolector se lanza solo y vuelve a publicar los datos con la nueva regulación.

### ¿Y la pestaña de VGCPastes?

Si el autodescubrimiento está activo, se añade sola. Si quieres añadirla a mano, copia en `config/sources.json` una fuente `vgcpastes-m-d` y cambia `id`, `nombre`, `url` (el enlace con el `gid=` de la pestaña nueva) y `regulacion`:

```json
{
  "id": "vgcpastes-m-e",
  "grupo": "vgcpastes",
  "tipo": "google-sheets-csv",
  "activa": true,
  "nombre": "VGCPastes · Champions M-E",
  "preset": "vgcpastes",
  "url": "https://docs.google.com/spreadsheets/d/1axlwmzPA49rYkqXh7zHvAtSP-TKbM0ijGYBPRflLSWw/edit?gid=NUMERO_DE_LA_PESTAÑA",
  "formato": "vgc",
  "regulacion": "m-e"
}
```

### ¿Y Limitless?

No hay que tocar nada: la lista de formatos que se piden a Limitless se calcula a partir de `formats.json` (todas las regulaciones con código `limitless`).

---

## 3. Añadir un juego nuevo

Cuando salga un juego nuevo con VGC oficial (por ejemplo, la siguiente generación):

1. Añade una entrada a `"juegos"` en `config/formats.json`:

   ```json
   {
     "id": "nuevo",
     "nombre": "Pokémon Nombre en español",
     "nombre_en": "Pokémon English Name",
     "corto": "Nombre corto",
     "generacion": 10,
     "orden": 0,
     "limitlessIgualCodigo": false,
     "descubrir": { "limitless": "^PATRON$", "pestana": "^Prefijo\\s+(CODIGO)$" }
   }
   ```

   - `orden`: **menor = más reciente**. El juego nuevo lleva `0`; suma 1 al `orden` de todos los demás.
   - `limitlessIgualCodigo`: `true` si Limitless usa exactamente el código de la regulación (como en Champions: `M-D`). Si usa otro (como en Escarlata y Púrpura: `SVI` para la Regulación I), déjalo en `false` y escribe `"limitless": "CODIGO"` en cada regulación.
   - `descubrir` (opcional): expresiones regulares para que el autodescubrimiento reconozca sus regulaciones. `limitless` se compara con el código de formato de Limitless; `pestana` con el nombre de la pestaña de VGCPastes y su **primer grupo** `( … )` tiene que ser el código de la regulación. Sin `descubrir`, las regulaciones de ese juego se añaden a mano (apartado 2).

2. Añade sus regulaciones como en el apartado 2 (con `"juego": "nuevo"`).
3. Si sus regulaciones tienen ids que podrían chocar con otro juego (por ejemplo `a`, `b`…), usa un prefijo: `sv-a`, `sv-b`… y escribe `"corto": "Reg A"`.
4. `npm run check`, commit y push.

La web agrupa los filtros por juego, la portada lo muestra con su Pokémon más usado y el bot acepta `juego:nuevo` en sus opciones, todo sin cambios de código.

**Pokémon nuevos:** la Pokédex y los sprites se descargan solos de Pokémon Showdown en cada ejecución. Si una fuente escribe una especie con un nombre raro (por ejemplo "Shadow Rider Calyrex"), añade la equivalencia en `config/alias.json → pokemon`.

---

## 4. Mapa de archivos

| Qué | Dónde |
|---|---|
| Juegos y regulaciones | `config/formats.json` |
| Fuentes (Limitless, VGCPastes, pokedata, Bulbapedia, PokéPaste) | `config/sources.json` |
| Alias de Pokémon, torneos y jugadores (correcciones manuales) | `config/alias.json` |
| Expansión de regulaciones (valores por defecto) | `packages/shared/src/formats.ts` |
| Tipos de juego/regulación | `packages/shared/src/regulation.ts` |
| Autodescubrimiento | `scraper/src/discovery.ts` (tests en `scraper/test/discovery.test.ts`) |
| Validación de la configuración | `scraper/src/config.ts` |
| Regulaciones y fuentes detectadas solas | `data/regulaciones-detectadas.json`, `data/fuentes-detectadas.json` |
| Casos que revisar | `data/revisar.json` |

## 5. Instrucciones para una IA

Si eres una IA a la que le han pedido añadir un formato:

1. Lee `CLAUDE.md` y `docs/BITACORA.md` (reglas del proyecto y contrato de datos).
2. Para una regulación nueva, **solo** añade la línea del apartado 2 a `config/formats.json`. No toques la web ni el bot: todo lee el manifest.
3. No subas `DATA_VERSION` (`packages/shared/src/contract.ts`): añadir regulaciones no cambia el formato de los JSON publicados.
4. Ejecuta `npm run check`. Hay un test (`scraper/test/discovery.test.ts`) que comprueba que una regulación nueva cierra la anterior y pasa a ser la actual.
5. Añade una fila a la tabla de decisiones de `docs/BITACORA.md` (fecha, decisión, motivo).
6. Si cambias algo de este proceso, actualiza esta guía y `docs/GUIA-USUARIO.md`.
7. Nunca escribas claves ni tokens en el código: ver `.env.example`.
