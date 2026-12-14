// Genera los fixtures de prueba. Uso: node scraper/fixtures/generar-fixtures.mjs <pokedex.json> <moves.json>
// Los fixtures ya están versionados; este script solo hace falta para regenerarlos.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = (f, t) => writeFileSync(join(here, 'http', f), t);
const q = (v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const line = (cells) => cells.map((c) => q(String(c ?? ''))).join(',');

// --- Sheet con el formato VGCPastes ---
const header = ['Team ID', 'Team Description', '', 'Full Name', '', '1', '', '', '2', '', '', '3', '', '', '4', '', '', '5', '', '', '6', '', '', '', 'Pokepaste', 'EVs', 'Extracted paste?', 'Replica Status', 'Replica Code\n(Click text for image)', 'Date Shared', 'Tournament / Event', 'Rank', 'Link to Source', 'Report / Video', 'Other Links', 'Owner', '', 'Pokemon Text for Copypasta', '', '', '', '', '', '', 'Team ID'];
function vp(id, nombre, torneo, rank, fecha, especies, items, paste = '') {
  const r = new Array(header.length).fill('');
  r[0] = id; r[1] = `${nombre}'s team`; r[3] = nombre;
  items.forEach((it, i) => (r[7 + i * 3] = it));
  r[24] = paste; r[25] = 'Yes'; r[28] = `RC${id}`; r[29] = fecha; r[30] = torneo; r[31] = rank;
  r[32] = `https://example.com/post/${id}`; r[35] = nombre.toLowerCase().replace(/ /g, '_');
  especies.forEach((e, i) => (r[37 + i] = e)); r[44] = id;
  return r;
}
const A = ['Incineroar', 'Rillaboom', 'Flutter Mane', 'Urshifu-Rapid-Strike', 'Amoonguss', 'Tornadus'];
const AI = ['Safety Goggles', 'Assault Vest', 'Booster Energy', 'Focus Sash', 'Rocky Helmet', 'Covert Cloak'];
const B = ['Charizard-Mega-Y', 'Kingambit', 'Garchomp', 'Whimsicott', 'Sneasler', 'Basculegion'];
const BI = ['Charizardite Y', 'Black Glasses', 'Life Orb', 'Focus Sash', 'White Herb', 'Choice Scarf'];
const C = ['Kangaskhan-Mega', 'Tatsugiri-Curly-Mega', 'Torkoal', 'Dondozo', 'Farigiraf', 'Sylveon'];
const CI = ['Kangaskhanite', 'Tatsugirinite', 'Charcoal', 'Leftovers', 'Sitrus Berry', 'Fairy Feather'];
const D = ['Gholdengo', 'Amoonguss', 'Garchomp', 'Incineroar', 'Rillaboom', 'Dragonite'];
const DI = ['Choice Specs', 'Sitrus Berry', 'Clear Amulet', 'Safety Goggles', 'Miracle Seed', 'Choice Band'];
const E = ['Froslass-Mega', 'Charizard', 'Kingambit', 'Garchomp', 'Whimsicott', 'Sneasler'];
const EI = ['Froslassite', 'Heavy-Duty Boots', 'Chople Berry', 'Life Orb', 'Focus Sash', 'White Herb'];

const rows = [
  ['', 'VGCPastes Repository (Fixture M-C)'],
  ['', 'Fila de enlaces'],
  header,
  vp('MC010', 'Ana Campeona', 'Fixture Regional 2026', 'Champion', '15 Nov 2026', B, BI, 'https://pokepast.es/fixture0001'),
  vp('MC009', 'Bruno Plata', 'Fixture Regional 2026', 'Runner Up', '15 Nov 2026', A, AI),
  vp('MC008', 'Carla Bronce', 'Fixture Regional 2026', '3rd', '14 Nov 2026', C, CI),
  vp('MC007', 'Diego Cuarto', 'Fixture Regional 2026', '4th', '14 Nov 2026', D, DI),
  vp('MC006', 'Elena Quinta', 'Fixture Regional 2026', '5th', '14 Nov 2026', E, EI),
  vp('MC005', 'Fede Sexto', 'Fixture Regional 2026', '6th', '14 Nov 2026', A, AI),
  vp('MC004', 'Gabi Video', 'Video', '', '13 Nov 2026', B, BI),
  vp('MC003', 'Leo Junior', 'Fixture Regional 2026', 'Champion (Seniors)', '15 Nov 2026', D, DI),
  vp('MC002', 'Ana Campeona', 'Alpensee Tour (Reg M-C) #85', 'Champion', '2 Nov 2026', A, AI),
  vp('MC001', 'Oculta Persona', 'Alpensee Tour (Reg M-C) #85', 'Runner Up', '2 Nov 2026', C, CI),
  vp('MC000', 'Sin Especies', 'Alpensee Tour (Reg M-C) #85', '3rd', '2 Nov 2026', ['Pikachu', '', '', '', '', ''], []),
];
out('sheet-vgcpastes-m-c.csv', rows.map(line).join('\n') + '\n');

// --- Sheet genérico: Smogon OU, National Dex y un duplicado/caso dudoso de VGC ---
const g = [
  ['torneo', 'fecha', 'regulacion', 'puesto', 'jugador', 'pais', 'pokepaste', 'especie1', 'especie2', 'especie3', 'especie4', 'especie5', 'especie6', 'objeto1', 'objeto2', 'objeto3', 'objeto4', 'objeto5', 'objeto6', 'url', 'jugadores'],
  // Formato ajeno al VGC (Smogon OU): se descarta por regulación desconocida.
  ['Smogon Fixture Open', '2026-10-20', 'gen9ou', '1', 'Ana Campeona', 'AR', '', 'Great Tusk', 'Kingambit', 'Gholdengo', 'Dragapult', 'Iron Valiant', 'Corviknight', 'Booster Energy', 'Leftovers', 'Choice Scarf', 'Heavy-Duty Boots', 'Booster Energy', 'Leftovers', 'https://www.smogon.com/forums/threads/fixture.1/', '256'],
  ['Smogon Fixture Open', '2026-10-20', 'gen9ou', '2', 'Hugo Singles', 'CL', '', 'Gliscor', 'Kingambit', 'Dragapult', 'Gholdengo', 'Great Tusk', 'Slowking-Galar', 'Toxic Orb', 'Black Glasses', 'Choice Specs', 'Air Balloon', 'Rocky Helmet', 'Heavy-Duty Boots', 'https://www.smogon.com/forums/threads/fixture.1/', '256'],
  // Regulación histórica (VGC 2018, Ultrasol y Ultraluna) para probar el agrupado por juego.
  ['Fixture Classic 2018', '2018-04-21', 'VGC 2018', 'Champion', 'Iris Clasica', 'MX', '', 'Charizard', 'Tapu Koko', 'Landorus-Therian', 'Kartana', 'Ferrothorn', 'Toxapex', 'Charizardite Y', 'Choice Specs', 'Assault Vest', 'Focus Sash', 'Leftovers', 'Black Sludge', '', '128'],
  // Mismo equipo que MC010 (VGCPastes): debe FUSIONARSE y registrar ambas fuentes.
  ['Fixture Regional 2026', '2026-11-14', 'M-C', 'Champion', 'ana campeona', 'AR', '', 'Charizard', 'Kingambit', 'Garchomp', 'Whimsicott', 'Sneasler', 'Basculegion', 'Charizardite Y', '', '', '', '', '', 'https://example.com/regional', '512'],
  // Mismo torneo y jugador que MC009 con OTRO equipo: caso dudoso -> revisar.json.
  ['Fixture Regional 2026', '2026-11-14', 'M-C', 'Runner Up', 'Bruno Plata', 'ES', '', 'Gholdengo', 'Rillaboom', 'Flutter Mane', 'Urshifu-Rapid-Strike', 'Amoonguss', 'Tornadus', '', '', '', '', '', '', '', '512'],
];
out('sheet-generico.csv', g.map(line).join('\n') + '\n');

// --- Subconjunto de la Pokédex y movimientos de Showdown ---
const [pokedexPath, movesPath] = process.argv.slice(2);
if (pokedexPath && movesPath) {
  const dex = JSON.parse(readFileSync(pokedexPath, 'utf8'));
  const moves = JSON.parse(readFileSync(movesPath, 'utf8'));
  const toId = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const want = new Set([...A, ...B, ...C, ...D, ...E, 'Charizard', 'Kangaskhan', 'Tatsugiri', 'Froslass', 'Urshifu', 'Great Tusk', 'Gholdengo', 'Dragapult', 'Iron Valiant', 'Corviknight', 'Gliscor', 'Slowking-Galar', 'Slowking', 'Tapu Koko', 'Ferrothorn', 'Toxapex', 'Landorus-Therian', 'Landorus', 'Kartana', 'Kingambit', 'Pikachu', 'Charizard-Mega-X', 'Tatsugiri-Droopy', 'Tatsugiri-Stretchy'].map(toId));
  const sub = Object.fromEntries(Object.entries(dex).filter(([k]) => want.has(k)));
  out('pokedex.json', JSON.stringify(sub));
  const mv = ['fakeout', 'protect', 'tailwind', 'moonblast', 'shadowball', 'heatwave', 'weatherball', 'solarbeam', 'kowtowcleave', 'suckerpunch', 'earthquake', 'rockslide', 'partingshot', 'knockoff', 'flareblitz', 'spore', 'ragepowder', 'pollenpuff', 'surgingstrikes', 'closecombat', 'aquajet', 'detect', 'grassyglide', 'woodhammer', 'uturn', 'icywind', 'makeitrain', 'nastyplot', 'trickroom', 'helpinghand', 'doubleedge', 'hammerarm', 'psychicnoise', 'thunderbolt'];
  out('moves.json', JSON.stringify(Object.fromEntries(mv.filter((m) => moves[m]).map((m) => [m, { name: moves[m].name, type: moves[m].type, category: moves[m].category }]))));
}
console.log('fixtures generados');
