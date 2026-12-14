import { describe, expect, it } from 'vitest';
import {
  compileAlias,
  editDistance,
  mergeCandidates,
  namesCompatible,
  parseOfficialEvent,
  samePlace,
  seasonOf,
  type CandidatoEquipo,
  type PrioridadCampos,
} from '../src';
import { candidato, mon } from './helpers';

const prioridad: PrioridadCampos = {
  default: ['limitless', 'pokedata', 'pokepaste', 'vgcpastes'],
  sets: ['pokepaste', 'pokedata', 'limitless', 'vgcpastes'],
  fecha: ['pokedata', 'limitless', 'vgcpastes'],
  torneo_nombre: ['vgcpastes', 'pokedata', 'limitless'],
  regulacion: ['vgcpastes', 'limitless', 'pokedata'],
  evento: ['pokedata', 'limitless', 'vgcpastes'],
};
const alias = compileAlias({});

/** Equipo real de Luca Ceribelli en Stuttgart (captura del usuario). */
const LUCA = ['Incineroar', 'Ursaluna', 'Kingambit', 'Whimsicott', 'Typhlosion-Hisui', 'Farigiraf'];
const OTRO = [
  'Miraidon',
  'Whimsicott',
  'Urshifu-Rapid-Strike',
  'Ogerpon-Hearthflame',
  'Farigiraf',
  'Iron Hands',
];

const res = (
  fuente: string,
  nombre: string,
  fecha: string,
  jugador: string,
  especies: string[],
  extra: Partial<CandidatoEquipo['torneo']> = {},
  puesto = 1,
): CandidatoEquipo =>
  candidato({
    fuente,
    jugador,
    puesto,
    torneo: {
      nombre,
      fecha,
      formato: 'vgc',
      regulacion: extra.regulacion ?? 'sv-h',
      url: null,
      jugadores: null,
      ...extra,
    },
    pokemon: especies.map((s) => mon(s)),
  });

const merge = (candidatos: CandidatoEquipo[]) => mergeCandidates({ candidatos, alias, prioridad });

describe('eventos oficiales', () => {
  it('reconoce tipo, lugar y temporada sin depender del texto exacto', () => {
    expect(parseOfficialEvent('Stuttgart Regional 2026', '2025-11-29')).toMatchObject({
      tipo: 'regional',
      lugarId: 'stuttgart',
      temporada: 2026,
    });
    expect(parseOfficialEvent('Stuttgart Regional', '2025-11-30')).toMatchObject({
      tipo: 'regional',
      lugarId: 'stuttgart',
      temporada: 2026,
    });
    expect(parseOfficialEvent('Toronto Regionals', '2024-12-15')).toMatchObject({
      tipo: 'regional',
      lugarId: 'toronto',
      temporada: 2025,
    });
    expect(
      parseOfficialEvent('2027 Gdańsk Pokémon VGC Regional Championships', '2026-10-31'),
    ).toMatchObject({ lugar: 'Gdańsk', temporada: 2027 });
    expect(parseOfficialEvent('Turin SPE 2026', '2026-06-07')).toMatchObject({
      tipo: 'special',
      lugarId: 'turin',
    });
    expect(parseOfficialEvent('Seville Special 2026', '2026-03-28')).toMatchObject({
      tipo: 'special',
      lugarId: 'seville',
    });
    expect(
      parseOfficialEvent('2026 Turin Pokémon VGC Special Championships', '2026-06-06'),
    ).toMatchObject({ tipo: 'special', lugar: 'Turin' });
    expect(parseOfficialEvent('Rio de Janeiro Regionals 2025', '2025-03-01')).toMatchObject({
      lugar: 'Rio de Janeiro',
    });
    expect(parseOfficialEvent('LAIC 2027', '2026-11-20')).toMatchObject({
      tipo: 'international',
      lugar: 'Latin America',
      temporada: 2027,
    });
    expect(parseOfficialEvent('Worlds 2023 Yokohama', '2023-08-13')).toMatchObject({
      tipo: 'worlds',
      temporada: 2023,
    });
  });

  it('no confunde eventos comunitarios con oficiales', () => {
    for (const nombre of [
      'Stuttgart Regional Prep',
      'Road to Worlds #3',
      'Alpensee Worlds Celebration',
      'Worlds LCQ 2026',
      'Lisbon International Cup',
      'CHAMPIONS REG. M-B |CROWN FIGHT Bo3 TOUR #74',
      'Regional Tour Weekly 12',
    ]) {
      expect(parseOfficialEvent(nombre, '2026-08-20'), nombre).toBeNull();
    }
    // Un año en el nombre que no cuadra con la fecha no se da por bueno.
    expect(parseOfficialEvent('Stuttgart Regional 2019', '2025-11-29')).toBeNull();
  });

  it('calcula la temporada de Play! (septiembre abre la siguiente)', () => {
    expect(seasonOf('2025-08-31')).toBe(2025);
    expect(seasonOf('2025-09-01')).toBe(2026);
  });

  it('tolera erratas de una letra en el lugar', () => {
    expect(editDistance('monterry', 'monterrey')).toBe(1);
  });
});

