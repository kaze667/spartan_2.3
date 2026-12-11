import { describe, it, expect } from 'vitest';
import { scoreRecuperation } from '../recuperation';

describe('score de récupération', () => {
  it('bonne nuit et bon bilan : prêt', () => {
    const s = scoreRecuperation({ heuresNuit: 8, qualite: 3, besoin: 8, detteHeures: 0, energie: 0, courbatures: 0 });
    expect(s).toEqual({ score: 100, zone: 'pret', freins: [] });
  });

  it('nuit courte et énergie moyenne : zone moyenne, la nuit en premier frein', () => {
    const s = scoreRecuperation({ heuresNuit: 6, besoin: 8, detteHeures: 2, energie: 1, courbatures: 0 });
    expect(s?.zone).toBe('moyen');
    expect(s?.freins[0]).toBe('nuit courte');
  });

  it('nuit très courte, à plat, courbatures : version allégée', () => {
    const s = scoreRecuperation({ heuresNuit: 4.5, besoin: 8, detteHeures: 6, energie: 2, courbatures: 2 });
    expect(s?.zone).toBe('bas');
    expect(s!.score).toBeLessThan(45);
  });

  it('élément manquant : les autres gardent leurs proportions', () => {
    expect(scoreRecuperation({ heuresNuit: 8, besoin: 8 })?.score).toBe(100);
    expect(scoreRecuperation({ besoin: 8, energie: 1 })?.score).toBe(60);
  });

  it('sans nuit ni bilan, pas de score', () => {
    expect(scoreRecuperation({ besoin: 8, detteHeures: 1, rapportCharge: 1 })).toBeNull();
  });

  it('charge en forte hausse : baisse le score', () => {
    const base = { heuresNuit: 8, besoin: 8, energie: 0 as const, courbatures: 0 as const };
    expect(scoreRecuperation({ ...base, rapportCharge: 1.7 })!.score).toBeLessThan(scoreRecuperation({ ...base, rapportCharge: 1 })!.score);
  });
});

import { signauxCardiaques } from '../recuperation';
import { ajouterJours } from '../dates';

describe('signaux de la montre', () => {
  it('VFC basse et FC au repos haute baissent le score', () => {
    const base = { heuresNuit: 8, besoin: 8, energie: 0 as const, courbatures: 0 as const };
    const bon = scoreRecuperation({ ...base, rapportVfc: 1, ecartFcRepos: 0 })!;
    const mauvais = scoreRecuperation({ ...base, rapportVfc: 0.7, ecartFcRepos: 9 })!;
    expect(bon.score).toBe(100);
    expect(mauvais.score).toBeLessThan(80);
    expect(mauvais.freins).toContain('variabilité cardiaque basse');
  });

  it("comparaison à la moyenne des 7 jours d'avant", () => {
    const jours = [1, 2, 3, 4].map(i => ({ day: ajouterJours('2026-12-11', -i), resting_hr: 52, hrv_ms: 70 }));
    const s = signauxCardiaques([...jours, { day: '2026-12-11', resting_hr: 57, hrv_ms: 56 }], '2026-12-11', ajouterJours);
    expect(s.rapportVfc).toBe(0.8);
    expect(s.ecartFcRepos).toBe(5);
    expect(signauxCardiaques(jours.slice(0, 2), '2026-12-11', ajouterJours).rapportVfc).toBeNull();
  });
});
