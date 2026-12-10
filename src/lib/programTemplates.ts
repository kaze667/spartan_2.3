import { hasRequiredEquipment, DEFAULT_EQUIPMENT } from './equipment';
import { getCompatibleLibraryExercises, getAvailableSpecialCategories, getGenericInstructions, findPatternBasedAlternative, getPatternAlternatives, getMuscleGroups } from './exerciseDatabase';
import type { ExerciseCategory, LibraryExercise } from './exerciseDatabase';
import { getExerciseMeta, getFamilyMembers, LEVEL_REGRESSIONS, MAX_DIFFICULTY_BY_LEVEL, DEFAULT_CORE_REPS } from './exerciseMeta';
import {
  getRepScheme, applySchemeToReps, clampRest, getIntensityCue, MAX_SETS_BY_ROLE, MIN_SETS_BY_ROLE,
  ROLE_PRIORITY, REST_FLOOR_BY_ROLE, balanceWeeklyVolume, computeWeeklyVolume, getVolumeTargets, formatWeeklyVolume,
  ciblesAvecPointsFaibles, normaliserPointsFaibles, plafondsSemaine, plafonnerVolume, ciblesSelonSexe, reposSelonSexe,
} from './programCoaching';
import type { VolumeMuscle } from './exerciseMeta';
import { EXERCISE_META } from './exerciseMeta';
import {
  pushA, pullA, legsA, pushB, pullB, legsB, hautA, basA, hautB, basB, fullBodyA, fullBodyB, fullBodyC, sessionsPoidsDuCorps, sessionsAdaptees, sessionsAthlSportCollectif, sessionsRunning, sessionsArtsMartiaux, sessionsBoxeAnglaise, sessionsBoxeThai, sessionsBoxeFrancaise, sessionsKickboxing, sessionsEscalade, sessionsCalisthenie, sessionsYogaPilates, sessionsCrossfit, sessionsCyclisme, sessionsGolf, sessionsNatation, sessionsAviron,
} from './programModeles';
import { detectRedFlags, HEALTH_CATEGORY_LABELS, detectHealthCategories, type HealthCategory } from './programSante';
export { detectRedFlags, HEALTH_CATEGORY_LABELS, HIGH_RISK_HEALTH_CATEGORIES, detectHealthCategories } from './programSante';
export type { HealthCategory } from './programSante';

export interface Exercice {
  name: string;
  sets: number;
  reps: string;
  rest_seconds: number;
  instructions?: string;
  // True only for a handful of exercises with hand-authored, context-specific
  // text (e.g. a combat-discipline template tying "Medicine Ball Slam" back
  // to a specific strike's power chain) that must NOT be silently overwritten
  // by the generic resync pass in buildSemaines below. Everything else gets
  // its instructions regenerated from getGenericInstructions whenever its
  // sets/reps/rest_seconds change, so the displayed text can never drift out
  // of sync with the displayed numbers (see varyContinuousExercise and the
  // final resync pass in buildSemaines).
  instructionsLocked?: boolean;
  /** Effort target for this week, e.g. "RIR 2 · garde environ 2 répétitions
   * en réserve". Optional: older programs don't have it, and holds/cardio/
   * mobility never get one. */
  intensite?: string;
}

export interface Seance {
  day: string;
  session_type: string;
  duration_minutes: number;
  exercises: Exercice[];
}

export interface Semaine {
  week_number: number;
  theme: string;
  sessions: Seance[];
}

export interface ProgrammeData {
  title: string;
  description: string;
  ai_notes: string;
  weeks: Semaine[];
}

// ─────────────────────────────────────────────────────────────────────────────
// SESSION SWAPPING — lets the person reorder which day of the week each
// session happens on (e.g. "I want Legs on Wednesday and Pull on Friday,
// not the other way round"), either as a one-off for a single week or
// permanently going forward.
// ─────────────────────────────────────────────────────────────────────────────

export interface SessionSlot {
  weekNumber: number;
  sessionIndex: number;
}

export type SwapScope = 'once' | 'forward';

// Swaps the *content* (session_type, exercises, duration_minutes) of two
// session slots while keeping each slot's own `day` fixed. This — rather
// than swapping the `day` fields themselves — produces the exact same
// visible result (whatever was on Wednesday is now on Friday and vice
// versa) but works identically whether the two slots are in the same week
// or different weeks, so there's only one code path to reason about.
function swapSlotContent(a: Seance, b: Seance): [Seance, Seance] {
  return [
    { ...b, day: a.day },
    { ...a, day: b.day },
  ];
}