describe('sin resultados repetidos (caso real: Luca Ceribelli en Stuttgart)', () => {
  it('une "Stuttgart Regional 2026" (pokedata) y "Stuttgart Regional" (VGCPastes) en un único torneo', () => {
    const { equipos, torneos, fusiones } = merge([
      res('pokedata', 'Stuttgart Regional 2026', '2025-11-29', 'Luca Ceribelli', LUCA, {
        regulacion: 'sv-f',
        id_externo: 'nuevo:1000056',
      }),
      res(
        'pokedata',
        'Stuttgart Regional 2026',
        '2025-11-29',
        'Michael Kelsch',
        OTRO,
        { regulacion: 'sv-f', id_externo: 'nuevo:1000056' },
        2,
      ),
      res('vgcpastes', 'Stuttgart Regional', '2025-11-30', 'Luca Ceribelli', LUCA),
      res('vgcpastes', 'Stuttgart Regional', '2025-11-30', 'Michael Kelsch', OTRO, {}, 2),
    ]);
    expect(torneos.map((t) => [t.id, t.nombre])).toEqual([
      ['stuttgart-regional-2026', 'Stuttgart Regional 2026'],
    ]);
    expect(equipos).toHaveLength(2);
    const luca = equipos.find((e) => e.jugador_nombre === 'Luca Ceribelli')!;
    expect(luca.fuentes.map((f) => f.fuente)).toEqual(['pokedata', 'vgcpastes']);
    expect(luca.fecha).toBe('2025-11-29'); // fecha: manda pokedata (primer día oficial)
    expect(luca.regulacion).toBe('sv-h'); // regulación explícita de VGCPastes frente a la deducida por pokedata
    expect(fusiones).toEqual([]); // lo resolvió la identidad del evento oficial, sin heurísticas
  });

  it('une variantes con errata, plural o siglas del mismo evento', () => {
    const casos: [string, string, string, string][] = [
      ['Monterrey Regional 2025', '2025-04-19', 'Monterry Regional 2025', '2025-04-20'],
      ['Toronto Regional 2025', '2024-12-13', 'Toronto Regionals', '2024-12-15'],
      ['Turin Special 2026', '2026-06-06', 'Turin SPE 2026', '2026-06-07'],
      ['Milwaukee Regional 2026', '2025-10-10', 'Milwaukee Regional', '2025-10-13'],
    ];
    for (const [a, fa, b, fb] of casos) {
      const { equipos, torneos } = merge([
        res('pokedata', a, fa, 'Ana', LUCA, { id_externo: 'x' }),
        res('vgcpastes', b, fb, 'Ana', LUCA),
      ]);
      expect(torneos, `${a} / ${b}`).toHaveLength(1);
      expect(equipos).toHaveLength(1);
    }
  });

  it('une un torneo comunitario con nombre abreviado si comparten resultados ("Crown Fight Tour")', () => {
    const { torneos, equipos, fusiones } = merge([
      res('limitless', 'CHAMPIONS REG. M-B |CROWN FIGHT Bo3 TOUR #74', '2026-06-26', 'XENA', LUCA, {
        id_externo: 'lim74',
      }),
      res('vgcpastes', 'Crown Fight Tour', '2026-06-27', 'XENA', LUCA),
    ]);
    expect(torneos).toHaveLength(1);
    expect(torneos[0]!.nombre).toContain('#74'); // el ancla es la fuente con id propio
    expect(equipos).toHaveLength(1);
    expect(fusiones).toHaveLength(1);
  });

  it('red de seguridad: mismo jugador y equipo el mismo día en torneos sin relación aparente → un solo resultado', () => {
    const { equipos, revisar } = merge([
      res('vgcpastes', 'Liga del Sábado', '2026-05-02', 'Ana', LUCA),
      res('pokepaste', 'Torneo Amistoso', '2026-05-02', 'Ana', LUCA),
    ]);
    expect(equipos).toHaveLength(1);
    expect(revisar.map((r) => r.tipo)).toEqual(['resultado_duplicado']);
  });
});

