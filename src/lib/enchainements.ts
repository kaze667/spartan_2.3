import { getExerciseMeta } from './exerciseMeta';
import { getExerciseTimerPlan, type Exercice, type ExerciseTimerPlan } from './programTemplates';
import type { SerieEchauffement } from './progression';

// Ordre des séries de la séance guidée. Trois façons d'enchaîner :
//   - normal : toutes les séries d'un exercice, puis le suivant ;
//   - supersets : deux exercices d'assistance qui ne travaillent pas les
//     mêmes muscles s'enchaînent sans repos, le repos vient après la paire
//     (les exercices de base restent seuls, on y met sa charge lourde) ;
//   - circuit : un tour de tous les exercices, puis le repos, puis le tour
//     suivant. Pratique sans matériel ou quand le temps manque.

export type Enchainement = 'normal' | 'supersets' | 'circuit';

export interface PlaceGroupe { lettre: string; position: number; taille: number }

export type Phase =
  | { kind: 'work'; exerciseIndex: number; setNumber: number; totalSets: number; side?: 1 | 2; timer: ExerciseTimerPlan; warmup?: SerieEchauffement; groupe?: PlaceGroupe }
  | { kind: 'rest'; exerciseIndex: number; seconds: number };

const REPOS_CIRCUIT = 90;

/** Groupes d'exercices (index) enchaînés sans repos entre eux. */
export function grouperExercices(exercises: Exercice[], mode: Enchainement): number[][] {
  const seuls = exercises.map((_, i) => [i]);
  if (mode === 'normal' || exercises.length < 2) return seuls;
  if (mode === 'circuit') return [exercises.map((_, i) => i)];
  const groupes: number[][] = [];
  const associable = (e: Exercice) => getExerciseMeta(e.name).role !== 'principal' && getExerciseTimerPlan(e.reps).kind === 'reps';
  for (let i = 0; i < exercises.length; i++) {
    const a = exercises[i], b = exercises[i + 1];
    if (b && associable(a) && associable(b)) {
      const ma = new Set(getExerciseMeta(a.name).primary);
      if (!getExerciseMeta(b.name).primary.some(m => ma.has(m))) { groupes.push([i, i + 1]); i++; continue; }
    }
    groupes.push([i]);
  }
  return groupes;
}

export function construirePhases(exercises: Exercice[], echauffement: Record<number, SerieEchauffement[]> = {}, mode: Enchainement = 'normal'): Phase[] {
  const phases: Phase[] = [];
  const groupes = grouperExercices(exercises, mode);
  const lettres = 'ABCDEFGHIJ';
  let numeroGroupe = 0;
  groupes.forEach((groupe, gi) => {
    const enGroupe = groupe.length > 1;
    const lettre = enGroupe ? lettres[numeroGroupe++ % lettres.length] : '';
    // Échauffement : avant le premier tour, pour chaque exercice qui en a.
    for (const exerciseIndex of groupe) {
      const chauffe = echauffement[exerciseIndex] ?? [];
      const timer = getExerciseTimerPlan(exercises[exerciseIndex].reps);
      chauffe.forEach((w, i) => {
        phases.push({ kind: 'work', exerciseIndex, setNumber: i + 1, totalSets: chauffe.length, timer: { ...timer, kind: 'reps' }, warmup: w });
        phases.push({ kind: 'rest', exerciseIndex, seconds: i === chauffe.length - 1 ? 90 : 60 });
      });
    }
    const tours = Math.max(...groupe.map(i => Math.max(1, exercises[i].sets)));
    const dernierGroupe = gi === groupes.length - 1;
    for (let tour = 1; tour <= tours; tour++) {
      const dedans = groupe.filter(i => Math.max(1, exercises[i].sets) >= tour);
      dedans.forEach((exerciseIndex, pos) => {
        const ex = exercises[exerciseIndex];
        const timer = getExerciseTimerPlan(ex.reps);
        const sets = Math.max(1, ex.sets);
        const place = enGroupe ? { groupe: { lettre, position: groupe.indexOf(exerciseIndex) + 1, taille: groupe.length } } : {};
        if (timer.kind === 'isometric_per_side') {
          phases.push({ kind: 'work', exerciseIndex, setNumber: tour, totalSets: sets, side: 1, timer, ...place });
          phases.push({ kind: 'work', exerciseIndex, setNumber: tour, totalSets: sets, side: 2, timer, ...place });
        } else {
          phases.push({ kind: 'work', exerciseIndex, setNumber: tour, totalSets: sets, timer, ...place });
        }
        if (pos < dedans.length - 1) return; // enchaîné sans repos
        const repos = mode === 'circuit' && enGroupe
          ? Math.max(REPOS_CIRCUIT, ...groupe.map(i => exercises[i].rest_seconds))
          : Math.max(...groupe.map(i => exercises[i].rest_seconds));
        const fin = tour === tours && dernierGroupe;
        if (repos > 0 && !fin) phases.push({ kind: 'rest', exerciseIndex, seconds: repos });
      });
    }
  });
  return phases;
}

/** Minutes gagnées environ par rapport à l'ordre normal (repos en moins). */
export function minutesGagnees(exercises: Exercice[], mode: Enchainement): number {
  const repos = (ph: Phase[]) => ph.reduce((n, p) => n + (p.kind === 'rest' ? p.seconds : 0), 0);
  return Math.max(0, Math.round((repos(construirePhases(exercises)) - repos(construirePhases(exercises, {}, mode))) / 60));
}
