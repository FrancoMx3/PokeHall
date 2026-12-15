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

1. **Descubre novedades** y las añade solas (ver [AÑADIR-FORMATOS.md](AÑADIR-FORMATOS.md)):
   - regulaciones nuevas de Champions (cualquier `M-` + letra: M-E, M-F…) en Limitless y en VGCPastes;
   - **juegos nuevos** cuyas regulaciones tengan la forma `Letra-Letra` (por ejemplo un «Wind and Waves F-A»): se crean como provisionales y sus regulaciones siguientes (F-B, F-C…) se reconocen solas;
   - las pestañas nuevas de VGCPastes, **tanto la normal como la «Featured Teams»** de cada regulación (si una pestaña está vacía o rota, la reintenta en cada ejecución);
   - la fecha de inicio de cada regulación detectada se adelanta sola al primer torneo jugado con ella.
2. **Descarga** torneos y equipos nuevos de todas las fuentes, respetando sus límites y su `robots.txt`.
3. **Fusiona y limpia**:
   - un mismo equipo de la misma persona en el mismo torneo sale **una sola vez**, aunque venga de varias fuentes;
   - los nombres de una misma persona en distintas fuentes (por ejemplo `yvarvgc` y `Yvar Vlieger`) se unen en **un solo perfil** cuando hay pruebas (mismo torneo, mismo equipo y mismo puesto);
   - los nombres de pila sueltos que comparten varias personas (como `Luca`) no se unen nunca a ciegas;
   - **eventos que dan puntos para el Mundial** (Mundial, Internacionales, Nacionales, Regionales, Special Events y Global Challenges, que son online): se reconocen por tipo, lugar y temporada aunque cada fuente los escriba distinto («2024 Japan Nationals» = «2024 Japan National Championships»; «EUIC 2026» = «Europe International 2026» aunque VGCPastes feche los equipos semanas después);
   - torneos distintos que coinciden en nombre y día se **separan**: torneos locales con el mismo nombre genérico («Local Tour», «Premier Challenge») con campeones y equipos distintos, un torneo online y uno presencial, o dos eventos que una misma fuente publica con identificadores distintos;
   - un torneo nunca puede tener dos campeones en la misma división: si dos fuentes dan campeones distintos, manda la más fiable, y si una fuente publica dos listas para el mismo evento, se queda la que coincide con las demás;
   - **la regulación que dice el nombre del torneo manda** sobre la que marcó el organizador, y se reconoce aunque se escriba de otra forma («REG MC», «Champions-MC», «M/C», letras decorativas como «𝗥𝗘𝗚 𝗗»). Un nombre nunca asigna una regulación que aún no existía en la fecha del torneo: un «Reg D» de 2023 es la D de Escarlata y Púrpura, no M-D.
   - **sprites**: se mide qué parte de cada imagen es el Pokémon (sin márgenes transparentes) y si está animada. Así la web lo apoya bien sobre su plataforma, y a las megas nuevas que Showdown aún no tiene animadas les da una animación de reposo propia.
4. **Valida** los datos con tests (ninguna persona dos veces en un torneo, ningún equipo repetido, especies válidas, un solo nombre por perfil, un solo campeón por división, ningún torneo mezclado con otro ni partido en dos, un solo Mundial/Internacional/Nacional/Global Challenge por temporada, ningún equipo fechado antes de que existiera su regulación, la regulación que dice el nombre del torneo respetada…). **Si algo no cuadra, no publica** y te avisa: la web sigue mostrando los últimos datos buenos. Una errata de una fuente en un Pokémon no bloquea la publicación: se corrige sola o se aparta solo ese equipo.
5. **Publica**: hace un commit con los datos nuevos y Cloudflare actualiza la web.

### 5.2 Lanzarlo a mano

**Actions → Recolectar datos → Run workflow → Run workflow**. Tarda entre 2 y 15 minutos. Pulsa sobre la ejecución para ver el registro: al final aparece un resumen con los torneos y equipos nuevos.

También se lanza solo cuando haces push de un cambio en `config/`.

### 5.3 Recibir alertas en Discord

1. En tu servidor de Discord: **Ajustes del servidor → Integraciones → Webhooks → Nuevo webhook**.
2. Ponle un nombre (por ejemplo «PokeHall alertas»), elige el canal y pulsa **Copiar URL del webhook**.
3. En GitHub, crea el secret `ALERT_WEBHOOK_URL` y pega ahí la URL (apartado 4.1). **No la pegues en ningún otro sitio.**

Recibirás un mensaje si una fuente falla, si hay casos nuevos que revisar, si se detecta una regulación, un juego o una pestaña nueva (🆕, siempre arriba) o si la validación impide publicar. Un mismo error no se repite cada 3 horas: solo se avisa cuando es nuevo (el estado de cada fuente sigue visible en `data/status.json`).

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

