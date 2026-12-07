import { describe, it, expect } from 'vitest';
import { creerProgramme } from '../programTemplates';
import { ciblesSelonSexe, reposSelonSexe, getVolumeTargets } from '../programCoaching';
import { palierDeCharge, objectifDeCharge, type SeanceLog } from '../progression';
import { getExerciseMeta } from '../exerciseMeta';

const salle = ['poids_corps', 'halteres', 'barre', 'barre_ez', 'disques', 'kettlebell', 'poulies', 'machines', 'leg_press', 'elastiques', 'bench', 'rack', 'dip_station', 'pullup_bar'];

describe('différences hommes / femmes', () => {
  it('relève seulement le haut de la fourchette de volume pour les femmes', () => {
    const base = getVolumeTargets('intermediaire', 'hypertrophie');
    expect(ciblesSelonSexe(base, 'femme').Pectoraux).toEqual([base.Pectoraux![0], base.Pectoraux![1] + 2]);
    expect(ciblesSelonSexe(base, 'homme')).toBe(base);
    expect(ciblesSelonSexe(base, null)).toBe(base);
  });

  it('raccourcit les repos des exercices secondaires, jamais ceux des mouvements principaux', () => {
    const ex = [
      { name: 'Squat Barre', sets: 4, reps: '6-8', rest_seconds: 180 },
      { name: 'Élévations Latérales', sets: 3, reps: '12-15', rest_seconds: 90 },
    ];
    const f = reposSelonSexe(ex, 'femme');
    expect(f[0].rest_seconds).toBe(180);
    expect(f[1].rest_seconds).toBeLessThan(90);
    expect(reposSelonSexe(ex, 'homme')).toBe(ex);
  });

  it('palier de charge divisé par deux à la barre pour les femmes, haltères inchangés', () => {
    expect(palierDeCharge('Squat Barre', 'femme')).toBe(2.5);
    expect(palierDeCharge('Squat Barre', 'homme')).toBe(5);
    expect(palierDeCharge('Développé Couché', 'femme')).toBe(1.25);
    expect(palierDeCharge('Développé Incliné Haltères', 'femme')).toBe(palierDeCharge('Développé Incliné Haltères'));
  });

  it('la hausse proposée suit le palier', () => {
    const h: SeanceLog[] = [{ date: '2026-12-01', weight: 30, completed: true }];
    const f = objectifDeCharge('Développé Couché', h, '2026-12-07', 'femme');
    const m = objectifDeCharge('Développé Couché', h, '2026-12-07', 'homme');
    if (f.type === 'hausse' && m.type === 'hausse') {
      expect(f.kg).toBe(31.25);
      expect(m.kg).toBe(32.5);
    }
  });

  it('un programme pour une femme a des repos plus courts sur les accessoires, à durée maximale égale', () => {
    const gen = (sexe: string) => creerProgramme('musculation', ['hypertrophie'], 4, 8, undefined, {
      sessionDurationMinutes: 60, equipment: salle, healthIssues: '', fitnessLevel: 'intermediaire', sexe,
    }).weeks[2].sessions;
    const moyenneRepos = (ss: ReturnType<typeof gen>) => {
      const r = ss.flatMap(s => s.exercises).filter(e => getExerciseMeta(e.name).role === 'isolation').map(e => e.rest_seconds);
      return r.reduce((a, b) => a + b, 0) / r.length;
    };
    const f = gen('femme'), m = gen('homme');
    expect(moyenneRepos(f)).toBeLessThan(moyenneRepos(m));
    for (const s of f) expect(s.duration_minutes).toBeLessThanOrEqual(62);
  });
});
