# Añadir regulaciones, juegos y fuentes

**Herramientas v8:** el descubrimiento de una regulación no certifica sus mecánicas. Antes de incluirla en `web/src/lib/tools-engine.ts`, contrasta el formato, las exclusiones y los cambios de habilidades con Showdown. Usa la generación propia de cada juego; en Smogon Calc la generación **0** es Champions. Prueba al menos una forma nueva, una exclusión, la escala de puntos y una transición de formato. Mantén el aviso de estimación mientras falten reglas verificadas. Para las tablas de Ladder comprueba la clase real de `#min_list` y las rutas de las filas, no solo la URL solicitada.

Guía para mantener PokeHall al día cuando salga una regulación nueva (por ejemplo **M-E** de Pokémon Champions) o un juego nuevo. Está escrita para que la pueda seguir una persona o cualquier IA (otra versión de Claude, otro asistente…) sin conocer el proyecto.

> **Resumen corto:** en la mayoría de los casos **no hay que hacer nada**.
> - **Regulaciones nuevas de Champions** (M-E, M-F… cualquier `M-` + letra): se detectan solas en Limitless y VGCPastes, junto con su pestaña normal y su pestaña **«Featured Teams»**.
> - **Un juego nuevo** cuyas regulaciones tengan la forma `Letra-Letra` (por ejemplo un hipotético «Wind and Waves F-A»): se crea solo como juego **provisional** y funciona en la web y el bot. Solo conviene escribir después su nombre en español y su generación (apartado 3).
> - **La fecha de inicio** se ajusta sola al primer torneo que se juegue con esa regulación.
>
> Ningún otro archivo (ni la web, ni el bot) tiene regulaciones escritas a mano.

---

## 1. Qué hace el sistema solo (autodescubrimiento)

Cada 3 horas, GitHub Actions ejecuta el recolector (`.github/workflows/collect.yml`). Antes de recolectar equipos, el paso de **autodescubrimiento** (`scraper/src/discovery.ts`) hace esto:

1. **Limitless.** Lee la lista de formatos de VGC de la API (`/api/games`). Si aparece un código que encaja con el patrón de un juego (para Champions, `^M-[A-Z]# Añadir regulaciones, juegos y fuentes

Guía para mantener PokeHall al día cuando salga una regulación nueva (por ejemplo **M-E** de Pokémon Champions) o un juego nuevo. Está escrita para que la pueda seguir una persona o cualquier IA (otra versión de Claude, otro asistente…) sin conocer el proyecto.

> **Resumen corto:** en la mayoría de los casos **no hay que hacer nada**.
> - **Regulaciones nuevas de Champions** (M-E, M-F… cualquier `M-` + letra): se detectan solas en Limitless y VGCPastes, junto con su pestaña normal y su pestaña **«Featured Teams»**.
> - **Un juego nuevo** cuyas regulaciones tengan la forma `Letra-Letra` (por ejemplo un hipotético «Wind and Waves F-A»): se crea solo como juego **provisional** y funciona en la web y el bot. Solo conviene escribir después su nombre en español y su generación (apartado 3).
> - **La fecha de inicio** se ajusta sola al primer torneo que se juegue con esa regulación.
>
> Ningún otro archivo (ni la web, ni el bot) tiene regulaciones escritas a mano.

---

## 1. Qué hace el sistema solo (autodescubrimiento)

Cada 3 horas, GitHub Actions ejecuta el recolector (`.github/workflows/collect.yml`). Antes de recolectar equipos, el paso de **autodescubrimiento** (`scraper/src/discovery.ts`) hace esto:

) y no existe en `config/formats.json`, registra la regulación nueva.
2. **Juego nuevo.** Si el código tiene forma de regulación (`F-A`: letra, guion, letra) pero **ningún** juego lo reconoce, es un juego nuevo: se crea uno provisional con el nombre que dé Limitless (`Wind and Waves - Regulation F-A`) o, si Limitless solo dice «Regulation Set F-A», como «Juego nuevo (F-)» hasta que aparezca su pestaña de VGCPastes («Wind and Waves F-A»), de la que toma el nombre. Su patrón (`^F-[A-Z]# Añadir regulaciones, juegos y fuentes

Guía para mantener PokeHall al día cuando salga una regulación nueva (por ejemplo **M-E** de Pokémon Champions) o un juego nuevo. Está escrita para que la pueda seguir una persona o cualquier IA (otra versión de Claude, otro asistente…) sin conocer el proyecto.

> **Resumen corto:** en la mayoría de los casos **no hay que hacer nada**.
> - **Regulaciones nuevas de Champions** (M-E, M-F… cualquier `M-` + letra): se detectan solas en Limitless y VGCPastes, junto con su pestaña normal y su pestaña **«Featured Teams»**.
> - **Un juego nuevo** cuyas regulaciones tengan la forma `Letra-Letra` (por ejemplo un hipotético «Wind and Waves F-A»): se crea solo como juego **provisional** y funciona en la web y el bot. Solo conviene escribir después su nombre en español y su generación (apartado 3).
> - **La fecha de inicio** se ajusta sola al primer torneo que se juegue con esa regulación.
>
> Ningún otro archivo (ni la web, ni el bot) tiene regulaciones escritas a mano.

---

## 1. Qué hace el sistema solo (autodescubrimiento)

Cada 3 horas, GitHub Actions ejecuta el recolector (`.github/workflows/collect.yml`). Antes de recolectar equipos, el paso de **autodescubrimiento** (`scraper/src/discovery.ts`) hace esto:

) queda guardado, así que **F-B, F-C… se reconocen solas**. En VGCPastes, un juego nuevo solo se crea a partir de su regulación **A** (para no confundir pestañas como «Team X-Y»).
3. **VGCPastes.** Lee los nombres de las pestañas de las hojas públicas. Por cada regulación crea dos fuentes:
   - la pestaña normal (`Champions M-E` → fuente `vgcpastes-m-e`);
   - la de equipos destacados (`Champions M-E Featured Teams` → `vgcpastes-m-e-destacados`). Esa pestaña trae además la **categoría** del torneo: «In Person Event» (presencial), «Special Online Tour», «Online Tour» o «Global/Grand Challenge» (online) y «Ladder», que se descarta porque no es un torneo.

   Antes de añadir una pestaña comprueba que ya tiene la tabla de equipos (cabecera «Team ID»). Una pestaña recién creada o rota (`#REF!`) se vuelve a mirar en la siguiente ejecución.
4. Guarda lo detectado en archivos que **sí se suben al repositorio**:
   - `data/regulaciones-detectadas.json`: las regulaciones nuevas. `desde` empieza siendo el día en que se detectaron y **se adelanta sola** al primer torneo que Limitless o VGCPastes publiquen con esa regulación.
   - `data/juegos-detectados.json`: los juegos nuevos (provisionales).
   - `data/fuentes-detectadas.json`: las pestañas nuevas de VGCPastes.
5. Deja un aviso de tipo `regulacion_nueva` en `data/revisar.json` y, si configuraste `ALERT_WEBHOOK_URL`, te llega un mensaje a Discord (🆕, el primero de la lista).

A partir de ese momento la regulación aparece en la web (filtros, meta, jugadores…) y en el bot sin tocar código.

**Lo que el sistema no puede saber** es la fecha oficial exacta (la aproxima con el primer torneo conocido) ni el nombre en español de un juego nuevo. Si quieres fijarlos, sigue los apartados 2 y 3.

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
| `alias` | variantes habituales con las que aparece en las fuentes. No hace falta escribir todas las grafías: «Reg M-E» ya reconoce «REG ME», «reg m/e» o «Reg-M-E», y «Champions M-E» reconoce «Champions-ME». Un código suelto («M-E») necesita algún separador para no confundir «ME» con otra palabra. | `M-E`, `Reg M-E`, `Regulation M-E`, `Regulation Set M-E`, `Champions M-E` |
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