### 8.1 Cuando salga una regulación o un juego nuevo

- **Regulación de Champions (M-E, M-F… cualquier `M-` + letra):** **nada**. El recolector la detecta sola, añade sus pestañas de VGCPastes (normal y Featured) y te avisa. Si quieres la fecha oficial exacta, una línea en `config/formats.json`.
- **Juego nuevo con regulaciones `Letra-Letra`** (como un «Wind and Waves F-A»): se añade solo como **provisional** y ya funciona en la web y el bot. Cuando te llegue el aviso, conviene escribir su nombre en español y su generación en `config/formats.json` (5 minutos).
- **Juego nuevo con otro tipo de códigos** (como los `SVI` de Escarlata y Púrpura en Limitless): el recolector te avisará en el registro de que hay un formato que no reconoce; hay que añadirlo a mano.

 Todo está explicado en **[docs/AÑADIR-FORMATOS.md](AÑADIR-FORMATOS.md)** (también vale para pasárselo a otra IA).

### 8.2 Revisar casos dudosos

Abre `data/revisar.json` en GitHub. Tipos de aviso:

| Tipo | Qué significa | Qué hacer |
|---|---|---|
| `alias_automatico` | Se unieron dos nombres en un solo perfil (por ejemplo `yvarvgc` → `Yvar Vlieger`). | Nada, si es correcto. Si **no** son la misma persona, añade en `config/alias.json → jugadores` la línea que indica el aviso, del tipo `"yvarvgc": "yvarvgc"`. |
| `posible_alias` | Mismo equipo y puesto con dos nombres, pero el nombre es ambiguo (como `Luca`). | Si sabes quién es, añade `"luca": "vgcluca"` (nombre → id del perfil) en `config/alias.json → jugadores`. |
| `clasificacion_contradictoria` | Dos fuentes dan campeones distintos para el mismo torneo. Se publicó la lista de la fuente más fiable y se descartó la otra. | Nada, salvo que la descartada fuera la buena: en ese caso cambia el orden de `prioridad.resultado` en `config/sources.json`. |
| `especie_desconocida` | Un equipo trae una especie que no existe en la Pokédex y no se pudo corregir sola (las erratas evidentes como «Pellipper» se corrigen automáticamente). Ese equipo no se publica; el resto sí. | Añade la equivalencia en `config/alias.json → pokemon` (por ejemplo `"Nombre raro": "Nombre-Showdown"`) y se publicará en la siguiente ejecución. |
| `regulacion_nueva` | Se detectó una regulación, un juego o una pestaña nueva. | Opcional: fija su fecha de inicio o, si es un juego, su nombre en español (apartado 8.1). |
| Otros | Datos que no se pudieron interpretar. | Corrígelos en la fuente o añade un alias. |

Para editar un archivo desde la web de GitHub: ábrelo → icono del lápiz → cambia → **Commit changes**. El recolector se lanza solo al guardar un cambio en `config/`.

### 8.3 Perfiles de jugador

- El correo público se configura en `contactoEmail` de `config/site.json`. En «Acerca de» y los perfiles, «Escribir en Gmail» prepara un correo con destinatario y asunto. También se puede pulsar la dirección para usar otra aplicación o copiarla. Si cambias el correo, actualiza además el contacto en `README.md`. No necesitas configurar credenciales de Gmail.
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
| 2026-12-14 | Tercera versión: la regulación del nombre del torneo se reconoce escrita de cualquier forma y nunca antes de existir; sprites encuadrados y animados; validaciones nuevas. En la web: estadística de uso mensual corregida con comparativa entre regulaciones, fondo con degradado beige en el tema claro y fondo animado con Poké Ball y siluetas del meta. |
| 2026-12-14 | Segunda versión: pestañas «Featured Teams» de VGCPastes, juegos nuevos detectados solos, fecha de inicio que se ajusta sola, eventos con puntos para el Mundial (Nacionales, Global Challenges) y separación de torneos homónimos, alertas sin repetir, contacto único por Instagram. |
| 2026-12-14 | El contacto público pasó de Instagram al correo configurado en `contactoEmail`. «Acerca de» y los perfiles ofrecen redacción en Gmail, copia de la dirección y apertura en otra aplicación de correo. |

## 2026-12-14 · Publicar la versión 6

Mantén el despliegue de Pages en main y el Worker con la misma URL de datos. Ninguna clave adicional. Publica código e índices juntos. Tras el despliegue, vuelve a abrir la PWA con conexión para llenar la nueva caché. En Meta busca Raichu para ver cada forma por separado. Una ficha con pocos periodos muestra uso total y el motivo de la ausencia de línea. La etiqueta «provisional» identifica especies pendientes de Showdown. El cron las vuelve a comprobar.