describe('sin falsos positivos', () => {
  it('mantiene dos torneos de Limitless distintos el mismo día ganados con el mismo equipo', () => {
    const { equipos, torneos } = merge([
      res('limitless', 'Friday Fight Night 82!', '2026-11-20', 'MatRodny', LUCA, {
        id_externo: 'a1',
      }),
      res('limitless', "Talon's FIGHT CLUB #111", '2026-11-20', 'MatRodny', LUCA, {
        id_externo: 'b2',
      }),
    ]);
    expect(torneos).toHaveLength(2);
    expect(equipos).toHaveLength(2);
  });

  it('no une ediciones distintas de una serie aunque el jugador repita equipo', () => {
    const { torneos } = merge([
      res('vgcpastes', "Talon's Fight Club #98", '2026-08-21', 'Unskilled', LUCA),
      res(
        'limitless',
        "Talon's FIGHT CLUB #99 POKEMON CHAMPIONS",
        '2026-08-23',
        'Unskilled',
        LUCA,
        { id_externo: 'c3' },
      ),
    ]);
    expect(torneos).toHaveLength(2);
  });

  it('no absorbe un torneo de preparación en el evento oficial', () => {
    const { torneos } = merge([
      res('limitless', 'Stuttgart Regional Prep', '2025-11-28', 'Luca Ceribelli', LUCA, {
        id_externo: 'prep',
      }),
      res('pokedata', 'Stuttgart Regional 2026', '2025-11-29', 'Luca Ceribelli', LUCA, {
        id_externo: 'nuevo:1000056',
      }),
    ]);
    expect(torneos.map((t) => t.id).sort()).toEqual([
      'stuttgart-regional-2026',
      'stuttgart-regional-prep',
    ]);
  });

  it('no une dos Regionales distintas del mismo fin de semana', () => {
    const { torneos } = merge([
      res('pokedata', 'Gdańsk Regional 2026', '2025-11-01', 'Ana', LUCA, { id_externo: 'g' }),
      res('pokedata', 'Brisbane Regional 2026', '2025-11-01', 'Ana', LUCA, { id_externo: 'b' }),
    ]);
    expect(torneos).toHaveLength(2);
  });

  it('distingue nombres compatibles de incompatibles', () => {
    expect(
      namesCompatible('Crown Fight Tour', 'CHAMPIONS REG. M-B |CROWN FIGHT Bo3 TOUR #74'),
    ).toBe(true);
    expect(namesCompatible("Talon's Fight Club #98", "Talon's FIGHT CLUB #99")).toBe(false);
    expect(namesCompatible('Alpensee Tour #85', 'Friday Fight Night 85!')).toBe(false);
  });
});

describe('grafía del lugar', () => {
  it('prefiere la versión con tildes cuando las fuentes solo difieren en eso', () => {
    const { torneos } = merge([
      res('pokedata', '2027 Gdansk Pokémon VGC Regional Championships', '2026-10-31', 'Ana', LUCA, {
        id_externo: 'g',
      }),
      res('vgcpastes', 'Gdańsk Regional 2027', '2026-11-01', 'Ana', LUCA),
    ]);
    expect(torneos.map((t) => t.nombre)).toEqual(['Gdańsk Regional 2027']);
  });
});

