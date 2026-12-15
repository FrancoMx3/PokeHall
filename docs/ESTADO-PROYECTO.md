# Continuidad de PokeHall

## 14 de diciembre de 2026 · v7

La rama y la etiqueta version-claude conservan f0dadb73. Consultar [Restauración](RESTAURACION.md) antes de cualquier vuelta atrás. En main ya se sustituyó el contacto de la web y el README por el correo autorizado. Mantener el coste cero y comprobar siempre los cambios de datos que el cron pueda haber subido en paralelo.

- v6 cerró formas competitivas, auditoría de Meta, tendencias y renovación de sprites.
- v7 integra los resultados en Buscar y todas las tasas en Meta. La anterior ruta /biblioteca lleva al buscador. El nombre permanece en rutas internas, cachés y comando de mantenimiento. Las clasificaciones ampliadas, réplicas e informes no aportan títulos.
- Referencia de la prueba local, antes de que se amplíe el archivo automáticamente. 688 equipos publicados en Japón, incluidos 202 de M-C. De estos, 199 participan en el cálculo de uso de M-C y 4 tienen sets, uno compartido con la clasificación. No sumar ambos totales. Hay 55 equipos sin regulación confirmada. Los resultados de más puestos crecen por lotes.
- Los equipos con datos de sets se pueden abrir en la propia tarjeta. En Más puestos los detalles se cargan bajo demanda. La lista de Pikalytics que solo indica puestos se omite. Los porcentajes disponibles de Bo1 y Bo3 se interpretan por separado. Consultar [metodología](METODOLOGIA.md).
- Verificado en Chrome a 1280 y 390 px en ambos temas y a 320 px para desbordamiento. Verificar de nuevo si cambia la UI. El comando de reconstrucción local es `npm run reindex -w scraper`. Antes de subir a main, ejecutar `npm run check`. Tras el push, comprobar CI y el recolector en Actions.

## Para la siguiente sesión

Leer [bitácora](BITACORA.md), [fuentes](FUENTES.md), [guía del propietario](GUIA-USUARIO.md), [formatos](AÑADIR-FORMATOS.md) y [hoja de ruta](ROADMAP.md). Revisar el estado de Git y de GitHub Actions antes de retomar. La prioridad sigue siendo la precisión del dato. No generar porcentajes a partir de posiciones, imputar nacionalidades o dar por conocidas las formas si el proveedor las agrupa. Mantener el constructor para la última fase.