Para reconstruir índices sin internet ni alterar la fecha de recolección ejecuta desde la raíz npm run reindex -w scraper y luego npm run check. Para volver al respaldo consulta RESTAURACION.md.

## Actualización del 15 de diciembre de 2026 · Buscar y Meta v8

No hay servicios, tokens ni pasos de pago nuevos. Mantén la raíz del repositorio, Node 22, el comando `npm run build:web` y la salida `web/dist` en Pages. El bot sigue leyendo la misma URL. No hace falta registrar comandos nuevos por este cambio.

1. En GitHub abre **Actions → Recolectar datos**. Comprueba que la ejecución más reciente validó los datos. Puedes iniciar una con **Run workflow → main**. La siguiente tarea automática se intenta cada tres horas. La consulta de detalles es incremental.
2. Cuando Pages termine de construir el commit de datos, abre la PWA con conexión. Comprueba **Buscar → Japón**, marca M-C y prueba **Solo con datos del set**. Abre **Ver sets** para consultar movimientos, objetos y habilidades traducidos. Se mantienen los nombres de jugador. El enlace de traducción de la publicación completa abre un servicio externo solo al pulsarlo.
3. En **Más puestos** elige evento y corte. En **Alquileres** toca el código para copiarlo. Los códigos los controla su autor. Si uno resulta contradictorio, el proceso lo aparta hasta que se corrija en origen.
4. En **Meta** cambia de juego y regulación. Prueba **Japón** en M-C y **Ladder** en M-D. Las tres opciones permanecen visibles aunque falten datos. Bo1 y Bo3 aparecen en una misma vista con cifras independientes. Revisa la fecha de cada tabla y [cómo interpretar las tasas](METODOLOGIA.md).
5. Si una fuente deja de actualizarse, abre los logs de **Ejecutar el recolector** y busca su nombre. En [Fuentes](FUENTES.md) se indican los archivos y cómo repetir una lectura o regenerar sin red. No borres la caché para forzar una actualización.

El contacto público se gestiona en config/site.json y en README.md. Si cambias el correo, revisa ambos antes del push.

## Comprobar las herramientas estratégicas (fase 5)

1. En **Jugadores** deja **Títulos** para el ranking oficial del archivo o selecciona **Prestigio PokeHall**. Sus puntos son propios (5/3/1 según puesto) y se recalculan con cada filtro.
2. En **Meta**, dentro del Top 5, selecciona **Parejas**, **Tríos** o **Cuartetos**. Abre una tarjeta: debe mostrar únicamente equipos que contienen todas esas formas.
3. Abre una ficha de M-C o de SV y pulsa **Repartos, velocidad y cobertura**. Cada cifra incluye su muestra y no se deben sumar como si tuvieran el mismo denominador.
4. En una ficha de SV elige atacante y defensor para consultar daño con sets publicados. Para editar libremente un set o estimar daño en Champions, pulsa **Abrir en Herramientas**.
5. Estas herramientas son cliente, sin API ni credenciales. El fragmento de Smogon se descarga la primera vez que se abre el análisis; la PWA actual guarda sus recursos para una visita sin conexión después de haberlo abierto.

## Buscar en todo el archivo y crear un equipo

**Todos** es la vista inicial. En móvil abre **Filtros**. Elige un juego o una regulación antes de buscar si quieres reducir la descarga. Puedes incluir o excluir formas distintas y buscar por autor, torneo o código. Para buscar un set elige **Aplicar la build a** y escribe los nombres exactos que figuran en la fuente, por ejemplo `Rillaboom` y `Fake Out, Grassy Glide`. Sin especie seleccionada, un solo integrante debe cumplir todas las condiciones de la build. Para filtrar por división, fechas y puestos concretos utiliza **Top 5**. Comparte la URL para conservar la consulta.

En **Herramientas**, selecciona primero el juego. Quita la especie actual con la cruz para sustituirla. Configura ambos sets y el campo. El intervalo de daño supone que el ataque impacta. En Champions se indica qué motor aproxima la regulación. **Velocidad** compara los dos sets, sin decidir orden por prioridad ni Espacio Raro. En **Coberturas** añade hasta seis formas y sus ataques; una columna cuenta cuántas pueden atacar de manera supereficaz a cada monotipo.

**Constructor** guarda un borrador por formato en el navegador. Cambiar de formato recupera su propio borrador. Vaciarlo o eliminar los datos del navegador lo borra. Selecciona al menos un movimiento por integrante; para una mega comprueba la piedra y la habilidad previa. El botón de copia aparece cuando los campos pasan las validaciones básicas. Pega el texto en Import/Export de Showdown y valida la legalidad allí. Estos equipos no se envían al archivo público.