// Applies a session swap to a program's weeks and returns a new weeks array
// (the input is never mutated). `scope` only has meaning when `a` and `b`
// are in the SAME week — it's the "just this week" vs "from now on, for
// every week from here to the end of the program" choice. When `a` and `b`
// are in different weeks, this is inherently a one-off trade between those
// two exact points in the program (there's no repeating day-of-week pattern
// to propagate), so `scope` is ignored in that case.
//
// Matches sessions across weeks by their array index, not by day name or
// session_type text — buildSemaines/buildWeeklySchedule always keep each
// week's sessions in the same order (same day, same slot index) for the
// whole program, so index is a stable, reliable key. Weeks that don't have
// enough sessions to contain the given index (shouldn't normally happen,
// but the shape is user-editable JSON) are defensively left untouched
// rather than throwing.
export function swapProgramSessions(weeks: Semaine[], a: SessionSlot, b: SessionSlot, scope: SwapScope): Semaine[] {
  if (a.weekNumber === b.weekNumber) {
    return weeks.map(week => {
      if (week.week_number < a.weekNumber) return week;
      if (scope === 'once' && week.week_number !== a.weekNumber) return week;
      const sessions = week.sessions;
      if (a.sessionIndex >= sessions.length || b.sessionIndex >= sessions.length) return week;
      const next = [...sessions];
      const [newA, newB] = swapSlotContent(sessions[a.sessionIndex], sessions[b.sessionIndex]);
      next[a.sessionIndex] = newA;
      next[b.sessionIndex] = newB;
      return { ...week, sessions: next };
    });
  }

  // Different weeks: a single direct trade between those two exact slots.
  const weekA = weeks.find(w => w.week_number === a.weekNumber);
  const weekB = weeks.find(w => w.week_number === b.weekNumber);
  if (!weekA || !weekB || a.sessionIndex >= weekA.sessions.length || b.sessionIndex >= weekB.sessions.length) {
    return weeks;
  }
  const contentA = weekA.sessions[a.sessionIndex];
  const contentB = weekB.sessions[b.sessionIndex];
  return weeks.map(week => {
    if (week.week_number === a.weekNumber) {
      const next = [...week.sessions];
      next[a.sessionIndex] = { ...contentB, day: contentA.day };
      return { ...week, sessions: next };
    }
    if (week.week_number === b.weekNumber) {
      const next = [...week.sessions];
      next[b.sessionIndex] = { ...contentA, day: contentB.day };
      return { ...week, sessions: next };
    }
    return week;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// PROGRAM-WIDE EXERCISE REPLACEMENT — lets the person swap out one exercise
// for a similar alternative directly from the "Programme" screen, applied
// to every single occurrence across the whole program (all weeks, all
// sessions), rather than just today's logged session. No reason is asked
// here: the person picks the replacement from a shortlist and that's it.
// ─────────────────────────────────────────────────────────────────────────────

// All known equipment IDs, used when suggesting replacements from the
// Programme screen: at that point in the app there's no stored record of
// which equipment the person actually has (equipment is only entered
// transiently when generating a program), so rather than wrongly assume
// "no equipment" and only ever suggest bodyweight moves, this suggests
// from the full exercise pool and lets the person judge for themselves
// whether they can access what a given alternative needs.
const TOUT_EQUIPEMENT = DEFAULT_EQUIPMENT.map(e => e.id);

// Same candidate logic as getExerciseSwapOptions (alternates list first,
// then pattern-based candidates) but deliberately unfiltered by equipment,
// for the reason above.
export function getExerciseReplacementOptions(exerciseName: string, max = 6): string[] {
  return getExerciseSwapOptions(exerciseName, TOUT_EQUIPEMENT, max);
}

// Replaces every exercise named `oldName` with `newName` across the entire
// program — every week, every session — not just the current one.
// Regenerates instructions for the new exercise name (the old ones were
// written for a different movement) but deliberately keeps sets/reps/rest
// unchanged, since the point is to swap the movement, not the training
// stimulus the person was already following.
export function replaceExerciseAcrossProgram(weeks: Semaine[], oldName: string, newName: string): Semaine[] {
  return weeks.map(week => ({
    ...week,
    sessions: week.sessions.map(session => ({
      ...session,
      exercises: session.exercises.map(ex => {
        if (ex.name !== oldName) return ex;
        const renamed = withForcedDuration({ ...ex, name: newName });
        return { ...renamed, instructions: getGenericInstructions(newName, renamed.sets, renamed.reps, renamed.rest_seconds) ?? ex.instructions, instructionsLocked: false };
      }),
    })),
  }));
}

/** Remplace un exercice par un autre pour une seule séance (séance guidée) :
 * même logique que replaceExerciseAcrossProgram, séries et repos gardés,
 * consignes régénérées. */
export function remplacerExercice(ex: Exercice, newName: string): Exercice {
  const renamed = withForcedDuration({ ...ex, name: newName });
  return { ...renamed, instructions: getGenericInstructions(newName, renamed.sets, renamed.reps, renamed.rest_seconds) ?? ex.instructions, instructionsLocked: false };
}

/** Équivalents d'un exercice faisables avec le matériel donné ; sans
 * matériel connu, tous les équivalents. */
export function optionsRemplacement(exerciseName: string, materiel: string[] | null | undefined, max = 5): string[] {
  return materiel && materiel.length > 0
    ? getExerciseSwapOptions(exerciseName, materiel, max)
    : getExerciseReplacementOptions(exerciseName, max);
}

// Repairs an ALREADY-GENERATED program (loaded from storage) in place,
// without touching exercise selection — for programs saved before a fix to
// the generator itself (like the Deadhang reps bug: it used to be able to
// inherit a rep-count range like "12-15" from whatever exercise it replaced
// during weekly rotation). Regenerating the whole program would reshuffle
// exercise choices the person may already be following; this only
// normalizes exercises covered by FORCED_DURATION_REPS and re-renders every
// non-locked instructions field from each exercise's own current
// sets/reps/rest_seconds, so a previously-saved program benefits from
// generator fixes without losing its exercise selection.
export function repairProgramInstructions(weeks: Semaine[]): Semaine[] {
  return weeks.map(week => ({
    ...week,
    sessions: week.sessions.map(session => ({
      ...session,
      exercises: session.exercises.map(ex => {
        const fixed = withForcedDuration(ex);
        if (ex.instructionsLocked) return fixed;
        return { ...fixed, instructions: getGenericInstructions(fixed.name, fixed.sets, fixed.reps, fixed.rest_seconds) ?? fixed.instructions };
      }),
    })),
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// GENERATION CONTEXT — level, avoid-list, health and objective, shared by
// every pass of one creerProgramme call. Generation is synchronous, so a
// module-level slot set at the start of creerProgramme (and cleared in its
// finally) is safe and spares threading 6 parameters through 10 functions.
// ─────────────────────────────────────────────────────────────────────────────
type FitnessLevel = 'debutant' | 'intermediaire' | 'avance';

interface GenContext {
  equipment: string[];
  level: FitnessLevel;
  maxDifficulty: 1 | 2 | 3;
  excluded: Set<string>; // lower-cased names
  healthCategories: HealthCategory[];
  ageCaution: boolean;
  archetype: ObjectiveArchetype;
  applySchemes: boolean;
  /** Points faibles déclarés : leurs exercices sont protégés quand une
   * séance doit être raccourcie. */
  faibles?: VolumeMuscle[];
  sexe?: 'homme' | 'femme' | null;
}

function visePointFaible(name: string): boolean {
  const f = ACTIVE_CTX?.faibles;
  return !!f && f.length > 0 && getExerciseMeta(name).primary.some(m => f.includes(m));
}

let ACTIVE_CTX: GenContext | null = null;

function currentContext(equipment: string[]): GenContext {
  return ACTIVE_CTX ?? {
    equipment,
    level: 'intermediaire',
    maxDifficulty: 3,
    excluded: new Set(),
    healthCategories: [],
    ageCaution: false,
    archetype: 'general',
    applySchemes: false,
  };
}

/** Every check a substitute must pass, except difficulty when `relaxDifficulty`. */
function isAllowedSubstitute(name: string, ctx: GenContext, used: ReadonlySet<string>, relaxDifficulty = false): boolean {
  if (used.has(name)) return false;
  if (!hasRequiredEquipment(name, ctx.equipment)) return false;
  if (ctx.excluded.has(name.toLowerCase())) return false;
  if (!relaxDifficulty && getExerciseMeta(name).difficulty > ctx.maxDifficulty) return false;
  if (isHealthSensitive(name, ctx.healthCategories, ctx.ageCaution)) return false;
  return true;
}

/** Disciplines de musculation : plafond de volume par muscle, et la durée
 * demandée y est un maximum (une séance peut finir avant). */
export const STRENGTH_DISCIPLINES = new Set(['musculation', 'aucun', 'calisthenie', 'gymnastique', 'autre']);

/** Highest set count allowed for one exercise in one session: by role, one
 * less for beginners (6 sets of squats is never a beginner prescription). */
function setCapFor(name: string): number {
  const cap = MAX_SETS_BY_ROLE[getExerciseMeta(name).role];
  const level = ACTIVE_CTX?.level;
  return level === 'debutant' ? Math.max(3, cap - 1) : cap;
}

/** Séries minimales d'un mouvement principal : 3 (2 en décharge). */
function seriesMiniPrincipal(phase: 0 | 1 | 2 | 3): number {
  return phase === 3 ? 2 : 3;
}

function estPrincipal(name: string): boolean {
  return getExerciseMeta(name).role === 'principal';
}

/**
 * Le mouvement principal d'une séance (squat, développé couché, soulevé de
 * terre...) garde au moins autant de séries que n'importe quel accessoire
 * de la séance, et jamais moins de 3. Avant, les passes de volume et de
 * durée retiraient d'abord sur l'exercice qui avait le plus de séries, donc
 * souvent le squat, et on finissait avec 2 séries de squat pour 4 séries
 * d'écartés, l'inverse de ce que demande un objectif de force. Les séries
 * en plus sont prises sur les accessoires les plus chargés.
 */
function protegerPrincipaux(exercises: Exercice[], phase: 0 | 1 | 2 | 3): Exercice[] {
  const out = exercises.map(e => ({ ...e }));
  const mini = seriesMiniPrincipal(phase);
  const accessoire = (e: Exercice) => {
    const role = getExerciseMeta(e.name).role;
    return !isDurationBasedReps(e.reps) && !/\d+\s*s\b/.test(e.reps) && (role === 'secondaire' || role === 'isolation' || role === 'prehension');
  };
  for (const p of out.filter(e => estPrincipal(e.name) && !isDurationBasedReps(e.reps))) {
    const cap = setCapFor(p.name);
    for (let n = 0; n < 12 && p.sets < cap; n++) {
      const autres = out.filter(accessoire);
      const maxAutre = autres.reduce((m, e) => Math.max(m, e.sets), 0);
      if (p.sets >= mini && p.sets >= maxAutre) break;
      const donneur = autres
        .filter(e => e.sets > p.sets && e.sets > MIN_SETS_BY_ROLE[getExerciseMeta(e.name).role])
        .sort((a, b) => b.sets - a.sets || Number(visePointFaible(a.name)) - Number(visePointFaible(b.name)))[0];
      if (donneur) {
        donneur.sets -= 1;
        p.sets += 1;
      } else if (p.sets < mini) {
        p.sets += 1;
      } else {
        break;
      }
    }
  }
  return out;
}

const REST_CEILING_BY_ROLE: Record<string, number> = {
  principal: 210, secondaire: 150, plio: 150, isolation: 90, core: 75, prehension: 90,
  cardio: 90, technique: 90, mobilite: 45,
};

/** Cardio/respiratory conditions, serious conditions and 65+ get 30 % more
 * rest everywhere — floors and ceilings alike, so time-fitting can never
 * erase that margin. */
function restFactor(): number {
  const c = ACTIVE_CTX;
  if (!c) return 1;
  return c.ageCaution || c.healthCategories.includes('cardio_respiratoire') || c.healthCategories.includes('condition_grave') ? 1.3 : 1;
}
function restCeiling(name: string): number {
  const role = getExerciseMeta(name).role;
  // Femmes : plafond de repos 15 % plus bas hors mouvements principaux (voir
  // reposSelonSexe), sinon le recalage de durée rallongerait les repos
  // qu'on vient de raccourcir.
  const sexe = ACTIVE_CTX?.sexe === 'femme' && role !== 'principal' ? 0.85 : 1;
  let plafond = REST_CEILING_BY_ROLE[role] ?? 120;
  // Le repos suit aussi l'objectif : en sèche ou en endurance, on ne laisse
  // pas le recalage de durée monter un repos à 3 min 45 (le schéma de
  // l'objectif donne la fourchette, on garde 30 s de marge au-dessus).
  const c = ACTIVE_CTX;
  if (c?.applySchemes) {
    const scheme = getRepScheme(name, c.archetype, c.level);
    if (scheme) plafond = Math.min(plafond, scheme.restMax + 15);
  }
  return Math.round((plafond * restFactor() * sexe) / 15) * 15;
}
function restFloor(name: string): number {
  return Math.round(((REST_FLOOR_BY_ROLE[getExerciseMeta(name).role] ?? 30) * restFactor()) / 5) * 5;
}

export interface ProgramConstraints {
  sessionDurationMinutes: number;
  equipment: string[];
  healthIssues: string;
  fitnessLevel: 'debutant' | 'intermediaire' | 'avance';
  /** Optional — when provided (e.g. from the user's profile), applies a
   * conservative default for ages where general fitness guidance recommends
   * extra caution (65+: reduced impact/more recovery). Never blocks
   * generation; purely a safer default, same as the health-issue system. */
  age?: number;
  /** Optional — exercise names the person has explicitly marked as
   * disliked/impossible ("Remplacer cet exercice"). The generator swaps
   * each one for an equipment-compatible alternative, or drops it if none
   * exists, so it never resurfaces in a newly generated program. */
  excludedExercises?: string[];
  /** Optional — specific weekdays the person wants to train on (e.g.
   * ['Lundi', 'Mercredi', 'Vendredi']), as chosen in their profile. When
   * provided (non-empty), these exact days are used instead of the default
   * Monday-first rotation, and their count overrides the numeric `freq`
   * passed to creerProgramme — the days themselves become the source of
   * truth for how many sessions/week are generated. Names must match
   * JOURS_ORDRE ('Lundi'..'Dimanche'); unrecognised values are ignored. */
  preferredDays?: string[];
  /** Optionnel : groupes musculaires que la personne juge en retard (3 au
   * plus). Le générateur leur donne plus de volume, une fréquence d'au
   * moins deux séances par semaine et les place tôt dans la séance, sans
   * baisser la cible des autres muscles. */
  weakPoints?: string[];
  /** Optionnel : 'homme' ou 'femme' (profil). Ajuste repos et volume, voir
   * ciblesSelonSexe et reposSelonSexe. Autre valeur : rien ne change. */
  sexe?: string | null;
}

// Alternative exercises for different equipment scenarios.
//
// NOTE: this map only lists CANDIDATE exercise names, in priority order.
// The equipment each candidate actually requires is looked up from the
// single source of truth in `equipment.ts` (EXERCISE_EQUIPMENT_REQUIREMENTS)
// via `hasRequiredEquipment`. We deliberately do NOT duplicate equipment
// lists here anymore: keeping two separate places that both describe "what
// equipment does exercise X need" is exactly what caused them to drift out
// of sync and let forbidden equipment slip through.
const EXERCISE_ALTERNATIVES: Record<string, string[]> = {
  'Développé Couché': ['Développé Couché Haltères', 'Développé Couché Machine', 'Dips', 'Pompes'],
  'Développé Incliné': ['Développé Incliné Haltères', 'Développé Incliné Machine', 'Dips', 'Pompes Inclinées'],
  'Développé Incliné Haltères': ['Développé Incliné Machine', 'Dips', 'Pompes Déclinées', 'Pompes Inclinées'],
  'Développé Militaire': ['Développé Militaire Haltères', 'Landmine Press', 'Élévations Latérales', 'Développé Machine', 'Pompes Épaules'],
  'Développé Militaire Haltères': ['Développé Militaire', 'Landmine Press', 'Pompes Épaules'],
  'Squat Barre': ['Squat Goblet', 'Sandbag Squat', 'Landmine Squat', 'Leg Press', 'Squat Machine', 'Pistol Squat Assisté', 'Squat'],
  'Squat': ['Squat Goblet', 'Leg Press'],
  'Soulevé de Terre': ['Soulevé de Terre Trap Bar', 'Kettlebell Swing', 'Single Leg RDL', 'Hip Thrust', 'Pont Fessier (Glute Bridge)'],
  'Soulevé de Terre Roumain': ['Single Leg RDL', 'Hip Thrust', 'Pont Fessier (Glute Bridge)'],
  'Traction Pronation': ['Traction Assistée Élastique', 'Traction Supination', 'Traction Australienne', 'Lat Pulldown', 'Tirage Horizontal', 'Rowing Haltère Un Bras', 'Rowing Haltères Buste Penché', 'Rowing Kettlebell', 'Rowing sous Table'],
  'Traction Pronation Lestée': ['Traction Pronation', 'Traction Australienne', 'Lat Pulldown'],
  'Traction Supination': ['Traction Assistée Élastique', 'Traction Pronation', 'Traction Australienne', 'Lat Pulldown', 'Rowing Haltère Un Bras', 'Rowing Haltères Buste Penché', 'Rowing Kettlebell', 'Rowing sous Table'],
  'Traction Australienne': ['Tirage Horizontal', 'Lat Pulldown', 'Rowing sous Table'],
  'Leg Press': ['Squat Goblet', 'Fentes', 'Step Up'],
  'Tirage Horizontal': ['Tirage Horizontal Barre', 'Tirage Élastique Horizontal', 'Rowing Haltère Un Bras', 'Rowing Kettlebell', 'Rowing Landmine', 'Rowing sous Table'],
  'Tirage Horizontal Barre': ['Tirage Horizontal', 'Tirage Élastique Horizontal', 'Rowing Haltère Un Bras', 'Rowing Kettlebell', 'Rowing sous Table'],
  'Rowing Haltère Un Bras': ['Rowing Haltères Buste Penché', 'Renegade Row', 'Rowing Kettlebell', 'Tirage Horizontal'],
  'Dips': ['Pompes Serrées', 'Extension Triceps Poulie', 'Extension Triceps Haltère'],
  'Tirage Nuque Poulie': ['Lat Pulldown', 'Tirage Horizontal', 'Traction Pronation'],
  'Curl Barre': ['Curl Pupitre', 'Curl Biceps', 'Curl Concentré'],
  'Hip Thrust': ['Ischio Hip Thrust', 'Kettlebell Swing', 'Pont Fessier (Glute Bridge)'],
  'Mollets Debout': ['Calf Raise Machine'],
  'Leg Curl Assis': ['Nordic Hamstring', 'Single Leg RDL', 'Leg Curl Glissé'],
  'Leg Curl': ['Leg Curl Assis', 'Nordic Hamstring', 'Leg Curl Glissé'],
  'Leg Extension': ['Squat Goblet', 'Fentes'],
  'Step Up': ['Step Up Haltères', 'Fentes Marchées'],
  'Step Up Haltères': ['Step Up', 'Fentes Marchées'],
  'Fentes Marchées': ['Fentes', 'Step Up'],
  'Fentes Sautées': ['Squat Jump', 'Fentes'],
  'Single Leg RDL': ['Soulevé de Terre Roumain', 'Hip Thrust'],
  'Face Pull': ['Tirage Horizontal', 'Élévations Latérales'],
  'Russian Twist': ['Russian Twist Lesté'],
  'Medicine Ball Slam': ['Burpees', 'Squat Jump'],
  'Box Jump': ['Squat Jump', 'Fentes Sautées'],
  'Nordic Hamstring': ['Leg Curl Assis', 'Single Leg RDL'],
  'Ab Wheel Rollout': ['Gainage Planche', 'V-Up', 'Hollow Body Hold'],
  // Sandbag Carry is still equipment-gated (sac_sable) — without it, a
  // zero-equipment user previously lost the loaded-carry slot entirely.
  // Bear Crawl is the true bodyweight fallback (see equipment.ts comment).
  'Farmer Walk': ['Sandbag Carry', 'Bear Crawl'],
  'Shrugs': ['Shrugs Trap Bar', 'Shrugs Haltères'],
  'Thruster': ['Wall Ball Shot', 'Squat Goblet', 'Développé Militaire'],
  'Tirage Élastique Nage': ['Tirage Horizontal', 'Lat Pulldown'],
  // The following cardio/fonctionnel exercises are hardcoded directly into
  // several discipline templates (crossfit, boxe_anglaise, boxe_francaise,
  // kickboxing...) but each needs a single-purpose piece of gear (medicine
  // ball, jump rope, assault bike, battle ropes, punching bag, agility
  // cones) with no movement pattern of their own — exactly the same bug
  // class as the back-day fix: a user without that specific item silently
  // lost the entire cardio/conditioning slot of the session instead of
  // getting an equivalent bodyweight substitute.
  'Wall Ball Shot': ['Squat Jump', 'Burpees'],
  'Corde à Sauter Intervalles': ['Jumping Jacks'],
  'Jump Rope': ['Jumping Jacks'],
  'Assault Bike Intervalles': ['Burpees', 'Mountain Climber'],
  'Battle Rope Wave': ['Mountain Climber', 'Burpees'],
  'Punching Bag Combo (Boxe Anglaise)': ['Jab Cross', 'Hook Uppercut'],
  'Punching Bag Combo (Muay Thaï)': ['Jab Cross', 'Hook Uppercut', 'Kick Drill (Muay Thaï)'],
  'Punching Bag Combo (Kickboxing)': ['Jab Cross', 'Kick Drill (Kickboxing)'],
  'Slalom Cônes': ['Pas Chassés (Shuffle)'],
};

export const DISCIPLINES_SPORT = [
  { value: 'musculation', label: 'Musculation / Fitness' },
  { value: 'calisthenie', label: 'Calisthénie / Street Workout' },
  { value: 'football', label: 'Football' },
  { value: 'basketball', label: 'Basketball' },
  { value: 'tennis', label: 'Tennis / Padel' },
  { value: 'natation', label: 'Natation' },
  { value: 'running', label: 'Course à pied' },
  { value: 'cyclisme', label: 'Cyclisme / VTT' },
  { value: 'arts_martiaux', label: 'Arts Martiaux / MMA' },
  { value: 'boxe_anglaise', label: 'Boxe anglaise' },
  { value: 'boxe_thai', label: 'Boxe thaïlandaise (Muay Thaï)' },
  { value: 'boxe_francaise', label: 'Boxe française (Savate)' },
  { value: 'kickboxing', label: 'Kickboxing' },
  { value: 'rugby', label: 'Rugby' },
  { value: 'volleyball', label: 'Volleyball' },
  { value: 'escalade', label: 'Escalade' },
  { value: 'yoga_pilates', label: 'Yoga / Pilates' },
  { value: 'crossfit', label: 'CrossFit / Functional' },
  { value: 'athletisme', label: 'Athlétisme' },
  { value: 'handball', label: 'Handball' },
  { value: 'hockey', label: 'Hockey (gazon/glace)' },
  { value: 'badminton', label: 'Badminton' },
  { value: 'golf', label: 'Golf' },
  { value: 'aviron', label: 'Aviron' },
  { value: 'gymnastique', label: 'Gymnastique' },
  { value: 'ski', label: 'Ski (alpin/fond)' },
  { value: 'triathlon', label: 'Triathlon' },
  { value: 'danse', label: 'Danse' },
  { value: 'autre', label: 'Autre (préciser)' },
  { value: 'aucun', label: 'Pas de sport spécifique' },
];

export const OBJECTIFS_PAR_DISCIPLINE: Record<string, string[]> = {
  musculation: ['Prise de masse', 'Sèche / Définition', 'Force maximale', 'Endurance musculaire', 'Hypertrophie', 'Réathlétisation'],
  calisthenie: ['Premières tractions/dips', 'Force de traction', 'Skills (muscle-up, planche, lever)', 'Gainage avancé', 'Explosivité', 'Mobilité épaules/hanches'],
  football: ['Explosivité / Vitesse', 'Endurance terrain', 'Puissance dans les duels', 'Prévention blessures', 'Récupération'],
  basketball: ['Verticalité / Détente', 'Endurance terrain', 'Vitesse de déplacement', 'Force supérieure', 'Agilité'],
  tennis: ['Explosivité', 'Endurance match', 'Puissance bras/épaules', 'Vitesse de déplacement', 'Prévention blessures'],
  natation: ['Endurance eau', 'Puissance propulsion', 'Gainage / Core', 'Souplesse', 'Technique de nage'],
  running: ['Marathon', 'Semi-marathon', 'Trail', 'Vitesse / 5km', 'Endurance fondamentale', 'Récupération'],
  cyclisme: ['Endurance longue distance', 'Puissance en côte', 'Sprints', 'Gainage', 'VO2 max'],
  arts_martiaux: ['Puissance de frappe', 'Endurance combat', 'Explosivité', 'Souplesse', 'Force fonctionnelle'],
  boxe_anglaise: ['Puissance de frappe (poings)', 'Endurance rounds', 'Vitesse de bras', 'Jeu de jambes', 'Gainage'],
  boxe_thai: ['Puissance genoux/coudes', 'Force de clinch', 'Endurance combat', 'Mobilité de hanche', 'Solidité tibias/mollets'],
  boxe_francaise: ['Précision technique', 'Mobilité / Souplesse', 'Vitesse d\'exécution', 'Jeu de jambes', 'Gainage'],
  kickboxing: ['Puissance de frappe (poings/pieds)', 'Rotation de hanche', 'Endurance rounds', 'Explosivité', 'Gainage'],
  rugby: ['Puissance dans les contacts', 'Endurance terrain', 'Vitesse', 'Force en mêlée', 'Agilité'],
  volleyball: ['Détente verticale', 'Endurance match', 'Explosivité', 'Bras / Épaules', 'Agilité'],
  escalade: ['Force des doigts', 'Traction / Dos', 'Gainage', 'Souplesse', 'Endurance de la prise'],
  yoga_pilates: ['Souplesse', 'Gainage profond', 'Équilibre', 'Mobilité articulaire', 'Respiration'],
  crossfit: ['Conditionnement général', 'Force', 'Endurance cardio', 'Mobilité', 'Compétition'],
  athletisme: ['Vitesse / Sprint', 'Saut', 'Lancer', 'Endurance piste', 'Explosivité'],
  handball: ['Puissance de tir', 'Détente verticale', 'Endurance terrain', 'Puissance dans les duels', 'Agilité'],
  hockey: ['Vitesse de déplacement', 'Puissance dans les contacts', 'Endurance match', 'Force supérieure', 'Agilité'],
  badminton: ['Vitesse de déplacement', 'Explosivité', 'Endurance match', 'Puissance bras/épaules', 'Agilité'],
  golf: ['Puissance de rotation', 'Souplesse', 'Gainage / Core', 'Stabilité', 'Prévention blessures'],
  aviron: ['Endurance eau', 'Puissance de tirage', 'Gainage / Core', 'Force jambes', 'VO2 max'],
  gymnastique: ['Force relative', 'Souplesse', 'Gainage', 'Équilibre', 'Puissance explosive'],
  ski: ['Puissance jambes', 'Endurance cuisses', 'Équilibre', 'Gainage', 'Agilité'],
  triathlon: ['Endurance longue distance', 'VO2 max', 'Transition / Technique', 'Gainage', 'Récupération'],
  danse: ['Souplesse', 'Gainage profond', 'Équilibre', 'Endurance musculaire', 'Coordination'],
  autre: ['Performance générale', 'Force', 'Endurance', 'Explosivité', 'Souplesse', 'Gainage'],
  aucun: ['Perte de poids', 'Prise de masse', 'Santé générale', 'Force', 'Recomposition corporelle', 'Endurance'],
};

// ─────────────────────────────────────────────────────────────────────────────
// OBJECTIVE ARCHETYPES — the core of "l'objectif change vraiment le programme".
//
// Every discipline offers several objectifs (e.g. musculation: 'Force
// maximale', 'Hypertrophie', 'Endurance musculaire'...). Previously, picking
// a different objectif barely changed anything: the exercise list stayed
// identical, only set counts shifted slightly via the fitness-level pass.
// This classifies whichever objectifs the user picked into one shared
// "training archetype" (independent of discipline), which then drives BOTH:
//   1. Exercise selection (adjustForObjective, below) — swaps specific
//      exercises for archetype-appropriate variants (e.g. a max-strength
//      archetype prefers heavy barbell compounds; an endurance archetype
//      prefers higher-rep, shorter-rest, circuit-friendly variants).
//   2. Periodization (buildSemaines/appliquerProgression, below) — labels
//      phases with vocabulary that matches the archetype (e.g. endurance
//      sports use Base/Développement/Affûtage/Taper, not
//      Adaptation/Hypertrophie/Force/Décharge).
// A single shared classifier (rather than one table per discipline) scales
// to any number of disciplines/objectifs without combinatorial upkeep.
// ─────────────────────────────────────────────────────────────────────────────

type ObjectiveArchetype = 'force' | 'hypertrophie' | 'endurance' | 'explosivite' | 'prevention' | 'definition' | 'mobilite' | 'general';

function classifyObjective(objectif: string): ObjectiveArchetype {
  const o = objectif.toLowerCase();
  if (/force max|force en mêlée|force sup|force fonctionnelle|force jambes|force de tirage|puissance de tirage|^force$/.test(o)) return 'force';
  if (/hypertrophie|prise de masse/.test(o)) return 'hypertrophie';
  if (/endurance|cardio|vo2|marathon|semi-marathon|\btrail\b|conditionnement|fondamentale|longue distance|piste|cuisses/.test(o)) return 'endurance';
  if (/explosivité|puissance|vitesse|détente|verticalité|\bsprint\b|\bsaut\b|réactivité|rotation/.test(o)) return 'explosivite';
  if (/prévention|réathlétisation|stabilité|transition/.test(o)) return 'prevention';
  if (/sèche|définition|perte de poids|recomposition/.test(o)) return 'definition';
  if (/souplesse|mobilité|gainage|équilibre|respiration|technique|coordination|récupération/.test(o)) return 'mobilite';
  return 'general';
}

// Picks the dominant archetype among the objectifs the user selected
// (majority vote, ties broken by the order they were selected in — so the
// first-picked objectif wins ties, matching user intent/priority).
function determineArchetype(objectifs: string[]): ObjectiveArchetype {
  if (objectifs.length === 0) return 'general';
  const archetypes = objectifs.map(classifyObjective);
  const counts: Partial<Record<ObjectiveArchetype, number>> = {};
  for (const a of archetypes) counts[a] = (counts[a] ?? 0) + 1;
  const maxCount = Math.max(...archetypes.map(a => counts[a]!));
  return archetypes.find(a => counts[a] === maxCount) ?? 'general';
}

// Curated exercise swaps per archetype: base template exercise name ->
// archetype-appropriate variant. Kept intentionally small and high-value
// (compound lifts and the most frequently templated exercises) rather than
// exhaustive — the equipment-driven substitution system already handles
// everything else, and a swap here is only applied if the target is
// actually equipment-compatible for the user (checked in adjustForObjective).
const ARCHETYPE_EXERCISE_SWAPS: Partial<Record<ObjectiveArchetype, Record<string, string>>> = {
  force: {
    'Squat Goblet': 'Squat Barre',
    'Squat': 'Squat Barre',
    'Leg Press': 'Squat Barre',
    'Pompes': 'Développé Couché',
    'Développé Couché Haltères': 'Développé Couché',
    'Soulevé de Terre Roumain': 'Soulevé de Terre',
    'Kettlebell Swing': 'Soulevé de Terre',
    'Traction Australienne': 'Traction Pronation Lestée',
    'Traction Pronation': 'Traction Pronation Lestée',
  },
  endurance: {
    'Squat Barre': 'Squat Goblet',
    'Leg Press': 'Squat Goblet',
    'Développé Couché': 'Pompes',
    'Soulevé de Terre': 'Kettlebell Swing',
    'Traction Pronation Lestée': 'Traction Pronation',
    'Fentes': 'Fentes Marchées',
  },
  explosivite: {
    'Leg Press': 'Box Jump',
    'Squat Goblet': 'Squat Jump',
    'Fentes': 'Fentes Sautées',
    'Fentes Marchées': 'Fentes Sautées',
  },
  definition: {
    'Squat Barre': 'Squat Goblet',
    'Leg Press': 'Fentes',
    'Développé Couché': 'Pompes',
  },
  prevention: {
    'Squat Barre': 'Squat Goblet',
    'Soulevé de Terre': 'Soulevé de Terre Roumain',
    'Développé Couché': 'Développé Couché Haltères',
    'Fentes Sautées': 'Fentes Marchées',
    'Squat Jump': 'Squat Goblet',
    'Traction Pronation Lestée': 'Traction Pronation',
  },
};

// Adjusts an exercise's reps/rest to its ROLE in the session for the chosen
// objective (see programCoaching.getRepScheme). The old version gave every
// plain rep range the same recipe — lateral raises at 4-6 reps in a force
// program, heavy squats at 15-20 in an endurance one. Bodyweight exercises
// keep their template reps (load can't be adjusted, only reps).
function applyRoleScheme(ex: Exercice, ctx: GenContext): Exercice {
  if (!ctx.applySchemes || isDurationBasedReps(ex.reps)) return ex;
  const meta = getExerciseMeta(ex.name);
  const scheme = getRepScheme(ex.name, ctx.archetype, ctx.level);
  if (!scheme) return ex;
  const reps = meta.tier === 'pdc' ? ex.reps : applySchemeToReps(ex.reps, scheme);
  return { ...ex, reps, rest_seconds: clampRest(ex.rest_seconds, scheme) };
}

// Makes the chosen objectif(s) actually change which exercises appear, not
// just how many reps/how much rest. Applies the archetype's curated swap (if
// equipment-compatible AND within the person's level), falling back to the
// substitution chain when needed, then the role-based rep/rest scheme.
function adjustForObjective(exercises: Exercice[], objectifs: string[], userEquipment: string[]): Exercice[] {
  const ctx = currentContext(userEquipment);
  const archetype = determineArchetype(objectifs);
  const swaps = ARCHETYPE_EXERCISE_SWAPS[archetype] ?? {};
  const allNames = new Set(exercises.map(e => e.name));
  const modified: Exercice[] = [];

  for (const ex of exercises) {
    let name = ex.name;
    const swapTarget = swaps[ex.name];
    if (
      swapTarget && swapTarget !== ex.name && !allNames.has(swapTarget) &&
      hasRequiredEquipment(swapTarget, userEquipment) &&
      getExerciseMeta(swapTarget).difficulty <= ctx.maxDifficulty &&
      !ctx.excluded.has(swapTarget.toLowerCase())
    ) {
      name = swapTarget;
    }

    let modifiedEx: Exercice = name === ex.name ? { ...ex } : renameExercise(ex, name);

    if (!hasRequiredEquipment(modifiedEx.name, userEquipment) || (modifiedEx.name !== ex.name && allNames.has(modifiedEx.name))) {
      const alt = findAlternativeExercise(modifiedEx.name, userEquipment, allNames);
      if (alt) {
        modifiedEx = renameExercise(modifiedEx, alt);
      } else if (!hasRequiredEquipment(modifiedEx.name, userEquipment)) {
        modifiedEx = { ...ex }; // keep original rather than lose the slot entirely
      }
    }

    modifiedEx = applyRoleScheme(withForcedDuration(modifiedEx), ctx);
    allNames.delete(ex.name);
    allNames.add(modifiedEx.name);
    modified.push(modifiedEx);
  }

  const seen = new Set<string>();
  const result = modified.filter(ex => {
    if (seen.has(ex.name)) return false;
    seen.add(ex.name);
    return true;
  });
  return result.length > 0 ? result : exercises;
}

// Some exercises (cardio machines, continuous mobility blocks) are expressed
// as a single continuous duration in `reps`, e.g. "18 min", "10 min" — not as
// repeated sets. Volume-adjustment logic (periodization, fitness-level scaling,
// time-fitting) must never mechanically bump/floor their `sets` field, or a
// prescription like "1 x 18 min" silently turns into "2 x 18 min" (i.e. asking
// the user to do twice the intended cardio time) without the displayed time
// budget actually accounting for it.
function isDurationBasedReps(reps: string): boolean {
  return /\d+\s*min\b/i.test(reps);
}

// Phase vocabulary per archetype — an endurance athlete's block is
// conventionally described as Base/Développement/Affûtage/Taper, not
// "Hypertrophie/Force" (bodybuilding vocabulary that doesn't mean anything
// for a marathon plan). Falls back to the classic strength-training
// vocabulary for anything else.
const PHASE_LABELS: Record<ObjectiveArchetype, [string, string, string, string]> = {
  force: ['Adaptation', 'Volume', 'Force Maximale', 'Décharge'],
  hypertrophie: ['Adaptation', 'Hypertrophie', 'Intensification', 'Décharge'],
  endurance: ['Base', 'Développement', 'Affûtage', 'Taper'],
  explosivite: ['Adaptation', 'Puissance', 'Explosivité Max', 'Décharge'],
  prevention: ['Réadaptation', 'Renforcement', 'Stabilisation', 'Consolidation'],
  definition: ['Adaptation', 'Métabolique', 'Intensité', 'Décharge'],
  mobilite: ['Découverte', 'Approfondissement', 'Maîtrise', 'Intégration'],
  general: ['Adaptation', 'Hypertrophie', 'Force', 'Décharge'],
};

// Maps a 0-based week index to one of 4 phases, proportionally to the
// program's actual total duration — instead of the previous hardcoded
// "week <= 2 / <= 4 / <= 6" thresholds, which silently broke for anything
// other than an 8-week program (e.g. a 12-week plan spent its last SIX
// weeks in "Décharge", and a 4-week plan never reached "Force" at all).
// The deload/taper is always the final ~1/7th of the program (min 1 week,
// skipped entirely for very short programs of 3 weeks or less).
function phaseForWeek(weekIndex: number, totalWeeks: number): 0 | 1 | 2 | 3 {
  const total = Math.max(1, totalWeeks);
  if (total <= 3) {
    // Too short for a real deload — just ramp Adaptation -> Build -> Peak.
    const adapt = Math.max(1, Math.round(total / 3));
    if (weekIndex < adapt) return 0;
    if (weekIndex < total - 1 || total === adapt) return 1;
    return 2;
  }
  const deloadWeeks = Math.max(1, Math.round(total / 7));
  const remaining = total - deloadWeeks;
  const adaptWeeks = Math.max(1, Math.round(remaining * 0.30));
  const buildWeeks = Math.max(1, Math.round(remaining * 0.35));
  if (weekIndex >= remaining) return 3;
  if (weekIndex < adaptWeeks) return 0;
  if (weekIndex < adaptWeeks + buildWeeks) return 1;
  return 2;
}

// Recalculates a session's duration the same way the main constraints
// pipeline does (step 6 in creerProgramme) — exercise time plus a fixed
// warmup/cooldown buffer. Exposed so appliquerProgression can keep
// duration_minutes honest after changing set counts per phase.
function recalculateSessionDuration(exercises: Exercice[]): number {
  const exSeconds = exercises.reduce((sum, ex) =>
    sum + calculateExerciseTimeSeconds(ex.sets, ex.reps, ex.rest_seconds), 0);
  return Math.round((exSeconds + 8 * 60) / 60); // +8min warmup/cooldown, matches step 6
}

// Exercises whose name suggests a compound/multi-joint movement — used to
// decide which exercises carry a peak week's extra volume (see
// appliquerProgression) instead of bumping every exercise uniformly, which
// is what used to make peak weeks overshoot the requested session duration.
const COMPOUND_KEYWORDS = [
  'squat', 'soulevé', 'deadlift', 'développé', 'bench', 'presse', 'press',
  'traction', 'tirage', 'rowing', 'fente', 'hip thrust', 'clean', 'snatch',
  'thruster', 'pompes',
];
function isCompoundExercise(name: string): boolean {
  const lower = name.toLowerCase();
  return COMPOUND_KEYWORDS.some(kw => lower.includes(kw));
}

function appliquerProgression(sessions: Seance[], phase: 0 | 1 | 2 | 3, weekInPhase = 0): Seance[] {
  // Real week-to-week progressive overload within a block, on top of the
  // phase-level jump: every 2 weeks spent in the same "base" or "pic" block,
  // priority movements (compound lifts, or everything if a session has no
  // clear compound) gain one more set, capped at +2 so a long block doesn't
  // snowball out of a sensible volume. Adaptation/deload blocks stay flat —
  // they're deliberately about consolidating, not progressing.
  const weeklyBump = (phase === 1 || phase === 2) ? Math.min(2, Math.floor(weekInPhase / 2)) : 0;
  return sessions.map(s => {
    const hasCompound = s.exercises.some(ex => isCompoundExercise(ex.name));
    const exercises = s.exercises.map(ex => {
      // isDurationBasedReps only matches "X min" — a handful of single,
      // unbroken continuous-practice blocks (e.g. "Warrior Flow (5 min)",
      // sets: 1) where "doing 2 sets of it" isn't a coherent idea, so these
      // are deliberately left untouched by every branch below. This does
      // NOT affect isometric holds like "45s" Gainage Planche — those don't
      // match the "min" pattern either, so they were never caught by this
      // guard in the first place and progress normally like any other
      // exercise, exactly as intended.
      if (isDurationBasedReps(ex.reps)) return ex;
      if (phase === 0) return { ...ex, sets: Math.max(estPrincipal(ex.name) ? seriesMiniPrincipal(phase) : 2, ex.sets - 1) }; // adaptation
      // Décharge : environ 40 % de séries en moins, charges presque
      // inchangées (consensus Bell et al. 2023 : on baisse surtout le volume).
      // Avant, c'était une série de moins, soit à peine 10 à 15 % sous le pic.
      if (phase === 3) return { ...ex, sets: Math.max(estPrincipal(ex.name) ? seriesMiniPrincipal(phase) : 1, Math.round(ex.sets * 0.6)) };
      const isPriority = !hasCompound || isCompoundExercise(ex.name);
      if (phase === 2) {
        // Peak: concentrate the extra volume (base bump + weekly bump) on
        // primary/compound movements rather than bumping every exercise
        // uniformly. Sessions with no clearly compound movement (mobility,
        // yoga...) fall back to bumping everything so they still progress.
        return isPriority ? { ...ex, sets: Math.min(setCapFor(ex.name), ex.sets + 1 + weeklyBump) } : ex;
      }
      if (phase === 1 && weeklyBump > 0 && isPriority) {
        return { ...ex, sets: Math.min(setCapFor(ex.name), ex.sets + weeklyBump) };
      }
      return ex; // phase 1, first couple weeks: baseline, unchanged
    });
    return { ...s, exercises, duration_minutes: recalculateSessionDuration(exercises) };
  });
}

// Re-fits a periodized week's session back to the user's requested session
// duration. The correction order is deliberately chosen to preserve what
// periodization is trying to achieve rather than silently cancel it out:
//
//   Too LONG (typically a peak week that legitimately added sets):
//     1. Compress rest first — bounded to never drop below 70% of the
//        exercise's own starting rest for this pass, so recovery never
//        falls to an unsafe level regardless of how long it started.
//     2. Still too long → trim the least-prioritized (last) exercise rather
//        than undo the added sets. This is "change the exercises" as the
//        lever, not "shrink every set count back to baseline".
//     3. Still too long (very tight time budget) → reduce sets as an
//        absolute last resort. This guarantees the time constraint always
//        wins, even if it costs some of the intended volume increase.
//
//   Too SHORT (typically an adaptation/deload week that legitimately
//   removed sets): add rest back before adding sets back — more recovery
//   fits exactly those lighter phases, whereas silently re-adding sets
//   would cancel the phase's reduced-volume intent.
const LIGHT_PHASE_MOBILITY: Exercice[] = [
  { name: 'Rotation Thoracique', sets: 2, reps: '10 par côté', rest_seconds: 15 },
  { name: 'Étirements Psoas', sets: 2, reps: '30s par côté', rest_seconds: 15 },
  { name: 'Cat-Cow', sets: 2, reps: '10', rest_seconds: 15 },
  { name: 'Étirements Poitrine', sets: 2, reps: '30s', rest_seconds: 15 },
  { name: 'Étirements Ischio-Jambiers (toucher orteils)', sets: 2, reps: '30s', rest_seconds: 15 },
];

/**
 * Retour au calme choisi selon ce que la séance a travaillé : hanches et
 * ischios après les jambes, poitrine et haut du dos après la poussée,
 * colonne après le tirage. Avant, chaque séance de chaque programme finissait
 * par la même rotation thoracique et le même étirement du psoas.
 */
function mobiliteSelonSeance(exercises: Exercice[]): Exercice[] {
  const poids: Partial<Record<VolumeMuscle, number>> = {};
  for (const e of exercises) {
    const m = getExerciseMeta(e.name).primary[0];
    if (m) poids[m] = (poids[m] ?? 0) + e.sets;
  }
  const p = (...ms: VolumeMuscle[]) => ms.reduce((n, m) => n + (poids[m] ?? 0), 0);
  const jambes = p('Quadriceps', 'Ischio-jambiers', 'Fessiers', 'Mollets');
  const poussee = p('Pectoraux', 'Épaules', 'Triceps');
  const tirage = p('Dos', 'Biceps', 'Trapèzes');
  const parNom = (n: string) => LIGHT_PHASE_MOBILITY.find(m => m.name === n)!;
  const ordre: string[] = [];
  const groupes = [
    { v: jambes, noms: ['Étirements Psoas', 'Étirements Ischio-Jambiers (toucher orteils)'] },
    { v: poussee, noms: ['Étirements Poitrine', 'Rotation Thoracique'] },
    { v: tirage, noms: ['Cat-Cow', 'Rotation Thoracique'] },
  ].sort((a, b) => b.v - a.v);
  // Séance complète : un étirement pour chacun des deux groupes dominants.
  if (groupes[1].v >= groupes[0].v * 0.6) ordre.push(groupes[0].noms[0], groupes[1].noms[0], groupes[0].noms[1], groupes[1].noms[1]);
  else ordre.push(...groupes[0].noms, groupes[1].noms[0]);
  return [...new Set(ordre)].map(parNom);
}

/** Optionnel : empêche le recalage de durée d'ajouter des séries à un
 * muscle déjà à son plafond de la semaine (le temps libre part alors en
 * repos ou en cardio doux). */
interface GardeVolume {
  peutAjouter: (name: string) => boolean;
  ajoute: (name: string) => void;
  /** Vrai si un muscle principal de l'exercice est encore sous le bas de
   * sa fourchette de la semaine. */
  manque?: (name: string) => boolean;
}

/**
 * Ordre final d'une séance de musculation : pliométrie, mouvements
 * principaux, secondaires, puis accessoires (ceux d'un point faible en
 * premier), gainage, cardio en fin de séance et retour au calme. Avant,
 * les exercices ajoutés pour compléter une séance arrivaient après le
 * gainage (un squat goblet après le dead bug) et un point faible pouvait
 * s'intercaler entre deux tirages lourds.
 */
function ordonnerSeance(exercises: Exercice[]): Exercice[] {
  const rang = (e: Exercice): number => {
    const role = getExerciseMeta(e.name).role;
    switch (role) {
      case 'plio': return 0;
      case 'principal': return 1;
      case 'secondaire': return 2;
      case 'isolation':
      case 'prehension':
      case 'technique':
        return visePointFaible(e.name) ? 3 : 4;
      case 'cardio': return isDurationBasedReps(e.reps) ? 6 : 4;
      case 'core': return 5;
      case 'mobilite': return 7;
      default: return 4;
    }
  };
  return exercises
    .map((e, i) => ({ e, i, r: rang(e) }))
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .map(({ e }) => e);
}

/**
 * Rapproche les durées des séances d'une même semaine. Le plafond de volume
 * hebdomadaire coupait certaines séances et pas d'autres : sur 6 jours pour
 * 75 minutes demandées, un jour de tirage durait 45 minutes et un jour de
 * jambes 68. On déplace une série d'une séance longue vers une séance courte
 * quand les deux ont un exercice pour le même muscle principal : le volume
 * de la semaine ne change pas, seule sa répartition change. Les mouvements
 * principaux ne cèdent jamais de séries.
 */
function equilibrerDurees(sessions: Seance[], dureeMax: number): Seance[] {
  const out = sessions.map(s => ({ ...s, exercises: s.exercises.map(e => ({ ...e })) }));
  const duree = (s: Seance) => recalculateSessionDuration(s.exercises);
  const ECART_TOLERE = 8;
  for (let n = 0; n < 60; n++) {
    const tri = out.map(s => ({ s, d: duree(s) })).sort((a, b) => b.d - a.d);
    let fait = false;
    for (const longue of tri) {
      for (const courte of [...tri].reverse()) {
        if (longue.d - courte.d <= ECART_TOLERE) break;
        const donneurs = longue.s.exercises.filter(e => {
          const role = getExerciseMeta(e.name).role;
          return !isDurationBasedReps(e.reps) && role !== 'principal' && role !== 'core' && role !== 'mobilite' && role !== 'cardio' &&
            e.sets > MIN_SETS_BY_ROLE[role];
        });
        for (const d of donneurs) {
          const md = getExerciseMeta(d.name);
          if (!md.primary[0]) continue;
          // Mêmes muscles travaillés (principaux et secondaires), pour que le
          // volume de chaque muscle sur la semaine reste exactement le même.
          const memesMuscles = (n: string) => {
            const m = getExerciseMeta(n);
            return m.primary.length === md.primary.length && m.primary.every(x => md.primary.includes(x)) &&
              m.secondary.every(x => md.secondary.includes(x) || md.primary.includes(x));
          };
          const receveur = courte.s.exercises
            .filter(e => !isDurationBasedReps(e.reps) && memesMuscles(e.name) &&
              e.sets < setCapFor(e.name) && sousPrincipalSeance(courte.s.exercises, e))
            .sort((a, b) => a.sets - b.sets)[0];
          if (!receveur) continue;
          receveur.sets += 1;
          if (duree(courte.s) > dureeMax) { receveur.sets -= 1; continue; }
          d.sets -= 1;
          fait = true;
          break;
        }
        if (fait) break;
      }
      if (fait) break;
    }
    if (!fait) break;
  }
  return out;
}

/** Dernière passe : si le plafond de la semaine a retiré une série au
 * mouvement principal, l'accessoire qui le dépasse redescend à son niveau. */
function accessoiresSousPrincipal(exercises: Exercice[]): Exercice[] {
  const maxP = exercises.filter(e => estPrincipal(e.name)).reduce((m, e) => Math.max(m, e.sets), 0);
  if (maxP === 0) return exercises;
  return exercises.map(e => {
    const role = getExerciseMeta(e.name).role;
    const accessoire = role === 'secondaire' || role === 'isolation' || role === 'prehension';
    return accessoire && e.sets > maxP ? { ...e, sets: maxP } : e;
  });
}

/** Un accessoire ne dépasse jamais le mouvement principal de la séance
 * (voir protegerPrincipaux). */
function sousPrincipalSeance(exercises: Exercice[], ex: Exercice): boolean {
  const maxPrincipal = exercises.filter(e => estPrincipal(e.name)).reduce((m, e) => Math.max(m, e.sets), 0);
  return maxPrincipal === 0 || estPrincipal(ex.name) || ex.sets + 1 <= maxPrincipal;
}

function refitPeriodizedSession(session: Seance, targetMinutes: number, isLightPhase = false, garde?: GardeVolume, decharge = false): Seance {
  const warmupSeconds = 5 * 60;
  const cooldownSeconds = 3 * 60;
  const availableSeconds = targetMinutes * 60 - warmupSeconds - cooldownSeconds;
  const toleranceSeconds = 2 * 60;
  const MAX_STEPS = 300;
  const MIN_EXERCISES = 3;

  const exercises = session.exercises.map(ex => ({ ...ex }));
  const restFloors = exercises.map(ex => Math.max(restFloor(ex.name), Math.round(ex.rest_seconds * 0.7 / 5) * 5));
  const recompute = () => exercises.reduce((sum, ex) =>
    sum + calculateExerciseTimeSeconds(ex.sets, ex.reps, ex.rest_seconds), 0);
  let currentSeconds = recompute();
  let mobilityAdded = 0;
  let finisherTried = false;
  // Exercices qu'on peut retirer quand la séance est trop longue. Jamais le
  // seul exercice d'un grand groupe musculaire dans la séance : en semaine
  // d'intensification (4 séries au lieu de 3), une séance de 30 minutes
  // perdait son squat goblet, et les quadriceps tombaient à zéro pour la
  // semaine. Dans ce cas on enlève plutôt des séries.
  const GRANDS_GROUPES: VolumeMuscle[] = ['Pectoraux', 'Dos', 'Quadriceps', 'Ischio-jambiers', 'Fessiers'];
  const retirables = () => {
    const coreLeft = exercises.filter(e => isCoreExercise(e.name)).length;
    const seul = (e: Exercice) => {
      const m = getExerciseMeta(e.name).primary[0];
      return !!m && GRANDS_GROUPES.includes(m) && !exercises.some(o => o !== e && getExerciseMeta(o.name).primary[0] === m);
    };
    return exercises
      .map((e, i) => ({ e, i }))
      .filter(({ e }) => getExerciseMeta(e.name).role !== 'principal' && !(isCoreExercise(e.name) && coreLeft === 1) && !seul(e))
      .sort((a, b) => Number(visePointFaible(a.e.name)) - Number(visePointFaible(b.e.name)) || ROLE_PRIORITY[getExerciseMeta(b.e.name).role] - ROLE_PRIORITY[getExerciseMeta(a.e.name).role] || b.i - a.i);
  };

  for (let step = 0; step < MAX_STEPS; step++) {
    const diff = currentSeconds - availableSeconds;
    if (Math.abs(diff) <= toleranceSeconds) break;

    if (diff > 0) {
      const compressible = exercises.filter((ex, i) => !isDurationBasedReps(ex.reps) && ex.rest_seconds > restFloors[i]);
      if (compressible.length > 0) {
        compressible.sort((a, b) => b.rest_seconds - a.rest_seconds);
        const target = compressible[0];
        const idx = exercises.indexOf(target);
        target.rest_seconds = Math.max(restFloors[idx], target.rest_seconds - 15);
      } else if (exercises.length > MIN_EXERCISES && retirables().length > 0) {
        // Same reasoning as adjustSessionForTime: don't blindly pop the
        // last exercise (core is almost always templated last) — trim the
        // last non-core one first, and only fall back to removing core if
        // nothing else is left.
        // Least important exercise first (isolation/mobility, then extra
        // core...), never the main lift; keeps one core exercise if possible.
        const idxToRemove = retirables()[0].i;
        restFloors.splice(idxToRemove, 1);
        exercises.splice(idxToRemove, 1);
      } else {
        const plancher = (ex: Exercice) => (estPrincipal(ex.name) ? seriesMiniPrincipal(decharge ? 3 : 1) : decharge ? 1 : 2);
        let adjustable = exercises.filter(ex => !isDurationBasedReps(ex.reps) && ex.sets > plancher(ex));
        // Séance très courte (20 min) : le temps passe avant les 3 séries du
        // mouvement principal, qui peut alors descendre à 2.
        if (adjustable.length === 0) adjustable = exercises.filter(ex => !isDurationBasedReps(ex.reps) && ex.sets > 2);
        if (adjustable.length > 0) {
          adjustable.sort((a, b) => Number(estPrincipal(a.name)) - Number(estPrincipal(b.name)) || Number(visePointFaible(a.name)) - Number(visePointFaible(b.name)) || b.sets - a.sets);
          adjustable[0].sets -= 1;
        } else {
          // Last resort: reduce the round count of a duration-based drill
          // (e.g. 6 rounds of "2 min (round)" -> 5 rounds). A shorter
          // combat-sports session realistically means fewer rounds, not
          // shorter rounds or no rest between them — round length and
          // rest are technique/recovery constants; round COUNT is the one
          // thing that legitimately scales down with less time available.
          const roundBased = exercises.filter(ex => isDurationBasedReps(ex.reps) && ex.sets > 1);
          if (roundBased.length > 0) {
            roundBased.sort((a, b) => b.sets - a.sets);
            roundBased[0].sets -= 1;
          } else {
            // Plus rien à réduire : on retire quand même le moins important.
            const dernier = exercises
              .map((e, i) => ({ e, i }))
              .filter(({ e }) => getExerciseMeta(e.name).role !== 'principal')
              .sort((a, b) => ROLE_PRIORITY[getExerciseMeta(b.e.name).role] - ROLE_PRIORITY[getExerciseMeta(a.e.name).role] || b.i - a.i)[0];
            if (!dernier || exercises.length <= MIN_EXERCISES) break;
            restFloors.splice(dernier.i, 1);
            exercises.splice(dernier.i, 1);
          }
        }
      }
    } else {
      // In a light phase (adaptation/deload), give rest a much bigger
      // window to absorb the shortfall (up to 240s instead of 180s) before
      // ever falling back to re-adding sets — the session must still hit
      // the user's requested duration (that guarantee is absolute and
      // tested), but preserving as much of the volume reduction as
      // possible means leaning on "more recovery" rather than "more work"
      // to fill the extra time in a lighter week.
      // Light weeks (adaptation/deload): fill spare time with mobility work
      // first — what a coach actually adds when volume drops — instead of
      // stretching every rest period to 3-4 minutes.
      if (isLightPhase && mobilityAdded < 2) {
        const ctx = currentContext([]);
        const used = new Set(exercises.map(e => e.name));
        const mob = mobiliteSelonSeance(exercises).find(m => !used.has(m.name) && !ctx.excluded.has(m.name.toLowerCase())
          && !isHealthSensitive(m.name, ctx.healthCategories, ctx.ageCaution));
        mobilityAdded++;
        if (mob) {
          exercises.push({ ...mob, instructions: getGenericInstructions(mob.name, mob.sets, mob.reps, mob.rest_seconds) });
          restFloors.push(mob.rest_seconds);
          currentSeconds = recompute();
          continue;
        }
      }
      // Rest ceilings by role (a plank never needs 3 minutes of rest), a bit
      // more generous in light weeks.
      const restCap = (ex: Exercice) => restCeiling(ex.name) + (isLightPhase ? 15 : 0);
      // Les étirements gardent 15 s entre deux séries : rallonger leur repos
      // ne sert à rien.
      const restRoom = exercises.filter(ex => !isDurationBasedReps(ex.reps) && getExerciseMeta(ex.name).role !== 'mobilite' && ex.rest_seconds < restCap(ex));
      // Il reste du temps et un muscle n'a pas son volume minimum : une
      // série en plus pour lui avant d'allonger les repos. Avant, le temps
      // libre partait d'abord en repos (3 min 45 sur un développé en sèche)
      // pendant que les quadriceps restaient sous leur minimum.
      const manquants = !decharge && garde?.manque
        ? exercises.filter(ex => !isDurationBasedReps(ex.reps) && ex.sets < setCapFor(ex.name) && garde.manque!(ex.name) && garde.peutAjouter(ex.name) && sousPrincipalSeance(exercises, ex))
        : [];
      if (manquants.length > 0) {
        manquants.sort((a, b) => a.sets - b.sets || ROLE_PRIORITY[getExerciseMeta(a.name).role] - ROLE_PRIORITY[getExerciseMeta(b.name).role]);
        manquants[0].sets += 1;
        garde!.ajoute(manquants[0].name);
      } else if (decharge && garde) {
        // Semaine de décharge : la séance est plus courte, c'est le but. On
        // ne rajoute ni les séries qu'on vient d'enlever, ni des repos à
        // rallonge pour faire durer.
        break;
      } else if (restRoom.length > 0) {
        restRoom.sort((a, b) => a.rest_seconds - b.rest_seconds);
        restRoom[0].rest_seconds += 15;
      } else {
        const adjustable = exercises.filter(ex => !isDurationBasedReps(ex.reps) && getExerciseMeta(ex.name).role !== 'mobilite' && ex.sets < setCapFor(ex.name) && sousPrincipalSeance(exercises, ex) && (!garde || garde.peutAjouter(ex.name)));
        if (adjustable.length > 0) {
          adjustable.sort((a, b) => (a.sets + ROLE_PRIORITY[getExerciseMeta(a.name).role]) - (b.sets + ROLE_PRIORITY[getExerciseMeta(b.name).role]));
          adjustable[0].sets += 1;
          garde?.ajoute(adjustable[0].name);
        } else if (garde) {
          // La durée demandée est un maximum, pas un objectif : quand chaque
          // muscle a son volume de la semaine, la séance s'arrête là plutôt
          // que de se remplir de cardio ou de repos à rallonge.
          break;
        } else if (!finisherTried) {
          // Very long sessions: a low-impact cardio block sized to what's left.
          finisherTried = true;
          const ctx = currentContext([]);
          if (!exercises.some(e => getExerciseMeta(e.name).role === 'cardio' && isDurationBasedReps(e.reps))) {
            const minutes = Math.max(5, Math.min(30, Math.round((availableSeconds - currentSeconds) / 60)));
            const fin = pickFinisher(ctx, new Set(exercises.map(e => e.name)), minutes);
            if (fin) { exercises.push(fin); restFloors.push(0); }
          }
        } else {
          const anyRoom = exercises.filter(ex => !isDurationBasedReps(ex.reps) && ex.sets < 6);
          const longer = exercises.filter(ex => !isDurationBasedReps(ex.reps) && ex.rest_seconds < 300);
          if (anyRoom.length > 0) { anyRoom.sort((a, b) => a.sets - b.sets); anyRoom[0].sets += 1; }
          else if (longer.length > 0) { longer.sort((a, b) => a.rest_seconds - b.rest_seconds); longer[0].rest_seconds += 15; }
          else break;
        }
      }
    }
    currentSeconds = recompute();
  }

  return {
    ...session,
    exercises,
    duration_minutes: Math.round((currentSeconds + warmupSeconds + cooldownSeconds) / 60),
  };
}

// Pre-computes, for every week of the program, which phase it falls in AND
// its position within that phase's block (0 = first week of the block).
// phaseForWeek() alone only tells you the phase; without tracking the
// in-block position, every week inside the same block would look byte-for-
// byte identical (see appliquerProgression's weeklyBump).
function computePhaseSchedule(totalWeeks: number): { phase: 0 | 1 | 2 | 3; weekInPhase: number }[] {
  const schedule: { phase: 0 | 1 | 2 | 3; weekInPhase: number }[] = [];
  let currentPhase: 0 | 1 | 2 | 3 | -1 = -1;
  let weekInPhase = 0;
  for (let i = 0; i < totalWeeks; i++) {
    const phase = phaseForWeek(i, totalWeeks);
    weekInPhase = phase === currentPhase ? weekInPhase + 1 : 0;
    currentPhase = phase;
    schedule.push({ phase, weekInPhase });
  }
  return schedule;
}

// How often (in weeks) each exercise slot rotates to a different
// equipment-compatible variant of the same movement pattern — e.g. Pull
// day's row goes Tirage Horizontal Barre (weeks 1-2) -> Rowing Haltère Un
// Bras (weeks 3-4) -> Traction Australienne (weeks 5-6), rather than
// showing the exact same exercise names for the program's entire duration.
const EXERCISE_ROTATION_PERIOD_WEEKS = 2;

// A handful of exercises are ALWAYS a continuous timed hold, never a rep
// count, regardless of what they replace during pattern rotation — Deadhang
// is grouped in the tirage_vertical pattern (for equipment-alternative
// purposes) alongside genuinely rep-based pulls like Traction Pronation,
// but it must never inherit a rep range like "12-15" from the exercise it's
// swapped in for: there's no such thing as "12 to 15 deadhangs". Whenever
// one of these gets picked as a substitute, its reps are forced to a
// sensible default duration instead of carrying over an incompatible
// rep-count format.
const FORCED_DURATION_REPS: Record<string, string> = {
  'Deadhang': '30s',
};

function withForcedDuration(ex: Exercice): Exercice {
  const forced = FORCED_DURATION_REPS[ex.name];
  if (!forced) return ex;
  if (/\d+\s*(min|s)\b/i.test(ex.reps)) return ex; // already a real duration — leave it (e.g. already varied)
  return { ...ex, reps: forced };
}

// Small deterministic string hash, used to turn (seed, exercise name, slot
// index) into a stable-but-well-spread starting offset into that exercise's
// alternatives pool. Deterministic FOR A GIVEN SEED (so re-rendering the
// same generated program is stable), but the seed itself is randomised once
// per program generation (see buildSemaines below) — so two different
// generations of the very same discipline/frequency genuinely start from
// different variants instead of always producing the exact same
// substitutions, which is what a pure `phase` index would do.
function hashSeed(seed: number, name: string, idx: number): number {
  let h = (seed + idx * 97) >>> 0;
  for (let i = 0; i < name.length; i++) h = (Math.imul(h, 31) + name.charCodeAt(i)) >>> 0;
  return h;
}

// Gives each session a varied, equipment-compatible rotation of its
// exercises across the program's weeks, instead of showing the exact same
// exercise names every single week for the whole program.
//   - Adaptation and deload blocks stay on the original template exercise:
//     familiarity matters most right when a block starts, or when
//     consolidating technique before the next one begins.
//   - Build and peak blocks rotate every EXERCISE_ROTATION_PERIOD_WEEKS
//     weeks through every equipment-compatible variant of that exercise's
//     movement pattern — e.g. a Pull day's row moves through Tirage
//     Horizontal Barre / Rowing Haltère Un Bras / Rowing Élastique /
//     Traction Australienne over the course of a program, rather than
//     picking at most one alternative for the program's whole lifetime.
//   - Unlike before, the very first ("anchor") exercise of each session now
//     rotates too — it stays fixed for EXERCISE_ROTATION_PERIOD_WEEKS weeks
//     at a time (so week-over-week strength comparisons on it still make
//     sense within that window) but does vary between windows, since
//     hitting the exact same primary lift for the program's entire
//     duration was the main complaint this was built to address.
//   - `seed` is randomised once per program generation (see buildSemaines),
//     so which variant shows up in which window differs between two
//     programs generated for the same discipline/frequency, not just
//     between weeks of the same program.
function varierExercicesSemaine(
  exercises: Exercice[],
  weekIndex: number,
  ctx: GenContext,
  seed = 0,
): Exercice[] {
  // Rotation rules (Dec. 2026 audit):
  //   • only within the same FAMILY and LOAD TIER (exerciseMeta.ts): a heavy
  //     squat can become a front squat or a hack squat, never a jump squat,
  //     a pistol or a bodyweight squat; a barbell row never becomes a face
  //     pull. The old pattern-wide pool allowed all of those.
  //   • never above the person's level, never something on their avoid-list
  //     (the old rotation could bring a "disliked" exercise back in week 3),
  //     never something their health notes rule out.
  //   • main lifts stay fixed for strength/size/power objectives so the
  //     person can actually track progress on them; elsewhere they change
  //     every 4 weeks, accessories every 2.
  //   • combat drills, cardio and mobility never rotate (their text already
  //     varies; the drill itself is the point).
  const rotationSlot = Math.floor(weekIndex / EXERCISE_ROTATION_PERIOD_WEEKS);
  const anchorSlot = Math.floor(weekIndex / (EXERCISE_ROTATION_PERIOD_WEEKS * 2));
  const keepAnchors = ['force', 'hypertrophie', 'explosivite', 'general'].includes(ctx.archetype);
  const finalNames = new Set<string>(exercises.map(e => e.name));
  return exercises.map((ex, idx) => {
    finalNames.delete(ex.name);
    const meta = getExerciseMeta(ex.name);
    const frozen = ex.instructionsLocked
      || !meta.family
      || meta.role === 'technique' || meta.role === 'cardio' || meta.role === 'mobilite'
      || (meta.role === 'principal' && keepAnchors);
    if (frozen) { finalNames.add(ex.name); return ex; }

    const alternatives = getFamilyMembers(ex.name)
      .filter(n => getExerciseMeta(n).tier === meta.tier)
      .filter(n => isAllowedSubstitute(n, ctx, finalNames));
    const pool = [ex.name, ...alternatives];
    const slot = meta.role === 'principal' ? anchorSlot : rotationSlot;
    const pick = pool[(hashSeed(seed, ex.name, idx) + slot) % pool.length];
    finalNames.add(pick);
    if (pick === ex.name) return ex;
    const reps = meta.role === 'core' && DEFAULT_CORE_REPS[pick] ? DEFAULT_CORE_REPS[pick] : ex.reps;
    const swapped = withForcedDuration({ ...ex, name: pick, reps });
    return { ...swapped, instructions: getGenericInstructions(pick, swapped.sets, swapped.reps, swapped.rest_seconds) ?? ex.instructions, instructionsLocked: false };
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// DURATION VARIATION — continuous/timed exercises (cardio machines, timed
// holds, combat rounds...) used to show the exact same duration/round count
// every single week AND every single day of the program (cycling was
// always "18 min", every punching-bag round was always "2 min", every
// plank hold was always "45s"). This picks a deterministic-but-varied
// duration for each (program, week, session, exercise-slot) combination
// instead, using the same seeded-hash approach as varierExercicesSemaine
// above: a given generated program stays stable if you look at it twice,
// but two different generations — and different days/weeks WITHIN the same
// program — genuinely differ. Runs for every week/phase (unlike exercise
// name rotation, which is deliberately skipped during adaptation/deload —
// this is a much lighter touch, and there's no reason someone doing a
// deload week should see the identical number every single day of it too).
// ─────────────────────────────────────────────────────────────────────────────

// Rounds a value to a "natural" step so the result reads like a real coach
// wrote it (multiples of 5s under a minute, 15s up to 5min, whole minutes
// beyond that) instead of arbitrary values like "23s" or "17 min".
function roundToStep(value: number, step: number): number {
  return Math.max(step, Math.round(value / step) * step);
}

// Adaptation/deload weeks (phase 0/3) only ever scale a duration DOWN or
// leave it as-is — pushing volume up during a deliberately lighter week
// would fight the whole point of that phase. Build/peak weeks (1/2) can
// also scale up.
function durationFactorRange(phase: 0 | 1 | 2 | 3): [number, number] {
  return (phase === 0 || phase === 3) ? [0.8, 1.0] : [0.8, 1.3];
}

function pickDurationFactor(seed: number, name: string, weekIndex: number, sessionIndex: number, phase: 0 | 1 | 2 | 3): number {
  const h = hashSeed(seed, `${name}#${sessionIndex}`, weekIndex);
  const [lo, hi] = durationFactorRange(phase);
  return lo + (h % 1000) / 1000 * (hi - lo);
}

// Applies the variation factor to a reps string, rounding to a natural
// step. Only touches raw-duration reps ("18 min", "45s", "45s par côté"...)
// — plain rep counts ("8-10", "15 par côté") and distances ("30m") are left
// completely untouched, since the regexes below simply don't match them.
function varyReps(reps: string, factor: number): string {
  const minutesMatch = reps.match(/(\d+)\s*min\b/i);
  if (minutesMatch) {
    const base = parseInt(minutesMatch[1], 10);
    const varied = Math.max(1, Math.round(base * factor));
    return reps.replace(/\d+\s*min\b/i, `${varied} min`);
  }
  const secondsMatch = reps.match(/(\d+)\s*s\b/i);
  if (secondsMatch) {
    const base = parseInt(secondsMatch[1], 10);
    const step = base >= 60 ? 15 : 5;
    const varied = roundToStep(base * factor, step);
    return reps.replace(/\d+\s*s\b/i, `${varied}s`);
  }
  return reps;
}

// Round/set counts vary too ("de même pour... les rounds"), but only for
// genuine multi-round drills expressed in minutes (combat rounds, cardio
// intervals) — a +/-1 band so a session doesn't swing wildly. Isometric
// holds (planks, stretches) keep their existing set count: that's already
// governed by the periodization system (appliquerProgression) — varying it
// again here would double-count.
function varySets(sets: number, factor: number): number {
  const delta = factor > 1.12 ? 1 : factor < 0.9 ? -1 : 0;
  return Math.max(2, sets + delta);
}

// Varies one exercise's duration/rounds (and re-renders its instructions to
// match, including rotating to a different pre-written combo where that
// exercise has a pool — see EXERCISE_SPECIFIC_INSTRUCTIONS) for a specific
// (week, session) slot — or returns it untouched if it isn't a
// duration/round-based exercise at all (rep counts, distances, ordinary
// strength work: the vast majority of exercises never enter this branch).
function varyContinuousExercise(
  ex: Exercice,
  seed: number,
  weekIndex: number,
  sessionIndex: number,
  slotIdx: number,
  phase: 0 | 1 | 2 | 3,
): Exercice {
  const isMinutesBased = /\d+\s*min\b/i.test(ex.reps);
  const isSecondsBased = /\d+\s*s\b/i.test(ex.reps);
  if (!isMinutesBased && !isSecondsBased) return ex;

  const factor = pickDurationFactor(seed, ex.name, weekIndex, sessionIndex * 31 + slotIdx, phase);
  const newReps = varyReps(ex.reps, factor);
  // Round count only varies for multi-round minute-based drills (combat
  // rounds, cardio-machine intervals expressed as several rounds) — single
  // continuous blocks (sets: 1, e.g. "18 min" of cycling) have nothing to
  // vary here, the duration itself already carries all of it.
  const newSets = (isMinutesBased && ex.sets > 1) ? varySets(ex.sets, factor) : ex.sets;
  if (newReps === ex.reps && newSets === ex.sets) return ex;

  const variantSeed = hashSeed(seed, `${ex.name}#combo#${sessionIndex}`, weekIndex);
  return {
    ...ex,
    sets: newSets,
    reps: newReps,
    // Locked exercises (a handful of hand-authored, context-specific texts
    // — see Exercice.instructionsLocked) keep their own wording even as
    // their numbers vary; none of them reference a number in their prose,
    // so there's nothing to go stale.
    instructions: ex.instructionsLocked ? ex.instructions : (getGenericInstructions(ex.name, newSets, newReps, ex.rest_seconds, variantSeed) ?? ex.instructions),
  };
}

function buildSemaines(
  sessions: Seance[],
  dureeWeeks: number,
  archetype: ObjectiveArchetype = 'general',
  constraints?: ProgramConstraints,
  cibles?: Partial<Record<VolumeMuscle, [number, number]>>,
): Semaine[] {
  const labels = PHASE_LABELS[archetype];
  const schedule = computePhaseSchedule(dureeWeeks);
  const ctx: GenContext = currentContext(constraints?.equipment ?? []);
  // Randomised once per generated program (not per week): rotation stays
  // stable within this program, but two generations differ.
  const varietySeed = Math.floor(Math.random() * 1_000_000);
  return Array.from({ length: dureeWeeks }, (_, i) => {
    const { phase, weekInPhase } = schedule[i];
    const rotatedSessions = sessions.map((s, si) => ({
      ...s,
      exercises: (
        (phase === 0 || phase === 3)
          ? s.exercises
          : varierExercicesSemaine(s.exercises, i, ctx, varietySeed)
      ).map((ex, idx) => varyContinuousExercise(ex, varietySeed, i, si, idx, phase)),
    }));
    // Intensity progression: reps move with the phase (lighter/higher when
    // adapting, heavier/lower at the peak) — before, only the set count
    // changed between "Adaptation" and "Force Maximale".
    const phasedSessions = rotatedSessions.map(s => ({
      ...s,
      exercises: s.exercises.map(ex => {
        if (!ctx.applySchemes || isDurationBasedReps(ex.reps) || getExerciseMeta(ex.name).tier === 'pdc') return ex;
        const scheme = getRepScheme(ex.name, ctx.archetype, ctx.level, phase);
        return scheme ? { ...ex, reps: applySchemeToReps(ex.reps, scheme) } : ex;
      }),
    }));
    let sessionsForWeek = appliquerProgression(phasedSessions, phase, weekInPhase);
    if (cibles) {
      sessionsForWeek = sessionsForWeek.map(s => ({ ...s, exercises: protegerPrincipaux(s.exercises, phase) }));
    }
    if (constraints) {
      const leger = phase === 0 || phase === 3;
      if (!cibles) {
        sessionsForWeek = sessionsForWeek.map(s => refitPeriodizedSession(s, constraints.sessionDurationMinutes, leger));
      } else {
        // Plafond hebdomadaire par muscle : à 5 ou 6 séances, remplir chaque
        // séance jusqu'à la durée demandée empilait les séries (épaules à
        // plus de 30 séries par semaine). On retire l'excès, puis on recale
        // la durée sans rajouter de séries aux muscles déjà au plafond. La
        // durée demandée devient un maximum : une séance peut finir avant.
        const plafonds = plafondsSemaine(cibles, phase);
        sessionsForWeek = plafonnerVolume(sessionsForWeek, plafonds, cibles);
        const vol = computeWeeklyVolume(sessionsForWeek);
        const garde: GardeVolume = {
          peutAjouter: name => {
            const meta = getExerciseMeta(name);
            return meta.primary.every(m => plafonds[m] === undefined || vol[m] + 1 <= plafonds[m]!) &&
              meta.secondary.every(m => plafonds[m] === undefined || vol[m] + 0.5 <= plafonds[m]!);
          },
          ajoute: name => {
            const meta = getExerciseMeta(name);
            for (const m of meta.primary) vol[m] += 1;
            for (const m of meta.secondary) vol[m] += 0.5;
          },
          manque: name => getExerciseMeta(name).primary.some(m => cibles[m] !== undefined && vol[m] < cibles[m]![0]),
        };
        sessionsForWeek = sessionsForWeek.map(s => refitPeriodizedSession(s, constraints.sessionDurationMinutes, leger, garde, phase === 3));
        // Le recalage a pu retirer des exercices trop longs ; un dernier
        // passage garantit le plafond.
        sessionsForWeek = equilibrerDurees(plafonnerVolume(sessionsForWeek, plafonds, cibles), constraints.sessionDurationMinutes)
          .map(s => ({ ...s, exercises: ordonnerSeance(accessoiresSousPrincipal(s.exercises)) }))
          .map(s => ({ ...s, duration_minutes: recalculateSessionDuration(s.exercises) }));
      }
    }
    // Final resync of the prose with the numbers actually on screen, plus the
    // week's effort target.
    sessionsForWeek = sessionsForWeek.map((s, si) => ({
      ...s,
      exercises: s.exercises.map((ex, idx) => {
        const fixed = withForcedDuration(ex);
        const intensite = getIntensityCue(fixed.name, phase, ctx.level, ctx.archetype);
        const withCue: Exercice = intensite ? { ...fixed, intensite } : { ...fixed };
        if (ex.instructionsLocked) return withCue;
        const variantSeed = hashSeed(varietySeed, `${fixed.name}#final#${si}`, i * 31 + idx);
        return { ...withCue, instructions: getGenericInstructions(fixed.name, fixed.sets, fixed.reps, fixed.rest_seconds, variantSeed) ?? fixed.instructions };
      }),
    }));
    return {
      week_number: i + 1,
      theme: labels[phase],
      sessions: sessionsForWeek,
    };
  });
}

// Explicit training split per weekly frequency (capped at 6: one full rest
// day always remains):
//   1j = Full Body · 2j = Haut/Bas
//   3j = Full Body A/B/C (débutant, intermédiaire) — each muscle twice a week,
//        what the evidence favours below an advanced level — or PPL (avancé)
//   4j = PPL + Full Body · 5j = PPL + Haut/Bas · 6j = PPL A + PPL B
// Returns sessions in day-order with placeholder `day` fields — the
// caller (buildWeeklySchedule) overwrites `day` with the real weekday.
// Weekly split chosen from the number of training days, the level and the
// objective. What the research says, and what this follows:
//   • each muscle should be trained at least twice a week (Schoenfeld,
//     Ogborn & Krieger 2016, Sports Med): every split below hits each major
//     muscle 2× per week or more, never the 1×/week "bro split";
//   • once weekly volume is equated, full body and split routines give the
//     same gains (Evangelista et al. 2021; Ramos-Campo et al. 2024), so the
//     split is chosen for recovery and session length, not for magic;
//   • beginners progress fastest on frequent practice of the main lifts and
//     recover less well: full body up to 3 days, then upper/lower (simple
//     sessions, the weekly volume balancer keeps the total in range);
//   • strength-focused people keep a high frequency on the main lifts.
//
// 1 j : Full Body                    4 j : Haut / Bas ×2
// 2 j : Full Body A / B              5 j : Haut / Bas / Poussée / Tirage / Jambes
// 3 j : Full Body A / B / C            (débutant : Haut / Bas / Full Body / Haut / Bas)
//   (avancé hypertrophie : Haut / Bas / Full Body)
//                                    6 j : Poussée / Tirage / Jambes ×2
//                                      (débutant : Haut / Bas ×3, moins de
//                                      séries par séance)
function sessionsSelonFrequence(freq: number, level: 'debutant' | 'intermediaire' | 'avance' = 'intermediaire'): Seance[] {
  const clamped = Math.max(1, Math.min(6, Math.round(freq) || 3));
  const archetype = ACTIVE_CTX?.archetype ?? 'general';
  const strengthFocus = archetype === 'force' || archetype === 'explosivite';
  switch (clamped) {
    case 1:
      return [fullBodyA()];
    case 2:
      return [fullBodyA(), fullBodyB()];
    case 3:
      return level === 'avance' && !strengthFocus
        ? [hautA(), basA(), renamed(fullBodyC(), 'Full Body')]
        : [fullBodyA(), fullBodyB(), fullBodyC()];
    case 4:
      return [hautA(), basA(), hautB(), basB()];
    case 5:
      return level === 'debutant'
        ? [hautA(), basA(), renamed(fullBodyB(), 'Full Body'), hautB(), basB()]
        : [hautA(), basA(), pushB(), pullB(), legsB()];
    case 6:
    default:
      return level === 'debutant'
        ? [hautA(), basA(), hautB(), basB(), renamed(hautA(), 'Haut du corps C'), renamed(basA(), 'Bas du corps C')]
        : [pushA(), pullA(), legsA(), pushB(), pullB(), legsB()];
  }
}

function renamed(s: Seance, name: string): Seance {
  return { ...s, session_type: name };
}

// ── Frequency-aware scheduling ─────────────────────────────────────────────
//
// Every discipline's session pool below (sessionsPPL, sessionsFullBody, ...)
// only defines 3 "archetype" sessions (e.g. Push/Pull/Legs). Building the
// week naively from that fixed array ignored whatever frequency the user
// actually asked for (1 to 7x/week) and always produced 3 sessions. This
// spreads `freq` sessions across real week days, CYCLING through the
// archetype pool when freq is higher than the pool size — e.g. a 6x/week
// request on a 3-archetype Push/Pull/Legs pool correctly yields the classic
// "PPL PPL" 6-day split used in real training, rather than being silently
// capped at 3 sessions.
const DAY_ROTATION_BY_FREQ: Record<number, string[]> = {
  1: ['Lundi'],
  2: ['Lundi', 'Jeudi'],
  3: ['Lundi', 'Mercredi', 'Vendredi'],
  4: ['Lundi', 'Mardi', 'Jeudi', 'Vendredi'],
  5: ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi'],
  6: ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'],
};

// Canonical week order, used to sort whatever order the user picked their
// training days in (a profile multi-select doesn't guarantee ordering)
// into a sane Monday-first weekly sequence before scheduling.
const JOURS_ORDRE = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

function sortDaysByWeekOrder(days: string[]): string[] {
  return [...new Set(days)]
    .filter(d => JOURS_ORDRE.includes(d))
    .sort((a, b) => JOURS_ORDRE.indexOf(a) - JOURS_ORDRE.indexOf(b));
}

function buildWeeklySchedule(pool: Seance[], freq: number, preferredDays?: string[]): Seance[] {
  // If the person picked specific weekdays, honour those exactly (capped at
  // 6 so at least one full rest day always remains) instead of the default
  // Monday-first rotation. Falls back to the rotation when nothing valid
  // was provided (e.g. old profiles created before this setting existed).
  const validPreferred = preferredDays ? sortDaysByWeekOrder(preferredDays).slice(0, 6) : [];
  // Always keep at least one full rest day: cap at 6 training days/week.
  const clampedFreq = Math.max(1, Math.min(6, Math.round(freq) || 3));
  const days = validPreferred.length > 0 ? validPreferred : DAY_ROTATION_BY_FREQ[clampedFreq];

  return days.map((day, idx) => {
    const archetype = pool[idx % pool.length];
    // When the pool repeats within the same week (e.g. freq=6 on a 3-session
    // pool), label the repeat so it's clear in the UI this is a second pass
    // through the split rather than an accidental duplicate.
    const passNumber = Math.floor(idx / pool.length) + 1;
    const session_type = passNumber > 1 ? `${archetype.session_type} (2)` : archetype.session_type;

    return {
      ...archetype,
      day,
      session_type,
      exercises: archetype.exercises.map(ex => ({ ...ex })),
    };
  });
}

// Le core (gainage) est essentiel à la stabilité et au transfert de
// puissance dans quasi tous les sports (boxe, escalade, sports collectifs,
// etc.). On le repère via son groupe musculaire ('Core') plutôt qu'une
// liste de noms codée en dur ici, pour rester synchronisé avec la source
// de vérité (MOVEMENT_PATTERNS / LIBRARY_MUSCLES dans exerciseDatabase.ts).
function isCoreExercise(exerciseName: string): boolean {
  return getMuscleGroups(exerciseName).includes('Core');
}

// Conventional free-weight/machine gear — its presence signals a regular
// gym setup, where the generic PPL/Full Body split (built around barbells,
// dumbbells, cables, machines) remains the better default. Absence of all
// of these means any strength work necessarily relies on bodyweight, plus
// whatever bars/rings/parallettes the person has — exactly the profile
// calisthenics programming is built for.
const GYM_EQUIPMENT_IDS = [
  'halteres', 'barre', 'barre_ez', 'disques', 'kettlebell', 'medicine_ball',
  'poulies', 'machines', 'leg_press', 'smith', 'hack_squat',
  'bench', 'rack', 'trap_bar', 'landmine', 'sac_sable',
];

function isCalisthenicsEquipmentProfile(equipment: string[]): boolean {
  return !equipment.some(id => GYM_EQUIPMENT_IDS.includes(id));
}

// Sport templates only define 3 archetype sessions. With 1 session a week,
// using only the first one meant e.g. a runner got "Renforcement Jambes"
// and nothing else, every week. Instead we build one complete session from
// the most important exercises of each of the 3 (2 from each, then the
// first core exercise), so a single weekly session still covers everything.
function mergeIntoSingleSession(pool: Seance[]): Seance[] {
  const picked: Exercice[] = [];
  const seen = new Set<string>();
  for (const s of pool) {
    for (const e of s.exercises.filter(e => !isCoreExercise(e.name)).slice(0, 2)) {
      if (!seen.has(e.name)) { seen.add(e.name); picked.push({ ...e }); }
    }
  }
  const core = pool.flatMap(s => s.exercises).find(e => isCoreExercise(e.name) && !seen.has(e.name));
  if (core) picked.push({ ...core });
  return [{ ...pool[0], session_type: 'Séance complète', exercises: picked }];
}

function sportSchedule(pool: Seance[], freq: number, preferredDays?: string[]): Seance[] {
  const effective = preferredDays && preferredDays.length > 0 ? preferredDays.length : Math.round(freq) || 3;
  if (effective <= 1) return buildWeeklySchedule(mergeIntoSingleSession(pool), 1, preferredDays);
  return buildWeeklySchedule(pool, freq, preferredDays);
}

function getSessions(
  discipline: string,
  freq: number,
  equipment: string[] = [],
  preferredDays?: string[],
  level: 'debutant' | 'intermediaire' | 'avance' = 'intermediaire',
): Seance[] {
  switch (discipline) {
    case 'calisthenie':
    case 'gymnastique':
      // Gymnastique used to share the climbing template (finger boards for
      // gymnasts). Relative strength on bars/rings is the right base.
      return sportSchedule(sessionsCalisthenie(), freq, preferredDays);
    case 'football':
    case 'basketball':
    case 'rugby':
    case 'volleyball':
    case 'tennis':
    case 'handball':
    case 'hockey':
    case 'badminton':
    case 'ski':
      return sportSchedule(sessionsAthlSportCollectif(), freq, preferredDays);
    case 'running':
    case 'athletisme':
    case 'triathlon':
      return sportSchedule(sessionsRunning(), freq, preferredDays);
    case 'cyclisme':
      return sportSchedule(sessionsCyclisme(), freq, preferredDays);
    case 'arts_martiaux':
      return sportSchedule(sessionsArtsMartiaux(), freq, preferredDays);
    case 'boxe_anglaise':
      return sportSchedule(sessionsBoxeAnglaise(), freq, preferredDays);
    case 'boxe_thai':
      return sportSchedule(sessionsBoxeThai(), freq, preferredDays);
    case 'boxe_francaise':
      return sportSchedule(sessionsBoxeFrancaise(), freq, preferredDays);
    case 'kickboxing':
      return sportSchedule(sessionsKickboxing(), freq, preferredDays);
    case 'escalade':
      return sportSchedule(sessionsEscalade(), freq, preferredDays);
    case 'yoga_pilates':
    case 'danse':
      return sportSchedule(sessionsYogaPilates(), freq, preferredDays);
    case 'crossfit':
      return sportSchedule(sessionsCrossfit(), freq, preferredDays);
    case 'natation':
      return sportSchedule(sessionsNatation(), freq, preferredDays);
    case 'aviron':
      return sportSchedule(sessionsAviron(), freq, preferredDays);
    case 'golf':
      return sportSchedule(sessionsGolf(), freq, preferredDays);
    case 'musculation':
    case 'aucun':
    default:
      // No specific sport (or plain "musculation/fitness"): if the
      // person's equipment has no conventional gym gear at all, a
      // calisthenics-style program matches what they can train with far
      // better than a barbell-shaped split full of substitutions.
      // Sans matériel de salle : séances complètes au poids du corps (le
      // modèle calisthénie, en poussée / tirage / jambes, laissait le dos et
      // les jambes à une seule séance, voire zéro à deux séances par
      // semaine, et remplaçait les tractions par des pompes sans barre).
      if (isCalisthenicsEquipmentProfile(equipment)) {
        return buildWeeklySchedule(sessionsPoidsDuCorps(equipment), freq, preferredDays);
      }
      return buildWeeklySchedule(
        sessionsSelonFrequence(preferredDays && preferredDays.length > 0 ? preferredDays.length : freq, level),
        freq,
        preferredDays,
      );
  }
}

// Find alternative exercise that matches user's equipment.
// Reuses `hasRequiredEquipment` (the single source of truth for equipment
// compatibility, defined in equipment.ts) instead of re-implementing the
// check here — this guarantees the alternative can never be equipment-
// incompatible either.
function findAlternativeExercise(
  exerciseName: string,
  userEquipment: string[],
  excludeNames: ReadonlySet<string> = new Set(),
): string | null {
  const ctx = { ...currentContext(userEquipment), equipment: userEquipment };
  const meta = getExerciseMeta(exerciseName);
  const family = getFamilyMembers(exerciseName);
  const sameTier = family.filter(n => getExerciseMeta(n).tier === meta.tier);
  // Best first: same family + same load tier (identical stimulus), then the
  // rest of the family, the hand-curated list, the level regressions, and
  // finally the wider movement-pattern pool.
  const ordered = [
    ...sameTier,
    ...family.filter(n => !sameTier.includes(n)),
    ...(EXERCISE_ALTERNATIVES[exerciseName] ?? []),
    ...(LEVEL_REGRESSIONS[exerciseName] ?? []),
    ...getPatternAlternatives(exerciseName, userEquipment, excludeNames, 30),
  ];
  for (const relax of [false, true]) {
    for (const name of ordered) {
      if (name !== exerciseName && isAllowedSubstitute(name, ctx, excludeNames, relax)) return name;
    }
  }
  // Last resort (keeps the historical behaviour): equipment-only pattern match.
  return findPatternBasedAlternative(exerciseName, userEquipment, excludeNames);
}

// Public version of the substitution logic for manual, in-place exercise
// swapping from the program screen (ProgramPage): unlike the generator's
// internal findAlternativeExercise (which auto-picks the first compatible
// option), this returns SEVERAL equipment-compatible candidates so the user
// can choose which one they actually want, without regenerating the whole
// program. Combines the curated EXERCISE_ALTERNATIVES list with the wider
// movement-pattern pool, deduplicated, capped at 6 suggestions.
export function getExerciseSwapOptions(exerciseName: string, userEquipment: string[], max = 6): string[] {
  const seen = new Set<string>([exerciseName]);
  const options: string[] = [];

  for (const altName of EXERCISE_ALTERNATIVES[exerciseName] ?? []) {
    if (!seen.has(altName) && hasRequiredEquipment(altName, userEquipment)) {
      seen.add(altName);
      options.push(altName);
      if (options.length >= max) return options;
    }
  }

  for (const candidate of getPatternAlternatives(exerciseName, userEquipment, seen, max - options.length)) {
    seen.add(candidate);
    options.push(candidate);
  }

  return options;
}

// Tells the guided workout player how to run a given exercise's work phase:
//   - 'continuous': one single unbroken timed block (e.g. "5 min" flow/
//     breathing) — no per-set repetition, no rest afterward.
//   - 'isometric': a timed hold, once per set (e.g. "45s" plank) — auto
//     countdown, then rest.
//   - 'isometric_per_side': a timed hold done once per side, per set (e.g.
//     "30s par côté") — two consecutive countdowns, then rest.
//   - 'reps': a normal countable-rep set (e.g. "8-10") — no countdown for
//     the work itself; the person marks it done manually, which starts rest.
// Mirrors the exact same parsing rules as calculateExerciseTimeSeconds so
// the two never disagree about what a given `reps` string means.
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

// ── Session-length fitting helpers ──────────────────────────────────────────

const UNILATERAL_FAMILIES = new Set(['fente', 'rowing_unilateral', 'squat_unilateral', 'rdl_unilateral']);

// Reps for an exercise added as filler: its natural format, not blindly the
// source exercise's ("6-8 par jambe" copied from a pistol onto a plain squat).
const NATURAL_REPS: Record<string, string> = {
  'Squat': '15-20', 'Squat Lesté (gilet)': '10-12', 'Pompes': '10-15', 'Pompes Inclinées': '12-15',
  'Pompes Serrées': '8-12', 'Pompes sur poings': '10-15', 'Pont Fessier (Glute Bridge)': '15-20',
  'Pont Fessier Unilatéral': '10-12 par jambe', 'Traction Australienne': '8-12', 'Traction Assistée Élastique': '6-10',
  'Squat Jump': '8', 'Fentes Sautées': '8 par jambe', 'Box Jump': '5-6', 'Kettlebell Swing': '15',
  'Burpees': '10', 'Mountain Climber': '20', 'Jumping Jacks': '30s', 'High Knees': '20s',
  'Leg Curl Assis': '10-12', 'Leg Curl': '10-12', 'Leg Curl Glissé': '8-12', 'Rowing sous Table': '8-12', 'Y-T-W Raises (dos nageur)': '8-12 par lettre',
};

function fillerReps(name: string, srcReps: string, srcName?: string): string {
  const meta = getExerciseMeta(name);
  if (meta.role === 'core' && DEFAULT_CORE_REPS[name]) return DEFAULT_CORE_REPS[name];
  // Crossing families (pistol → bodyweight squat, nordic → glute bridge):
  // the source's reps mean nothing for the substitute — use its own.
  if (srcName && NATURAL_REPS[name] && getExerciseMeta(srcName).family !== meta.family) return NATURAL_REPS[name];
  const perSide = /\s+par (bras|jambe|côté)$/i;
  const unilateral = UNILATERAL_FAMILIES.has(meta.family) || /unilat/i.test(name);
  if (perSide.test(srcReps) && !unilateral) return srcReps.replace(perSide, '');
  if (!perSide.test(srcReps) && unilateral && /^\d+(-\d+)?$/.test(srcReps.trim())) {
    return `${srcReps.trim()} ${meta.family === 'rowing_unilateral' ? 'par bras' : 'par jambe'}`;
  }
  if (/\d+\s*s\b/.test(srcReps) && meta.role !== 'core') return '10-12';
  return srcReps;
}

/** Renames an exercise to a substitute and adapts its reps to the
 * substitute's natural format (per-side or not, hold or reps). */
function renameExercise(ex: Exercice, newName: string): Exercice {
  if (newName === ex.name) return ex;
  return withForcedDuration({ ...ex, name: newName, reps: fillerReps(newName, ex.reps, ex.name), instructions: undefined, instructionsLocked: false });
}

function roleOf(name: string) {
  return getExerciseMeta(name).role;
}

// Exercises that could be ADDED to a session that is too short, taken from
// the session's own families and movement patterns — so a long leg day gets
// another leg exercise, not push-ups (what the old generic bodyweight
// padding did). The candidate inherits the reps/rest format of the exercise
// it was found from (same family ⇒ same kind of prescription).
function buildFocusFillers(exercises: Exercice[], ctx: GenContext, used: ReadonlySet<string>): Exercice[] {
  const fillers: Exercice[] = [];
  const taken = new Set(used);
  const coreInSession = exercises.filter(e => roleOf(e.name) === 'core').length;
  const sources = [...exercises].sort((a, b) => ROLE_PRIORITY[roleOf(a.name)] - ROLE_PRIORITY[roleOf(b.name)]);
  for (const src of sources) {
    const role = roleOf(src.name);
    if (role === 'technique' || role === 'cardio' || role === 'mobilite' || isDurationBasedReps(src.reps)) continue;
    const candidates = [
      ...getFamilyMembers(src.name),
      ...getPatternAlternatives(src.name, ctx.equipment, taken, 12),
    ];
    const familiesInSession = new Set(exercises.map(e => getExerciseMeta(e.name).family).filter(Boolean));
    const srcTier = getExerciseMeta(src.name).tier;
    for (const name of candidates) {
      if (!isAllowedSubstitute(name, ctx, taken)) continue;
      const candMeta = getExerciseMeta(name);
      const candRole = candMeta.role;
      if (candRole === 'principal' || candRole === 'technique' || candRole === 'cardio' || candRole === 'mobilite') continue; // never a second heavy main lift, nor a skill/drill as filler
      // Pas de sauts ajoutés pour remplir une séance, sauf objectif explosif :
      // un squat sauté 4x8 n'a rien à faire dans une prise de masse de débutant.
      if (candRole === 'plio' && ctx.archetype !== 'explosivite') continue;
      // No third incline press on push day: one exercise per family per
      // session, and no bodyweight filler next to loaded work.
      if (familiesInSession.has(candMeta.family)) continue;
      if (candMeta.tier === 'pdc' && srcTier !== 'pdc' && srcTier !== 'na') continue;
      if (candRole === 'core' && coreInSession + fillers.filter(f => roleOf(f.name) === 'core').length >= 2) continue;
      taken.add(name);
      const e = withForcedDuration({ name, sets: 3, reps: fillerReps(name, src.reps, src.name), rest_seconds: Math.min(src.rest_seconds, REST_CEILING_BY_ROLE[candRole] ?? 120) });
      fillers.push(applyRoleScheme(e, ctx));
      break; // one filler per source exercise, then move on to the next source
    }
  }
  return fillers;
}

const SESSION_SET_BUDGET: Record<FitnessLevel, number> = { debutant: 18, intermediaire: 22, avance: 26 };

// Low-impact finishers, best first; the first one the person has the gear
// for (and that their health notes allow) is used.
const FINISHERS = ['Rowing', 'Cycling', 'Elliptique', 'Assault Bike Continu', 'Stairmaster', 'Corde à Sauter', 'Step Touch Cardio'];

function pickFinisher(ctx: GenContext, used: ReadonlySet<string>, minutes: number): Exercice | null {
  for (const name of FINISHERS) {
    if (!isAllowedSubstitute(name, ctx, used, true)) continue;
    const reps = `${minutes} min`;
    return { name, sets: 1, reps, rest_seconds: 0, instructions: getGenericInstructions(name, 1, reps, 0) };
  }
  return null;
}

// Adjust session to STRICTLY match time constraints with ±2 min tolerance.
// Role-aware since the Dec. 2026 audit: when time runs short we drop or trim
// accessories BEFORE touching the main lifts (the old version cut squat sets
// down to 2 while keeping two core exercises and wrist curls), and when there
// is time to spare we add work to the main lifts first, then relevant
// accessories, instead of inflating every exercise up to 6 sets.
function adjustSessionForTime(session: Seance, targetMinutes: number, userEquipment: string[], healthIssues = '', age?: number): Seance {
  const warmupSeconds = 5 * 60;
  const cooldownSeconds = 3 * 60;
  const targetSeconds = targetMinutes * 60;
  const availableSeconds = targetSeconds - warmupSeconds - cooldownSeconds;
  const toleranceSeconds = 2 * 60;
  const healthCategories = detectHealthCategories(healthIssues);
  const ageCaution = typeof age === 'number' && age >= 65;
  const ctx: GenContext = { ...currentContext(userEquipment), equipment: userEquipment, healthCategories, ageCaution };

  const bodyweightFallbacks: Exercice[] = healthCategories.includes('mobilite_reduite')
    ? SEATED_FALLBACKS
    : [
      { name: 'Pompes', sets: 3, reps: '10-15', rest_seconds: 60 },
      { name: 'Squat', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Y-T-W Raises (dos nageur)', sets: 3, reps: '8-12 par lettre', rest_seconds: 45 },
      { name: 'Pont Fessier (Glute Bridge)', sets: 3, reps: '15-20', rest_seconds: 45 },
      { name: 'Burpees', sets: 3, reps: '8-10', rest_seconds: 60 },
      { name: 'Mountain Climber', sets: 3, reps: '20', rest_seconds: 45 },
      { name: 'Gainage Planche', sets: 3, reps: '30s', rest_seconds: 45 },
      { name: 'Fentes', sets: 3, reps: '10 par jambe', rest_seconds: 60 },
      { name: 'Plank Shoulder Tap', sets: 3, reps: '16', rest_seconds: 45 },
    ].filter(ex => !isExcludedForHealth(ex.name, healthCategories, ageCaution) && !ctx.excluded.has(ex.name.toLowerCase()));

  // First pass: ONLY equipment-compatible exercises, never two slots
  // resolving to the same substitute.
  const exercises: Exercice[] = [];
  const usedNames = new Set<string>();
  for (const ex of session.exercises) {
    let exerciseName = ex.name;
    const canDoOriginal = hasRequiredEquipment(exerciseName, userEquipment);
    if (!canDoOriginal || usedNames.has(exerciseName)) {
      const alternative = findAlternativeExercise(exerciseName, userEquipment, usedNames);
      if (!alternative) continue;
      exerciseName = alternative;
    }
    usedNames.add(exerciseName);
    exercises.push(exerciseName === ex.name ? { ...ex } : renameExercise(ex, exerciseName));
  }

  const compatibleFallbacks = bodyweightFallbacks.filter(ex => hasRequiredEquipment(ex.name, userEquipment));
  const recompute = () =>
    exercises.reduce((sum, ex) => sum + calculateExerciseTimeSeconds(ex.sets, ex.reps, ex.rest_seconds), 0);

  // Baseline variety: at least 3 exercises.
  for (const fallback of compatibleFallbacks) {
    if (exercises.length >= 3) break;
    if (!exercises.some(e => e.name === fallback.name)) {
      exercises.push({ ...fallback });
      usedNames.add(fallback.name);
    }
  }

  const removed = new Set<string>();
  let fillerQueue: Exercice[] | null = null;
  const nextFiller = (): Exercice | null => {
    if (fillerQueue === null) {
      fillerQueue = [
        ...buildFocusFillers(exercises, ctx, usedNames),
        ...compatibleFallbacks.filter(f => !usedNames.has(f.name)),
      ];
    }
    while (fillerQueue.length > 0) {
      const f = fillerQueue.shift()!;
      if (!usedNames.has(f.name) && !removed.has(f.name)) return { ...f };
    }
    return null;
  };

  const adjustable = (ex: Exercice) => !isDurationBasedReps(ex.reps);
  const coreCount = () => exercises.filter(e => isCoreExercise(e.name)).length;
  const workingSets = () => exercises
    .filter(e => adjustable(e) && ['principal', 'secondaire', 'isolation', 'plio'].includes(roleOf(e.name)))
    .reduce((n, e) => n + e.sets, 0);
  let finisherAdded = exercises.some(e => roleOf(e.name) === 'cardio' && isDurationBasedReps(e.reps));
  let currentSeconds = recompute();
  const MAX_STEPS = 400;

  for (let step = 0; step < MAX_STEPS; step++) {
    const diff = currentSeconds - availableSeconds;
    if (Math.abs(diff) <= toleranceSeconds) break;

    if (diff < 0) {
      // ── Too short ──────────────────────────────────────────────────────
      // Working-set budget per session (a long session gets more rest and a
      // conditioning finisher, not 30+ hard sets — junk volume).
      const underBudget = workingSets() < SESSION_SET_BUDGET[ctx.level];
      // 1) more sets on main/secondary lifts, highest priority first
      const main = exercises
        .filter(e => underBudget && adjustable(e) && ['principal', 'secondaire', 'plio', 'prehension'].includes(roleOf(e.name)) && e.sets < setCapFor(e.name))
        .sort((a, b) => (a.sets * 10 + ROLE_PRIORITY[roleOf(a.name)]) - (b.sets * 10 + ROLE_PRIORITY[roleOf(b.name)]));
      if (main.length > 0) { main[0].sets += 1; currentSeconds = recompute(); continue; }
      // 2) a relevant extra exercise (session focus), up to 9 exercises
      if (underBudget && exercises.length < 9) {
        const filler = nextFiller();
        if (filler) { exercises.push(filler); usedNames.add(filler.name); currentSeconds = recompute(); continue; }
      }
      // 3) accessories / core sets
      const acc = exercises
        .filter(e => underBudget && adjustable(e) && e.sets < setCapFor(e.name))
        .sort((a, b) => a.sets - b.sets);
      if (acc.length > 0) { acc[0].sets += 1; currentSeconds = recompute(); continue; }
      // 4) longer rest, within each role's sensible ceiling
      const restRoom = exercises
        .filter(e => adjustable(e) && e.rest_seconds < restCeiling(e.name))
        .sort((a, b) => a.rest_seconds - b.rest_seconds);
      if (restRoom.length > 0) { restRoom[0].rest_seconds += 15; currentSeconds = recompute(); continue; }
      // 5) a low-impact cardio finisher sized to the time left
      if (!finisherAdded) {
        finisherAdded = true;
        const minutes = Math.max(5, Math.min(25, Math.round((availableSeconds - currentSeconds) / 60)));
        const finisher = pickFinisher(ctx, usedNames, minutes);
        if (finisher) { exercises.push(finisher); usedNames.add(finisher.name); currentSeconds = recompute(); continue; }
      }
      // 6) very long sessions: more exercises, then 6th sets on the big lifts
      if (exercises.length < 12) {
        const filler = nextFiller();
        if (filler) { exercises.push(filler); usedNames.add(filler.name); currentSeconds = recompute(); continue; }
      }
      const last = exercises.filter(e => adjustable(e) && e.sets < 6).sort((a, b) => a.sets - b.sets);
      if (last.length > 0) { last[0].sets += 1; currentSeconds = recompute(); continue; }
      break;
    }

    // ── Too long ─────────────────────────────────────────────────────────
    // 1) trim accessory sets (isolation/core/mobility) down to 2
    const accSets = exercises
      .filter(e => adjustable(e) && ['isolation', 'core', 'mobilite'].includes(roleOf(e.name)) && e.sets > 2)
      .sort((a, b) => b.sets - a.sets);
    if (accSets.length > 0) { accSets[0].sets -= 1; currentSeconds = recompute(); continue; }
    // 2) drop a dispensable accessory (keeps one core exercise)
    if (exercises.length > 4) {
      const dispensable = exercises
        .map((e, i) => ({ e, i }))
        .filter(({ e }) => {
          const r = roleOf(e.name);
          if (r === 'core') return coreCount() > 1;
          return (r === 'isolation' || r === 'mobilite') && !seulGrandGroupe(e, exercises);
        })
        .sort((a, b) => ROLE_PRIORITY[roleOf(b.e.name)] - ROLE_PRIORITY[roleOf(a.e.name)] || b.i - a.i)[0];
      if (dispensable) {
        removed.add(dispensable.e.name);
        exercises.splice(dispensable.i, 1);
        currentSeconds = recompute();
        continue;
      }
    }
    // 3) shorter rest, never below each role's floor
    const compressible = exercises
      .filter(e => adjustable(e) && e.rest_seconds > restFloor(e.name))
      .sort((a, b) => b.rest_seconds - a.rest_seconds);
    if (compressible.length > 0) {
      const t = compressible[0];
      t.rest_seconds = Math.max(restFloor(t.name), t.rest_seconds - 15);
      currentSeconds = recompute();
      continue;
    }
    // 4) secondary sets down to 2, then fewer rounds on round-based drills
    const sec = exercises
      .filter(e => adjustable(e) && !['principal'].includes(roleOf(e.name)) && e.sets > 2)
      .sort((a, b) => b.sets - a.sets);
    if (sec.length > 0) { sec[0].sets -= 1; currentSeconds = recompute(); continue; }
    const rounds = exercises.filter(e => isDurationBasedReps(e.reps) && e.sets > 2).sort((a, b) => b.sets - a.sets);
    if (rounds.length > 0) { rounds[0].sets -= 1; currentSeconds = recompute(); continue; }
    // 5) main lifts down to 3 sets
    const mainSets = exercises.filter(e => adjustable(e) && e.sets > 3).sort((a, b) => b.sets - a.sets);
    if (mainSets.length > 0) { mainSets[0].sets -= 1; currentSeconds = recompute(); continue; }
    // 6) remove the least important remaining exercise (never below 3)
    if (exercises.length > 3) {
      const victim = exercises
        .map((e, i) => ({ e, i }))
        .sort((a, b) => ROLE_PRIORITY[roleOf(b.e.name)] - ROLE_PRIORITY[roleOf(a.e.name)] || b.i - a.i)
        .find(({ e }) => !(isCoreExercise(e.name) && coreCount() === 1 && exercises.some(o => !isCoreExercise(o.name) && roleOf(o.name) !== 'principal')));
      if (victim) {
        removed.add(victim.e.name);
        exercises.splice(victim.i, 1);
        currentSeconds = recompute();
        continue;
      }
    }
    // 7) tiny sessions: 2 sets everywhere, then one-round continuous blocks
    const anySets = exercises.filter(e => adjustable(e) && e.sets > 2).sort((a, b) => b.sets - a.sets);
    if (anySets.length > 0) { anySets[0].sets -= 1; currentSeconds = recompute(); continue; }
    const anyRounds = exercises.filter(e => isDurationBasedReps(e.reps) && e.sets > 1).sort((a, b) => b.sets - a.sets);
    if (anyRounds.length > 0) { anyRounds[0].sets -= 1; currentSeconds = recompute(); continue; }
    break;
  }

  if (exercises.length < 3) {
    for (const fallback of compatibleFallbacks) {
      if (exercises.length >= 3) break;
      if (!exercises.some(e => e.name === fallback.name)) {
        exercises.push({ ...fallback });
      }
    }
    currentSeconds = recompute();
  }

  return {
    ...session,
    duration_minutes: Math.round((currentSeconds + warmupSeconds + cooldownSeconds) / 60),
    exercises,
  };
}

// Adapts the program to the person's level — now by EXERCISE CHOICE as well
// as volume: anything above the level's difficulty is regressed (a beginner
// gets assisted pull-ups or pulldowns instead of strict pull-ups, dead bugs
// instead of dragon flags...). Volume changes are role-aware: an advanced
// lifter gets an extra set on compound lifts, not on wrist curls, and no
// longer gets SHORTER rest on heavy lifts (it used to cut 15 s everywhere).
function pickEasierVariant(name: string, ctx: GenContext, used: ReadonlySet<string>): string | null {
  const meta = getExerciseMeta(name);
  const family = getFamilyMembers(name)
    .filter(n => getExerciseMeta(n).difficulty <= ctx.maxDifficulty)
    .sort((a, b) => {
      const ta = getExerciseMeta(a).tier === meta.tier ? 0 : 1;
      const tb = getExerciseMeta(b).tier === meta.tier ? 0 : 1;
      return ta - tb || getExerciseMeta(b).difficulty - getExerciseMeta(a).difficulty;
    });
  for (const n of [...(LEVEL_REGRESSIONS[name] ?? []), ...family]) {
    if (isAllowedSubstitute(n, ctx, used)) return n;
  }
  // Nothing within the level with this equipment: at least go one step
  // easier (weighted pull-up → strict pull-up) rather than keep the hardest.
  const current = meta.difficulty;
  const easier = [...(LEVEL_REGRESSIONS[name] ?? []), ...getFamilyMembers(name)]
    .filter(n => getExerciseMeta(n).difficulty < current && isAllowedSubstitute(n, ctx, used, true))
    .sort((a, b) => getExerciseMeta(a).difficulty - getExerciseMeta(b).difficulty);
  return easier[0] ?? null;
}

function adjustForFitnessLevel(exercises: Exercice[], level: string, userEquipment: string[]): Exercice[] {
  const ctx = { ...currentContext(userEquipment), equipment: userEquipment };
  const maxDifficulty = MAX_DIFFICULTY_BY_LEVEL[(level as FitnessLevel)] ?? 2;
  const levelCtx = { ...ctx, maxDifficulty };
  const used = new Set(exercises.map(e => e.name));
  const adjusted: Exercice[] = [];

  for (const original of exercises) {
    let ex: Exercice = { ...original };
    if (!hasRequiredEquipment(ex.name, userEquipment)) {
      const alt = findAlternativeExercise(ex.name, userEquipment, used);
      if (!alt) continue;
      used.delete(ex.name); used.add(alt);
      ex = renameExercise(ex, alt);
    }
    if (getExerciseMeta(ex.name).difficulty > maxDifficulty) {
      const easier = pickEasierVariant(ex.name, levelCtx, used);
      if (easier) {
        used.delete(ex.name); used.add(easier);
        ex = renameExercise(ex, easier);
      }
    }

    if (!isDurationBasedReps(ex.reps)) {
      const role = getExerciseMeta(ex.name).role;
      if (level === 'debutant') {
        ex.sets = Math.max(MIN_SETS_BY_ROLE[role], ex.sets - 1);
        ex.rest_seconds = Math.min(180, ex.rest_seconds + 15);
      } else if (level === 'avance' && (role === 'principal' || role === 'secondaire' || role === 'plio')) {
        ex.sets = Math.min(MAX_SETS_BY_ROLE[role], ex.sets + 1);
      }
    }
    adjusted.push(ex);
  }

  const seen = new Set<string>();
  return adjusted.filter(ex => {
    if (seen.has(ex.name)) return false;
    seen.add(ex.name);
    return true;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// HEALTH-ISSUE ADAPTATION
//
// `detectHealthCategories` is the single source of truth for turning the
// user's free-text health notes into a list of recognized condition
// categories. It's exported so the UI can show the user exactly what was
// understood from their text — silently doing nothing when nothing matches
// is exactly the kind of failure that erodes trust: the user has no way to
// tell "my condition wasn't recognized" from "it was recognized and there
// was nothing to adapt for it" unless we surface the detection result.
//
// Matching is done on accent-stripped, lowercased text (both the user's
// text AND the keyword lists are compared this way), so "épaule" and
// "epaule" are both recognized without having to hand-enumerate every
// accented/unaccented variant — the old code duplicated each one manually,
// which is exactly how a category silently stops matching a valid spelling.
// ─────────────────────────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────────────────────────
// RED FLAGS — acute/emergency symptoms
//
// Distinct from HealthCategory: these aren't "adapt the program for this",
// they're "don't generate anything until this is checked by a medical
// professional". Modeled on standard pre-exercise screening red flags
// (chest pain, fainting, resting breathlessness) used in real PAR-Q style
// questionnaires — narrow and specific on purpose, to avoid false-positives
// on ordinary phrasing while reliably catching genuine emergency language.
// ─────────────────────────────────────────────────────────────────────────────


// Single source of truth for "should this exercise never appear at all for
// these health categories" — shared by adjustForHealthIssues (removing it
// from the base session) AND adjustSessionForTime's bodyweight-fallback pool
// (so a session left short after health-based exclusion can never get padded
// back out with the very exercise that was just excluded for safety).
// Exercises that inherently require standing/weight-bearing on the legs —
// excluded outright for mobilite_reduite. Deliberately broad: with no way
// to know the specifics of someone's situation from free text, excluding
// too much is the safer failure mode here, not too little.
const STANDING_DEPENDENT_KEYWORDS = [
  'squat', 'fente', 'soulevé', 'deadlift', 'leg press', 'leg curl', 'leg extension',
  'mollet', 'calf', 'step up', 'step-up', 'course', 'running', 'sprint', 'marche',
  'saut', 'jump', 'box jump', 'fentes', 'fartlek', 'tapis roulant',
  'cycling', 'vélo', 'velo', 'rameur', 'rowing machine', 'elliptique', 'stepper',
  // Floor/all-fours/standing-dependent stretches — same reasoning, different
  // vocabulary (these are named in stretch/mobility terms, not exercise
  // terms, so none of the keywords above would have caught them).
  'cat-cow', 'quatre pattes', 'toucher orteils', 'hip flexor',
];

// Read-only mirror of every category-specific condition in
// adjustForHealthIssues (rename, de-load, or outright exclude), used to
// keep exercise rotation limited to candidates that function would have
// left untouched. Rotation can't just call adjustForHealthIssues itself a
// second time on an already-adjusted session — several of its branches
// (e.g. 'dos', 'hanche', age/cardio caution) reduce sets/increase rest
// every time they run, so a second pass would double-apply that reduction.
/** Seul exercice de la séance pour un grand groupe musculaire (pectoraux,
 * dos, quadriceps, ischios, fessiers) : on ne le retire pas pour gagner du
 * temps, on enlève plutôt des séries ailleurs. */
function seulGrandGroupe(e: Exercice, exercises: Exercice[]): boolean {
  const m = getExerciseMeta(e.name).primary[0];
  const grands: VolumeMuscle[] = ['Pectoraux', 'Dos', 'Quadriceps', 'Ischio-jambiers', 'Fessiers'];
  return !!m && grands.includes(m) && !exercises.some(o => o !== e && getExerciseMeta(o.name).primary[0] === m);
}

/**
 * Rowings où le buste penché en avant tient la charge avec les lombaires.
 * Les autres (un bras appuyé sur un banc, assis à la poulie, sous une table,
 * à la machine) ne chargent pas le bas du dos et restent permis avec un mal
 * de dos. Avant, tout ce qui contenait « rowing » était écarté, et sans
 * matériel la séance n'avait plus aucun tirage.
 */
function estRowingPenche(nomMinuscule: string): boolean {
  return /buste penché|pendlay|landmine|t-bar|tirage horizontal barre|rowing barre|rowing kettlebell|renegade/.test(nomMinuscule);
}

// Remplaçants sûrs quand un exercice est écarté pour raison de santé et que
// rien de compatible n'existe dans son propre schéma de mouvement : avant,
// l'exercice disparaissait, et une séance pouvait perdre tout son travail
// de jambes (genou) ou de dos (lombaires).
const SUBSTITUTS_SANTE: { si: (n: string) => boolean; noms: string[] }[] = [
  { si: n => /squat|fente|step up|box jump|pistol/.test(n), noms: ['Leg Press', 'Leg Extension', 'Chaise (Wall Sit)', 'Pont Fessier (Glute Bridge)', 'Pont Fessier Unilatéral'] },
  { si: n => /soulevé|deadlift|good morning/.test(n), noms: ['Leg Curl Assis', 'Leg Curl', 'Leg Curl Glissé', 'Hip Thrust', 'Pont Fessier (Glute Bridge)', 'Pont Fessier Unilatéral'] },
  { si: n => /rowing|tirage horizontal/.test(n), noms: ['Rowing Haltère Un Bras', 'Tirage Horizontal', 'Rowing sous Table', 'Lat Pulldown', 'Tirage Élastique Horizontal'] },
];

function isHealthSensitive(exerciseName: string, categories: HealthCategory[], ageCaution: boolean): boolean {
  if (categories.length === 0 && !ageCaution) return false;
  const n = exerciseName.toLowerCase();
  if (categories.includes('dos') && (n.includes('soulevé') || n.includes('deadlift') || estRowingPenche(n) || n.includes('good morning'))) return true;
  if (categories.includes('genou') && (n.includes('jump') || n.includes('sauté') || n.includes('burpee'))) return true;
  if ((categories.includes('epaule') || categories.includes('clavicule')) && (n.includes('développé') || n.includes('bench') || n.includes('dips'))) return true;
  if (categories.includes('genou') && (n.includes('squat') || n.includes('fente') || n.includes('step up') || n.includes('box jump'))) return true;
  if (categories.includes('poignet') && (n.includes('pompes') || n.includes('push'))) return true;
  if (categories.includes('hanche') && (n.includes('fente') || n.includes('squat') || n.includes('hip thrust') || n.includes('step up'))) return true;
  if (categories.includes('nuque') && (n.includes('tirage nuque') || n.includes('shrugs'))) return true;
  if (categories.includes('ischio_jambiers') && (n.includes('soulevé') || n.includes('deadlift') || n.includes('leg curl') || n.includes('good morning') || n.includes('nordic'))) return true;
  if (categories.includes('mollet') && (n.includes('mollet') || n.includes('calf'))) return true;
  if (categories.includes('aine') && (n.includes('sumo') || n.includes('fente latérale') || n.includes('adduct') || n.includes('abduct'))) return true;
  if (categories.includes('cotes') && (n.includes('développé') || n.includes('bench') || n.includes('russian twist') || n.includes('wood chop') || n.includes('rotation'))) return true;
  if (
    (categories.includes('cardio_respiratoire') || categories.includes('condition_grave') || categories.includes('mollet') || categories.includes('pied') || categories.includes('cotes') || ageCaution) &&
    (n.includes('jump') || n.includes('sprint') || n.includes('burpee') || n.includes('sauté') || n.includes('sautée'))
  ) return true;
  return isExcludedForHealth(exerciseName, categories, ageCaution);
}

// Last-resort correction pass — see the call site in creerProgramme for why
// this is needed even after adjustForHealthIssues and adjustSessionForTime
// have both already run. Unlike adjustForHealthIssues (which renames to one
// fixed target per category, regardless of the user's equipment), this
// picks from the full pattern-alternative pool so it can always find
// something both equipment-compatible and health-safe when one exists.
function enforceHealthSafety(exercises: Exercice[], healthIssues: string, userEquipment: string[], age?: number): Exercice[] {
  const categories = healthIssues ? detectHealthCategories(healthIssues) : [];
  const ageCaution = typeof age === 'number' && age >= 65;
  if (categories.length === 0 && !ageCaution) return exercises;

  const used = new Set(exercises.map(e => e.name));
  const result: Exercice[] = [];
  for (const ex of exercises) {
    if (!isHealthSensitive(ex.name, categories, ageCaution)) {
      result.push(ex);
      continue;
    }
    const nom = ex.name.toLowerCase();
    const alt = getPatternAlternatives(ex.name, userEquipment, used, 8).find(
      name => !isHealthSensitive(name, categories, ageCaution)
    ) ?? SUBSTITUTS_SANTE.filter(r => r.si(nom)).flatMap(r => r.noms).find(
      name => !used.has(name) && hasRequiredEquipment(name, userEquipment) && !isHealthSensitive(name, categories, ageCaution)
    );
    if (alt) {
      used.add(alt);
      const swapped = renameExercise(ex, alt);
      result.push({ ...swapped, instructions: getGenericInstructions(alt, swapped.sets, swapped.reps, swapped.rest_seconds) ?? ex.instructions, instructionsLocked: false });
    }
    // No safe + compatible alternative exists for this exercise: drop it
    // rather than leave something the health pass flagged in the program.
  }
  return result;
}

// Swaps out (or drops) any exercise the person has explicitly marked as
// disliked/impossible. Mirrors enforceHealthSafety's fallback chain — try
// the curated EXERCISE_ALTERNATIVES list first, then the wider movement-
// pattern pool — but additionally rejects any candidate that is ITSELF on
// the avoid list (a health- or equipment-driven substitution could
// otherwise land right back on something the person already asked to skip).
function excludeDislikedExercises(exercises: Exercice[], excludedNames: string[], userEquipment: string[]): Exercice[] {
  if (excludedNames.length === 0) return exercises;
  const excludedSet = new Set(excludedNames.map(n => n.trim().toLowerCase()));
  const used = new Set(exercises.map(e => e.name));
  const result: Exercice[] = [];

  for (const ex of exercises) {
    if (!excludedSet.has(ex.name.trim().toLowerCase())) {
      result.push(ex);
      continue;
    }

    const candidates = [
      ...(EXERCISE_ALTERNATIVES[ex.name] ?? []),
      ...getPatternAlternatives(ex.name, userEquipment, used, 8),
    ];
    const alt = candidates.find(name =>
      !used.has(name) && !excludedSet.has(name.trim().toLowerCase()) && hasRequiredEquipment(name, userEquipment)
    );

    if (alt) {
      used.add(alt);
      const swapped = renameExercise(ex, alt);
      result.push({ ...swapped, instructions: getGenericInstructions(alt, swapped.sets, swapped.reps, swapped.rest_seconds) ?? ex.instructions, instructionsLocked: false });
    }
    // No compatible, non-excluded alternative exists: drop it rather than
    // keep an exercise the person explicitly asked to avoid.
  }

  return result;
}

export function isExcludedForHealth(exerciseName: string, categories: HealthCategory[], ageCaution = false): boolean {
  if (categories.length === 0 && !ageCaution) return false;
  const nameLower = exerciseName.toLowerCase();
  if (categories.includes('coude') && (nameLower.includes('curl') || nameLower.includes('traction'))) return true;
  // Dips load the shoulder girdle/collarbone directly through a compressed
  // range with no easy way to reduce that load (unlike a bench/overhead
  // press, which has a dumbbell regression) — excluded outright rather than
  // guessed at, same reasoning as coude's curl/traction exclusion above.
  if (categories.includes('clavicule') && nameLower.includes('dips')) return true;
  const isJumpBased = nameLower.includes('jump') || nameLower.includes('sauté') || nameLower.includes('sautée') || nameLower.includes('burpee');
  // Genou douloureux : pas de sauts ni de burpees (réception = gros choc
  // sur le genou), comme pour la cheville.
  if ((categories.includes('cheville') || categories.includes('genou') || categories.includes('condition_grave') || categories.includes('mollet') || categories.includes('pied') || ageCaution) && isJumpBased) return true;
  // Running/sprinting is excluded outright (rather than reduced) for these
  // four categories: there's no lighter "regression" version of a sprint
  // the way there is for, say, a squat, so the safest default is to drop
  // it and let the session's other cardio/strength work carry the load.
  const isRunBased = nameLower.includes('course') || nameLower.includes('running') || nameLower.includes('sprint') || nameLower.includes('fartlek') || nameLower.includes('tapis roulant');
  if ((categories.includes('ischio_jambiers') || categories.includes('mollet') || categories.includes('pied') || categories.includes('aine')) && isRunBased) return true;
  if (
    categories.includes('grossesse') &&
    (isJumpBased || nameLower.includes('russian twist') || nameLower.includes('ab wheel'))
  ) return true;
  if (categories.includes('mobilite_reduite') && STANDING_DEPENDENT_KEYWORDS.some(kw => nameLower.includes(kw))) return true;
  return false;
}

// Fallback pool for mobilite_reduite: the app's exercise database is built
// almost entirely around standing/floor-based movement, so there is no
// large equivalent bodyweight library for seated/wheelchair training here.
// These are every entry that's genuinely upper-body/seated-compatible
// without equipment (the dedicated sessionsAdaptees template also uses
// dumbbell/band exercises when available — this pool is specifically the
// no-equipment-needed subset, used to pad a session that's still short
// after health-based exclusion or when equipment isn't available). This is
// not presented as a complete adapted-fitness program — see the disclaimer
// shown next to the health-notes field, which points to an "activité
// physique adaptée" (APA) professional for anything beyond this baseline.
const SEATED_FALLBACKS: Exercice[] = [
  { name: 'Shadow Boxing', sets: 3, reps: '30-45s', rest_seconds: 45 },
  { name: 'Gainage Assis', sets: 3, reps: '20-30s', rest_seconds: 45 },
  { name: 'Cercles Épaules', sets: 2, reps: '15 par sens', rest_seconds: 30 },
  { name: 'Rotation Hanche Assise', sets: 3, reps: '10 par côté', rest_seconds: 30 },
  { name: 'Rotation Thoracique', sets: 3, reps: '10 par côté', rest_seconds: 45 },
  { name: 'Étirements Poitrine', sets: 2, reps: '30s', rest_seconds: 20 },
];

// Modify exercises for health issues - MUST preserve equipment compatibility
export function adjustForHealthIssues(exercises: Exercice[], healthIssues: string, userEquipment: string[], age?: number): Exercice[] {
  const ageCaution = typeof age === 'number' && age >= 65;
  const categories = healthIssues ? detectHealthCategories(healthIssues) : [];

  if (categories.length === 0 && !ageCaution) {
    // Nothing to adapt for: no recognized health text and no age-based
    // caution. If text WAS entered but nothing matched, don't pretend to
    // have adapted anything — the UI calls detectHealthCategories directly
    // to warn the user their note wasn't understood.
    return exercises.filter(ex => hasRequiredEquipment(ex.name, userEquipment));
  }

  const modified: (Exercice | null)[] = [];
  const allNames = new Set(exercises.map(e => e.name));

  for (const ex of exercises) {
    let modifiedEx = { ...ex };
    let exclude = false;
    const nameLower = ex.name.toLowerCase();

    // Back issues
    if (categories.includes('dos')) {
      if (nameLower.includes('soulevé') || nameLower.includes('deadlift') || estRowingPenche(nameLower) || nameLower.includes('good morning')) {
        if (ex.name.includes('Soulevé') || nameLower.includes('good morning')) {
          // Le soulevé de terre classique devient un hip thrust (fessiers),
          // mais un soulevé roumain travaille surtout les ischios : avant,
          // il devenait lui aussi un hip thrust et les ischios tombaient à
          // 4 séries par semaine. On prend un leg curl, qui ne charge pas
          // la colonne.
          const ischios = ['Leg Curl Assis', 'Leg Curl', 'Leg Curl Glissé', 'Pont Fessier Unilatéral'];
          const candidats = ex.name === 'Soulevé de Terre' ? ['Hip Thrust', ...ischios] : [...ischios, 'Hip Thrust'];
          const choix = candidats.find(n => !allNames.has(n) && hasRequiredEquipment(n, userEquipment));
          modifiedEx.name = choix ?? 'Hip Thrust';
          allNames.add(modifiedEx.name);
        }
        modifiedEx.sets = Math.max(2, modifiedEx.sets - 1);
      }
    }

    // Shoulder issues
    if (categories.includes('epaule')) {
      if (nameLower.includes('développé') || nameLower.includes('bench') || nameLower.includes('dips')) {
        modifiedEx = {
          ...ex,
          name: ex.name.includes('Couché') ? 'Pompes' : 'Élévations Latérales',
          sets: 3,
          reps: '12-15',
          rest_seconds: 60,
        };
      }
    }

    // Clavicle: same pressing substitution as shoulder issues (bench/
    // overhead loading transmits straight through the collarbone), but
    // dips get excluded outright below via isExcludedForHealth instead of
    // substituted — there's no comparably effective dip regression that
    // meaningfully unloads the AC joint the way a dumbbell press does for
    // a barbell bench.
    if (categories.includes('clavicule') && !categories.includes('epaule')) {
      if (nameLower.includes('développé') || nameLower.includes('bench')) {
        modifiedEx = {
          ...ex,
          name: ex.name.includes('Couché') ? 'Pompes' : 'Élévations Latérales',
          sets: 3,
          reps: '12-15',
          rest_seconds: 60,
        };
      }
    }

    // Knee issues
    if (categories.includes('genou')) {
      if (nameLower.includes('squat') || nameLower.includes('fente') || nameLower.includes('step up') || nameLower.includes('box jump')) {
        // Presse à cuisses si on en a une ; sinon un pont fessier, qui garde
        // le travail des hanches sans flexion du genou sous charge. Avant, on
        // mettait la presse à tout le monde, et le filtre de matériel la
        // remplaçait ensuite par... un squat.
        const choix = ['Leg Press', 'Leg Extension', 'Chaise (Wall Sit)', 'Pont Fessier (Glute Bridge)', 'Pont Fessier Unilatéral']
          .find(n => !allNames.has(n) && hasRequiredEquipment(n, userEquipment)) ?? 'Pont Fessier (Glute Bridge)';
        allNames.add(choix);
        modifiedEx = {
          ...ex,
          name: choix,
          sets: 3,
          reps: '12-15',
          rest_seconds: 75,
        };
      }
    }

    // Wrist issues
    if (categories.includes('poignet')) {
      if (nameLower.includes('pompes') || nameLower.includes('push')) {
        modifiedEx.name = 'Pompes sur poings'; // Knuckle pushups are easier on wrists
      }
    }

    // Hamstring issues: the deadlift/hinge family loads the hamstrings
    // directly through a long lever arm — Leg Press keeps the session's
    // leg volume without that stretch-under-load, same substitute genou
    // uses for the squat/knee-flexion family and for the same reason.
    if (categories.includes('ischio_jambiers')) {
      if (nameLower.includes('soulevé') || nameLower.includes('deadlift') || nameLower.includes('leg curl') || nameLower.includes('good morning')) {
        modifiedEx = {
          ...ex,
          name: 'Leg Press',
          sets: 3,
          reps: '12-15',
          rest_seconds: 75,
        };
      }
    }

    // Calf issues: no safe 1:1 substitute to guess (any lower-leg push-off
    // still loads the same tissue), so this is volume reduction rather than
    // a rename — same reasoning as hip/neck issues below.
    if (categories.includes('mollet')) {
      if (nameLower.includes('mollet') || nameLower.includes('calf')) {
        modifiedEx.sets = Math.max(2, modifiedEx.sets - 1);
        modifiedEx.rest_seconds = modifiedEx.rest_seconds + 15;
      }
    }

    // Groin/adductor issues: wide-stance and lateral movements stress the
    // adductors most directly — narrow the stance conceptually by swapping
    // to a standard squat pattern rather than a lateral/sumo one.
    if (categories.includes('aine')) {
      if (nameLower.includes('sumo') || nameLower.includes('fente latérale') || nameLower.includes('adduct') || nameLower.includes('abduct')) {
        modifiedEx = {
          ...ex,
          name: 'Squat',
          sets: 3,
          reps: '12-15',
          rest_seconds: 75,
        };
      }
    }

    // Rib/thorax issues: heavy pressing and rotational core work both load
    // the ribcage directly (deep bracing under load, twisting torque) —
    // volume/rest reduction rather than a rename, since a lighter pressing
    // variant still loads the same structure to some degree.
    if (categories.includes('cotes')) {
      if (nameLower.includes('développé') || nameLower.includes('bench') || nameLower.includes('russian twist') || nameLower.includes('wood chop') || nameLower.includes('rotation')) {
        modifiedEx.sets = Math.max(2, modifiedEx.sets - 1);
        modifiedEx.rest_seconds = modifiedEx.rest_seconds + 15;
      }
    }

    // Elbow / ankle / pregnancy: these three categories work by outright
    // exclusion (no safe curated 1:1 substitute to guess from free text),
    // via the shared `isExcludedForHealth` predicate — the same one
    // `adjustSessionForTime`'s fallback pool consults, so a session left
    // short after this exclusion can never get padded back out with the
    // exercise that was just excluded.
    if (categories.includes('coude') || categories.includes('cheville') || categories.includes('pied') || categories.includes('clavicule') || categories.includes('ischio_jambiers') || categories.includes('mollet') || categories.includes('aine') || categories.includes('grossesse') || categories.includes('condition_grave') || categories.includes('mobilite_reduite') || ageCaution) {
      if (isExcludedForHealth(ex.name, categories, ageCaution)) {
        exclude = true;
      }
    }

    // Hip issues: reduce load/volume on the movements that most directly
    // load the hip joint, rather than trying to name a "hip-safe" 1:1
    // replacement (too individual to guess safely from free text).
    if (categories.includes('hanche')) {
      if (nameLower.includes('fente') || nameLower.includes('squat') || nameLower.includes('hip thrust') || nameLower.includes('step up')) {
        modifiedEx.sets = Math.max(2, modifiedEx.sets - 1);
        modifiedEx.rest_seconds = modifiedEx.rest_seconds + 15;
      }
    }

    // Ankle issues: handled above via isExcludedForHealth.
    // Foot issues: same — handled above via isExcludedForHealth (jump/run exclusion).

    // Neck issues
    if (categories.includes('nuque')) {
      if (nameLower.includes('tirage nuque')) {
        modifiedEx.name = 'Lat Pulldown';
      } else if (nameLower.includes('shrugs')) {
        modifiedEx.sets = Math.max(2, modifiedEx.sets - 1);
      }
    }

    // Pregnancy: handled above via isExcludedForHealth. Deliberately
    // conservative and generic — see the disclaimer shown next to the
    // health-notes field, which points to professional guidance rather than
    // relying solely on this automated pass.

    // Cardiovascular / respiratory conditions, serious/post-surgical
    // conditions, and age-based caution (65+): none of these are about any
    // single exercise, so this applies to every exercise in the session as
    // a general intensity reduction — layered on top of whatever body-part-
    // specific change already happened above (or none).
    if ((categories.includes('cardio_respiratoire') || categories.includes('condition_grave') || ageCaution) && !exclude) {
      modifiedEx.rest_seconds = Math.round((modifiedEx.rest_seconds * 1.3) / 15) * 15;
      if (nameLower.includes('jump') || nameLower.includes('sprint') || nameLower.includes('burpee') || nameLower.includes('sauté') || nameLower.includes('sautée')) {
        modifiedEx.sets = Math.max(2, modifiedEx.sets - 1);
      }
    }

    // CRITICAL: Verify equipment compatibility after any health modification,
    // and never let a health-driven substitution collide with an exercise
    // name already used elsewhere in the session.
    if (!exclude) {
      if (!hasRequiredEquipment(modifiedEx.name, userEquipment) || (modifiedEx.name !== ex.name && allNames.has(modifiedEx.name))) {
        const alt = findAlternativeExercise(modifiedEx.name, userEquipment, allNames);
        if (alt) {
          modifiedEx = { ...modifiedEx, name: alt };
        } else if (!hasRequiredEquipment(modifiedEx.name, userEquipment)) {
          // Neither original nor alternative works - exclude
          exclude = true;
        }
        // If it's only a naming collision (equipment is fine) and no
        // distinct alternative exists, fall through and let the final
        // dedup pass below drop the duplicate rather than losing the slot.
      }
    }

    if (!exclude) {
      allNames.delete(ex.name);
      allNames.add(modifiedEx.name);
      modified.push(modifiedEx);
    }
  }

  // Filter out nulls, then drop any residual duplicate names (keep the first).
  const seen = new Set<string>();
  const validModified = modified.filter((ex): ex is Exercice => {
    if (ex === null) return false;
    if (seen.has(ex.name)) return false;
    seen.add(ex.name);
    return true;
  });

  if (validModified.length > 0) return validModified;

  // Every exercise in the session was excluded for health reasons (e.g. an
  // ankle/pregnancy-unsafe session that's almost entirely jump/plyo work).
  // Falling back to the unfiltered, equipment-only exercise list here would
  // silently reintroduce the very exercises we just excluded for safety —
  // defeating the whole point of the adaptation. A short, universally-safe
  // session is the honest fallback: never empty, never unsafe.
  return categories.includes('mobilite_reduite')
    ? SEATED_FALLBACKS
    : [{ name: 'Gainage Planche', sets: 3, reps: '30-45s', rest_seconds: 45 }];
}

// Build a lookup of equipment id -> category, from DEFAULT_EQUIPMENT.
const EQUIPMENT_CATEGORY_BY_ID: Record<string, string> = DEFAULT_EQUIPMENT.reduce(
  (acc, eq) => ({ ...acc, [eq.id]: eq.category }),
  {} as Record<string, string>,
);

// Ensure the equipment the user selected in the "cardio", "sport",
// "fonctionnel" and "mobilite" categories is actually put to use in the
// program, instead of being silently ignored because the strength
// templates never reference it. For each such category the user has
// equipment for, we pick the single best-matching exercise from the
// library (best fit for their objectives/level) and add it — with its
// full usage instructions — to one session per week, rotating across
// sessions so the load is spread out rather than piling everything into
// one day.
function injectEquipmentSpecificExercises(
  sessions: Seance[],
  constraints: ProgramConstraints,
  objectifs: string[],
): Seance[] {
  const availableCategories = getAvailableSpecialCategories(constraints.equipment, EQUIPMENT_CATEGORY_BY_ID);
  if (availableCategories.length === 0 || sessions.length === 0) return sessions;

  const bonusByCategory: Partial<Record<ExerciseCategory, LibraryExercise>> = {};
  for (const category of availableCategories) {
    const compatible = getCompatibleLibraryExercises(
      category,
      constraints.equipment,
      objectifs,
      constraints.fitnessLevel,
    );
    if (compatible.length > 0) {
      bonusByCategory[category] = compatible[0];
    }
  }

  const bonusExercises = Object.values(bonusByCategory).filter((e): e is LibraryExercise => !!e);
  if (bonusExercises.length === 0) return sessions;

  // A duration-based bonus exercise (e.g. "18 min" of cycling) has a fixed
  // default length that has no relation to the requested session duration.
  // For a short session, inserting it as-is can singlehandedly blow the
  // entire time budget — and nothing downstream can shrink it afterward,
  // since continuous-duration exercises are deliberately protected from the
  // sets/rest reduction logic in adjustSessionForTime (their "sets" isn't a
  // repeat count). So we scale it down here, proportionally to how much
  // body time the session actually has, before it ever reaches that stage.
  const availableBodySeconds = Math.max(0, (constraints.sessionDurationMinutes - 8) * 60);
  const scaleBonusReps = (reps: string): string => {
    const match = reps.match(/(\d+)\s*min\b/i);
    if (!match) return reps;
    const original = parseInt(match[1]);
    const maxMinutes = Math.max(5, Math.round((availableBodySeconds * 0.25) / 60));
    const scaled = Math.min(original, maxMinutes);
    return reps.replace(/\d+\s*min\b/i, `${scaled} min`);
  };

  return sessions.map((session, idx) => {
    const bonus = bonusExercises[idx % bonusExercises.length];
    // Same drill already in the session under a discipline-specific name
    // (e.g. "Punching Bag Combo (Muay Thaï)") — don't add the generic one.
    const alreadyPresent = session.exercises.some(ex => ex.name === bonus.name || ex.name.startsWith(`${bonus.name} (`));
    if (alreadyPresent) return session;

    const scaledReps = scaleBonusReps(bonus.reps);
    const bonusEx: Exercice = {
      name: bonus.name,
      sets: bonus.sets,
      reps: scaledReps,
      rest_seconds: bonus.rest_seconds,
      instructions: getGenericInstructions(bonus.name, bonus.sets, scaledReps, bonus.rest_seconds) ?? '',
    };
    // Continuous cardio goes AFTER the strength work (doing 15+ minutes of
    // cardio first blunts the lifting that follows); drills, mobility and
    // functional work keep their place up front.
    if (bonus.category === 'cardio' && isDurationBasedReps(scaledReps)) {
      return { ...session, exercises: [...session.exercises, bonusEx] };
    }
    return {
      ...session,
      exercises: [
        {
          name: bonus.name,
          sets: bonus.sets,
          reps: scaledReps,
          rest_seconds: bonus.rest_seconds,
          // Rendered from the SCALED reps (not the library's raw default)
          // so a shortened bonus block ("12 min" instead of "18 min") never
          // shows prose still describing the original, longer duration.
          instructions: getGenericInstructions(bonus.name, bonus.sets, scaledReps, bonus.rest_seconds) ?? '',
        },
        ...session.exercises,
      ],
    };
  });
}

// Sessions whose label ends in " (2)" are the second pass through a short
// template within the same week. Give their non-main exercises a different
// member of the same family, so the week doesn't contain two identical days.
function diversifyRepeatedSessions(sessions: Seance[], equipment: string[]): Seance[] {
  const ctx = { ...currentContext(equipment), equipment };
  return sessions.map(session => {
    if (!/ \(2\)$/.test(session.session_type)) return session;
    const used = new Set(session.exercises.map(e => e.name));
    const exercises = session.exercises.map(ex => {
      const meta = getExerciseMeta(ex.name);
      if (ex.instructionsLocked || meta.role === 'principal' || meta.role === 'technique' || meta.role === 'cardio' || meta.role === 'mobilite') return ex;
      const alt = getFamilyMembers(ex.name)
        .filter(n => getExerciseMeta(n).tier === meta.tier)
        .find(n => isAllowedSubstitute(n, ctx, used));
      if (!alt) return ex;
      used.delete(ex.name);
      used.add(alt);
      return renameExercise(ex, alt);
    });
    return { ...session, session_type: session.session_type.replace(/ \(2\)$/, ' — variante B'), exercises };
  });
}

// ── Points faibles ─────────────────────────────────────────────────────────
// Trois leviers, appuyés sur la littérature sur l'hypertrophie :
//  1. Fréquence : chaque point faible travaillé en direct dans au moins deux
//     séances de la semaine (Schoenfeld 2016, deux fois par semaine fait
//     mieux qu'une à volume égal).
//  2. Ordre : l'exercice qui cible le point faible passe en tête de son
//     groupe, quand la fraîcheur est maximale (Simão 2012 : ce qui est fait
//     en premier progresse le plus).
//  3. Volume : cibles relevées dans ciblesAvecPointsFaibles, appliquées par
//     balanceWeeklyVolume.
// L'ajout se fait par échange avec un exercice d'isolation ou de gainage qui
// ne touche pas un point faible : la durée de séance ne bouge presque pas.

const ROLES_ECHANGEABLES = new Set(['isolation', 'core']);
const GRANDS_MUSCLES = new Set<VolumeMuscle>(['Pectoraux', 'Dos', 'Quadriceps', 'Ischio-jambiers', 'Fessiers']);

function candidatsPourMuscle(muscle: VolumeMuscle, ctx: GenContext, used: ReadonlySet<string>, dejaDansLaSemaine: ReadonlySet<string>): string[] {
  const rolesVoulus = muscle === 'Abdominaux' ? ['core'] : GRANDS_MUSCLES.has(muscle) ? ['secondaire', 'isolation'] : ['isolation', 'secondaire'];
  return Object.entries(EXERCISE_META)
    .filter(([name, meta]) => meta.primary[0] === muscle && rolesVoulus.includes(meta.role) && isAllowedSubstitute(name, ctx, used))
    .sort(([na, a], [nb, b]) =>
      (Number(dejaDansLaSemaine.has(na)) - Number(dejaDansLaSemaine.has(nb))) ||
      (rolesVoulus.indexOf(a.role) - rolesVoulus.indexOf(b.role)) ||
      (a.difficulty - b.difficulty) ||
      na.localeCompare(nb, 'fr'))
    .map(([name]) => name);
}

function cibleLeMuscle(name: string, muscle: VolumeMuscle): boolean {
  return getExerciseMeta(name).primary.includes(muscle);
}

/** Rang de tri dans la séance : les blocs non musculaires (échauffement
 * technique, mobilité, cardio long) ne bougent pas. */
function rangOrdre(ex: Exercice, faibles: readonly VolumeMuscle[]): number | null {
  const meta = getExerciseMeta(ex.name);
  if (isDurationBasedReps(ex.reps)) return null;
  if (meta.role === 'plio') return 0; // l'explosif reste avant la fatigue
  const vise = faibles.some(m => meta.primary.includes(m));
  if (meta.role === 'principal') return vise ? 1 : 2;
  if (meta.role === 'secondaire' || meta.role === 'isolation' || meta.role === 'core' || meta.role === 'prehension') return vise ? 3 : 4;
  return null;
}

export function prioriserPointsFaibles(sessions: Seance[], pointsFaibles: readonly string[], equipment: string[]): Seance[] {
  const faibles = normaliserPointsFaibles(pointsFaibles);
  if (faibles.length === 0 || sessions.length === 0) return sessions;
  const ctx = { ...currentContext(equipment), equipment };
  const out = sessions.map(s => ({ ...s, exercises: s.exercises.map(e => ({ ...e })) }));
  const cibles = ciblesAvecPointsFaibles(ciblesSelonSexe(getVolumeTargets(ctx.level, ctx.archetype as never), ACTIVE_CTX?.sexe), faibles);

  for (const muscle of faibles) {
    // Deux séances au minimum ; plus si le plancher de volume relevé ne
    // tient pas dans deux exercices (4 séries au plus chacun).
    const plancher = cibles[muscle]?.[0] ?? 8;
    const frequenceVoulue = Math.min(out.length, Math.max(2, Math.ceil(plancher / 4)));
    let seancesQuiLeCiblent = out.filter(s => s.exercises.some(e => cibleLeMuscle(e.name, muscle))).length;
    if (seancesQuiLeCiblent >= frequenceVoulue) continue;

    // Séances candidates : d'abord celles où le muscle travaille déjà en
    // secondaire (séance cohérente), puis les plus fournies en accessoires.
    const ordre = out
      .map((s, i) => ({ s, i }))
      .filter(({ s }) => !s.exercises.some(e => cibleLeMuscle(e.name, muscle)))
      .sort((a, b) => {
        const sec = (x: Seance) => Number(x.exercises.some(e => getExerciseMeta(e.name).secondary.includes(muscle)));
        return sec(b.s) - sec(a.s) || b.s.exercises.length - a.s.exercises.length || a.i - b.i;
      });

    for (const { s } of ordre) {
      if (seancesQuiLeCiblent >= frequenceVoulue) break;
      // On remplace l'accessoire dont le muscle est le mieux servi dans la
      // semaine, et jamais un exercice dont le retrait ferait passer un autre
      // muscle sous sa cible normale.
      const vol = computeWeeklyVolume(out);
      // Le seul exercice de gainage d'une séance reste en place.
      const nbCore = s.exercises.filter(e => getExerciseMeta(e.name).role === 'core').length;
      const remplacables = s.exercises
        .map((e, i) => ({ e, i, meta: getExerciseMeta(e.name) }))
        .filter(({ e, meta }) => !e.instructionsLocked && ROLES_ECHANGEABLES.has(meta.role) && !(meta.role === 'core' && nbCore <= 1) &&
          !isDurationBasedReps(e.reps) && meta.primary.length > 0 && !faibles.some(m => meta.primary.includes(m)) &&
          meta.primary.every(m => !cibles[m] || vol[m] - e.sets >= cibles[m]![0]))
        .sort((a, b) => (Number(a.meta.role === 'core') - Number(b.meta.role === 'core')) ||
          (Math.min(...b.meta.primary.map(m => vol[m])) - Math.min(...a.meta.primary.map(m => vol[m]))));
      const idx = remplacables.length > 0 ? remplacables[0].i : -1;
      const used = new Set(s.exercises.map(e => e.name));
      const semaine = new Set(out.flatMap(x => x.exercises.map(e => e.name)));
      if (idx < 0) {
        // Rien à échanger sans léser un autre muscle : on ajoute l'exercice.
        // Il est protégé lors du recalage de durée (visePointFaible), ce
        // sont les repos et les accessoires des autres muscles qui cèdent.
        const modele: Exercice = { name: '', sets: 3, reps: '10-15', rest_seconds: 60 };
        const ajout = candidatsPourMuscle(muscle, ctx, used, semaine)
          .map(n => applyRoleScheme(renameExercise(modele, n), ctx))
          .find(ex => muscle === 'Abdominaux' || !/\d+\s*s\b/.test(ex.reps));
        if (!ajout) break;
        s.exercises.push({ ...ajout, sets: Math.max(3, MIN_SETS_BY_ROLE[getExerciseMeta(ajout.name).role] + 1) });
        seancesQuiLeCiblent++;
        continue;
      }
      const ancien = s.exercises[idx];
      // Des répétitions, pas un maintien chronométré (sauf pour les abdos).
      const nouveau = candidatsPourMuscle(muscle, ctx, used, semaine)
        .map(n => applyRoleScheme(renameExercise(ancien, n), ctx))
        .find(ex => muscle === 'Abdominaux' || !/\d+\s*s\b/.test(ex.reps));
      if (!nouveau) break; // rien de compatible avec le matériel : inutile d'essayer ailleurs
      const choix = nouveau.name;
      s.exercises[idx] = { ...nouveau, sets: Math.max(nouveau.sets, MIN_SETS_BY_ROLE[getExerciseMeta(choix).role] + 1) };
      seancesQuiLeCiblent++;
    }
  }

  // Ordre dans chaque séance : on ne réordonne que les places des exercices
  // de musculation, les autres blocs gardent leur position.
  return out.map(s => {
    const places = s.exercises.map((e, i) => ({ e, i, r: rangOrdre(e, faibles) })).filter(x => x.r !== null);
    const tries = [...places].sort((a, b) => (a.r! - b.r!) || (a.i - b.i));
    const exercises = [...s.exercises];
    places.forEach((p, k) => { exercises[p.i] = tries[k].e; });
    return { ...s, exercises };
  });
}

export function creerProgramme(
  discipline: string,
  objectifs: string[],
  freq: number,
  dureeWeeks: number = 8,
  nom?: string,
  constraints?: ProgramConstraints,
): ProgrammeData {
  try {
    return creerProgrammeInterne(discipline, objectifs, freq, dureeWeeks, nom, constraints);
  } finally {
    ACTIVE_CTX = null;
  }
}

/** Phase label + set adjustment for a custom (hand-built) program week,
 * using the same proportional phase split as generated programs (the
 * builder page used to hardcode an 8-week split, so a 12-week custom plan
 * spent its last 6 weeks in "Décharge"). */
export function customWeekPhase(weekIndex: number, totalWeeks: number): { theme: string; setsDelta: number } {
  const phase = phaseForWeek(weekIndex, totalWeeks);
  return { theme: PHASE_LABELS.general[phase], setsDelta: phase === 0 || phase === 3 ? -1 : phase === 2 ? 1 : 0 };
}

function creerProgrammeInterne(
  discipline: string,
  objectifs: string[],
  freq: number,
  dureeWeeks: number = 8,
  nom?: string,
  constraints?: ProgramConstraints,
): ProgrammeData {
  if (constraints?.healthIssues) {
    const redFlags = detectRedFlags(constraints.healthIssues);
    if (redFlags.length > 0) {
      // Defense in depth: the UI (HealthNotesFeedback + the generate
      // buttons) is expected to block this before ever calling
      // creerProgramme, but generation itself must refuse too, in case
      // that gate is ever bypassed or a future caller forgets to check it.
      throw new Error(
        "Ce que vous avez décrit ressemble à un symptôme nécessitant une attention médicale immédiate. " +
        "Consultez un médecin ou les urgences avant toute activité physique. Aucun programme n'a été généré."
      );
    }
  }

  // Mobilité réduite gets a session template built from scratch with
  // genuinely seated-compatible exercises, rather than whatever happens to
  // survive after the regular discipline template is filtered for
  // standing-dependent movements — that produced thin, incoherent sessions
  // (a "legs day" with everything removed) instead of a well-structured one.
  const mobiliteReduiteDetectee = !!constraints?.healthIssues && detectHealthCategories(constraints.healthIssues).includes('mobilite_reduite');

  // When the person has chosen specific training weekdays, those days are
  // the source of truth for how many sessions/week get generated — the
  // numeric `freq` argument (e.g. from a stale profile field) is only used
  // as a fallback when no days were chosen.
  const effectiveFreq = constraints?.preferredDays && constraints.preferredDays.length > 0
    ? constraints.preferredDays.length
    : freq;

  const archetype = determineArchetype(objectifs);
  const level: FitnessLevel = constraints?.fitnessLevel ?? 'intermediaire';
  const pointsFaibles = normaliserPointsFaibles(constraints?.weakPoints);
  const sexe = constraints?.sexe === 'homme' || constraints?.sexe === 'femme' ? constraints.sexe : null;
  ACTIVE_CTX = {
    equipment: constraints?.equipment ?? [],
    level,
    maxDifficulty: MAX_DIFFICULTY_BY_LEVEL[level],
    excluded: new Set((constraints?.excludedExercises ?? []).map(n => n.trim().toLowerCase())),
    healthCategories: constraints?.healthIssues ? detectHealthCategories(constraints.healthIssues) : [],
    ageCaution: typeof constraints?.age === 'number' && constraints.age >= 65,
    archetype,
    // Role-based rep schemes apply to strength-focused disciplines always,
    // and to sport disciplines only when the person picked an objective that
    // calls for it (otherwise the sport template's own prescriptions win).
    applySchemes: !mobiliteReduiteDetectee && (STRENGTH_DISCIPLINES.has(discipline) || (archetype !== 'general' && archetype !== 'mobilite')),
    faibles: mobiliteReduiteDetectee ? [] : pointsFaibles,
    sexe,
  };

  let sessions = mobiliteReduiteDetectee
    ? buildWeeklySchedule(sessionsAdaptees(), effectiveFreq, constraints?.preferredDays)
    : getSessions(discipline, effectiveFreq, constraints?.equipment ?? [], constraints?.preferredDays, level);

  // Apply constraints if provided
  if (constraints) {
    // 1. Make sure equipment from cardio/sport/fonctionnel/mobilite categories
    // (never covered by the strength templates) actually gets used. Skipped
    // for the adapted seated template: it's already complete, and injected
    // library exercises (Cycling, Rameur...) aren't reliably caught by the
    // standing-exercise keyword filter below.
    if (!mobiliteReduiteDetectee) {
      sessions = injectEquipmentSpecificExercises(sessions, constraints, objectifs);
    }

    // 1.5. Make the chosen objectif(s) actually change the exercise
    // selection (not just sets/reps) — see the OBJECTIVE ARCHETYPES comment
    // above adjustForObjective. Runs before fitness-level scaling so a
    // 'debutant' or 'avance' adjustment always applies on top of the
    // already objective-appropriate baseline, not the other way around.
    sessions = sessions.map(session => ({
      ...session,
      exercises: adjustForObjective(session.exercises, objectifs, constraints.equipment),
    }));

    // 2. Adjust for fitness level (preserves equipment compatibility). This
    // changes set counts, so it MUST run before time-fitting — otherwise
    // its adjustment (e.g. 'avance' adding +1 set to every exercise) would
    // silently blow past the session duration target with nothing left to
    // re-check it.
    sessions = sessions.map(session => ({
      ...session,
      exercises: reposSelonSexe(adjustForFitnessLevel(session.exercises, constraints.fitnessLevel, constraints.equipment), sexe),
    }));

    // 3. Adjust for health issues (preserves equipment compatibility). Same
    // reasoning: must run before time-fitting, not after.
    sessions = sessions.map(session => ({
      ...session,
      exercises: adjustForHealthIssues(session.exercises, constraints.healthIssues, constraints.equipment, constraints.age),
    }));

    // 4. Time-fitting: the FINAL, authoritative pass for both equipment
    // compatibility and session duration. Whatever set/rest changes the two
    // steps above made, this always brings the session back within the
    // requested ±2 min tolerance.
    sessions = sessions.map(session =>
      adjustSessionForTime(session, constraints.sessionDurationMinutes, constraints.equipment, constraints.healthIssues, constraints.age)
    );

    // 4.5. Health safety net. Step 3 renames some exercises to a fixed
    // "safer" target (e.g. genou -> 'Leg Press') without checking it's
    // actually compatible with the user's equipment; when it isn't, step 4
    // re-substitutes it using the equipment-fallback chain, which has no
    // concept of health exclusions and can land back on something the
    // health pass was specifically trying to avoid (e.g. ending up at
    // 'Squat Jump' for someone with knee issues, via the 'squat' pattern's
    // wider fallback pool). This is the final, authoritative check: replace
    // anything still health-sensitive with a pattern-alternative that is
    // BOTH equipment-compatible AND health-safe, or drop it if none exists.
    sessions = sessions.map(session => {
      const exercises = enforceHealthSafety(session.exercises, constraints.healthIssues, constraints.equipment, constraints.age);
      if (exercises.length === session.exercises.length) {
        return { ...session, exercises }; // same count: a name-only swap never changes duration
      }
      // An exercise was dropped outright (no safe + compatible alternative
      // existed) — the session is now shorter than requested. Re-run the
      // same time-fitting pass used everywhere else to pad it back out
      // using the exercises that ARE known-safe, rather than leaving the
      // user a session shorter than they asked for.
      return adjustSessionForTime(
        { ...session, exercises },
        constraints.sessionDurationMinutes,
        constraints.equipment,
        constraints.healthIssues,
        constraints.age
      );
    });

    // 4.6. User avoid-list: swap out (or drop) any exercise the person has
    // explicitly marked as disliked/impossible via "Remplacer cet exercice"
    // (excluded_exercises table, fetched by the caller and passed in here).
    // Runs after the health pass so a health-driven substitution can't
    // silently reintroduce something already on the person's own list.
    if (constraints.excludedExercises && constraints.excludedExercises.length > 0) {
      sessions = sessions.map(session => {
        const exercises = excludeDislikedExercises(session.exercises, constraints.excludedExercises!, constraints.equipment);
        if (exercises.length === session.exercises.length) {
          return { ...session, exercises };
        }
        return adjustSessionForTime(
          { ...session, exercises },
          constraints.sessionDurationMinutes,
          constraints.equipment,
          constraints.healthIssues,
          constraints.age
        );
      });
    }

    // 4.7. Repeated sessions in the same week (a 3-session sport template run
    // 4 to 6 times a week) used to be exact copies. The second pass now gets
    // family variants of its accessories (main lifts kept).
    sessions = diversifyRepeatedSessions(sessions, constraints.equipment);

    // 4.75. Points faibles : fréquence et ordre (le volume suit en 4.8).
    if (!mobiliteReduiteDetectee && pointsFaibles.length > 0) {
      sessions = prioriserPointsFaibles(sessions, pointsFaibles, constraints.equipment);
    }

    // 4.8. Weekly volume per muscle: for strength-focused programs, move sets
    // between exercises of the same session so every muscle group lands in
    // a sensible weekly range for the person's level and objective.
    if (!mobiliteReduiteDetectee && STRENGTH_DISCIPLINES.has(discipline) && sessions.length >= 2) {
      sessions = balanceWeeklyVolume(sessions, ciblesAvecPointsFaibles(ciblesSelonSexe(getVolumeTargets(level, archetype), sexe), pointsFaibles));
    }

    // 5. Fill in generic technique instructions for any exercise that
    // doesn't already carry them (cardio/sport/fonctionnel/mobilite
    // exercises already have specific ones from the library).
    sessions = sessions.map(session => ({
      ...session,
      exercises: session.exercises.map(ex =>
        ex.instructions ? ex : { ...ex, instructions: getGenericInstructions(ex.name, ex.sets, ex.reps, ex.rest_seconds) }
      ),
    }));

    // 6. Recalculate session durations after all adjustments
    sessions = sessions.map(session => {
      const exSeconds = session.exercises.reduce((sum, ex) =>
        sum + calculateExerciseTimeSeconds(ex.sets, ex.reps, ex.rest_seconds), 0);
      const totalSeconds = exSeconds + 8 * 60; // warmup + cooldown
      return {
        ...session,
        duration_minutes: Math.round(totalSeconds / 60),
      };
    });
  }

  const weeks = buildSemaines(
    sessions, dureeWeeks, archetype, constraints,
    constraints && !mobiliteReduiteDetectee && STRENGTH_DISCIPLINES.has(discipline)
      ? ciblesAvecPointsFaibles(ciblesSelonSexe(getVolumeTargets(level, archetype), sexe), pointsFaibles)
      : undefined,
  );

  // Final safety net: whatever formula touched rest_seconds along the way
  // (compression, health-driven multipliers, progression...), round every
  // value to a clean 5s increment so nothing like "186s" or "63s" ever
  // reaches the UI — round numbers only, matching the rest of the library.
  for (const week of weeks) {
    for (const session of week.sessions) {
      for (const ex of session.exercises) {
        ex.rest_seconds = Math.max(0, Math.round(ex.rest_seconds / 5) * 5);
      }
    }
  }

  const disciplineLabel = DISCIPLINES_SPORT.find(d => d.value === discipline)?.label || discipline;
  const objectifsStr = objectifs.length > 0 ? objectifs.join(', ') : 'performance générale';

  // Build detailed constraint notes
  let constraintNotes = '';
  if (constraints) {
    const parts: string[] = [];
    parts.push(`Durée séance: ${constraints.sessionDurationMinutes}min`);
    if (constraints.equipment.length > 0) {
      const equipmentNames = constraints.equipment.map(eqId => {
        const eq = DEFAULT_EQUIPMENT.find(e => e.id === eqId);
        return eq?.name || eqId;
      });
      parts.push(`Matériel: ${equipmentNames.slice(0, 5).join(', ')}${equipmentNames.length > 5 ? '...' : ''}`);
    }
    parts.push(`Niveau: ${constraints.fitnessLevel}`);
    if (constraints.healthIssues) {
      const detected = detectHealthCategories(constraints.healthIssues);
      parts.push(
        detected.length > 0
          ? `Adaptations santé: ${detected.map(c => HEALTH_CATEGORY_LABELS[c]).join(', ')}`
          : 'Adaptations santé: aucune catégorie reconnue dans le texte fourni'
      );
    }
    if (pointsFaibles.length > 0 && !mobiliteReduiteDetectee) {
      parts.push(`Points faibles prioritaires: ${pointsFaibles.join(', ')}`);
    }
    const vol = formatWeeklyVolume(computeWeeklyVolume(sessions));
    if (vol) parts.push(`Volume hebdo (séries par muscle) : ${vol}`);
    if (typeof constraints.age === 'number' && constraints.age >= 65) {
      parts.push('Prudence liée à l\'âge: repos allongé, mouvements à impact évités');
    }
    constraintNotes = ` | Contraintes: ${parts.join(', ')}`;
  }

  // Phase description built from the ACTUAL computed phases for this
  // program's duration/archetype, rather than a hardcoded "sem 1-2 / 3-4 /
  // 5-6 / 7-8" string that used to silently mismatch any program that
  // wasn't exactly 8 weeks long.
  const labels = PHASE_LABELS[archetype];
  const phaseRanges: string[] = [];
  let rangeStart = 1;
  let currentPhase = phaseForWeek(0, dureeWeeks);
  for (let w = 1; w <= dureeWeeks; w++) {
    const phase = w < dureeWeeks ? phaseForWeek(w, dureeWeeks) : -1; // -1 forces a flush after the last week
    if (phase !== currentPhase) {
      const rangeEnd = w;
      const rangeLabel = rangeStart === rangeEnd ? `sem ${rangeStart}` : `sem ${rangeStart}-${rangeEnd}`;
      phaseRanges.push(`${labels[currentPhase]} (${rangeLabel})`);
      rangeStart = w + 1;
      currentPhase = phase as 0 | 1 | 2 | 3;
    }
  }
  const phasesStr = phaseRanges.join(' → ');

  return {
    title: nom || `Programme ${disciplineLabel} — ${dureeWeeks} semaines`,
    description: `Programme adapté à la discipline: ${disciplineLabel}. Objectifs: ${objectifsStr}.${constraints ? ` Durée séances: ${constraints.sessionDurationMinutes} min.` : ''}${pointsFaibles.length > 0 && !mobiliteReduiteDetectee ? ` Points faibles travaillés en priorité : ${pointsFaibles.join(', ').toLowerCase()}.` : ''}`,
    ai_notes: `Sport: ${disciplineLabel} | Objectifs: ${objectifsStr} | Fréquence: ${effectiveFreq}x/sem | Phases: ${phasesStr}${constraintNotes}.`,
    weeks,
  };
}

// Calcul nutritionnel déplacé dans programNutrition.ts ; réexporté ici pour
// ne pas casser les imports existants.
export { calculerNutrition } from './programNutrition';