describe('identidad del resultado', () => {
  it('fusiona el mismo resultado con otra grafía del jugador ("Kevin H." / "Kevin Han") y conserva el nombre del perfil', () => {
    const { equipos, revisar } = merge([
      res('pokedata', 'Pokémon World Championships 2024', '2024-08-16', 'Kevin H.', LUCA, {
        id_externo: 'w24',
      }),
      res('vgcpastes', 'Worlds 2024 Honolulu', '2024-08-18', 'Kevin Han', LUCA),
    ]);
    expect(equipos).toHaveLength(1);
    expect(equipos[0]!.fuentes.map((f) => f.fuente)).toEqual(['pokedata', 'vgcpastes']);
    expect(equipos[0]!.jugador_id).toBe(
      equipos[0]!.jugador_nombre.toLowerCase().replace(/[^a-z0-9]/g, ''),
    );
    expect(revisar.map((r) => r.tipo)).toEqual(['posible_alias']);
  });

  it('une un resultado etiquetado en dos divisiones por fuentes distintas (la división la fija la fuente oficial)', () => {
    const senior = {
      ...res('pokedata', 'Pokémon World Championships 2025', '2025-08-15', 'Hideo U.', LUCA, {
        id_externo: 'w25',
      }),
      division: 'senior' as const,
    };
    const { equipos } = merge([
      senior,
      res('vgcpastes', 'Worlds 2025 Anaheim', '2025-08-17', 'Hideo U.', LUCA),
    ]);
    expect(equipos.map((e) => e.division)).toEqual(['senior']);
  });

  it('no fusiona campeones de divisiones distintas aunque lleven el mismo equipo', () => {
    const junior = {
      ...res('pokedata', 'Pokémon World Championships 2023', '2023-08-11', 'Junior Campeón', LUCA, {
        id_externo: 'w23',
      }),
      division: 'junior' as const,
    };
    const { equipos } = merge([
      junior,
      res('pokedata', 'Pokémon World Championships 2023', '2023-08-11', 'Shohei Kimura', LUCA, {
        id_externo: 'w23',
      }),
    ]);
    expect(equipos).toHaveLength(2);
  });

  it('trata formas cosméticas u omitidas como el mismo equipo', () => {
    const a = res(
      'pokedata',
      'Turin Special 2026',
      '2026-06-06',
      'Arash Ommati',
      ['Delphox-Mega', 'Floette', 'Incineroar', 'Vivillon', 'Maushold-Four', 'Sinistcha'],
      { id_externo: 't' },
    );
    const b = res('vgcpastes', 'Turin SPE 2026', '2026-06-07', 'Arash Ommati', [
      'Delphox',
      'Floette',
      'Incineroar',
      'Vivillon-Fancy',
      'Maushold',
      'Sinistcha-Masterpiece',
    ]);
    const { equipos, revisar } = merge([a, b]);
    expect(equipos).toHaveLength(1);
    expect(revisar).toEqual([]);
  });

  it('no fusiona equipos espejo de dos jugadores distintos en un puesto compartido (Top 8)', () => {
    const x = res(
      'pokedata',
      'Stuttgart Regional 2026',
      '2025-11-29',
      'Ana Pérez',
      LUCA,
      { id_externo: 's' },
      5,
    );
    const y = res(
      'pokedata',
      'Stuttgart Regional 2026',
      '2025-11-29',
      'Bruno Díaz',
      LUCA,
      { id_externo: 's' },
      5,
    );
    expect(merge([x, y]).equipos).toHaveLength(2);
  });
});

describe('series que repiten numeración', () => {
  it('separa "VR September Challenge #2" de 2024, 2025 y 2026 en tres torneos', () => {
    const { torneos } = merge([
      res('vgcpastes', 'VR September Challenge #2', '2024-09-15', 'Francesco Pio Pero', LUCA),
      res('vgcpastes', 'VR September Challenge #2', '2025-09-28', 'Jorge Tabuyo', LUCA),
      res('vgcpastes', 'VR September Challenge #2', '2026-09-21', 'DidiVGC', LUCA),
      res('pokepaste', 'VR September Challenge #2', '2026-09-20', 'Louis Markl', LUCA, {}, 2),
    ]);
    expect(torneos.map((t) => t.id).sort()).toEqual([
      'vr-september-challenge-2-2024',
      'vr-september-challenge-2-2025',
      'vr-september-challenge-2-2026',
    ]);
  });
});

