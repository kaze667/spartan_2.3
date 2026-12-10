import { describe, it, expect } from 'vitest';
import { construireHistorique, type VersionProgramme } from '../historiqueProgrammes';
import type { PerfBilan } from '../bilanSemaine';

const v = (version: number, created_at: string, actif = false, title = 'Hypertrophie'): VersionProgramme =>
  ({ version, title, created_at, duration_weeks: 4, is_active: actif, semaine1: [{}, {}, {}] });
const perf = (training_date: string, kg: number, exercise_name = 'Squat'): PerfBilan =>
  ({ exercise_name, training_date, weight_kg: kg, sets_data: { series: [{ kg, reps: 5 }] } });

describe('historique des programmes', () => {
  it("les versions d'un même cycle sont regroupées, la plus récente gardée", () => {
    const h = construireHistorique([v(1, '2026-10-05T08:00:00'), v(2, '2026-10-05T08:00:00', false, 'Hypertrophie modifié'), v(3, '2026-11-02T08:00:00', true)], [], '2026-11-20');
    expect(h).toHaveLength(2);
    expect(h[0].actif).toBe(true);
    expect(h[1].titre).toBe('Hypertrophie modifié');
  });

  it("un cycle arrêté avant la fin s'arrête au départ du suivant", () => {
    const h = construireHistorique([v(1, '2026-10-05T08:00:00'), v(2, '2026-10-19T08:00:00', true)], [], '2026-11-20');
    expect(h[1].debut).toBe('2026-10-05');
    expect(h[1].fin).toBe('2026-10-18');
    expect(h[1].semaines).toBe(2);
    expect(h[1].seancesPrevues).toBe(6);
  });

  it('séances faites comptées par jour, progrès du max estimé par exercice', () => {
    const perfs = [perf('2026-10-06', 100), perf('2026-10-06', 60, 'Développé couché'), perf('2026-10-13', 105), perf('2026-10-20', 110), perf('2026-11-03', 200)];
    const [cycle] = construireHistorique([v(1, '2026-10-05T08:00:00', true)], perfs, '2026-10-25');
    expect(cycle.seancesFaites).toBe(3);
    expect(cycle.progres).toEqual([{ exercice: 'Squat', avant: 116.7, apres: 128.3 }]);
    expect(cycle.fin).toBe('2026-10-25');
  });
});
