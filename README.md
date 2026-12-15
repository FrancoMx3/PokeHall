# PokeHall

**PokeHall** es un buscador de equipos de VGC por juego y regulación. Incluye resultados, alquileres, equipos compartidos, estadísticas, herramientas competitivas y perfiles basados en el Top 5. Incluye web, PWA instalable y bot de Discord.

> 📘 **¿Eres el propietario?** Todo lo que tienes que hacer tú (desplegar desde cero, secrets, bot, mantenimiento) está en **[docs/GUIA-USUARIO.md](docs/GUIA-USUARIO.md)**.
> 🧩 **¿Sale una regulación o un juego nuevo?** Ver **[docs/AÑADIR-FORMATOS.md](docs/AÑADIR-FORMATOS.md)** (normalmente se detecta solo).

- **Coste: 0 €.** Sin servidor permanente, sin base de datos y sin cuentas de usuario.
- **Se actualiza solo.** Un recolector programado en GitHub Actions (cada 3 horas) detecta regulaciones y pestañas nuevas, deduplica, une los alias de jugador, valida los datos y los publica como JSON versionado en Git.
- **Formatos:** VGC oficial de todas las épocas, agrupado por juego: Pokémon Champions (M-A a M-D), Escarlata y Púrpura (regulaciones A a J), Espada y Escudo, Sol y Luna / Ultrasol y Ultraluna, X e Y / ROZA, Negro y Blanco (1 y 2), HeartGold y SoulSilver y Platino (Mundiales desde 2009).

> Proyecto fan, no oficial y sin ánimo de lucro. No está afiliado a Nintendo, The Pokémon Company, Creatures Inc. ni GAME FREAK inc. Todo el arte del sitio es original.

---

## Dónde buscar

- **Buscar → Top 5** mantiene los resultados de torneo que alimentan los perfiles. **Más puestos** permite consultar las listas completas disponibles por evento y filtrar por corte. **Alquileres** reúne códigos copiables. **Japón** incluye resultados e informes, con filtro por temporada, regulación, Pokémon, jugador y disponibilidad de sets.
- **Buscar → Todos** abre todo el archivo, incluidos equipos sin premio o código. Los filtros de build se aplican al mismo integrante.
- **Meta** muestra Top 5, Ladder y Japón por regulación. Bo1 y Bo3 comparten vista, sin promediar tasas. Las victorias de Limitless corresponden a torneos.
- **Herramientas** permite calcular daño, comparar velocidades, revisar coberturas y guardar un borrador local por formato para exportarlo a Showdown. Champions se identifica como estimación.
- [Cobertura y fuentes](docs/FUENTES.md) · [Metodología](docs/METODOLOGIA.md) · [Guía de despliegue](docs/GUIA-USUARIO.md)

## Qué incluye

| Pieza | Dónde | Qué hace |
|---|---|---|
| **Web + PWA** | `web/` | Portada con los últimos campeones.<br>Buscador principal que sugiere Pokémon y jugadores mientras escribes.<br>Buscador con filtros combinables en la URL: juego y regulación, torneo, puesto, jugador, varios Pokémon, exclusiones y set concreto (objeto, habilidad, tera, movimientos).<br>Página de cada equipo con panel de set y botón para copiar a Showdown.<br>Ranking de jugadores filtrable por país, división y varias regulaciones a la vez; perfil de cada jugador, páginas de torneo, Meta e imagen para compartir.<br>Disponible en ES/EN, con tema oscuro y claro, y funciona sin conexión. |
| **Bot de Discord** | `bot/` | Cloudflare Worker con interacciones HTTP.<br>Comandos `/buscar`, `/equipo`, `/jugador`, `/meta` y `/estado`, con autocompletado.<br>Embeds en color vino y botón a la web. El autocompletado etiqueta cada regulación con su juego y `/buscar` acepta un juego entero. |
| **Recolector** | `scraper/` | Adaptadores de Google Sheets (VGCPastes y genérico), Limitless, pokedata.ovh (eventos oficiales de Play! Pokémon), Bulbapedia (campeones del Mundial desde 2009) y PokéPaste.<br>Deduce la regulación de torneos sin ella con la vigencia oficial o un calendario observado en Limitless.<br>Normaliza, reconoce el mismo evento aunque cada fuente lo nombre y feche distinto, deduplica (un resultado = persona + evento + equipo, una sola vez) y fusiona campo a campo; valida con Zod y publica índices pequeños.<br>Envía alertas a Discord. |
| **Compartido** | `packages/shared/` | Esquemas, normalización, huella SHA-1, parser de Showdown, filtros y estadísticas.<br>Lo usan los tres paquetes. |
| **Configuración** | `config/` | `sources.json` (fuentes y prioridades), `formats.json` (juegos y regulaciones), `alias.json`, `site.json` y `jugadores.csv`. |

