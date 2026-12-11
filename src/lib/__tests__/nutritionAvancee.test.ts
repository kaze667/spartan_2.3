import { describe, it, expect } from 'vitest';
import { tendancePoids, vitessePoids, depenseReelle, macrosDuJour, proteinesParRepas, planDepuisDepense } from '../nutritionAvancee';
import { ajouterJours } from '../dates';
import { calculerNutrition } from '../programNutrition';

describe('poids lissé', () => {
  it('une pesée haute isolée bouge peu la tendance', () => {
    const s = tendancePoids([{ date: '2026-12-01', kg: 70 }, { date: '2026-12-02', kg: 72 }, { date: '2026-12-03', kg: 70 }]);
    expect(s[1].tendance).toBeCloseTo(70.2, 1);
    expect(s[2].tendance).toBeLessThan(70.2);
  });

  it('vitesse en kg par semaine', () => {
    const pesees = Array.from({ length: 29 }, (_, i) => ({ date: ajouterJours('2026-11-12', i), kg: 70 + i * 0.05 }));
    const v = vitessePoids(tendancePoids(pesees), '2026-12-10');
    expect(v).toBeGreaterThan(0.25);
    expect(v).toBeLessThan(0.4);
  });
});

describe('dépense réelle', () => {
  const auj = '2026-12-10';
  it("poids stable : la dépense égale l'apport moyen", () => {
    const serie = tendancePoids(Array.from({ length: 10 }, (_, i) => ({ date: ajouterJours(auj, -27 + i * 3), kg: 75 })));
    const repas = new Map(Array.from({ length: 28 }, (_, i) => [ajouterJours(auj, -i), 2600] as [string, number]));
    const d = depenseReelle(serie, repas, auj)!;
    expect(d.depense).toBe(2600);
    expect(d.fiable).toBe(true);
  });

  it('journées incomplètes ignorées, trop peu de données : rien', () => {
    const serie = tendancePoids([{ date: ajouterJours(auj, -20), kg: 75 }, { date: ajouterJours(auj, -10), kg: 75 }, { date: auj, kg: 75 }]);
    const repas = new Map(Array.from({ length: 20 }, (_, i) => [ajouterJours(auj, -i), 600] as [string, number]));
    expect(depenseReelle(serie, repas, auj)).toBeNull();
  });

  it('nouveau plan : mêmes règles que le calcul initial', () => {
    const initial = calculerNutrition(75, 180, 25, 'homme', 'modere', 'prise_de_masse');
    const p = planDepuisDepense(2600, 'prise_de_masse', 'homme', 75, 180);
    expect(p.calories).toBe(2600 + 260);
    expect(p.proteines).toBe(initial.proteines);
  });
});

describe('glucides selon le jour', () => {
  const plan = { calories: 2800, proteines: 150, glucides: 350, lipides: 80 };
  it('même total de glucides sur la semaine', () => {
    const seance = macrosDuJour(plan, true, 4), repos = macrosDuJour(plan, false, 4);
    expect(seance.glucides).toBeGreaterThan(plan.glucides);
    expect(Math.abs(seance.glucides * 4 + repos.glucides * 3 - plan.glucides * 7)).toBeLessThanOrEqual(4);
    expect(seance.calories - plan.calories).toBe((seance.glucides - plan.glucides) * 4);
  });
  it('jours de repos jamais sous 60 %', () => {
    expect(macrosDuJour(plan, false, 6).glucides).toBeGreaterThanOrEqual(plan.glucides * 0.6);
  });
});

describe('protéines par repas', () => {
  it('repère le repas principal qui en manque', () => {
    const r = proteinesParRepas([
      { meal_slot: 'petit_dejeuner', protein_g: 12 }, { meal_slot: 'dejeuner', protein_g: 40 }, { meal_slot: 'collation', protein_g: 10 },
    ], 160);
    expect(r).toEqual([
      { slot: 'petit_dejeuner', proteines: 12, cible: 40, manque: true },
      { slot: 'dejeuner', proteines: 40, cible: 40, manque: false },
    ]);
  });
});
