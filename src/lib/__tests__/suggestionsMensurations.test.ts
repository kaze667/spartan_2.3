import { describe, it, expect } from 'vitest';
import { suggererPointsFaibles } from '../suggestionsMensurations';

describe('suggestions de points faibles depuis les mensurations', () => {
  it('exige un genre homme ou femme', () => {
    expect(suggererPointsFaibles({ chest_cm: 100, biceps_cm: 34, thighs_cm: 60, calves_cm: 38 }, 'autre')).toEqual({ ok: false, raison: 'genre' });
  });

  it('exige au moins 3 tours', () => {
    expect(suggererPointsFaibles({ chest_cm: 100, biceps_cm: 34 }, 'homme')).toEqual({ ok: false, raison: 'mesures' });
  });

  it('des proportions moyennes ne donnent aucun point faible', () => {
    const r = suggererPointsFaibles({ chest_cm: 105.87, biceps_cm: 35.81, thighs_cm: 62.51, calves_cm: 39.23 }, 'homme');
    expect(r.ok && r.pointsFaibles).toEqual([]);
  });

  it('un grand gabarit n\'est pas jugé en avance partout : seul le tour en retard ressort', () => {
    // Tout à +10 % sauf le mollet à la moyenne : le mollet est 9 % sous le gabarit.
    const r = suggererPointsFaibles({ chest_cm: 116.5, biceps_cm: 39.4, thighs_cm: 68.8, calves_cm: 39.23 }, 'homme');
    expect(r.ok && r.pointsFaibles).toEqual(['Mollets']);
  });

  it('classe par retard et s\'arrête à 3 groupes', () => {
    // Poitrine et mollet dans la moyenne, bras à 85 %, cuisse à 88 % : le
    // gabarit (médiane) vaut 0,94, le bras est 10 % en dessous, la cuisse 6 %.
    const r = suggererPointsFaibles({ chest_cm: 105.87, biceps_cm: 35.81 * 0.85, thighs_cm: 62.51 * 0.88, calves_cm: 39.23 }, 'homme');
    expect(r.ok && r.pointsFaibles).toEqual(['Biceps', 'Triceps', 'Quadriceps']);
  });

  it('utilise la référence du bon sexe', () => {
    // Des cuisses de 61,6 cm sont dans la moyenne pour une femme, mais avec
    // un bras et une poitrine moyens d'homme, elles seraient jugées petites.
    const femme = suggererPointsFaibles({ chest_cm: 94.69, biceps_cm: 30.56, thighs_cm: 61.61, calves_cm: 37.33 }, 'femme');
    expect(femme.ok && femme.pointsFaibles).toEqual([]);
  });

  it('prévient quand le tour de taille dépasse la moitié de la taille', () => {
    const r = suggererPointsFaibles({ chest_cm: 105, biceps_cm: 35, thighs_cm: 62, calves_cm: 39, waist_cm: 95 }, 'homme', 178);
    expect(r.ok && r.prudenceGras).toBe(true);
    const r2 = suggererPointsFaibles({ chest_cm: 105, biceps_cm: 35, thighs_cm: 62, calves_cm: 39, waist_cm: 80 }, 'homme', 178);
    expect(r2.ok && r2.prudenceGras).toBe(false);
  });
});
