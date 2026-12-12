import { describe, it, expect } from 'vitest';
import { construirePhases, grouperExercices, minutesGagnees } from './enchainements';

const ex = (name: string, sets = 3, reps = '10-12', rest_seconds = 60) => ({ name, sets, reps, rest_seconds });
const seance = [ex('Développé Couché', 4, '6-8', 150), ex('Curl Biceps'), ex('Extension Triceps Poulie'), ex('Élévations Latérales'), ex('Gainage Planche', 3, '45s', 45)];

describe('enchaînements', () => {
  it('ordre normal : toutes les séries, repos après chacune sauf la toute dernière', () => {
    const ph = construirePhases(seance);
    expect(ph.filter(p => p.kind === 'work')).toHaveLength(16);
    expect(ph[ph.length - 1].kind).toBe('work');
    expect(ph.filter(p => p.kind === 'rest')).toHaveLength(15);
  });
  it('supersets : base seule, deux assistances aux muscles différents en paire', () => {
    const g = grouperExercices(seance, 'supersets');
    expect(g[0]).toEqual([0]);
    expect(g[1]).toEqual([1, 2]);
    const ph = construirePhases(seance, {}, 'supersets');
    const i = ph.findIndex(p => p.kind === 'work' && p.exerciseIndex === 1);
    expect(ph[i + 1]).toMatchObject({ kind: 'work', exerciseIndex: 2, setNumber: 1 });
    expect(ph[i + 2].kind).toBe('rest');
    expect(minutesGagnees(seance, 'supersets')).toBeGreaterThan(0);
  });
  it('circuit : un tour de chaque exercice puis le repos', () => {
    const ph = construirePhases(seance, {}, 'circuit');
    expect(ph.slice(0, 5).map(p => p.kind === 'work' && p.exerciseIndex)).toEqual([0, 1, 2, 3, 4]);
    expect(ph[5]).toMatchObject({ kind: 'rest', seconds: 150 });
    // Le développé couché a 4 séries : seul au 4e tour.
    const dernierTour = ph.filter(p => p.kind === 'work' && p.setNumber === 4);
    expect(dernierTour).toHaveLength(1);
  });
});
