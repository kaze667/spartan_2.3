import { describe, it, expect } from 'vitest';
import { calculerBilan, maxEstime, type PerfBilan } from '../bilanSemaine';

const perf = (date: string, nom: string, kg: number, reps: number[]): PerfBilan =>
  ({ exercise_name: nom, training_date: date, weight_kg: kg, sets_data: { series: reps.map(r => ({ kg, reps: r })) } });

describe('bilan de la semaine', () => {
  it('compte les séances, les séries par muscle et les records', () => {
    const perfs = [
      perf('2026-11-25', 'Développé Couché', 60, [8, 8, 8]),
      perf('2026-12-08', 'Développé Couché', 62.5, [8, 8, 7]),
      perf('2026-12-08', 'Squat Barre', 80, [5, 5, 5]),
      perf('2026-12-10', 'Développé Couché', 60, [8, 8, 8]),
    ];
    const b = calculerBilan(perfs, 3, '2026-12-10');
    expect(b.debut).toBe('2026-12-04');
    expect(b.seancesFaites).toBe(2);
    expect(b.seancesPrevues).toBe(3);
    expect(b.series.Pectoraux).toBe(6);
    // Squat : première fois, pas un record. Développé : 62,5 × 8 bat 60 × 8.
    expect(b.records).toEqual([{ exercice: 'Développé Couché', kg: maxEstime(62.5, 8) }]);
    expect(b.conseil).toMatch(/1 séance manquée/);
  });

  it('semaine vide', () => {
    const b = calculerBilan([perf('2026-11-01', 'Squat Barre', 80, [5])], 3, '2026-12-10');
    expect(b.seancesFaites).toBe(0);
    expect(b.conseil).toMatch(/Aucune séance/);
  });
});
