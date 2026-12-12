import { describe, it, expect, beforeEach } from 'vitest';

// Environnement node : un localStorage minimal suffit.
const memoire = new Map<string, string>();
globalThis.localStorage = {
  getItem: (k: string) => memoire.get(k) ?? null,
  setItem: (k: string, v: string) => { memoire.set(k, v); },
  removeItem: (k: string) => { memoire.delete(k); },
  clear: () => memoire.clear(),
  key: () => null,
  length: 0,
} as Storage;
import { cycleTempo, lirePrefsSon, ecrirePrefsSon } from './sonsSeance';

describe('sons de séance', () => {
  beforeEach(() => localStorage.clear());
  it('découpe le tempo en descente, pause, remontée', () => {
    expect(cycleTempo('3-0-1')).toEqual([3, 0, 1]);
    expect(cycleTempo('aucun')).toBeNull();
  });
  it('garde les réglages et refuse un tempo inconnu', () => {
    expect(lirePrefsSon()).toEqual({ voix: true, tempo: 'aucun' });
    ecrirePrefsSon({ voix: false, tempo: '4-0-1' });
    expect(lirePrefsSon()).toEqual({ voix: false, tempo: '4-0-1' });
    localStorage.setItem('spartan_sons_v1', JSON.stringify({ tempo: '9-9-9' }));
    expect(lirePrefsSon().tempo).toBe('aucun');
  });
});
