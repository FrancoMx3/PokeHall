import { z } from 'zod';
const url = z.url({ protocol: /^https$/ }).max(500);
const label = z.string().trim().min(1).max(200);
export const RegistroSchema = z.object({
  origen: z.enum(['victory', 'liberty', 'limitless', 'vgcpastes', 'top5']),
  clase: z.enum(['resultado', 'alquiler', 'ladder', 'informe', 'equipo']),
  url,
  autor: label,
  aliasAutor: z.array(label).optional(),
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
  interno: z
    .string()
    .regex(/^equipo\/[a-z0-9-]+\/[a-f0-9]{12}$/)
    .optional(),
  torneo: label.optional(),
  division: z.enum(['masters', 'junior', 'senior']).optional(),
  alquiler: z.boolean().optional(),
  detalle: z
    .tuple([z.string().regex(/^sets-[a-f0-9]{16}$/), z.number().int().nonnegative()])
    .optional(),
  datos: z
    .array(z.record(z.string(), z.string().max(500)))
    .length(6)
    .optional(),
  busqueda: z
    .array(z.record(z.string(), z.string().max(500)))
    .length(6)
    .optional(),
  fechaPublicacion: z.iso.date().optional(),
});
export type Registro = z.infer<typeof RegistroSchema>;
export const LadderSchema = z.object({
  url,
  reg: z.string().regex(/^[a-z0-9-]+$/),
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
  actualizado?: string;
  fuentes: { origen: string; fecha: string; avisos: number; equipos: number }[];
  grupos: {
    reg: string;
    total: number;
    modos: Record<'japon' | 'alquiler' | 'ampliado' | 'todos', number>;
    japon: { muestra: number; usos: Record<string, number> };
  }[];
  variantes: string[];
  ladder: (Ladder & { fecha: string })[];
}

// Un diccionario por regulación: las listas de un mismo evento comparten procedencia
// y cada combinación de forma y build se transmite una sola vez.
type Build = [string, Record<string, string>];
type Evento = Pick<
  Registro,
  'reg' | 'origen' | 'clase' | 'titulo' | 'url' | 'fechaPublicacion' | 'torneo'
>;
export interface IndiceEquipos {
  eventos: Evento[];
  builds: Build[];
  bloques: string[];
  filas: [
    number,
    string,
    number | null,
    number[],
    number,
    number,
    Pick<
      Registro,
      'paste' | 'tabla' | 'codigo' | 'interno' | 'division' | 'alquiler' | 'aliasAutor'
    > | null,
  ][];
}
export function compactar(rows: Registro[]): IndiceEquipos {
  const indice: IndiceEquipos = { eventos: [], builds: [], bloques: [], filas: [] };
  function catalogo<T>(tabla: T[]) {
    const ids = new Map<string, number>();
    return (dato: T) => {
      const key = JSON.stringify(dato);
      const prev = ids.get(key);
      if (prev !== undefined) return prev;
      ids.set(key, tabla.length);
      return tabla.push(dato) - 1;
    };
  }
  const evento = catalogo(indice.eventos),
    build = catalogo(indice.builds),
    bloque = catalogo(indice.bloques);
  for (const {
    reg,
    origen,
    clase,
    titulo,
    url,
    fechaPublicacion,
    torneo,
    autor,
    aliasAutor,
    puesto,
    pokemon,
    busqueda,
    detalle,
    codigo,
    paste,
    tabla,
    interno,
    division,
    alquiler,
  } of rows) {
    indice.filas.push([
      evento({ reg, origen, clase, titulo, url, fechaPublicacion, torneo }),
      autor,
      puesto,
      pokemon.map((name, i) => build([name, busqueda?.[i] ?? {}])),
      detalle ? bloque(detalle[0]) : -1,
      detalle?.[1] ?? 0,
      codigo || paste || tabla || interno || division || aliasAutor
        ? { codigo, paste, tabla, interno, division, alquiler, aliasAutor }
        : null,
    ]);
  }
  return indice;
}
export function expandir({ eventos, builds, bloques, filas }: IndiceEquipos): Registro[] {
  return filas.map(([e, autor, puesto, ids, b, i, extra]) => ({
    ...eventos[e]!,
    autor,
    puesto,
    codigo: null,
    ...extra,
    pokemon: ids.map((k) => builds[k]![0]),
    detalle: b < 0 ? undefined : [bloques[b]!, i],
    busqueda: b < 0 ? undefined : ids.map((k) => builds[k]![1]),
  }));
}
