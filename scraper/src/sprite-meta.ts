import { inflateSync } from 'node:zlib';

/**
 * Metadatos de un sprite para presentarlo bien en la web:
 * - `ancho`/`alto`: tamaño del lienzo de la imagen.
 * - `caja`: rectángulo [x, y, ancho, alto] con los píxeles visibles (sin márgenes transparentes). En un
 *   GIF animado es la unión de todos los fotogramas, para que el Pokémon nunca se corte.
 * - `fotogramas`: 1 si la imagen es estática (p. ej. las megas nuevas de Champions, que Showdown aún no
 *   tiene animadas): la web le da entonces una animación de reposo propia.
 *
 * Con la caja, la web apoya los pies del Pokémon sobre su plataforma y lo centra, sea cual sea el margen
 * que traiga cada imagen. Se decodifica aquí (Node, sin dependencias) y no en el navegador.
 */
export interface SpriteMeta {
  ancho: number;
  alto: number;
  caja: [number, number, number, number];
  fotogramas: number;
}

class Caja {
  x0 = Infinity;
  y0 = Infinity;
  x1 = -Infinity;
  y1 = -Infinity;
  add(x: number, y: number) {
    if (x < this.x0) this.x0 = x;
    if (y < this.y0) this.y0 = y;
    if (x > this.x1) this.x1 = x;
    if (y > this.y1) this.y1 = y;
  }
  get vacia() {
    return this.x1 < this.x0;
  }
  toArray(): [number, number, number, number] {
    return [this.x0, this.y0, this.x1 - this.x0 + 1, this.y1 - this.y0 + 1];
  }
}

/* ------------------------------------------------------------------ GIF */

/** Descompresión LZW de GIF: devuelve los índices de color de un fotograma. */
function lzwDecode(data: Uint8Array, minCodeSize: number, pixeles: number): Uint8Array {
  const out = new Uint8Array(pixeles);
  const clear = 1 << minCodeSize;
  const fin = clear + 1;
  let size = minCodeSize + 1;
  let mask = (1 << size) - 1;
  let next = fin + 1;
  // Diccionario como lista enlazada: prefijo + último byte, con su primer byte para el caso KwKwK.
  const prefijo = new Int32Array(4096);
  const sufijo = new Uint8Array(4096);
  const primero = new Uint8Array(4096);
  const pila = new Uint8Array(4097);
  for (let i = 0; i < clear; i++) {
    prefijo[i] = -1;
    sufijo[i] = i;
    primero[i] = i;
  }
  let anterior = -1;
  let bits = 0;
  let acc = 0;
  let o = 0;
  for (let i = 0; i < data.length && o < pixeles; i++) {
    acc |= data[i]! << bits;
    bits += 8;
    while (bits >= size && o < pixeles) {
      const code = acc & mask;
      acc >>>= size;
      bits -= size;
      if (code === clear) {
        size = minCodeSize + 1;
        mask = (1 << size) - 1;
        next = fin + 1;
        anterior = -1;
        continue;
      }
      if (code === fin) return out;
      let c = code;
      let sp = 0;
      if (code >= next) {
        if (anterior < 0) return out; // flujo corrupto
        pila[sp++] = primero[anterior]!;
        c = anterior;
      }
      while (c >= clear) {
        pila[sp++] = sufijo[c]!;
        c = prefijo[c]!;
      }
      pila[sp++] = c;
      const inicial = c;
      while (sp > 0 && o < pixeles) out[o++] = pila[--sp]!;
      if (anterior >= 0 && next < 4096) {
        prefijo[next] = anterior;
        sufijo[next] = inicial;
        primero[next] = primero[anterior]!;
        next++;
        if (next > mask && size < 12) {
          size++;
          mask = (1 << size) - 1;
        }
      }
      anterior = code;
    }
  }
  return out;
}

/** Fila real de la fila `i` de un fotograma entrelazado (pasadas de 8, 8, 4 y 2 filas). */
function filasEntrelazadas(alto: number): number[] {
  const filas: number[] = [];
  for (const [inicio, paso] of [
    [0, 8],
    [4, 8],
    [2, 4],
    [1, 2],
  ] as const)
    for (let y = inicio; y < alto; y += paso) filas.push(y);
  return filas;
}

export function analyzeGif(buf: Uint8Array): SpriteMeta | null {
  const sig = String.fromCharCode(...buf.subarray(0, 6));
  if (sig !== 'GIF89a' && sig !== 'GIF87a') return null;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const ancho = dv.getUint16(6, true);
  const alto = dv.getUint16(8, true);
  const packed = buf[10]!;
  let p = 13;
  if (packed & 0x80) p += 3 * (1 << ((packed & 7) + 1));
  const caja = new Caja();
  let transparente = -1;
  let fotogramas = 0;
  const saltarSubbloques = () => {
    while (p < buf.length && buf[p] !== 0) p += buf[p]! + 1;
    p++;
  };
  while (p < buf.length) {
    const b = buf[p++];
    if (b === 0x3b) break; // fin
    if (b === 0x21) {
      const etiqueta = buf[p++];
      if (etiqueta === 0xf9 && buf[p] === 4) {
        const flags = buf[p + 1]!;
        transparente = flags & 1 ? buf[p + 4]! : -1;
      }
      saltarSubbloques();
      continue;
    }
    if (b !== 0x2c) return null; // bloque desconocido: archivo raro, mejor no adivinar
    const left = dv.getUint16(p, true);
    const top = dv.getUint16(p + 2, true);
    const w = dv.getUint16(p + 4, true);
    const h = dv.getUint16(p + 6, true);
    const fpacked = buf[p + 8]!;
    p += 9;
    if (fpacked & 0x80) p += 3 * (1 << ((fpacked & 7) + 1));
    const minCode = buf[p++]!;
    const trozos: Uint8Array[] = [];
    let total = 0;
    while (p < buf.length && buf[p] !== 0) {
      const n = buf[p]!;
      trozos.push(buf.subarray(p + 1, p + 1 + n));
      total += n;
      p += n + 1;
    }
    p++;
    const datos = new Uint8Array(total);
    let o = 0;
    for (const t of trozos) {
      datos.set(t, o);
      o += t.length;
    }
    const indices = lzwDecode(datos, minCode, w * h);
    const filas = fpacked & 0x40 ? filasEntrelazadas(h) : null;
    for (let i = 0; i < h; i++) {
      const y = top + (filas ? filas[i]! : i);
      for (let x = 0; x < w; x++) if (indices[i * w + x] !== transparente) caja.add(left + x, y);
    }
    fotogramas++;
    transparente = -1;
  }
  if (!fotogramas || caja.vacia) return null;
  return { ancho, alto, caja: recortar(caja.toArray(), ancho, alto), fotogramas };
}

