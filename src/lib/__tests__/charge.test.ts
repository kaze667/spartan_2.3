import { describe, it, expect } from 'vitest';
import { chargeParJour, rapportCharge } from '../charge';
import { ajouterJours } from '../dates';

const perf = (training_date: string, ressentis: string[]) => ({
  exercise_name: 'Squat', training_date, weight_kg: 100,
  sets_data: { series: ressentis.map(ressenti => ({ kg: 100, reps: 5, ressenti })) },
});

describe('charge aiguë / chronique', () => {
  it('séries pondérées par le ressenti', () => {
    expect(chargeParJour([perf('2026-12-01', ['facile', 'correct', 'dur'])]).get('2026-12-01')).toBeCloseTo(3.05);
  });

  it("pas de rapport avant 3 semaines d'historique", () => {
    expect(rapportCharge([perf('2026-12-05', ['correct'])], '2026-12-11').rapport).toBeNull();
  });

  it('semaine habituelle puis hausse brutale', () => {
    const auj = '2026-12-28';
    // 4 semaines à 3 séances de 10 séries
    const habituel = [0, 7, 14, 21].flatMap(s => [1, 3, 5].map(j => perf(ajouterJours(auj, -(s + j)), Array(10).fill('correct'))));
    expect(rapportCharge(habituel, auj).zone).toBe('habituelle');
    // la dernière semaine passe à 5 séances de 14 séries
    const derniere = [0, 1, 2, 3, 4].map(j => perf(ajouterJours(auj, -j), Array(14).fill('dur')));
    const r = rapportCharge([...habituel.filter(p => p.training_date < ajouterJours(auj, -6)), ...derniere], auj);
    expect(r.zone).toBe('brutale');
  });
});
