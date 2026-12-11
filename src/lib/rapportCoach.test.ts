import { describe, it, expect } from 'vitest';
import { construireRapport, type EntreesRapport } from './rapportCoach';

const base: EntreesRapport = {
  aujourdhui: '2026-12-10', perfs: [], nuits: [], sante: [], plafonds: [], exclus: [], notesSante: null,
  besoinSommeil: 8, niveau: 'intermediaire', archetype: 'hypertrophie', pointsFaibles: [], pesees: [],
};

describe('bilan pour coach ou kiné', () => {
  it('couvre 28 jours, compare première et dernière séance, ignore le reste', () => {
    const r = construireRapport({ ...base, perfs: [
      { exercise_name: 'Squat', training_date: '2026-11-01', weight_kg: 100, sets_data: { series: [{ kg: 100, reps: 5 }] } },
      { exercise_name: 'Squat', training_date: '2026-11-13', weight_kg: 80, sets_data: { series: [{ kg: 80, reps: 8 }, { kg: 80, reps: 6, ressenti: 'dur' }] } },
      { exercise_name: 'Squat', training_date: '2026-12-08', weight_kg: 90, sets_data: { series: [{ kg: 90, reps: 8 }], allegee: true } },
    ] });
    expect(r.debut).toBe('2026-11-13');
    expect(r.seances).toBe(2);
    expect(r.seancesAllegees).toBe(1);
    const sq = r.exercices[0];
    expect(sq.premiere?.kg).toBe(80);
    expect(sq.derniere?.kg).toBe(90);
    expect(sq.evolution).toBeCloseTo(12.5, 1);
    expect(sq.durs).toBe(1);
    expect(sq.seriesTotal).toBe(3);
    expect(r.semaines).toHaveLength(4);
  });
  it('rassemble les gênes et le sommeil', () => {
    const r = construireRapport({ ...base,
      notesSante: 'Tendinite épaule droite',
      plafonds: [{ scope: 'exercice', key: 'Développé Couché', max_kg: 60, reason: 'douleur' }, { scope: 'materiel', key: 'halteres', max_kg: 24, reason: 'materiel' }],
      exclus: [{ exercise_name: 'Dips', reason: 'épaule' }],
      nuits: [{ log_date: '2026-12-09', hours: 5.5, quality: 1, soreness: 2, energy: 2 }, { log_date: '2026-12-10', hours: 7.5, quality: 3 }],
      sante: [{ day: '2026-12-09', resting_hr: 52, hrv_ms: 60 }, { day: '2026-12-10', resting_hr: 56, hrv_ms: 0 }],
    });
    expect(r.genes).toHaveLength(3);
    expect(r.sommeil.moyenne).toBe(6.5);
    expect(r.sommeil.nuitsCourtes).toBe(1);
    expect(r.sommeil.courbaturesFortes).toBe(1);
    expect(r.sommeil.fcRepos).toBe(54);
    expect(r.sommeil.vfc).toBe(60);
  });
});
