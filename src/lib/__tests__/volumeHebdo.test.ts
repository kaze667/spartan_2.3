import { describe, it, expect } from 'vitest';
import { creerProgramme } from '../programTemplates';
import { computeWeeklyVolume, getVolumeTargets, plafondsSemaine } from '../programCoaching';

const salle = ['poids_corps', 'halteres', 'barre', 'barre_ez', 'disques', 'kettlebell', 'poulies', 'machines', 'leg_press', 'elastiques', 'bench', 'rack', 'dip_station', 'pullup_bar'];
const maison = ['poids_corps', 'halteres', 'bench'];

describe('plafond de volume hebdomadaire', () => {
  it('le plafond suit la phase', () => {
    const cibles = getVolumeTargets('intermediaire', 'hypertrophie');
    expect(plafondsSemaine(cibles, 0).Pectoraux).toBe(16);
    expect(plafondsSemaine(cibles, 2).Pectoraux).toBe(21);
    expect(plafondsSemaine(cibles, 0).Abdominaux).toBe(16);
  });

  it.each([
    [5, 'salle', salle], [6, 'salle', salle], [5, 'maison', maison], [6, 'maison', maison],
  ] as const)('%i séances, %s : épaules à 17 séries au plus chaque semaine, séances à la bonne durée', (freq, _n, eq) => {
    // Le générateur tire une part de hasard (rotation des exercices) : on
    // répète pour couvrir plusieurs tirages.
    for (let essai = 0; essai < 15; essai++) {
      const p = creerProgramme('musculation', ['hypertrophie'], freq, 8, undefined, {
        sessionDurationMinutes: 60, equipment: [...eq], healthIssues: '', fitnessLevel: 'intermediaire',
      });
      for (const w of p.weeks) {
        expect(computeWeeklyVolume(w.sessions)['Épaules']).toBeLessThanOrEqual(17);
        for (const s of w.sessions) expect(Math.abs(s.duration_minutes - 60)).toBeLessThanOrEqual(2);
      }
    }
  });
});
