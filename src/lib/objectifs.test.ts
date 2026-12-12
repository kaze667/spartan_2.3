import { describe, it, expect } from 'vitest';
import { etatObjectif } from './objectifs';
import { ajouterJours } from './dates';

const perf = (d: string, kg: number, reps = 1) => ({ exercise_name: 'Squat Barre', training_date: d, weight_kg: kg, sets_data: { series: [{ kg, reps }] } });
const o = { id: '1', exercise_name: 'Squat Barre', target_kg: 100, target_date: '2027-03-01', created_at: '2026-11-01T10:00:00Z' };

describe('objectifs datés', () => {
  it('estime la date d\'arrivée au rythme des dernières semaines', () => {
    // +1 kg par semaine depuis 90 kg (charge sur 1 rep = max estimé)
    const perfs = [0, 1, 2, 3, 4].map(i => perf(ajouterJours('2026-11-05', i * 7), 90 + i));
    const e = etatObjectif(o, perfs, '2026-12-10');
    expect(e.actuel).toBe(94);
    expect(e.rythme).toBeCloseTo(1, 1);
    expect(e.arrivee).toBe('2027-01-21');
    expect(e.verdict).toBe('en_avance');
  });
  it('atteint, sans progression, ou pas assez de séances', () => {
    expect(etatObjectif(o, [perf('2026-12-01', 101)], '2026-12-10').verdict).toBe('atteint');
    expect(etatObjectif(o, [perf('2026-11-20', 90), perf('2026-11-27', 90), perf('2026-12-04', 89)], '2026-12-10').verdict).toBe('pas_de_progression');
    expect(etatObjectif(o, [perf('2026-12-04', 89)], '2026-12-10').verdict).toBe('pas_assez_de_donnees');
  });
});
