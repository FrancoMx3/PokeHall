# Continuidad de PokeHall

## 15 de diciembre de 2026 · fase 5, contrato v8

La rama y la etiqueta version-claude conservan f0dadb73. Consultar [Restauración](RESTAURACION.md) antes de cualquier vuelta atrás. Mantener el coste cero y sincronizar antes de publicar cualquier dato generado por el cron.

- **v6** cerró formas competitivas, auditoría de Meta, tendencias y renovación de sprites.
- **v7** integra equipos complementarios en Buscar y muestras de uso en Meta. El contrato permanece en 7.
- **v8** (esta sesión): Buscar abre **Todos** por defecto; constructor de equipos local por formato y exportación a Showdown; calculadora, velocidad y coberturas. DATA_VERSION = 8, contrato publicado y PWA `pokehall-datos-v8`. Eliminado `@pkmn/sim`; sin fragmento experimental de 6,56 MB. `npm audit`: 0 vulnerabilidades.
- **Archivo actual (15/12/2026)**: 1.667 torneos, 7.910 equipos, 3.743 jugadores, 478 especies. Biblioteca: 124.564 registros (Top 5 7.910, VGCPastes 8.721, Victory Road 1.306, Liberty Note 1.144, Limitless 105.483). Japón: 1.144 listas. Ladder: 25 filas por modalidad (10 modalidades). Códigos de alquiler: 5.926 (44 omitidos por ambigüedad o longitud incorrecta).
- **Pruebas**: 295 pruebas unitarias en 29 archivos; lint, tipos, build y `npm audit` en verde. Verificación de Chrome previa a 320, 390 y 1280 px, ambos idiomas y temas, PWA offline, formularios de daño/velocidad/cobertura, constructor, Meta y buscador.
- Estándares permanentes de calidad, seguridad, continuidad y autonomía guardados en AGENTS.md sin sustituir las reglas originales.
- El respaldo version-claude (rama y etiqueta en f0dadb73) no se modifica. No cambiar DATA_VERSION si no cambian los JSON publicados.

## Estado de las funcionalidades solicitadas (15/12/2026)

### Resuelto y publicado en main
- Buscar abre **Todos** por defecto; Top 5, Más puestos, Alquileres y Japón son filtros en el panel izquierdo (selector "Tipo de equipo"), no tabs superiores.
- Auditoría de deduplicación y códigos de alquiler: formas explícitamente contradictorias vs listas sin objeto; códigos ambiguos o de longitud incorrecta (M-*: 10, SV-*: 6) omitidos.
- Unificación Tatsugiri/Meowstic según piedra y forma previa, sin cambiar la identidad de los resultados (huella de especies base).
- Constructor de equipos unificado con cobertura defensiva/ofensiva (`Laboratorio de equipos`), accesible desde Herramientas → "Laboratorio de equipos".
- Calculadora de daño con movimiento por defecto (el más publicado para cada Pokémon) y velocidad con resultado primero.
- Meta muestra Top 5, Ladder y Japón por regulación, incluso sin datos verificados.

### Pendiente / no resuelto al cierre de esta sesión
1. **CI fallando en Lint**: el workflow `CI` falló en el paso Lint en los commits `9150154e`, `122ab66d`. Se corrigieron errores de lint en `TeamLab.tsx` y `BuildFilter.tsx` (imports/variables no usados) y se publicó en `baa5c8a1`. Verificar que el CI pase en verde en el próximo run.
2. **Calculadora de daño**: el usuario reporta que "no se ve" (error crítico). Revisar `web/src/pages/Tools.tsx` sección `tool === 'damage'` y el render del resultado. Revisar imágenes de referencia en la carpeta local de PokeHall.
3. **Comparador de velocidad**: el usuario reporta datos innecesarios. Ya se filtró para mostrar solo clima, terreno, Tailwind, pero revisar `FieldEditor` y `SetEditor` para confirmar que no sobran campos.
4. **Sugerencias de build**: `BuildFilter.tsx` implementado con sugerencias ordenadas por uso para movimientos (máx 4), objeto, habilidad, tera. Naturaleza no incluida porque los datos publicados de Meta no tienen ese campo. Verificar que funciona correctamente.
5. **Filtro de orden**: el usuario pidió moverlo a la parte superior derecha. Ya estaba en `ml-auto` (derecha superior) en `Search.tsx`, verificar ubicación visual.
6. **Despliegue**: `https://pokehall.pages.dev` no resolvía (`ENOTFOUND`) en la última comprobación conocida. Configuración externa de Cloudflare Pages/Discord pendiente (no solicitar claves por chat).

## Para la siguiente sesión

1. Verificar que el CI pase en verde (run activado con commit `baa5c8a1`).
2. Revisar las imágenes de referencia del usuario en la carpeta local de PokeHall para diagnosticar la calculadora de daño y el comparador de velocidad.
3. Terminar las herramientas pendientes (velocidad simplificada, laboratorio completo).
4. Despliegue sin pago y verificación de publicación remota.
5. Mantener sincronizado con origin/main antes de publicar cualquier dato generado por el cron.