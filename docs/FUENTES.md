# Fuentes de equipos y estadísticas

Actualizado el 15 de diciembre de 2026 para el contrato v8. Las fuentes complementarias aparecen dentro de **Buscar** y **Meta**. La sección Acerca de acredita a cada proveedor.

| Vista | Procedencia | Qué se puede consultar |
| --- | --- | --- |
| Buscar → Todos | Top 5, VGCPastes, Victory Road, Limitless y Liberty Note | La consulta inicial abarca todos los juegos, también listas sin premio, sin código y de ladder. Las categorías se solapan. |
| Buscar → Top 5 | Recolector principal y sus reglas de deduplicación | Premios, historial y perfiles. Es la única vista que alimenta los títulos. |
| Buscar → Más puestos | [Victory Road](https://victoryroad.pro/champions-replica/) y [Limitless](https://play.limitlesstcg.com/) | Clasificaciones disponibles con seis integrantes, puestos, sets cuando existen y enlaces a los eventos. El corte Top 16 incluye también los puestos 1 a 5. |
| Buscar → Alquileres | Réplicas, páginas enlazadas de Victory Road y artículos de Liberty Note | Código, equipo, autor, fuente y paste si consta. Un código puede dejar de funcionar. Los códigos con equipos incompatibles se retiran. |
| Buscar → Japón | [Resultados](https://liberty-note.com/category/pokemon-champions/double-battle-champions/top-result-champions/) e [informes](https://liberty-note.com/category/pokemon-champions/double-battle-champions/team-report-champions/) de Liberty Note | Temporada, regulación, autor y los seis integrantes. Solo los informes con datos reales de sets se pueden filtrar por esos datos. |
| Meta | Top 5, listas japonesas y [tablas de uso de Pikalytics](https://www.pikalytics.com/) | Porcentajes de uso por muestra. Las victorias se presentan separadamente. Ver [metodología](METODOLOGIA.md). |

## Cómo se obtiene la información

El flujo `collect.yml` ejecuta `npm run collect` a las 00:17, 03:17 y cada tres horas en UTC. GitHub puede retrasar el inicio. Primero genera los datos del Top 5 y después consulta las fuentes adicionales. Se aplica la política de robots y la pausa por servidor. No hacen falta credenciales nuevas ni servicios de traducción de pago.

- [VGCPastes](https://docs.google.com/spreadsheets/d/1axlwmzPA49rYkqXh7zHvAtSP-TKbM0ijGYBPRflLSWw/edit?gid=736919171) enlaza los repositorios desde su portada. Se consultan pestañas normales y destacadas, también las detectadas. El archivo enlazado de Espada/Escudo para la Serie 12 devolvió `#REF!` en la consulta del 15/12; no se cuentan esas celdas.
- Victory Road se recorre desde el directorio de réplicas. Se siguen los archivos de regulación y las páginas de resultados enlazadas dentro del dominio. Se evitan las tablas de menores y los equipos parciales.
- Liberty Note se recorre por las dos categorías y su paginación. El artículo aporta la regulación mediante su etiqueta. Sin etiqueta fiable la lista queda en **Sin confirmar**. No se atribuye la nacionalidad del jugador por el idioma del artículo. Se preservan nombres y alias. Las descripciones de torneos se localizan y los datos de los sets usan el [vocabulario de PokéAPI](https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv), en config/lexico-ja.json. Los textos largos se consultan en origen. El enlace opcional a Google Translate envía la URL pública del artículo al abrirlo.
- Limitless utiliza los identificadores públicos ya registrados por el recolector. Se consultan clasificaciones en lotes para ampliar su cobertura gradualmente. No se duplican los títulos en el perfil.
- El recolector de uso consulta la tabla por modalidad. Se verifica el código de regulación y se rechazan páginas sin porcentajes. Se puede consultar un archivo de M-B con posiciones sin que eso implique una tasa publicada. No se interpreta el número de posición como porcentaje.

## Operación

Los límites se configuran en `config/externas.json`. Cada ejecución consulta índices y reparte los detalles entre varias pasadas. Se priorizan las URL sin intentos y, después, las que llevan más tiempo sin consultar. El plazo mínimo configurado para repetir un detalle es 168 horas. Los errores se registran por fuente. Una respuesta fallida o una caída de más de la mitad de las filas válidas conserva la página anterior. Se validan los JSON antes de que Actions los publique.

| Comando en la raíz | Efecto |
| --- | --- |
| `npm run biblioteca -w scraper` | Actualiza las fuentes complementarias a partir del último Top 5. El nombre es interno. |
| `npm run collect -w scraper -- --sprites-externos` | Intenta completar solo los recursos gráficos externos pendientes usando la caché. |
| `npm run reindex -w scraper` | Reconstruye sin red desde data/db y data/cache. No cambia la fecha de consulta. |
| `npm run check` | Ejecuta lint, tipos, pruebas y compilación antes de subir. |

El manifiesto de las vistas es `web/public/data/biblioteca/index.json`. Comprueba grupos, recuentos, fechas del último éxito y avisos. Cada `REG-todos.json` comparte diccionarios de eventos, formas y builds entre las vistas. El detalle se solicita al abrirlo en bloques de hasta 200 equipos con hash de contenido. Los archivos de caché son `data/cache/biblioteca.json`, `data/cache/biblioteca-intentos.json`, `data/cache/clasificaciones/` y `data/cache/uso-externo.json`. No los edites para simular una fuente. Corrige el adaptador, añade una prueba y vuelve a ejecutar el proceso.