**Normalmente se añade solo** (apartado 1, punto 2) como juego provisional. Lo que conviene hacer cuando lo veas en el aviso es **pasarlo a `config/formats.json`** copiando su entrada de `data/juegos-detectados.json`, corrigiendo `nombre` (en español), `nombre_en`, `corto` y `generacion`, y quitando `"provisional": true`. Mantén el mismo `id` para no romper enlaces.

Si el juego nuevo usa códigos con otra forma (no `Letra-Letra`), añádelo a mano:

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
| Regulaciones, juegos y fuentes detectados solos | `data/regulaciones-detectadas.json`, `data/juegos-detectados.json`, `data/fuentes-detectadas.json` |
| Casos que revisar | `data/revisar.json` |

## 5. Instrucciones para una IA

Si eres una IA a la que le han pedido añadir un formato:

1. Lee `CLAUDE.md` y `docs/BITACORA.md` (reglas del proyecto y contrato de datos).
2. Para una regulación nueva, **solo** añade la línea del apartado 2 a `config/formats.json`. No toques la web ni el bot: todo lee el manifest. Para un juego que ya se detectó solo, copia su entrada de `data/juegos-detectados.json` a `formats.json` con el mismo `id` y corrige los nombres (apartado 3).
3. No subas `DATA_VERSION` (`packages/shared/src/contract.ts`): añadir regulaciones no cambia el formato de los JSON publicados.
4. Ejecuta `npm run check`. Hay un test (`scraper/test/discovery.test.ts`) que comprueba que una regulación nueva cierra la anterior y pasa a ser la actual.
5. Añade una fila a la tabla de decisiones de `docs/BITACORA.md` (fecha, decisión, motivo).
6. Si cambias algo de este proceso, actualiza esta guía y `docs/GUIA-USUARIO.md`.
7. Nunca escribas claves ni tokens en el código: ver `.env.example`.

## 2026-12-14 · Formas en v6

Añade la forma de Showdown con su nombre completo. El mapa requiredItem identifica la piedra tras fusionar los sets. Para excepciones sin piedra revisa scraper/src/competitive.ts y añade casos positivos y negativos en scraper/test/competitive.test.ts. No generalices la regla de Rayquaza a todas las regulaciones. El recolector reconoce una especie aún ausente como provisional tras observarla en dos torneos y dos jugadores. Comprueba data/revisar.json, el índice de forma y su presencia en Meta antes de publicar.

## Fuentes ampliadas y nuevas regulaciones · v7 (2026-12-14)

El catálogo general y las muestras externas se actualizan de manera independiente. El cron conserva los datos de uso de regulaciones anteriores. La existencia de una M-E en la configuración no implica que las fuentes externas ya ofrezcan su cobertura.

1. Comprueba que la regulación tiene el mismo id en el manifiesto y en los registros externos, por ejemplo `m-e`. En Champions se lee la etiqueta M seguida de una letra en Liberty Note y el encabezado de regulación en Victory Road. Las filas sin etiqueta segura quedan en Sin confirmar.
2. Comprueba el identificador real de la lista de uso. El adaptador reconoce los códigos de Champions de la familia regm y las variantes bo3. Una tabla de posiciones sin porcentajes queda fuera. En juegos con otro patrón añade un caso de prueba y actualiza los parsers en scraper/src/adapters, el esquema LadderSchema y la selección de páginas en scraper/src/library.ts.
3. Si hay nuevos términos japoneses, añade los nombres oficiales al diccionario config/lexico-ja.json. Comprueba las traducciones de los sets y la separación de formas con una fila conocida.
4. Ejecuta `npm run biblioteca -w scraper`, revisa las fechas y cantidades en web/public/data/biblioteca/index.json y termina con `npm run check`. Prueba /buscar?vista=japon y /meta con la nueva regulación. Consulta [Fuentes y límites](FUENTES.md).
