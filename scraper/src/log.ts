/** Logger mínimo con prefijo de fuente; en GitHub Actions usa las anotaciones ::warning::/::error::. */
const isCI = Boolean(process.env.GITHUB_ACTIONS);

export interface Logger {
  info(msg: string): void;
  warn(msg: string): void;
  error(msg: string): void;
  child(prefix: string): Logger;
}

export function createLogger(prefix = 'pokehall', silent = false): Logger {
  const p = `[${prefix}]`;
  return {
    info: (m) => !silent && console.log(`${p} ${m}`),
    warn: (m) => !silent && console.warn(isCI ? `::warning::${p} ${m}` : `${p} ⚠ ${m}`),
    error: (m) => !silent && console.error(isCI ? `::error::${p} ${m}` : `${p} ✖ ${m}`),
    child: (c) => createLogger(`${prefix}:${c}`, silent),
  };
}