describe('clasificaciones imposibles (dos campeones en un mismo torneo)', () => {
  const A = LUCA;
  const B = OTRO;
  const C = ['Amoonguss', 'Iron Hands', 'Flutter Mane', 'Chien-Pao', 'Landorus-Therian', 'Urshifu-Rapid-Strike'];
  const D = ['Dondozo', 'Tatsugiri', 'Chi-Yu', 'Chien-Pao', 'Dragonite', 'Flutter Mane'];
  const conResultado: PrioridadCampos = { ...prioridad, resultado: ['bulbapedia', 'pokedata', 'vgcpastes', 'pokepaste', 'limitless'] };

  it('un torneo online con nombre de Regional no se une al Regional presencial (Pittsburgh 2024)', () => {
    const { torneos, equipos } = merge([
      res('pokedata', 'Pittsburgh Pokémon VGC Regional Championships 2024', '2023-09-08', 'Riley Factura', C, { online: false, id_externo: 'antiguo:0000084' }),
      res('pokedata', 'Pittsburgh Pokémon VGC Regional Championships 2024', '2023-09-08', 'Wolfe Glick', A, { online: false, id_externo: 'antiguo:0000084' }, 2),
      res('limitless', 'VGC 2024: Pittsburgh Regionals!', '2023-09-08', 'CharlieK', B, { online: true, id_externo: '64ebb8bc' }),
      res('limitless', 'VGC 2024: Pittsburgh Regionals!', '2023-09-08', 'Wolfeyvgc99', D, { online: true, id_externo: '64ebb8bc' }, 2),
    ]);
    expect(torneos).toHaveLength(2);
    const oficial = equipos.filter((e) => e.torneo_id === 'pittsburgh-regional-2024').map((e) => e.jugador_nombre);
    expect(oficial.sort()).toEqual(['Riley Factura', 'Wolfe Glick']);
  });

  it('separa torneos locales distintos con un nombre genérico y la misma fecha', () => {
    const { torneos, equipos } = merge([
      res('vgcpastes', 'Local Tour', '2026-09-14', 'parrobot7', A),
      res('vgcpastes', 'Local Tour', '2026-09-14', 'gilberto_vgc', B),
      res('vgcpastes', 'Local Tour', '2026-09-14', 'Ezequiel Cordero', C),
    ]);
    expect(torneos).toHaveLength(3);
    // Cada torneo tiene un único campeón.
    expect(new Set(equipos.map((e) => e.torneo_id)).size).toBe(3);
  });

  it('mantiene juntos el campeón y el subcampeón de un mismo torneo local', () => {
    const { torneos } = merge([
      res('vgcpastes', 'Local Cup', '2026-12-06', 'Hmaz77_', A),
      res('vgcpastes', 'Local Cup', '2026-12-06', 'Scraftita', B, {}, 2),
    ]);
    expect(torneos).toHaveLength(1);
  });

  it('separa dos torneos de Limitless con el mismo nombre y fecha pero distinto id', () => {
    const { torneos } = merge([
      res('limitless', 'Flortour 26 Reg H Bo3 Practice', '2025-03-01', 'AmericoJr', A, { id_externo: 'x1' }),
      res('limitless', 'Flortour 26 Reg H Bo3 Practice', '2025-03-01', 'Bring_me_eggs_l', B, { id_externo: 'x2' }),
    ]);
    expect(torneos).toHaveLength(2);
  });

  it('si dos listas del Mundial dan campeones distintos, manda la fuente más fiable y se descarta la otra lista', () => {
    const { equipos, revisar } = mergeCandidates({
      alias,
      prioridad: conResultado,
      candidatos: [
        res('bulbapedia', 'World Championships 2023', '2023-08-11', 'Shohei Kimura', A, { id_externo: 'worlds-2023' }),
        res('vgcpastes', 'Pokémon World Championships 2023', '2023-08-11', 'Michael Kelsch', B, {}, 2),
        // Otra lista de pokedata con el mismo nombre: es la clasificación de la fase suiza.
        res('pokedata', '2023 Pokémon VGC World Championships', '2023-08-11', 'Emilio Forbes', C, { id_externo: 'antiguo:0000089' }),
        res('pokedata', '2023 Pokémon VGC World Championships', '2023-08-11', 'Taro Okada', D, { id_externo: 'antiguo:0000089' }, 2),
      ],
    });
    expect(equipos.map((e) => `${e.puesto}:${e.jugador_nombre}`).sort()).toEqual(['1:Shohei Kimura', '2:Michael Kelsch']);
    expect(revisar.some((r) => r.tipo === 'clasificacion_contradictoria')).toBe(true);
  });
});

