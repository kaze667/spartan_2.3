import type { Exercice } from './programTemplates';

// Durées : temps d'un exercice (séries, travail, repos), durée d'une
// séance, et le type de minuteur à afficher en séance guidée. Sorti de
// programTemplates.ts, qui reste la porte d'entrée (il réexporte tout).

// Some exercises (cardio machines, continuous mobility blocks) are expressed
// as a single continuous duration in `reps`, e.g. "18 min", "10 min" — not as
// repeated sets. Volume-adjustment logic (periodization, fitness-level scaling,
// time-fitting) must never mechanically bump/floor their `sets` field, or a
// prescription like "1 x 18 min" silently turns into "2 x 18 min" (i.e. asking
// the user to do twice the intended cardio time) without the displayed time
// budget actually accounting for it.
export function isDurationBasedReps(reps: string): boolean {
  return /\d+\s*min\b/i.test(reps);
}

export interface ExerciseTimerPlan {
  kind: 'continuous' | 'isometric' | 'isometric_per_side' | 'reps';
  workSeconds?: number;
}

export function getExerciseTimerPlan(reps: string): ExerciseTimerPlan {
  const minutesMatch = reps.match(/(\d+)\s*min\b/i);
  if (minutesMatch) {
    return { kind: 'continuous', workSeconds: parseInt(minutesMatch[1], 10) * 60 };
  }
  const secondsMatch = reps.match(/(\d+)\s*s\b/i);
  if (secondsMatch) {
    const isPerSide = reps.includes('par côté') || reps.includes('par jambe') || reps.includes('par pied') || reps.includes('par bras');
    return { kind: isPerSide ? 'isometric_per_side' : 'isometric', workSeconds: parseInt(secondsMatch[1], 10) };
  }
  return { kind: 'reps' };
}

// Calculate exact exercise time in seconds
export function calculateExerciseTimeSeconds(sets: number, reps: string, restSeconds: number): number {
  // Continuous duration-based work (cardio/mobility machines, or
  // round-based formats like "2 min (round)"), e.g. "15 min", "2 min
  // (round)". Without this, "15 min" would be parsed as "15 reps" below
  // and grossly underestimate a 15-minute cardio block, breaking the
  // session time budget. Work time is per SET, same as every other branch
  // below — a single continuous cardio block is `sets: 1` so this changes
  // nothing for it, but a multi-round format like Jab Cross (`sets: 6,
  // reps: '2 min (round)'`) means 6 separate 2-minute rounds, not one.
  const minutesMatch = reps.match(/(\d+)\s*min\b/i);
  if (minutesMatch) {
    const workSecondsPerSet = parseInt(minutesMatch[1]) * 60;
    const setupTime = 10;
    const totalWork = sets * (workSecondsPerSet + setupTime);
    const totalRest = Math.max(0, sets - 1) * restSeconds;
    return totalWork + totalRest;
  }

  // Distance-based work (e.g. farmer walk "30m"): short fixed effort per set.
  const metersMatch = reps.match(/(\d+)\s*m\b/i);
  if (metersMatch) {
    const workTimePerSet = 25;
    const setupTime = 10;
    const totalWork = sets * (workTimePerSet + setupTime);
    const totalRest = (sets - 1) * restSeconds;
    return totalWork + totalRest;
  }

  // Step-based work (e.g. farmer walk/bear crawl "30-40 pas"): same short
  // fixed effort per set as the meters branch above — a walk/crawl set is
  // over in well under a minute regardless of whether it's measured in
  // steps or meters, so this must NOT fall through to the generic
  // reps-based estimate below (which assumes each "rep" is a discrete
  // strength repetition and would wildly overestimate a 30-40 step carry).
  const stepsMatch = reps.match(/(\d+)\s*pas\b/i);
  if (stepsMatch) {
    const workTimePerSet = 25;
    const setupTime = 10;
    const totalWork = sets * (workTimePerSet + setupTime);
    const totalRest = (sets - 1) * restSeconds;
    return totalWork + totalRest;
  }

  // Parse reps: handle formats like "8-10", "10", "30s", "45s par côté"
  let repsNum = 8; // default
  const repsMatch = reps.match(/(\d+)/);
  if (repsMatch) {
    repsNum = parseInt(repsMatch[1]);
  }

  // Time per rep: 3-5 seconds for strength, 1-2 for explosive, 30s for isometric
  const hasSecondsUnit = /\d+\s*s\b/.test(reps); // e.g. "30s", "45s" — a timed duration, not a rep count
  const isPerSide = reps.includes('par côté') || reps.includes('par jambe') || reps.includes('par pied') || reps.includes('par bras');
  const isIsometric = hasSecondsUnit && !isPerSide;

  let workTimePerSet: number;
  if (isIsometric) {
    workTimePerSet = repsNum; // seconds held
  } else if (isPerSide && hasSecondsUnit) {
    workTimePerSet = repsNum * 2; // timed hold, once per side (e.g. "30s par côté" = 30s + 30s)
  } else if (isPerSide) {
    workTimePerSet = repsNum * 2 * 3; // rep count, both sides, ~3s per rep
  } else {
    // Estimate based on exercise type (heavier = slower)
    workTimePerSet = Math.max(20, repsNum * 4); // 4 seconds per rep average
  }

  // Total: (work time + 10s setup) * sets + rest * (sets - 1)
  const setupTime = 10; // transition time between exercises
  const totalWork = sets * (workTimePerSet + setupTime);
  const totalRest = (sets - 1) * restSeconds;

  return totalWork + totalRest;
}

// Recalculates a session's duration the same way the main constraints
// pipeline does (step 6 in creerProgramme) — exercise time plus a fixed
// warmup/cooldown buffer. Exposed so appliquerProgression can keep
// duration_minutes honest after changing set counts per phase.
export function recalculateSessionDuration(exercises: Exercice[]): number {
  const exSeconds = exercises.reduce((sum, ex) =>
    sum + calculateExerciseTimeSeconds(ex.sets, ex.reps, ex.rest_seconds), 0);
  return Math.round((exSeconds + 8 * 60) / 60); // +8min warmup/cooldown, matches step 6
}