La arquitectura, las decisiones tomadas y el contrato de datos están en **[docs/BITACORA.md](docs/BITACORA.md)**, el documento de referencia para cualquier persona o IA que continúe el proyecto.

## Arquitectura

```
GitHub Actions (cron cada 3 h) ──► recolector ──► valida ──► data/ + web/public/data (JSON) ──► commit
                                                                     │
                       Cloudflare Pages (build en cada push) ◄───────┘
                              │  https://pokehall.pages.dev  (web + /data/*.json)
                              ▼
            Cloudflare Worker "pokehall-bot" ──lee──► DATA_BASE_URL (con caché)
```

## Desarrollo local

Requisitos: Node 22 (ver `.nvmrc`) y npm 10 o superior.

```bash
npm ci
npm run dev               # web en http://localhost:5173 (usa los datos ya publicados)
npm test                  # tests (Vitest)
npm run check             # lint + typecheck + tests + build (obligatorio antes de push)
npm run collect:fixtures  # recolector SIN red, con fixtures (salida en scraper/.out)
npm run collect           # recolector real (escribe data/ y web/public/data)
npm run collect -w scraper -- --sin-sprites   # igual, sin descargar sprites
```

Bot en local: copia `bot/.dev.vars.example` como `bot/.dev.vars`, rellénalo y ejecuta `npm run dev -w bot`.

### Añadir una fuente nueva

1. **Si es un Google Sheet**, añade una entrada a `config/sources.json` con `"tipo": "google-sheets-csv"`.
   - Pon `"preset": "generico"` y usa estas columnas:
     - Obligatorias: `torneo, fecha, puesto, jugador, especie1..especie6`.
     - Opcionales: `regulacion, formato, pais, division, pokepaste, objeto1..objeto6, url, jugadores`.
   - El Sheet debe estar compartido como *Cualquier persona con el enlace*.
2. **Si es otro tipo de fuente**, crea un adaptador en `scraper/src/adapters/` que devuelva candidatos, regístralo en `ADAPTERS` (`scraper/src/pipeline.ts`) y añade fixtures y tests.
3. **Ajusta las prioridades** de fusión en `prioridad` (`config/sources.json`) si la nueva fuente debe ganar en algún campo.

### Perfiles de jugador (opcional)

Por defecto se lee `config/jugadores.csv`. Para gestionarlo desde un Google Sheet:
1. Crea una hoja con estas columnas:
   ```
   id,nombre,alias,pais,division,twitter,youtube,twitch,bluesky,oculto
   ```
   - `alias`: separados por `;`.
   - `division`: `Masters`, `Senior` o `Junior`.
   - `oculto`: `TRUE` para ocultar a la persona.
2. Compártela como *Cualquier persona con el enlace*.
3. Pon su URL en `config/sources.json → jugadores.url`.

Solo los jugadores de Masters tienen perfil completo y redes sociales. De los menores (Junior y Senior) solo se muestra el resultado.

---

## Configuración manual

> La versión detallada, paso a paso y con solución de problemas, está en **[docs/GUIA-USUARIO.md](docs/GUIA-USUARIO.md)**. Este apartado es el resumen.

Todo el código ya está en el repositorio. Estos pasos los tienes que hacer tú una sola vez en los paneles de cada servicio. **Nunca pegues claves en el código ni en issues**: van en GitHub Secrets.

### 1. Cloudflare Pages (web)

En Cloudflare, ve a **Workers & Pages → Create → Pages → Connect to Git** y elige `FrancoMx3/PokeHall`.

| Campo | Valor exacto |
|---|---|
| Project name | `pokehall` (así la web queda en `https://pokehall.pages.dev`) |
| Production branch | `main` |
| Framework preset | `None` |
| Root directory | *(vacío: la raíz del repositorio)* |
| Build command | `npm run build:web` |
| Build output directory | `web/dist` |
| Variable de entorno | `NODE_VERSION` = `22` |

Cada push a `main` (incluidos los commits automáticos del recolector) vuelve a publicar la web con los datos nuevos. `web/public/_redirects` y `_headers` ya configuran el enrutado SPA, la caché y CORS de `/data/*` para el bot.

