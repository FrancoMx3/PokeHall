# Guía del propietario de PokeHall

Todo lo que **tú** tienes que hacer para poner PokeHall en marcha desde cero y mantenerlo: la web (y su app instalable), el bot de Discord y el recolector automático de datos. Va paso a paso, con los nombres exactos de cada botón.

> Esta guía se actualiza con cada cambio del proyecto. La última actualización está al final, en **Historial de esta guía**.

**Reglas de oro**

- **Nunca** pegues claves, tokens ni contraseñas en el código, en un issue, en un chat ni a una IA. Todas van en **GitHub → Settings → Secrets**. Si alguna vez pegas una por error, ve al servicio que la creó y **regénerala**: la antigua deja de valer.
- Todo es gratis: GitHub (repositorio público), Cloudflare Pages y Cloudflare Workers (plan gratuito) y Discord.
- No tienes que programar nada para el día a día: los datos se actualizan solos cada 3 horas.

---

## 0. Las piezas

| Pieza | Qué es | Dónde vive | Cómo se actualiza |
|---|---|---|---|
| **Recolector** | Programa que descarga los torneos y equipos de Limitless, VGCPastes, pokedata.ovh, Bulbapedia y PokéPaste, quita duplicados, une los nombres de jugador y publica los datos | GitHub Actions (`.github/workflows/collect.yml`) | Solo: cada 3 horas, al cambiar algo de `config/` o cuando lo lances a mano |
| **Datos** | Archivos JSON con torneos, equipos, jugadores y estadísticas | El propio repositorio (`data/` y `web/public/data/`) | Los escribe el recolector con un commit automático |
| **Web** | La página `https://pokehall.pages.dev` | Cloudflare Pages | Sola: en cada commit a `main` |
| **App (PWA)** | La misma web, instalable en móvil y ordenador | Cloudflare Pages | Igual que la web |
| **Bot de Discord** | Comandos `/buscar`, `/equipo`, `/jugador`, `/meta`, `/estado` | Cloudflare Workers (`bot/`) | Solo: en cada cambio de `bot/` o `packages/shared/` |
| **Comprobaciones (CI)** | Lint, tipos, tests y build en cada push | GitHub Actions (`ci.yml`) | Solo |

```
cada 3 h ──► GitHub Actions: recolector ──► valida los datos ──► commit en main
                                                                     │
                       Cloudflare Pages vuelve a publicar la web ◄───┘
                       el bot lee los datos de https://pokehall.pages.dev/data
```

---

## 1. Lo que necesitas

