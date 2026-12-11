import { describe, it, expect } from 'vitest';
import { lienSommeilPerfs } from '../sommeilPerfs';
import { ajouterJours } from '../dates';

const perf = (training_date: string, kg: number) => ({ exercise_name: 'Squat', training_date, weight_kg: kg, sets_data: { series: [{ kg, reps: 5 }] } });

describe('lien sommeil et charges', () => {
  it('compare les séances après nuit courte et après nuit suffisante', () => {
    const perfs = [perf('2026-10-01', 100)];
    const nuits = [];
    for (let i = 1; i <= 10; i++) {
      const d = ajouterJours('2026-10-01', i * 3);
      const courte = i % 2 === 0;
      perfs.push(perf(d, courte ? 95 : 100));
      nuits.push({ log_date: d, hours: courte ? 5.5 : 8, quality: 2 });
    }
    const r = lienSommeilPerfs(nuits, perfs, 8);
    expect(r?.seancesCourtes).toBe(5);
    expect(r?.seancesBonnes).toBe(5);
    expect(r!.ecartPct).toBeCloseTo(-5, 0);
  });

  it('pas de résultat sous 4 séances de chaque côté', () => {
    const perfs = [perf('2026-10-01', 100), perf('2026-10-03', 95)];
    expect(lienSommeilPerfs([{ log_date: '2026-10-03', hours: 5, quality: 2 }], perfs, 8)).toBeNull();
  });
});
