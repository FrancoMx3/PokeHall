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

## Para la siguiente sesión

Revisar Git y GitHub Actions. Siguiente fase: despliegue sin pago, verificación de publicación remota (Cloudflare Pages) y otros mejoras de fiabilidad. Mantener sincronizado con origin/main antes de publicar cualquier dato generado por el cron.
