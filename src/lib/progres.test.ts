import { describe, it, expect } from 'vitest';
import { meilleursProgres, recordsDuJour } from './progres';

const perf = (exercise_name: string, training_date: string, kg: number, reps: number) =>
  ({ exercise_name, training_date, weight_kg: kg, sets_data: { series: [{ kg, reps }] } });

describe('progrès', () => {
  it('classe les exercices par gain du max estimé, deux séances au moins', () => {
    const r = meilleursProgres([
      perf('Squat', '2026-11-01', 80, 8), perf('Squat', '2026-11-15', 90, 8),
      perf('Développé Couché', '2026-11-01', 60, 8), perf('Développé Couché', '2026-11-15', 62.5, 8),
      perf('Curl Biceps', '2026-11-01', 12, 10),
      perf('Rowing Barre', '2026-11-01', 60, 8), perf('Rowing Barre', '2026-11-15', 55, 8),
    ], '2026-10-01');
    expect(r.map(x => x.exercice)).toEqual(['Squat', 'Développé Couché']);
    expect(r[0].gain).toBeCloseTo(12.5, 1);
    expect(r[0].points).toHaveLength(2);
  });
  it('repère un record de max et un record de répétitions', () => {
    const hist = {
      'Squat': [{ date: '2026-12-01', weight: 90, completed: true, series: [{ kg: 90, reps: 8 }] }],
      'Développé Couché': [{ date: '2026-12-01', weight: 60, completed: true, series: [{ kg: 60, reps: 8 }, { kg: 65, reps: 8 }] }],
      'Rowing Barre': [{ date: '2026-12-01', weight: 70, completed: true, series: [{ kg: 70, reps: 10 }] }],
    };
    const r = recordsDuJour([
      { exercice: 'Squat', kg: 92.5, reps: 8 },
      { exercice: 'Développé Couché', kg: 60, reps: 10 },
      { exercice: 'Rowing Barre', kg: 70, reps: 9 },
    ], hist, '2026-12-10');
    expect(r.find(x => x.exercice === 'Squat')?.type).toBe('max');
    expect(r.find(x => x.exercice === 'Développé Couché')?.type).toBe('reps');
    expect(r.find(x => x.exercice === 'Rowing Barre')).toBeUndefined();
  });
});