describe('eventos que dan puntos para el Mundial', () => {
  const A = LUCA;
  const B = OTRO;
  const C = ['Amoonguss', 'Iron Hands', 'Flutter Mane', 'Chien-Pao', 'Landorus-Therian', 'Urshifu-Rapid-Strike'];

  it('separa dos eventos oficiales de la misma ciudad y fin de semana que una fuente publica por separado', () => {
    const { torneos } = merge([
      res('pokedata', 'Sydney Pokémon VGC Special Event 2026', '2026-05-02', 'Ana', A, { id_externo: 'nuevo:1' }),
      res('pokedata', 'Sydney Pokémon VGC Special Event 2026', '2026-05-03', 'Bea', B, { id_externo: 'nuevo:2' }),
    ]);
    expect(torneos).toHaveLength(2);
  });

  it('une la misma Regional aunque cada fuente la nombre distinto', () => {
    const { torneos } = merge([
      res('pokedata', 'Stuttgart Pokémon VGC Regional Championships 2026', '2026-03-14', 'Ana', A, { id_externo: 'nuevo:7' }),
      res('vgcpastes', 'Stuttgart Regional', '2026-03-15', 'Ana', A),
    ]);
    expect(torneos).toHaveLength(1);
  });

  it('separa torneos homónimos del mismo día con campeones y equipos distintos, aunque vengan de fuentes distintas', () => {
    const { torneos } = merge([
      res('vgcpastes', 'Premier Challenge', '2026-02-07', 'Ana', A),
      res('limitless', 'Premier Challenge', '2026-02-07', 'Bea', B, { online: true }),
      res('sheets', 'Premier Challenge', '2026-02-07', 'Carla', C),
    ]);
    expect(torneos).toHaveLength(3);
  });

  it('no separa a una misma persona escrita de dos formas con el mismo equipo', () => {
    const { torneos, equipos } = merge([
      res('vgcpastes', 'Premier Challenge', '2026-02-07', 'javivarela56', A),
      res('sheets', 'Premier Challenge', '2026-02-07', 'Javier Varela', A),
    ]);
    expect(torneos).toHaveLength(1);
    expect(equipos).toHaveLength(1);
  });

  it('un torneo online y uno presencial con el mismo nombre son dos torneos', () => {
    const { torneos } = merge([
      res('limitless', 'Crown Fight Tour', '2026-02-07', 'Ana', A, { online: true, id_externo: 'abc' }, 3),
      res('vgcpastes', 'Crown Fight Tour', '2026-02-07', 'Bea', B, { online: false }, 3),
    ]);
    expect(torneos).toHaveLength(2);
  });

  it('si una fuente publica dos listas del mismo Mundial, se queda la que coincide con las demás', () => {
    const { equipos } = merge([
      res('vgcpastes', 'Worlds 2023', '2023-08-11', 'Shohei Kimura', A),
      res('pokedata', '2023 Pokémon VGC World Championships', '2023-08-11', 'Shohei Kimura', A, { id_externo: 'antiguo:0000083' }),
      res('pokedata', '2023 Pokémon VGC World Championships', '2023-08-11', 'Otra Persona', B, { id_externo: 'antiguo:0000083' }, 2),
      // Lista paralela (fase suiza): no comparte ningún resultado con las demás fuentes.
      res('pokedata', '2023 Pokémon VGC World Championships', '2023-08-11', 'Emilio Forbes', C, { id_externo: 'antiguo:0000089' }, 3),
    ]);
    expect(equipos.map((e) => e.jugador_nombre).sort()).toEqual(['Otra Persona', 'Shohei Kimura']);
  });
});

