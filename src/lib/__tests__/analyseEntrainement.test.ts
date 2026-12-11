import { describe, it, expect } from 'vitest';
import { volumeParMuscle, exercicesQuiBloquent, ajusterSerieSuivante } from '../analyseEntrainement';
import { ajouterJours } from '../dates';

const perf = (exercise_name: string, training_date: string, kg: number, n = 3, reps = 8) =>
  ({ exercise_name, training_date, weight_kg: kg, sets_data: { series: Array.from({ length: n }, () => ({ kg, reps })) } });

describe('volume par muscle', () => {
  it('séries de la semaine face aux fourchettes du niveau', () => {
    const auj = '2026-12-11';
    const v = volumeParMuscle([perf('Développé Couché', auj, 80, 4), perf('Développé Couché', ajouterJours(auj, -3), 80, 4)], auj, 'intermediaire', 'hypertrophie');
    const pecs = v.find(x => x.muscle === 'Pectoraux')!;
    expect(pecs.fait).toBe(8);
    expect([pecs.bas, pecs.haut]).toEqual([10, 16]);
    expect(pecs.etat).toBe('sous');
    expect(v.find(x => x.muscle === 'Quadriceps')!.fait).toBe(0);
  });
});

describe('exercices qui bloquent', () => {
  const auj = '2026-12-11';
  it('3 séances sans dépasser le record : bloqué', () => {
    const kg = [80, 85, 90, 90, 87.5, 90];
    const perfs = kg.map((k, i) => perf('Squat', ajouterJours(auj, -(kg.length - i) * 4), k));
    const s = exercicesQuiBloquent(perfs, auj);
    expect(s).toHaveLength(1);
    expect(s[0].seancesSansRecord).toBe(3);
  });
  it('record battu récemment : pas bloqué', () => {
    const kg = [80, 85, 85, 87.5, 90];
    expect(exercicesQuiBloquent(kg.map((k, i) => perf('Squat', ajouterJours(auj, -(5 - i) * 4), k)), auj)).toEqual([]);
  });
  it('séances allégées ignorées, moins de 5 séances : rien', () => {
    expect(exercicesQuiBloquent([perf('Squat', auj, 80)], auj)).toEqual([]);
  });
});

describe('ajustement de la série suivante', () => {
  const base = { kg: 60, repsBas: 8, repsHaut: 12 };
  it('facile au haut de la fourchette : un palier de plus', () => {
    expect(ajusterSerieSuivante({ ...base, repsFaites: 12, ressenti: 'facile' })?.kg).toBe(62.5);
  });
  it('bien au-dessus : deux paliers', () => {
    expect(ajusterSerieSuivante({ ...base, repsFaites: 15, ressenti: 'correct' })?.kg).toBe(65);
  });
  it('dur sous le bas : environ 5 % de moins', () => {
    expect(ajusterSerieSuivante({ ...base, repsFaites: 6, ressenti: 'dur' })?.kg).toBe(57.5);
  });
  it('dans la fourchette : on garde', () => {
    expect(ajusterSerieSuivante({ ...base, repsFaites: 10, ressenti: 'correct' })).toBeNull();
    expect(ajusterSerieSuivante({ ...base, kg: null, repsFaites: 15 })).toBeNull();
  });
});
