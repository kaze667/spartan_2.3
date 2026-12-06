import { describe, it, expect } from 'vitest';
import { creerProgramme, customWeekPhase } from '../programTemplates';
import { getExerciseMeta, EXERCISE_META } from '../exerciseMeta';
import { computeWeeklyVolume, getRepScheme } from '../programCoaching';
import { ALL_KNOWN_EXERCISE_NAMES } from '../equipment';
import { getGenericInstructions, getMuscleGroups } from '../exerciseDatabase';

const GYM = ['halteres', 'barre', 'rack', 'bench', 'poulies', 'machines', 'kettlebell', 'leg_press', 'pullup_bar', 'barres_paralleles'];

describe('qualité du générateur (audit déc. 2026)', () => {
  it("un exercice de la liste « à éviter » ne revient JAMAIS, même via la rotation des semaines suivantes", () => {
    const avoid = ['Développé Couché', 'Leg Press', 'Curl Barre', 'Face Pull', 'Gainage Planche'];
    for (const freq of [2, 3, 4, 5, 6]) {
      const p = creerProgramme('musculation', ['Hypertrophie'], freq, 12, undefined, {
        sessionDurationMinutes: 60, equipment: GYM, healthIssues: '', fitnessLevel: 'avance', excludedExercises: avoid,
      });
      for (const w of p.weeks) for (const s of w.sessions) for (const e of s.exercises) {
        expect(avoid, `${e.name} (sem ${w.week_number}, ${freq}j)`).not.toContain(e.name);
      }
    }
  });

  it("un débutant ne reçoit jamais d'exercice réservé aux pratiquants avancés", () => {
    for (const discipline of ['musculation', 'calisthenie', 'escalade', 'crossfit', 'aucun']) {
      for (const equipment of [GYM, ['pullup_bar'], [], ['pullup_bar', 'elastiques_traction', 'halteres']]) {
        const p = creerProgramme(discipline, ['Force'], 4, 8, undefined, {
          sessionDurationMinutes: 60, equipment, healthIssues: '', fitnessLevel: 'debutant',
        });
        for (const w of p.weeks) for (const s of w.sessions) for (const e of s.exercises) {
          expect(getExerciseMeta(e.name).difficulty, `${e.name} (${discipline})`).toBeLessThan(3);
        }
      }
    }
  });

  it("la rotation ne transforme jamais un mouvement lourd en exercice au poids du corps ou en saut", () => {
    const p = creerProgramme('musculation', ['Hypertrophie'], 6, 12, undefined, {
      sessionDurationMinutes: 60, equipment: GYM, healthIssues: '', fitnessLevel: 'intermediaire',
    });
    const base = p.weeks[0].sessions;
    for (const w of p.weeks) {
      w.sessions.forEach((s, si) => {
        for (const e of s.exercises) {
          const m = getExerciseMeta(e.name);
          if (m.role === 'plio') {
            // no plyometrics in a gym hypertrophy split unless the template had one
            expect(base[si].exercises.some(b => getExerciseMeta(b.name).role === 'plio')).toBe(true);
          }
        }
      });
    }
  });

  it("le mouvement principal reste le même tout le programme pour un objectif force/hypertrophie (progression mesurable)", () => {
    const p = creerProgramme('musculation', ['Force maximale'], 3, 12, undefined, {
      sessionDurationMinutes: 60, equipment: GYM, healthIssues: '', fitnessLevel: 'avance',
    });
    p.weeks[0].sessions.forEach((s, si) => {
      const mains = s.exercises.filter(e => getExerciseMeta(e.name).role === 'principal').map(e => e.name);
      for (const w of p.weeks) {
        const names = w.sessions[si].exercises.map(e => e.name);
        for (const m of mains) expect(names, `sem ${w.week_number}`).toContain(m);
      }
    });
  });

  it("les répétitions dépendent du rôle : jamais d'isolation à 3-5 reps, jamais de squat lourd à 15-20", () => {
    for (const obj of ['Force maximale', 'Endurance musculaire', 'Hypertrophie']) {
      const p = creerProgramme('musculation', [obj], 4, 8, undefined, {
        sessionDurationMinutes: 60, equipment: GYM, healthIssues: '', fitnessLevel: 'intermediaire',
      });
      for (const w of p.weeks) for (const s of w.sessions) for (const e of s.exercises) {
        const m = getExerciseMeta(e.name);
        const low = parseInt(e.reps, 10);
        if (Number.isNaN(low) || /s\b|min|pas|m\b/.test(e.reps)) continue;
        if (m.role === 'isolation') expect(low, `${e.name} ${e.reps} (${obj})`).toBeGreaterThanOrEqual(8);
        if (m.role === 'principal' && m.tier === 'lourde') expect(low, `${e.name} ${e.reps} (${obj})`).toBeLessThanOrEqual(15);
      }
    }
  });

  it("le volume hebdomadaire par muscle reste dans une fourchette raisonnable (musculation)", () => {
    for (const freq of [3, 4, 5, 6]) {
      for (const level of ['debutant', 'intermediaire', 'avance'] as const) {
        const p = creerProgramme('musculation', ['Hypertrophie'], freq, 8, undefined, {
          sessionDurationMinutes: 60, equipment: GYM, healthIssues: '', fitnessLevel: level,
        });
        const vol = computeWeeklyVolume(p.weeks[2].sessions);
        for (const m of ['Pectoraux', 'Dos', 'Quadriceps'] as const) {
          expect(vol[m], `${m} ${freq}j ${level}`).toBeGreaterThanOrEqual(4);
          expect(vol[m], `${m} ${freq}j ${level}`).toBeLessThanOrEqual(32);
        }
      }
    }
  });

  it("chaque séance de musculation complète travaille biceps ET triceps sur la semaine, et une charnière de hanche", () => {
    for (const freq of [3, 4, 5, 6]) {
      const p = creerProgramme('musculation', [], freq, 4, undefined, {
        sessionDurationMinutes: 60, equipment: GYM, healthIssues: '', fitnessLevel: 'avance',
      });
      const vol = computeWeeklyVolume(p.weeks[0].sessions);
      expect(vol.Biceps, `${freq}j`).toBeGreaterThan(0);
      expect(vol.Triceps, `${freq}j`).toBeGreaterThan(0);
      expect(vol['Ischio-jambiers'], `${freq}j`).toBeGreaterThan(0);
    }
  });

  it('répartition selon les jours : Full Body, Haut/Bas, Haut/Bas + PPL, PPL ×2', () => {
    const names = (freq: number, level: 'debutant' | 'intermediaire' | 'avance', obj: string[] = []) =>
      creerProgramme('musculation', obj, freq, 1, undefined, { sessionDurationMinutes: 60, equipment: GYM, healthIssues: '', fitnessLevel: level })
        .weeks[0].sessions.map(s => s.session_type);
    expect(names(2, 'intermediaire').every(n => n.startsWith('Full Body'))).toBe(true);
    expect(names(3, 'intermediaire').every(n => n.startsWith('Full Body'))).toBe(true);
    expect(names(3, 'avance')).toEqual(['Haut du corps A', 'Bas du corps A', 'Full Body']);
    expect(names(3, 'avance', ['Force maximale']).every(n => n.startsWith('Full Body'))).toBe(true);
    expect(names(4, 'debutant')).toEqual(['Haut du corps A', 'Bas du corps A', 'Haut du corps B', 'Bas du corps B']);
    const five = names(5, 'intermediaire');
    expect(five.slice(0, 2)).toEqual(['Haut du corps A', 'Bas du corps A']);
    expect(five.slice(2).map(n => n.split(' ')[0])).toEqual(['Poussée', 'Tirage', 'Jambes']);
    expect(names(5, 'debutant')).toContain('Full Body');
    expect(names(6, 'avance').map(n => n.split(' ')[0])).toEqual(['Poussée', 'Tirage', 'Jambes', 'Poussée', 'Tirage', 'Jambes']);
    expect(names(6, 'debutant').every(n => n.startsWith('Haut') || n.startsWith('Bas'))).toBe(true);
  });

  it('de 2 à 6 jours, chaque grand groupe musculaire est travaillé au moins 2 fois par semaine', () => {
    for (const level of ['debutant', 'intermediaire', 'avance'] as const) {
      for (let freq = 2; freq <= 6; freq++) {
        const p = creerProgramme('musculation', [], freq, 1, undefined, { sessionDurationMinutes: 60, equipment: GYM, healthIssues: '', fitnessLevel: level });
        for (const m of ['Pectoraux', 'Dos', 'Quadriceps', 'Ischio-jambiers', 'Fessiers'] as const) {
          const hits = p.weeks[0].sessions.filter(s => s.exercises.some(e => getExerciseMeta(e.name).primary.includes(m) || getExerciseMeta(e.name).secondary.includes(m))).length;
          expect(hits, `${level} ${freq}j ${m}`).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });

  it("une seule séance par semaine en sport = une séance complète, pas seulement la 1re du template", () => {
    const p = creerProgramme('running', [], 1, 4, undefined, { sessionDurationMinutes: 50, equipment: ['halteres'], healthIssues: '', fitnessLevel: 'intermediaire' });
    expect(p.weeks[0].sessions).toHaveLength(1);
    expect(p.weeks[0].sessions[0].session_type).toBe('Séance complète');
  });

  it("les séances répétées dans la semaine ne sont plus des copies identiques", () => {
    const p = creerProgramme('boxe_anglaise', [], 6, 1, undefined, { sessionDurationMinutes: 60, equipment: ['halteres', 'barre', 'bench', 'kettlebell', 'pullup_bar'], healthIssues: '', fitnessLevel: 'intermediaire' });
    const s = p.weeks[0].sessions;
    expect(s[3].session_type).toMatch(/variante B/);
    expect(s[3].exercises.map(e => e.name)).not.toEqual(s[0].exercises.map(e => e.name));
  });

  it("donne une consigne d'effort (RIR) aux exercices de force", () => {
    const p = creerProgramme('musculation', ['Hypertrophie'], 4, 8, undefined, { sessionDurationMinutes: 60, equipment: GYM, healthIssues: '', fitnessLevel: 'intermediaire' });
    const main = p.weeks[3].sessions[0].exercises[0];
    expect(main.intensite).toMatch(/RIR/);
  });

  it('les répétitions descendent entre la phase d’adaptation et le pic', () => {
    const a = getRepScheme('Squat Barre', 'hypertrophie', 'intermediaire', 0)!;
    const c = getRepScheme('Squat Barre', 'hypertrophie', 'intermediaire', 2)!;
    expect(c.low).toBeLessThan(a.low);
  });

  it('programme personnalisé : phases proportionnelles à la durée (plus de 6 semaines de décharge sur 12)', () => {
    const themes = Array.from({ length: 12 }, (_, i) => customWeekPhase(i, 12).theme);
    expect(themes.filter(t => t === 'Décharge').length).toBeLessThanOrEqual(2);
  });
});

describe('base d’exercices', () => {
  it('chaque exercice connu a un rôle, des muscles et des consignes', () => {
    for (const n of ALL_KNOWN_EXERCISE_NAMES) {
      expect(EXERCISE_META[n], n).toBeDefined();
      expect(getMuscleGroups(n)[0], n).not.toBe('Général');
      expect(getGenericInstructions(n), n).toBeTruthy();
    }
  });
});

describe('séance allégée', () => {
  it('garde les exercices principaux, réduit le volume et ajoute de la réserve', async () => {
    const { alleger } = await import('../workoutIntegration');
    for (const freq of [2, 3, 4, 5, 6]) {
      const p = creerProgramme('musculation', ['Hypertrophie'], freq, 8, undefined, {
        sessionDurationMinutes: 75, equipment: GYM, healthIssues: '', fitnessLevel: 'avance', excludedExercises: [],
      });
      for (const s of p.weeks[2].sessions) {
        const v = alleger(s.exercises);
        const principaux = s.exercises.filter(e => getExerciseMeta(e.name).role === 'principal').map(e => e.name);
        for (const n of principaux) expect(v.exercises.map(e => e.name), `${n} retiré`).toContain(n);
        expect(v.exercises.length).toBeLessThanOrEqual(Math.max(6, s.exercises.filter(e => !['isolation', 'core'].includes(getExerciseMeta(e.name).role)).length));
        expect(v.seriesApres).toBeLessThan(v.seriesAvant);
        expect(v.seriesApres / v.seriesAvant).toBeGreaterThanOrEqual(1 / 3 - 1e-9); // au moins un tiers du volume (seuil de maintien)
        for (const e of v.exercises) {
          const avant = s.exercises.find(x => x.name === e.name)!;
          const r0 = avant.intensite?.match(/RIR\s*(\d+)/)?.[1];
          const r1 = e.intensite?.match(/RIR\s*(\d+)/)?.[1];
          if (r0) expect(Number(r1)).toBe(Math.min(4, Math.max(1, Number(r0)) + 1));
        }
      }
    }
  });
});
