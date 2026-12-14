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
