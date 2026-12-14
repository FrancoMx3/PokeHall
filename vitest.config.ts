import { defineConfig } from 'vitest/config';

// Un solo runner para todo el monorepo: cada paquete aporta su carpeta de tests.
export default defineConfig({
  test: {
    include: [
      'packages/*/test/**/*.test.ts',
      'scraper/test/**/*.test.ts',
      'web/src/**/*.test.ts',
      'bot/test/**/*.test.ts',
    ],
    environment: 'node',
  },
});