describe('discrepancias de división entre fuentes en eventos oficiales', () => {
  it('no parte el Mundial en dos si una fuente pone a un junior como senior', () => {
    const { torneos } = merge([
      { ...res('pokedata', 'Pokémon World Championships 2026', '2026-08-28', 'Carlos V.', LUCA, { id_externo: 'nuevo:1000035' }, 2), division: 'senior' },
      { ...res('pokedata', 'Pokémon World Championships 2026', '2026-08-28', 'KAZUTAKA H.', OTRO, { id_externo: 'nuevo:1000035' }, 2), division: 'junior' },
      { ...res('vgcpastes', 'Worlds 2026', '2026-09-03', 'kazutaka_poke', OTRO, {}, 2), division: 'senior' },
    ]);
    expect(torneos).toHaveLength(1);
  });
});

describe('eventos oficiales con puntos para el Mundial (Nacionales, Global Challenge, Internacionales)', () => {
  it('reconoce Nacionales y Global Challenges', () => {
    expect(parseOfficialEvent('2024 Japan National Championships', '2024-06-02')).toMatchObject({ tipo: 'nationals', lugar: 'Japan', temporada: 2024 });
    expect(parseOfficialEvent('2024 Japan Nationals', '2024-06-02')).toMatchObject({ tipo: 'nationals', lugarId: 'japan' });
    expect(parseOfficialEvent('PJCS 2026', '2026-06-08')).toMatchObject({ tipo: 'nationals', lugar: 'Japan' });
    expect(parseOfficialEvent('PJCS 2024 Main Stage', '2024-04-24')).toMatchObject({ tipo: 'nationals', lugar: 'Japan' });
    expect(parseOfficialEvent('PJCS Qualifiers', '2026-05-11')).toBeNull();
    expect(parseOfficialEvent('US Nationals LCQ', '2016-07-01')).toBeNull();
    expect(parseOfficialEvent('2027 Global Challenge II', '2026-11-02')).toMatchObject({ tipo: 'global', lugar: 'II', temporada: 2027 });
    expect(parseOfficialEvent('Global Challenge #4 2025', '2025-04-28')).toMatchObject({ tipo: 'global', lugarId: '4' });
    expect(parseOfficialEvent('Global Challenge Prep #3', '2025-04-20')).toBeNull();
  });

  it('no confunde lugares cortos parecidos', () => {
    expect(samePlace('us', 'uk')).toBe(false);
    expect(samePlace('1', '2')).toBe(false);
    expect(samePlace('monterry', 'monterrey')).toBe(true);
  });

  it('une los Nacionales de un país aunque las fuentes los nombren distinto', () => {
    const { torneos } = merge([
      res('vgcpastes', '2024 Japan National Championships', '2024-06-02', 'Ana', LUCA),
      res('pokepaste', '2024 Japan Nationals', '2024-06-02', 'Bea', OTRO, {}, 2),
    ]);
    expect(torneos.map((t) => t.nombre)).toEqual(['Japan Nationals 2024']);
  });

  it('une un Internacional aunque VGCPastes feche los equipos semanas después', () => {
    const { torneos } = merge([
      res('pokedata', 'Europe International 2026', '2026-02-13', 'Ana', LUCA, { id_externo: 'nuevo:9' }),
      res('vgcpastes', 'EUIC 2026', '2026-03-19', 'Bea', OTRO, {}, 3),
    ]);
    expect(torneos).toHaveLength(1);
  });

  it('un Global Challenge es oficial aunque sea online, y el I y el II son distintos', () => {
    const { torneos } = merge([
      res('vgcpastes', '2027 Global Challenge I', '2026-09-29', 'Ana', LUCA, { online: true }),
      res('pokepaste', 'Global Challenge #1 2027', '2026-09-30', 'Ana', LUCA),
      res('vgcpastes', '2027 Global Challenge II', '2026-11-02', 'Bea', OTRO, { online: true }),
    ]);
    expect(torneos.map((t) => t.nombre).sort()).toEqual(['Global Challenge I 2027', 'Global Challenge II 2027']);
  });
});
