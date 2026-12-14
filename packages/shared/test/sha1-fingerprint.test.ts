import { describe, expect, it } from 'vitest';
import { dedupeKey, sha1, teamFingerprint, teamId } from '../src';

describe('sha1', () => {
  it('coincide con vectores conocidos', () => {
    expect(sha1('')).toBe('da39a3ee5e6b4b0d3255bfef95601890afd80709');
    expect(sha1('abc')).toBe('a9993e364706816aba3e25717850c26c9cd0d89d');
    expect(sha1('The quick brown fox jumps over the lazy dog')).toBe('2fd4e1c67a2d28fced849ee1bb76e7391b93eb12');
    expect(sha1('a'.repeat(1000))).toBe('291e9a6c66994949b57ba5e650361e98fc36b1ba');
    expect(sha1('Pokémon')).toBe('b830ade1e7cd71ecdcc7cce038c87bab400e98d4');
  });
});

describe('huella', () => {
  it('no depende del orden ni del formato del nombre', () => {
    const a = teamFingerprint(['incineroar', 'rillaboom', 'fluttermane', 'urshifurapidstrike', 'amoonguss', 'tornadus']);
    const b = teamFingerprint(['Tornadus', 'Amoonguss', 'Urshifu-Rapid-Strike', 'Flutter Mane', 'Rillaboom', 'Incineroar']);
    expect(a).toBe(b);
    expect(a).toMatch(/^[0-9a-f]{40}$/);
  });
  it('cambia si cambia una especie', () => {
    expect(teamFingerprint(['a', 'b', 'c', 'd', 'e', 'f'])).not.toBe(teamFingerprint(['a', 'b', 'c', 'd', 'e', 'g']));
  });
  it('clave e id de equipo estables', () => {
    const k = dedupeKey('t', 'vgc', 'ash', 'h');
    expect(k).toBe('t::vgc::ash::h');
    expect(teamId(k)).toHaveLength(12);
    expect(teamId(k)).toBe(teamId(k));
  });
});