1. Una cuenta de **GitHub** (ya la tienes: `FrancoMx3`).
2. Una cuenta gratuita de **Cloudflare**: <https://dash.cloudflare.com/sign-up>.
3. Una cuenta de **Discord** y un servidor donde tengas permisos de administración (para el bot y las alertas).
4. *(Solo si quieres trabajar en tu ordenador)* **Git** (<https://git-scm.com>) y **Node.js 22** (<https://nodejs.org>, versión 22 LTS).

---

## 2. El repositorio en GitHub

El código ya está en <https://github.com/FrancoMx3/PokeHall>. Si algún día tienes que empezar desde cero en otro repositorio:

1. En GitHub, pulsa **+ → New repository**. Ponle un nombre (por ejemplo `PokeHall`), márcalo como **Public** (así GitHub Actions es gratis e ilimitado) y **no** añadas README ni licencia.
2. En tu ordenador, dentro de la carpeta del proyecto:
   ```bash
   git remote set-url origin https://github.com/TU_USUARIO/PokeHall.git
   git push -u origin main
   ```
3. Si cambias de usuario o de nombre de repositorio, cambia también `repoUrl` y los enlaces de `config/site.json`.

### 2.1 Permisos de GitHub Actions (obligatorio)

El recolector necesita permiso para hacer commits con los datos nuevos.

1. En el repositorio, ve a **Settings → Actions → General**.
2. Baja hasta **Workflow permissions**.
3. Marca **Read and write permissions** y pulsa **Save**.

### 2.2 Comprueba que Actions está activado

Ve a la pestaña **Actions**. Deberías ver cuatro flujos: **CI**, **Recolectar datos**, **Desplegar bot de Discord** y **Registrar comandos de Discord**. Si aparece un botón verde *I understand my workflows, go ahead and enable them*, púlsalo.

---

## 3. La web (Cloudflare Pages)

1. Entra en <https://dash.cloudflare.com> y, en el menú de la izquierda, abre **Workers & Pages**.
2. Pulsa **Create** (o *Create application*) → pestaña **Pages** → **Connect to Git**.
3. Pulsa **Connect GitHub**, autoriza a Cloudflare y elige **solo** el repositorio `FrancoMx3/PokeHall`.
4. Pulsa **Begin setup** y rellena **exactamente**:

   | Campo | Valor |
   |---|---|
   | Project name | `pokehall` |
   | Production branch | `main` |
   | Framework preset | `None` |
   | Build command | `npm run build:web` |
   | Build output directory | `web/dist` |
   | Root directory (en *Advanced*) | *(vacío)* |

5. Abre **Environment variables (advanced)** y añade `NODE_VERSION` = `22`.
6. Pulsa **Save and Deploy**. La primera vez tarda 2-4 minutos.
7. Cuando termine, abre `https://pokehall.pages.dev`. Debes ver la portada con los últimos campeones.

A partir de ahora **no tienes que volver a tocar Cloudflare Pages**: cada commit a `main` (tuyo o del recolector) vuelve a publicar la web.

> **Si el nombre `pokehall` ya está cogido**, Cloudflare te dará otra dirección (por ejemplo `pokehall-abc.pages.dev`). En ese caso cambia `siteUrl` en `config/site.json` y la variable `DATA_BASE_URL` del apartado 4.2.

### 3.1 Dominio propio (opcional)

En el proyecto de Pages → **Custom domains → Set up a custom domain**, escribe tu dominio y sigue las instrucciones. Después cambia `siteUrl` en `config/site.json` y `DATA_BASE_URL` (apartado 4.2).

---

## 4. Secrets y variables de GitHub

Ve a **Settings → Secrets and variables → Actions**. Hay dos pestañas: **Secrets** (valores privados, nadie puede volver a leerlos) y **Variables** (valores públicos).

Para añadir uno: **New repository secret** (o **New repository variable**), escribe el **nombre exacto** de la tabla, pega el valor y pulsa **Add**.

### 4.1 Secrets

| Nombre | ¿Hace falta? | De dónde sale |
|---|---|---|
| `ALERT_WEBHOOK_URL` | Recomendado | Webhook de un canal de Discord (apartado 5.3). Te avisa si una fuente falla o hay casos nuevos que revisar. |
| `LIMITLESS_API_KEY` | No | Solo si Limitless te da una clave de API. Sin ella funciona igual con el acceso público. |
| `CLOUDFLARE_API_TOKEN` | Para el bot | Apartado 6.2. |
| `CLOUDFLARE_ACCOUNT_ID` | Para el bot | Apartado 6.2. |
| `DISCORD_PUBLIC_KEY` | Para el bot | Apartado 6.1. |
| `DISCORD_APPLICATION_ID` | Para el bot | Apartado 6.1. |
| `DISCORD_BOT_TOKEN` | Para el bot | Apartado 6.1. |

### 4.2 Variables

| Nombre | Valor |
|---|---|
| `DATA_BASE_URL` | `https://pokehall.pages.dev/data` (cámbialo si tu web tiene otra dirección) |

La lista completa, con explicaciones, está también en [`.env.example`](../.env.example).

---

## 5. El recolector de datos

### 5.1 Qué hace solo

Cada 3 horas (en el minuto 17), GitHub ejecuta **Recolectar datos**:

1. **Descubre novedades**: regulaciones nuevas en Limitless (por ejemplo M-E) y pestañas nuevas en el Sheet de VGCPastes. Las añade solas (ver [AÑADIR-FORMATOS.md](AÑADIR-FORMATOS.md)).
2. **Descarga** torneos y equipos nuevos de todas las fuentes, respetando sus límites y su `robots.txt`.
3. **Fusiona y limpia**:
   - un mismo equipo de la misma persona en el mismo torneo sale **una sola vez**, aunque venga de varias fuentes;
   - los nombres de una misma persona en distintas fuentes (por ejemplo `yvarvgc` y `Yvar Vlieger`) se unen en **un solo perfil** cuando hay pruebas (mismo torneo, mismo equipo y mismo puesto);
   - los nombres de pila sueltos que comparten varias personas (como `Luca`) no se unen nunca a ciegas;
   - un torneo nunca puede tener dos campeones en la misma división: torneos locales distintos con el mismo nombre genérico («Local Tour») se separan, un torneo online nunca se confunde con el Regional presencial del mismo nombre y, si dos fuentes dan campeones distintos, manda la más fiable.
4. **Valida** los datos con tests (ninguna persona dos veces en un torneo, ningún equipo repetido, especies válidas, un solo nombre por perfil…). **Si algo no cuadra, no publica** y te avisa: la web sigue mostrando los últimos datos buenos.
5. **Publica**: hace un commit con los datos nuevos y Cloudflare actualiza la web.

### 5.2 Lanzarlo a mano

**Actions → Recolectar datos → Run workflow → Run workflow**. Tarda entre 2 y 15 minutos. Pulsa sobre la ejecución para ver el registro: al final aparece un resumen con los torneos y equipos nuevos.

También se lanza solo cuando haces push de un cambio en `config/`.

### 5.3 Recibir alertas en Discord

1. En tu servidor de Discord: **Ajustes del servidor → Integraciones → Webhooks → Nuevo webhook**.
2. Ponle un nombre (por ejemplo «PokeHall alertas»), elige el canal y pulsa **Copiar URL del webhook**.
3. En GitHub, crea el secret `ALERT_WEBHOOK_URL` y pega ahí la URL (apartado 4.1). **No la pegues en ningún otro sitio.**

Recibirás un mensaje si una fuente falla, si hay casos nuevos que revisar, si se detecta una regulación nueva o si la validación impide publicar.

---

## 6. El bot de Discord

### 6.1 Crear la aplicación

1. Abre <https://discord.com/developers/applications> y pulsa **New Application**. Nombre: `PokeHall`. Acepta y crea.
2. En **General Information** copia **Application ID** → secret `DISCORD_APPLICATION_ID`, y **Public Key** → secret `DISCORD_PUBLIC_KEY`.
3. Ve a **Bot → Reset Token → Yes, do it!** y copia el token → secret `DISCORD_BOT_TOKEN`. (Solo se ve una vez; si lo pierdes, vuelve a resetearlo.)
4. *(Opcional)* En **General Information** sube como icono `web/public/icons/icon-512.png`.

### 6.2 Token de Cloudflare

1. En Cloudflare, abre tu perfil (arriba a la derecha) → **My Profile → API Tokens → Create Token**.
2. Junto a la plantilla **Edit Cloudflare Workers**, pulsa **Use template**.
3. En *Account Resources* elige tu cuenta; en *Zone Resources* deja **All zones**. Pulsa **Continue to summary → Create Token**.
4. Copia el token → secret `CLOUDFLARE_API_TOKEN`.
5. Vuelve a **Workers & Pages**: en la columna derecha verás **Account ID**. Cópialo → secret `CLOUDFLARE_ACCOUNT_ID`.

### 6.3 Desplegar el bot

1. En GitHub: **Actions → Desplegar bot de Discord → Run workflow**.
2. Al terminar, abre la ejecución, despliega el paso **Desplegar Worker** y busca una dirección como `https://pokehall-bot.TU-SUBDOMINIO.workers.dev`. Cópiala.
3. En el portal de Discord → **General Information → Interactions Endpoint URL**, pega esa dirección y pulsa **Save Changes**. Si sale un aviso verde, el bot responde bien.

### 6.4 Registrar los comandos

1. **Actions → Registrar comandos de Discord → Run workflow**.
2. En `guild_id` puedes pegar el **id de tu servidor** (en Discord: activa *Ajustes → Avanzado → Modo desarrollador*, luego clic derecho en el servidor → *Copiar ID del servidor*). Así los comandos aparecen al instante en ese servidor. Si lo dejas vacío, se registran en todos los servidores, pero tardan hasta 1 hora.

### 6.5 Invitar el bot

1. En el portal de Discord → **OAuth2 → URL Generator**.
2. Marca el scope **applications.commands** (no hace falta *bot*).
3. Abre la URL generada, elige tu servidor y acepta.
4. Escribe `/estado` en cualquier canal: debe responder con la fecha de la última actualización.

A partir de aquí el bot se vuelve a desplegar solo cuando cambia su código. Si faltan secrets, el flujo avisa y no despliega, pero no falla.

---

## 7. Instalar la app (PWA)

- **Android (Chrome):** abre la web → menú ⋮ → **Instalar aplicación** (o *Añadir a pantalla de inicio*).
- **iPhone (Safari):** abre la web → botón Compartir → **Añadir a pantalla de inicio**.
- **Ordenador (Chrome o Edge):** icono de instalar en la barra de direcciones.

Funciona sin conexión con lo último que hayas visto y se actualiza sola.

---

## 8. Mantenimiento

### 8.1 Cuando salga una regulación nueva (por ejemplo M-E)

Normalmente **nada**: el recolector la detecta sola y te avisa. Para fijar la fecha oficial de inicio, añade una línea a `config/formats.json`. Todo está explicado en **[docs/AÑADIR-FORMATOS.md](AÑADIR-FORMATOS.md)** (también vale para pasárselo a otra IA).

### 8.2 Revisar casos dudosos

Abre `data/revisar.json` en GitHub. Tipos de aviso:

| Tipo | Qué significa | Qué hacer |
|---|---|---|
| `alias_automatico` | Se unieron dos nombres en un solo perfil (por ejemplo `yvarvgc` → `Yvar Vlieger`). | Nada, si es correcto. Si **no** son la misma persona, añade en `config/alias.json → jugadores` la línea que indica el aviso, del tipo `"yvarvgc": "yvarvgc"`. |
| `posible_alias` | Mismo equipo y puesto con dos nombres, pero el nombre es ambiguo (como `Luca`). | Si sabes quién es, añade `"luca": "vgcluca"` (nombre → id del perfil) en `config/alias.json → jugadores`. |
| `clasificacion_contradictoria` | Dos fuentes dan campeones distintos para el mismo torneo. Se publicó la lista de la fuente más fiable y se descartó la otra. | Nada, salvo que la descartada fuera la buena: en ese caso cambia el orden de `prioridad.resultado` en `config/sources.json`. |
| `especie_desconocida` | Un equipo trae una especie que no existe en la Pokédex y no se pudo corregir sola (las erratas evidentes como «Pellipper» se corrigen automáticamente). Ese equipo no se publica; el resto sí. | Añade la equivalencia en `config/alias.json → pokemon` (por ejemplo `"Nombre raro": "Nombre-Showdown"`) y se publicará en la siguiente ejecución. |
| `regulacion_nueva` | Se detectó una regulación o una pestaña nueva. | Opcional: fija su fecha de inicio (apartado 8.1). |
| Otros | Datos que no se pudieron interpretar. | Corrígelos en la fuente o añade un alias. |

Para editar un archivo desde la web de GitHub: ábrelo → icono del lápiz → cambia → **Commit changes**. El recolector se lanza solo al guardar un cambio en `config/`.

### 8.3 Perfiles de jugador

- Las personas pueden pedir completar o esconder su perfil con los formularios de **Issues** (*Solicitar perfil*, *Ocultar perfil*, *Reportar error*).
- Para completar uno, añade una fila a `config/jugadores.csv` (`id,nombre,alias,pais,division,twitter,youtube,twitch,bluesky,oculto`). Para esconderlo, pon `TRUE` en `oculto`.
- De los jugadores **Junior** y **Senior** (menores) nunca se muestra perfil ni redes, solo el resultado.

### 8.4 Si algo falla

| Síntoma | Causa probable | Solución |
|---|---|---|
| La web dice «Datos con más de 48 h» | El recolector lleva tiempo sin publicar | Mira **Actions → Recolectar datos**: abre la última ejecución en rojo y lee el error. Si es una fuente caída, se arregla sola en la siguiente ejecución. |
| El recolector falla en «Validar los datos antes de publicar» | Los datos nuevos no pasan los tests: no se ha publicado nada malo | Lee qué test falló; normalmente es un alias que hay que corregir en `config/alias.json`. |
| El recolector falla en el push | Faltan permisos | Apartado 2.1. |
| La web no se actualiza | Cloudflare Pages no está conectado o falló el build | Cloudflare → Workers & Pages → `pokehall` → *Deployments*: abre el último y lee el log. |
| El bot no responde | Endpoint mal puesto o secrets que faltan | Repite los apartados 6.3 y 6.4. En Cloudflare → Workers → `pokehall-bot` → *Logs* ves los errores. |
| Los comandos no aparecen | Registro global (tarda 1 h) | Vuelve a registrarlos con el `guild_id` de tu servidor. |

---

## 9. Trabajar en tu ordenador (opcional)

```bash
git clone https://github.com/FrancoMx3/PokeHall.git
cd PokeHall
npm ci                    # instala dependencias (solo la primera vez o tras cambiar package.json)
npm run dev               # web en http://localhost:5173
npm run collect           # recolector real (tarda unos minutos)
npm run check             # lint + tipos + tests + build: SIEMPRE en verde antes de subir
git add -A
git commit -m "describe el cambio"
git push
```

Antes de subir cambios, comprueba con `git status` que no se cuelan capturas de pantalla ni archivos `.env`.

Para pedir cambios a una IA (Claude u otra), dile que lea primero `CLAUDE.md` y `docs/BITACORA.md`; para regulaciones y juegos, `docs/AÑADIR-FORMATOS.md`.

---

## Historial de esta guía

| Fecha | Cambio |
|---|---|
| 2026-12-14 | Primera versión: despliegue desde cero (GitHub, Cloudflare Pages, bot en Workers), recolector cada 3 h con autodescubrimiento, validación antes de publicar y alertas, alias automáticos de jugadores, mantenimiento y solución de problemas. |
