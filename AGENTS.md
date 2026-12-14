# Guía para agentes de IA

Lee primero **[docs/BITACORA.md](docs/BITACORA.md)**: arquitectura, decisiones y contrato de datos.

Reglas rápidas:
- Todo en TypeScript estricto; textos de la interfaz y comentarios en español.
- Antes de hacer push: `npm run check` (lint + typecheck + tests + build) en verde.
- Nunca escribas claves en el código: ver `.env.example`.
- Si cambias el formato de los JSON publicados, sube `DATA_VERSION` en `packages/shared/src/contract.ts` y documenta en la bitácora.
- Registra en la bitácora cualquier decisión nueva (fecha, decisión, motivo).
