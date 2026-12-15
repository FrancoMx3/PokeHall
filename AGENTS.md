# Guía para agentes de IA

Lee primero **[docs/BITACORA.md](docs/BITACORA.md)**: arquitectura, decisiones y contrato de datos.
Antes de retomar trabajo, consulta [docs/ESTADO-PROYECTO.md](docs/ESTADO-PROYECTO.md) para conocer los cambios pendientes de otras sesiones.

Reglas rápidas:
- Todo en TypeScript estricto; textos de la interfaz y comentarios en español.
- Antes de hacer push: `npm run check` (lint + typecheck + tests + build) en verde.
- Nunca escribas claves en el código: ver `.env.example`.
- Si cambias el formato de los JSON publicados, sube `DATA_VERSION` en `packages/shared/src/contract.ts` y documenta en la bitácora.
- Registra en la bitácora cualquier decisión nueva (fecha, decisión, motivo).

Para reanudar, leer docs/ESTADO-PROYECTO.md y docs/ROADMAP.md. Preservar la etiqueta version-claude (docs/RESTAURACION.md). Actualizar el estado, la bitácora y las guías de usuario y formatos con cada entrega.

## Estándares permanentes de ingeniería

- Prioriza calidad, funcionalidad, seguridad, robustez y mantenibilidad por encima de la rapidez. Entrega soluciones aptas para producción. Mantén el coste cero y la continuidad del proyecto entre modelos.
- Antes de implementar, revisa arquitectura, historial, dependencias, cambios locales y remotos y requisitos de la fase. Compara alternativas y evalúa riesgos, inconsistencias, compatibilidad y posibles regresiones. Conserva el trabajo correcto salvo justificación técnica.
- Escribe código modular, legible y coherente. Evita duplicación, sobreingeniería y dependencias innecesarias. Comprueba las API reales. Trata casos límite, fallos, concurrencia, rendimiento y seguridad desde la causa raíz. No presentes datos simulados, parches provisionales ni implementaciones ficticias como funcionalidad terminada.
- Trabaja autónomamente por fases según la hoja de ruta. Consulta al propietario ante decisiones importantes de negocio, cambios significativos de alcance, riesgos considerables o acciones irreversibles. No pidas credenciales por chat.
- Antes de cerrar una funcionalidad, revisa críticamente el diff, comprueba las integraciones afectadas, ejecuta pruebas relevantes, compilación y controles de seguridad y regresión. Corrige los problemas y vuelve a validar. Nunca afirmes resultados que no hayas verificado.
- Registra decisiones arquitectónicas y motivos, avances, resultados de pruebas, limitaciones y próximos pasos para la siguiente sesión. Informa al entregar de funciones, archivos, decisiones, pruebas, riesgos pendientes y grado de cumplimiento. Usa commits descriptivos y verifica el estado remoto tras publicar.
