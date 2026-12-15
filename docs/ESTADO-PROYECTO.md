# Continuidad de PokeHall

## 14 de diciembre de 2026 · fase 5, contrato v7

La rama y la etiqueta version-claude conservan f0dadb73. Consultar [Restauración](RESTAURACION.md) antes de cualquier vuelta atrás. Mantener el coste cero y sincronizar antes de publicar cualquier dato generado por el cron.

- **v6** cerró formas competitivas, auditoría de Meta, tendencias y renovación de sprites.
- **v7** integra equipos complementarios en Buscar y muestras de uso en Meta. El contrato permanece en 7. Biblioteca redirige al buscador; el nombre sigue solo en índices internos y el comando de mantenimiento.
- **Fase 5 implementada**: ranking Prestigio PokeHall opcional (5/3/1, todos los torneos con el mismo peso); parejas, tríos y cuartetos enlazados al buscador; fichas por forma con naturalezas, repartos, velocidades, cobertura defensiva y daño real de SV. El análisis descarga @smogon/calc 0.12.0 bajo demanda. Champions no ofrece daño: requiere un motor adaptado a su mecánica. Ver [metodología](METODOLOGIA.md) y bitácora §17.
- Estándares permanentes de calidad, seguridad, continuidad y autonomía guardados en AGENTS.md sin sustituir las reglas originales.
- Auditoría del archivo actual: perfiles 3.741 y totales por_reg coherentes. Las 7.712 combinaciones ataque/defensa del archivo de SV devolvieron un resultado válido (ataques elegibles de un golpe). Rillaboom M-C: 455 usos, 455 naturalezas reconocidas y 46 repartos y velocidades completos; no confundir denominadores.
- Verificación de Chrome sobre build real a 320, 390 y 1280: análisis de Champions, daño SV, núcleo de cuatro especies con 77 equipos y ranking de prestigio. Sin overflow ni errores de página. Hay 282 pruebas en 28 archivos; lint, tipos y build verificados. El renderizado muestra un aviso informativo de tiempos de hooks, no un fallo.
- `npm audit` informa cuatro vulnerabilidades moderadas en css-what 6.2.2 mediante cheerio-select del recolector. Se validan HTML remotos, no selectores de usuarios. Evaluar una actualización compatible de Cheerio/css-what sin forzar un downgrade; no ocultar el riesgo. La web no tiene vulnerabilidades conocidas en npm audit de producción.
- Verificado también el acceso sin conexión al análisis de Champions y SV después de abrirlo. Publicación en GitHub pendiente al escribir este estado. Tras el push: comprobar CI, recolector automático y estado de version-claude. No cambiar DATA_VERSION si no cambian los JSON.

## Para la siguiente sesión

Leer bitácora §16-17, fuentes, metodología, guía del propietario, formatos y roadmap. Revisar Git y GitHub Actions. Siguiente fase: auditoría final, mantenimiento de dependencias, optimización selectiva del fragmento de cálculo, despliegue sin pago y otras mejoras de fiabilidad. El constructor se reserva al final. Las antiguas generaciones no tienen análisis de tipos o daño específico; documentarlo si se amplía.
