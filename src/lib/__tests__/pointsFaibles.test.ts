import { describe, it, expect } from 'vitest';
import { creerProgramme, type ProgramConstraints } from '../programTemplates';
import { computeWeeklyVolume, ciblesAvecPointsFaibles, getVolumeTargets, normaliserPointsFaibles } from '../programCoaching';
import { getExerciseMeta } from '../exerciseMeta';

const salleComplete = ['poids_corps', 'halteres', 'barre', 'barre_ez', 'disques', 'kettlebell', 'poulies', 'machines', 'leg_press', 'elastiques', 'bench', 'rack', 'dip_station', 'pullup_bar'];

function contraintes(extra: Partial<ProgramConstraints> = {}): ProgramConstraints {
  return { sessionDurationMinutes: 60, equipment: salleComplete, healthIssues: '', fitnessLevel: 'intermediaire', ...extra };
}

// Semaine 3 : première semaine de pleine charge (les deux premières sont
// des semaines d'adaptation, plus légères pour tout le monde).
function semaine1(weak?: string[], freq = 4, extra: Partial<ProgramConstraints> = {}) {
  return creerProgramme('musculation', ['hypertrophie'], freq, 8, undefined, contraintes({ weakPoints: weak, ...extra })).weeks[2].sessions;
}

describe('points faibles', () => {
  it('garde 3 groupes valides au plus, sans doublon', () => {
    expect(normaliserPointsFaibles(['Mollets', 'Mollets', 'Nez', 'Biceps', 'Dos', 'Fessiers'])).toEqual(['Mollets', 'Biceps', 'Dos']);
    expect(normaliserPointsFaibles(null)).toEqual([]);
  });

  it('relève la cible du point faible sans toucher aux autres', () => {
    const base = getVolumeTargets('intermediaire', 'hypertrophie');
    const boost = ciblesAvecPointsFaibles(base, ['Mollets']);
    expect(boost.Mollets![0]).toBeGreaterThan(base.Mollets![0]);
    expect(boost.Pectoraux).toEqual(base.Pectoraux);
  });

  it.each([3, 4, 5])('%i séances : chaque point faible est travaillé en direct au moins deux fois', freq => {
    const sessions = semaine1(['Mollets', 'Biceps'], freq);
    for (const m of ['Mollets', 'Biceps'] as const) {
      const n = sessions.filter(s => s.exercises.some(e => getExerciseMeta(e.name).primary.includes(m))).length;
      expect(n).toBeGreaterThanOrEqual(2);
    }
  });

  it('donne plus de volume au point faible qu\'un programme sans', () => {
    const sans = computeWeeklyVolume(semaine1(undefined));
    const avec = computeWeeklyVolume(semaine1(['Mollets', 'Ischio-jambiers']));
    expect(avec.Mollets).toBeGreaterThan(sans.Mollets);
    expect(avec['Ischio-jambiers']).toBeGreaterThanOrEqual(sans['Ischio-jambiers']);
  });

  it('les autres muscles gardent leur volume normal (ou ce qu\'ils avaient sans points faibles)', () => {
    const cibles = getVolumeTargets('intermediaire', 'hypertrophie');
    const sans = computeWeeklyVolume(semaine1(undefined));
    const avec = computeWeeklyVolume(semaine1(['Mollets', 'Biceps', 'Épaules']));
    for (const m of ['Pectoraux', 'Dos', 'Quadriceps', 'Ischio-jambiers', 'Fessiers'] as const) {
      expect(avec[m]).toBeGreaterThanOrEqual(Math.min(sans[m], cibles[m]![0]) - 1);
    }
  });

  it('respecte le matériel : rien qui demande une machine à la maison', () => {
    const sessions = semaine1(['Mollets', 'Biceps'], 3, { equipment: ['poids_corps', 'halteres', 'bench'] });
    const noms = sessions.flatMap(s => s.exercises.map(e => e.name));
    expect(noms.some(n => /machine|poulie|leg press/i.test(n))).toBe(false);
  });

  it('le point faible passe avant les autres accessoires de la séance', () => {
    const sessions = semaine1(['Biceps']);
    for (const s of sessions) {
      const roles = s.exercises.map(e => ({ meta: getExerciseMeta(e.name), reps: e.reps }));
      const iBiceps = roles.findIndex(r => r.meta.role === 'isolation' && r.meta.primary.includes('Biceps'));
      const iAutreIso = roles.findIndex(r => r.meta.role === 'isolation' && !r.meta.primary.includes('Biceps'));
      if (iBiceps >= 0 && iAutreIso >= 0) expect(iBiceps).toBeLessThan(iAutreIso);
    }
  });

  it('le texte du programme mentionne les points faibles', () => {
    const p = creerProgramme('musculation', ['hypertrophie'], 4, 8, undefined, contraintes({ weakPoints: ['Mollets'] }));
    expect(p.description).toMatch(/mollets/);
    expect(p.ai_notes).toMatch(/Points faibles prioritaires: Mollets/);
  });
});

describe('volume des pectoraux en Haut/Bas', () => {
  it.each(['intermediaire', 'avance'] as const)('4 jours %s : au moins 10 séries par semaine', niveau => {
    const sessions = creerProgramme('musculation', ['hypertrophie'], 4, 8, undefined, contraintes({ fitnessLevel: niveau })).weeks[2].sessions;
    expect(computeWeeklyVolume(sessions).Pectoraux).toBeGreaterThanOrEqual(10);
  });
});
