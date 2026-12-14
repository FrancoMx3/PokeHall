/**
 * Parser CSV mínimo compatible con RFC 4180 (comillas, comillas dobles escapadas y saltos
 * de línea dentro de celdas), suficiente para las exportaciones de Google Sheets.
 */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/** Convierte filas CSV en objetos usando la fila de cabecera indicada (claves en minúsculas). */
export function csvToObjects(rows: string[][], headerRow = 0): Record<string, string>[] {
  const header = (rows[headerRow] ?? []).map((h) => h.trim().toLowerCase());
  return rows.slice(headerRow + 1).map((r) => {
    const o: Record<string, string> = {};
    header.forEach((h, i) => {
      if (h && o[h] === undefined) o[h] = (r[i] ?? '').trim();
    });
    return o;
  });
}
