import { z } from 'zod';
const url = z.url({ protocol: /^https$/ }).max(500);
const label = z.string().trim().min(1).max(200);
export const RegistroSchema = z.object({
  origen: z.enum(['victory', 'liberty', 'limitless']),
  clase: z.enum(['resultado', 'alquiler', 'ladder', 'informe']),
  url,
  autor: label,
  titulo: label,
  reg: z
    .string()
    .regex(/^[a-z0-9-]+$/)
    .nullable(),
  puesto: z.number().int().positive().nullable(),
  codigo: z
    .string()
    .regex(/^[A-Z0-9]{6,12}$/)
    .nullable(),
  pokemon: z
    .array(label)
    .length(6)
    .refine((a) => new Set(a).size === 6),
  paste: url.optional(),
  tabla: url.optional(),
  detalle: z
    .tuple([z.string().regex(/^sets-[a-f0-9]{16}$/), z.number().int().nonnegative()])
    .optional(),
  datos: z
    .array(z.record(z.string(), z.string().max(500)))
    .length(6)
    .optional(),
  fechaPublicacion: z.iso.date().optional(),
});
export type Registro = z.infer<typeof RegistroSchema>;
export const LadderSchema = z.object({
  url,
  reg: z.string().regex(/^m-[a-z]$/),
  modo: z.enum(['bo1', 'bo3']),
  filas: z
    .array(
      z.object({
        nombre: label,
        uso: z.number().min(0).max(100),
        victorias: z.number().min(0).max(100).nullable(),
      }),
    )
    .min(1),
});
export type Ladder = z.infer<typeof LadderSchema>;
export interface Biblioteca {
  fuentes: { origen: string; fecha: string; avisos: number; equipos: number }[];
  grupos: {
    reg: string;
    total: number;
    modos: Record<'japon' | 'alquiler' | 'ampliado', number>;
    japon: { muestra: number; usos: Record<string, number> };
  }[];
  variantes: string[];
  ladder: (Ladder & { fecha: string })[];
}

// La lista de archivos se deriva del recuento compartido entre servidor, interfaz y pruebas.
export const FILAS_POR_ARCHIVO = 500;
export function partes(reg: string, modo: string, total: number) {
  return Array.from(
    { length: Math.ceil(total / FILAS_POR_ARCHIVO) },
    (_, i) => reg + '-' + modo + (i ? '-' + i : ''),
  );
}