> Si eliges otro nombre de proyecto, cambia `siteUrl` en `config/site.json` y la variable `DATA_BASE_URL` (ver abajo).

### 2. GitHub: Secrets y variables

Ve a **Settings → Secrets and variables → Actions** del repositorio.

**Secrets** (pestaña *Secrets*):

| Nombre | Obligatorio | Para qué |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | Para el bot | Token con la plantilla **Edit Cloudflare Workers**. |
| `CLOUDFLARE_ACCOUNT_ID` | Para el bot | Id de tu cuenta de Cloudflare (columna derecha del panel). |
| `DISCORD_PUBLIC_KEY` | Para el bot | Discord Developer Portal → tu app → *General Information*. |
| `DISCORD_APPLICATION_ID` | Para el bot | Misma página (*Application ID*). |
| `DISCORD_BOT_TOKEN` | Para el bot | Pestaña *Bot → Reset Token*. Solo se usa para registrar comandos. |
| `LIMITLESS_API_KEY` | No | Si Limitless te da una clave, se envía como `X-Access-Key`. Sin ella se usa el acceso público. |
| `ALERT_WEBHOOK_URL` | No | Webhook de un canal de Discord para recibir alertas del recolector (errores de fuentes y casos nuevos que revisar). |

**Variables** (pestaña *Variables*):

| Nombre | Valor |
|---|---|
| `DATA_BASE_URL` | `https://pokehall.pages.dev/data` |
| `DISCORD_GUILD_ID` | *(opcional)* id de tu servidor, para registrar comandos al instante mientras pruebas |

Todos los nombres están documentados en [`.env.example`](.env.example).

Además, en **Settings → Actions → General → Workflow permissions** marca **Read and write permissions**, para que el recolector pueda hacer commit.

### 3. Bot de Discord

1. Crea una aplicación en <https://discord.com/developers/applications> y copia los tres valores a los Secrets del paso 2.
2. En GitHub, ve a **Actions → Desplegar bot de Discord → Run workflow**. Al terminar, el log muestra la URL del Worker, del tipo `https://pokehall-bot.<tu-subdominio>.workers.dev`.
3. En el portal de Discord, ve a **General Information → Interactions Endpoint URL**, pega esa URL y guarda. Discord envía un PING firmado y el bot responde.
4. Ve a **Actions → Registrar comandos de Discord → Run workflow**. Si dejas `guild_id` vacío, se registran globalmente (tardan hasta 1 hora); con el id de un servidor, aparecen al instante en él.
5. Invita al bot desde **OAuth2 → URL Generator**: marca el scope `applications.commands` y abre la URL generada.

A partir de ahí, cada cambio en `bot/` o en `packages/shared/` vuelve a desplegar el bot automáticamente. Si faltan los secrets, el workflow avisa y no despliega, pero no falla.

### 4. Recolector

No hay que hacer nada: `collect.yml` se ejecuta cada 3 horas (minuto 17) y también se puede lanzar a mano en **Actions → Recolectar datos → Run workflow**.

Si algo falla, el recolector conserva el último dato bueno de cada fuente. Además, escribe el estado en `status.json`, que la web muestra en "Última actualización" y el bot en `/estado`, y avisa por `ALERT_WEBHOOK_URL`.

Los casos dudosos se acumulan en `data/revisar.json`, por ejemplo el mismo equipo con dos nombres de jugador distintos. Para resolverlos, añade el alias en `config/alias.json`.

---

## Créditos

- **Pokémon Showdown:** sprites, Pokédex y datos de movimientos.
- **Limitless:** resultados de torneos.
- **PokéPaste:** sets completos.
- **PokéAPI:** referencia de nombres.
- **VGCPastes:** repositorio comunitario de equipos de Pokémon Champions y archivo de Escarlata y Púrpura.
- **pokedata.ovh:** clasificaciones y listas abiertas de los eventos oficiales de Play! Pokémon.
- **Bulbapedia:** equipos campeones del Mundial de VGC. Contenido bajo licencia [CC BY-NC-SA 2.5](https://creativecommons.org/licenses/by-nc-sa/2.5/).

Los créditos de los sprites están en `web/public/sprites/CREDITOS.txt`.

¿Quieres completar, ocultar o corregir un perfil? Escribe a [franco.m.m.mendoza@gmail.com](mailto:franco.m.m.mendoza@gmail.com?subject=PokeHall).