/* ------------------------------------------------------------------ PNG */

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

export function analyzePng(buf: Uint8Array): SpriteMeta | null {
  const firma = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!firma.every((v, i) => buf[i] === v)) return null;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let p = 8;
  let ancho = 0;
  let alto = 0;
  let profundidad = 8;
  let tipo = 0;
  let entrelazado = 0;
  let trns: Uint8Array | null = null;
  const idat: Uint8Array[] = [];
  while (p + 8 <= buf.length) {
    const len = dv.getUint32(p);
    const nombre = String.fromCharCode(...buf.subarray(p + 4, p + 8));
    const datos = buf.subarray(p + 8, p + 8 + len);
    if (nombre === 'IHDR') {
      ancho = dv.getUint32(p + 8);
      alto = dv.getUint32(p + 12);
      profundidad = datos[8]!;
      tipo = datos[9]!;
      entrelazado = datos[12]!;
    } else if (nombre === 'tRNS') trns = datos;
    else if (nombre === 'IDAT') idat.push(datos);
    else if (nombre === 'IEND') break;
    p += 12 + len;
  }
  // Adam7 o profundidad de 16 bits: los sprites de Showdown no los usan; no se adivina.
  if (!ancho || entrelazado || profundidad > 8) return null;
  const canales = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[tipo as 0 | 2 | 3 | 4 | 6];
  if (!canales) return null;
  const bpp = Math.max(1, (canales * profundidad) >> 3);
  const stride = Math.ceil((ancho * canales * profundidad) / 8);
  const raw = inflateSync(Buffer.concat(idat));
  const filas = new Uint8Array(stride * alto);
  for (let y = 0; y < alto; y++) {
    const filtro = raw[y * (stride + 1)]!;
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    for (let i = 0; i < stride; i++) {
      const x = raw[src + i]!;
      const a = i >= bpp ? filas[dst + i - bpp]! : 0;
      const b = y > 0 ? filas[dst - stride + i]! : 0;
      const c = i >= bpp && y > 0 ? filas[dst - stride + i - bpp]! : 0;
      filas[dst + i] =
        (filtro === 0 ? x : filtro === 1 ? x + a : filtro === 2 ? x + b : filtro === 3 ? x + ((a + b) >> 1) : x + paeth(a, b, c)) & 0xff;
    }
  }
  const muestra = (y: number, x: number, canal: number): number => {
    if (profundidad === 8) return filas[y * stride + x * canales + canal]!;
    const bit = x * profundidad;
    const byte = filas[y * stride + (bit >> 3)]!;
    return (byte >> (8 - profundidad - (bit & 7))) & ((1 << profundidad) - 1);
  };
  const visible = (x: number, y: number): boolean => {
    if (tipo === 6) return muestra(y, x, 3) > 0;
    if (tipo === 4) return muestra(y, x, 1) > 0;
    if (tipo === 3) return !trns || (trns[muestra(y, x, 0)] ?? 255) > 0;
    if (tipo === 0) return !trns || muestra(y, x, 0) !== ((trns[0]! << 8) | trns[1]!);
    if (!trns) return true; // tipo 2 sin color transparente
    const key = [0, 2, 4].map((o) => (trns![o]! << 8) | trns![o + 1]!);
    return !(muestra(y, x, 0) === key[0] && muestra(y, x, 1) === key[1] && muestra(y, x, 2) === key[2]);
  };
  const caja = new Caja();
  for (let y = 0; y < alto; y++) for (let x = 0; x < ancho; x++) if (visible(x, y)) caja.add(x, y);
  if (caja.vacia) return null;
  return { ancho, alto, caja: caja.toArray(), fotogramas: 1 };
}

/** Un fotograma que se sale del lienzo (GIF mal formados) no puede ampliar la caja. */
function recortar([x, y, w, h]: [number, number, number, number], ancho: number, alto: number): [number, number, number, number] {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  return [x0, y0, Math.min(ancho, x + w) - x0, Math.min(alto, y + h) - y0];
}

export function analyzeSprite(buf: Uint8Array, ruta: string): SpriteMeta | null {
  try {
    return ruta.endsWith('.gif') ? analyzeGif(buf) : ruta.endsWith('.png') ? analyzePng(buf) : null;
  } catch {
    return null;
  }
}
