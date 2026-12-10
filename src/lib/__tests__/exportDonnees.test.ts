import { describe, it, expect } from 'vitest';
import { versCsv, csvSeances, csvTable } from '../exportDonnees';

describe('export CSV', () => {
  it('réglages français, guillemets et retours à la ligne protégés', () => {
    const csv = versCsv(['A', 'B'], [[1.5, 'il a dit "ok"; puis\nparti'], [null, 2]]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual(['A;B', '1,5;"il a dit ""ok""; puis\nparti"', ';2']);
  });
  it('une ligne par série quand le détail existe', () => {
    const csv = csvSeances([
      { training_date: '2026-12-10', exercise_name: 'Squat Barre', weight_kg: 80, sets_reps: '2× 5/4', sets_data: { series: [{ kg: 80, reps: 5 }, { kg: 80, reps: 4 }] } },
      { training_date: '2026-12-01', exercise_name: 'Leg Curl', weight_kg: 40, sets_reps: '3×10' },
    ]);
    expect(csv.split('\r\n').length).toBe(4);
    expect(csv).toContain('2026-12-10;Squat Barre;2;80;4');
  });
  it('table : sans identifiants techniques', () => {
    expect(csvTable([{ id: 'x', user_id: 'y', logged_at: '2026-12-01', weight_kg: 72.4 }]).slice(1)).toBe('logged_at;weight_kg\r\n2026-12-01;72,4');
  });
});
