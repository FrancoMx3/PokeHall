/**
 * Punto de entrada del recolector.
 *
 *   npm run collect             -> fuentes reales (config/sources.json), escribe data/ y web/public/data/
 *   npm run collect:fixtures    -> sin red, con scraper/fixtures/, escribe en scraper/.out/
 *
 * Opciones: --sin-sprites (no descarga sprites nuevos).
 */
import { collectLibrary } from './library';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadFixtureRoutes, runPipeline } from './pipeline';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
const args = new Set(process.argv.slice(2));
const fixtures = args.has('--fixtures');

async function main() {
  if (args.has('--sprites-externos')) return collectLibrary(root, true, true);
  if (args.has('--biblioteca')) return collectLibrary(root, false, !args.has('--sin-sprites'));
  if (fixtures) {
    const out = join(root, 'scraper', '.out');
    await runPipeline({
      rootDir: root,
      configDir: join(root, 'config'),
      sourcesFile: '../scraper/fixtures/sources.json',
      dataDir: join(out, 'data'),
      publicDataDir: join(out, 'public', 'data'),
      spritesDir: join(out, 'public', 'sprites'),
      fixtures: await loadFixtureRoutes(join(root, 'scraper', 'fixtures', 'http')),
      downloadSprites: false,
      env: { ...process.env, ALERT_WEBHOOK_URL: undefined },
    });
    console.log(`Salida de prueba en ${out}`);
    return;
  }
  await runPipeline({
    rootDir: root,
    configDir: join(root, 'config'),
    dataDir: join(root, 'data'),
    publicDataDir: join(root, 'web', 'public', 'data'),
    spritesDir: join(root, 'web', 'public', 'sprites'),
    downloadSprites: !args.has('--sin-sprites'),
  });
  await collectLibrary(root, false, !args.has('--sin-sprites'));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
