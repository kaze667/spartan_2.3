import { hasRequiredEquipment, DEFAULT_EQUIPMENT } from './equipment';
import { getCompatibleLibraryExercises, getAvailableSpecialCategories, getGenericInstructions, findPatternBasedAlternative, getPatternAlternatives, getMuscleGroups } from './exerciseDatabase';
import type { ExerciseCategory, LibraryExercise } from './exerciseDatabase';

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
  'Traction Pronation': ['Traction Assistée Élastique', 'Traction Supination', 'Traction Australienne', 'Lat Pulldown', 'Tirage Horizontal'],
  'Traction Pronation Lestée': ['Traction Pronation', 'Traction Australienne', 'Lat Pulldown'],
  'Traction Supination': ['Traction Assistée Élastique', 'Traction Pronation', 'Traction Australienne', 'Lat Pulldown'],
  'Traction Australienne': ['Tirage Horizontal', 'Lat Pulldown'],
  'Leg Press': ['Squat Goblet', 'Fentes', 'Step Up'],
  'Tirage Horizontal': ['Tirage Horizontal Barre', 'Tirage Élastique Horizontal', 'Rowing Haltère Un Bras', 'Rowing Kettlebell', 'Rowing Landmine'],
  'Tirage Horizontal Barre': ['Tirage Horizontal', 'Tirage Élastique Horizontal', 'Rowing Haltère Un Bras', 'Rowing Kettlebell'],
  'Rowing Haltère Un Bras': ['Rowing Haltères Buste Penché', 'Renegade Row', 'Rowing Kettlebell', 'Tirage Horizontal'],
  'Dips': ['Pompes Serrées', 'Extension Triceps Poulie', 'Extension Triceps Haltère'],
  'Tirage Nuque Poulie': ['Lat Pulldown', 'Tirage Horizontal', 'Traction Pronation'],
  'Curl Barre': ['Curl Pupitre', 'Curl Biceps', 'Curl Concentré'],
  'Hip Thrust': ['Ischio Hip Thrust', 'Kettlebell Swing', 'Pont Fessier (Glute Bridge)'],
  'Mollets Debout': ['Calf Raise Machine'],
  'Leg Curl Assis': ['Nordic Hamstring', 'Single Leg RDL'],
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

// Rep/rest recipe applied per archetype. Only touched when reps is a plain
// numeric range/count (e.g. "8-10", "12") — isometric holds ("30s"),
// per-side reps, distances and durations are deliberately left untouched
// since blindly rewriting them would corrupt the prescription (e.g. turning
// a 45s plank hold into a nonsensical "12-15s" via the recipe below).
function isPlainRepRange(reps: string): boolean {
  return /^\d+(-\d+)?$/.test(reps.trim());
}

const ARCHETYPE_REP_RECIPE: Partial<Record<ObjectiveArchetype, { reps: string; minRest: number; maxRest: number }>> = {
  force: { reps: '4-6', minRest: 150, maxRest: 240 },
  hypertrophie: { reps: '8-12', minRest: 60, maxRest: 90 },
  endurance: { reps: '15-20', minRest: 20, maxRest: 45 },
  explosivite: { reps: '5-8', minRest: 90, maxRest: 150 },
  definition: { reps: '12-15', minRest: 20, maxRest: 45 },
  prevention: { reps: '10-15', minRest: 60, maxRest: 90 },
};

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
    'Fentes': 'Squat Barre',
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

// Adjusts an exercise's reps/rest to fit the archetype's recipe. Sets are
// left untouched here — set-count progression across the week is handled
// separately by appliquerProgression, so the two layers don't fight.
function applyRepRecipe(ex: Exercice, archetype: ObjectiveArchetype): Exercice {
  const recipe = ARCHETYPE_REP_RECIPE[archetype];
  if (!recipe || isDurationBasedReps(ex.reps) || !isPlainRepRange(ex.reps)) return ex;
  return {
    ...ex,
    reps: recipe.reps,
    rest_seconds: Math.min(recipe.maxRest, Math.max(recipe.minRest, ex.rest_seconds)),
  };
}

// Makes the chosen objectif(s) actually change which exercises appear, not
// just how many reps/how much rest — the main gap this pass closes. Applies
// the archetype's curated swap (if any, and if equipment-compatible),
// falling back to the existing equipment-substitution chain when the swap
// target isn't available, then applies the archetype's rep/rest recipe.
function adjustForObjective(exercises: Exercice[], objectifs: string[], userEquipment: string[]): Exercice[] {
  const archetype = determineArchetype(objectifs);
  if (archetype === 'general' || archetype === 'mobilite') return exercises;

  const swaps = ARCHETYPE_EXERCISE_SWAPS[archetype] ?? {};
  const allNames = new Set(exercises.map(e => e.name));
  const modified: (Exercice | null)[] = [];

  for (const ex of exercises) {
    let name = ex.name;
    const swapTarget = swaps[ex.name];

    if (swapTarget && swapTarget !== ex.name && !allNames.has(swapTarget) && hasRequiredEquipment(swapTarget, userEquipment)) {
      name = swapTarget;
    }

    let modifiedEx = { ...ex, name };

    // If the (possibly swapped) exercise isn't equipment-compatible or now
    // collides with another exercise already in the session, fall back to
    // the general substitution chain rather than dropping the slot.
    if (!hasRequiredEquipment(modifiedEx.name, userEquipment) || (modifiedEx.name !== ex.name && allNames.has(modifiedEx.name))) {
      const alt = findAlternativeExercise(modifiedEx.name, userEquipment, allNames);
      if (alt) {
        modifiedEx = { ...modifiedEx, name: alt };
      } else if (!hasRequiredEquipment(modifiedEx.name, userEquipment)) {
        modifiedEx = ex; // keep original rather than lose the slot entirely
      }
    }

    modifiedEx = applyRepRecipe(modifiedEx, archetype);

    allNames.delete(ex.name);
    allNames.add(modifiedEx.name);
    modified.push(modifiedEx);
  }

  const seen = new Set<string>();
  const result = modified.filter((ex): ex is Exercice => {
    if (ex === null) return false;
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
      if (phase === 0 || phase === 3) return { ...ex, sets: Math.max(2, ex.sets - 1) }; // adapt / deload
      const isPriority = !hasCompound || isCompoundExercise(ex.name);
      if (phase === 2) {
        // Peak: concentrate the extra volume (base bump + weekly bump) on
        // primary/compound movements rather than bumping every exercise
        // uniformly. Sessions with no clearly compound movement (mobility,
        // yoga...) fall back to bumping everything so they still progress.
        return isPriority ? { ...ex, sets: ex.sets + 1 + weeklyBump } : ex;
      }
      if (phase === 1 && weeklyBump > 0 && isPriority) {
        return { ...ex, sets: ex.sets + weeklyBump };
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
function refitPeriodizedSession(session: Seance, targetMinutes: number, isLightPhase = false): Seance {
  const warmupSeconds = 5 * 60;
  const cooldownSeconds = 3 * 60;
  const availableSeconds = targetMinutes * 60 - warmupSeconds - cooldownSeconds;
  const toleranceSeconds = 2 * 60;
  const MAX_STEPS = 300;
  const MIN_EXERCISES = 3;

  const exercises = session.exercises.map(ex => ({ ...ex }));
  const restFloors = exercises.map(ex => Math.max(30, Math.round(ex.rest_seconds * 0.7 / 5) * 5));
  const recompute = () => exercises.reduce((sum, ex) =>
    sum + calculateExerciseTimeSeconds(ex.sets, ex.reps, ex.rest_seconds), 0);
  let currentSeconds = recompute();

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
      } else if (exercises.length > MIN_EXERCISES) {
        // Same reasoning as adjustSessionForTime: don't blindly pop the
        // last exercise (core is almost always templated last) — trim the
        // last non-core one first, and only fall back to removing core if
        // nothing else is left.
        let idxToRemove = exercises.length - 1;
        for (let i = exercises.length - 1; i >= 0; i--) {
          if (!isCoreExercise(exercises[i].name)) {
            idxToRemove = i;
            break;
          }
        }
        exercises.splice(idxToRemove, 1);
      } else {
        const adjustable = exercises.filter(ex => !isDurationBasedReps(ex.reps) && ex.sets > 2);
        if (adjustable.length > 0) {
          adjustable.sort((a, b) => b.sets - a.sets);
          adjustable[0].sets -= 1;
        } else {
          // Last resort: reduce the round count of a duration-based drill
          // (e.g. 6 rounds of "2 min (round)" -> 5 rounds). A shorter
          // combat-sports session realistically means fewer rounds, not
          // shorter rounds or no rest between them — round length and
          // rest are technique/recovery constants; round COUNT is the one
          // thing that legitimately scales down with less time available.
          const roundBased = exercises.filter(ex => isDurationBasedReps(ex.reps) && ex.sets > 1);
          if (roundBased.length === 0) break;
          roundBased.sort((a, b) => b.sets - a.sets);
          roundBased[0].sets -= 1;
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
      const restCap = isLightPhase ? 240 : 180;
      const restRoom = exercises.filter(ex => !isDurationBasedReps(ex.reps) && ex.rest_seconds < restCap);
      if (restRoom.length > 0) {
        restRoom.sort((a, b) => a.rest_seconds - b.rest_seconds);
        restRoom[0].rest_seconds += 15;
      } else {
        const adjustable = exercises.filter(ex => !isDurationBasedReps(ex.reps) && ex.sets < 6);
        if (adjustable.length === 0) break;
        adjustable.sort((a, b) => a.sets - b.sets);
        adjustable[0].sets += 1;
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
  userEquipment: string[],
  healthCategories: HealthCategory[] = [],
  ageCaution = false,
  seed = 0
): Exercice[] {
  const rotationSlot = Math.floor(weekIndex / EXERCISE_ROTATION_PERIOD_WEEKS);
  // Names finalized for this session so far, seeded with every slot's
  // original template name so no two slots can ever resolve to the same
  // exercise (e.g. two different rows both rotating onto "Rowing Barre").
  const finalNames = new Set<string>(exercises.map(e => e.name));
  return exercises.map((ex, idx) => {
    finalNames.delete(ex.name);
    const alternatives = getPatternAlternatives(ex.name, userEquipment, finalNames, 10)
      // Same health-safety rules as the rest of the pipeline (see
      // adjustForHealthIssues) — a pattern-compatible alternative isn't
      // necessarily a medically-appropriate one (e.g. Squat Jump is a valid
      // 'squat' alternative but flagged for knee issues).
      .filter(name => !isHealthSensitive(name, healthCategories, ageCaution));
    const pool = [ex.name, ...alternatives];
    const pick = pool[(hashSeed(seed, ex.name, idx) + rotationSlot) % pool.length];
    finalNames.add(pick);
    if (pick === ex.name) return ex;
    // Pattern-level instructions are identical for every exercise sharing
    // that pattern, so this stays accurate for the new exercise too — see
    // getGenericInstructions in exerciseDatabase.ts. withForcedDuration
    // guards the few exercises (Deadhang) that can never correctly inherit
    // a rep-count range from whatever rep-based exercise they replace.
    const swapped = withForcedDuration({ ...ex, name: pick });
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
  constraints?: ProgramConstraints
): Semaine[] {
  const labels = PHASE_LABELS[archetype];
  const schedule = computePhaseSchedule(dureeWeeks);
  const healthCategories = constraints?.healthIssues ? detectHealthCategories(constraints.healthIssues) : [];
  const ageCaution = typeof constraints?.age === 'number' && constraints.age >= 65;
  // Randomised once per generated program (not per week) so that
  // rotation stays *stable within* this program — a given exercise slot
  // keeps the same variant for its whole EXERCISE_ROTATION_PERIOD_WEEKS
  // window — while two different generations for the same
  // discipline/frequency start from a genuinely different point in each
  // pattern's alternatives pool, instead of both always landing on the
  // exact same substitutions.
  const varietySeed = Math.floor(Math.random() * 1_000_000);
  return Array.from({ length: dureeWeeks }, (_, i) => {
    const { phase, weekInPhase } = schedule[i];
    const rotatedSessions = sessions.map((s, si) => ({
      ...s,
      exercises: (
        (phase === 0 || phase === 3)
          ? s.exercises
          : varierExercicesSemaine(s.exercises, i, constraints?.equipment ?? [], healthCategories, ageCaution, varietySeed)
      // Duration/round variation runs every week regardless of phase (see
      // varyContinuousExercise above) — unlike name rotation, it's a light
      // enough touch that even adaptation/deload weeks shouldn't show the
      // exact same number every single day.
      ).map((ex, idx) => varyContinuousExercise(ex, varietySeed, i, si, idx, phase)),
    }));
    let sessionsForWeek = appliquerProgression(rotatedSessions, phase, weekInPhase);
    if (constraints) {
      // Guarantee the requested session duration holds every single week of
      // the program, not just the first one — periodization changes volume,
      // never the time budget the user actually has available.
      sessionsForWeek = sessionsForWeek.map(s => refitPeriodizedSession(s, constraints.sessionDurationMinutes, phase === 0 || phase === 3));
    }
    // Final resync: appliquerProgression and refitPeriodizedSession above
    // both adjust sets/reps/rest_seconds to hit volume and time-budget
    // targets — but until this pass, nothing re-rendered the *text*
    // describing those numbers afterward, so a displayed "2 séries / 150s
    // de repos" could still be paired with instructions that said "3
    // séries... 2 minutes de repos" (whatever was true when the text was
    // first generated, several adjustments ago). Recomputing here, as the
    // very last step for the week, guarantees the prose always matches
    // what's actually on screen. Locked exercises (a few hand-authored,
    // context-specific texts — see Exercice.instructionsLocked) are left
    // untouched, since none of them reference a number in the first place.
    sessionsForWeek = sessionsForWeek.map((s, si) => ({
      ...s,
      exercises: s.exercises.map((ex, idx) => {
        if (ex.instructionsLocked) return withForcedDuration(ex);
        const fixed = withForcedDuration(ex);
        const variantSeed = hashSeed(varietySeed, `${fixed.name}#final#${si}`, i * 31 + idx);
        return { ...fixed, instructions: getGenericInstructions(fixed.name, fixed.sets, fixed.reps, fixed.rest_seconds, variantSeed) ?? fixed.instructions };
      }),
    }));
    return {
      week_number: i + 1,
      theme: labels[phase],
      sessions: sessionsForWeek,
    };
  });
}

// ── Templates par discipline ──────────────────────────────────────────────

const sessionsPPL = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Push (Poussée)', duration_minutes: 60,
    exercises: [
      { name: 'Développé Incliné Haltères', sets: 4, reps: '8-10', rest_seconds: 90 },
      { name: 'Développé Couché', sets: 4, reps: '8-10', rest_seconds: 90 },
      { name: 'Écartés Haltères', sets: 3, reps: '10-15', rest_seconds: 60 },
      { name: 'Élévations Latérales', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Développé Militaire', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Wrist Curl Inversé', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mardi', session_type: 'Pull (Tirage)', duration_minutes: 60,
    exercises: [
      { name: 'Tirage Horizontal Barre', sets: 4, reps: '8-10', rest_seconds: 90 },
      { name: 'Traction Pronation', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Tirage Nuque Poulie', sets: 3, reps: '8-12', rest_seconds: 60 },
      { name: 'Rowing Haltère Un Bras', sets: 3, reps: '10-12 par bras', rest_seconds: 60 },
      { name: 'Face Pull', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Shrugs', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Wrist Curl', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Jeudi', session_type: 'Jambes', duration_minutes: 65,
    exercises: [
      { name: 'Squat Barre', sets: 4, reps: '6-8', rest_seconds: 120 },
      { name: 'Leg Press', sets: 3, reps: '8-12', rest_seconds: 90 },
      { name: 'Leg Curl Assis', sets: 3, reps: '8-12', rest_seconds: 60 },
      { name: 'Leg Extension', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Mollets Debout', sets: 4, reps: '15-20', rest_seconds: 45 },
      { name: 'Gainage Dynamique', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '8 par côté', rest_seconds: 45 },
    ],
  },
];

// Seated / upper-body session template used when mobilite_reduite is
// detected — built from scratch with genuinely seated-compatible exercises,
// rather than relying on the regular templates surviving after standing
// exercises get filtered out of them. Still a general-purpose baseline, not
// a substitute for a program built with an APA (activité physique adaptée)
// professional — see the disclaimer shown next to the health-notes field.
const sessionsAdaptees = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Haut du corps — Poussée', duration_minutes: 45,
    exercises: [
      { name: 'Développé Épaules Assis', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Développé Poitrine Assis', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Élévations Latérales Assises', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Extension Triceps Assis', sets: 3, reps: '10-15', rest_seconds: 60 },
      { name: 'Gainage Assis', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Rotation Assise (Buste)', sets: 3, reps: '10 par côté', rest_seconds: 30 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Haut du corps — Tirage', duration_minutes: 45,
    exercises: [
      { name: 'Rowing Assis Élastique', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Traction Élastique Assise', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Curl Biceps Assis', sets: 3, reps: '10-15', rest_seconds: 60 },
      { name: 'Rotation Thoracique', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Gainage Assis', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Wrist Curl', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Rotation Assise (Buste)', sets: 3, reps: '10 par côté', rest_seconds: 30 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Cardio & Mobilité', duration_minutes: 40,
    exercises: [
      { name: 'Shadow Boxing', sets: 4, reps: '30-45s', rest_seconds: 45 },
      { name: 'Cercles Épaules', sets: 2, reps: '15 par sens', rest_seconds: 30 },
      { name: 'Rotation Hanche Assise', sets: 3, reps: '10 par côté', rest_seconds: 30 },
      { name: 'Étirements Poitrine', sets: 2, reps: '30s', rest_seconds: 20 },
      { name: 'Gainage Assis', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Rotation Assise (Buste)', sets: 2, reps: '10 par côté', rest_seconds: 30 },
    ],
  },
];

const sessionsFullBody = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Full Body A', duration_minutes: 50,
    exercises: [
      { name: 'Squat Barre', sets: 3, reps: '8-10', rest_seconds: 120 },
      { name: 'Développé Couché', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Tirage Horizontal', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Élévations Latérales', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Gainage Planche', sets: 3, reps: '30-60s', rest_seconds: 45 },
      { name: 'Wrist Curl', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Full Body B', duration_minutes: 50,
    exercises: [
      { name: 'Soulevé de Terre', sets: 3, reps: '5-8', rest_seconds: 120 },
      { name: 'Développé Militaire', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Traction Pronation', sets: 3, reps: '6-10', rest_seconds: 90 },
      { name: 'Shrugs', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Leg Curl Assis', sets: 3, reps: '10-12', rest_seconds: 60 },
      { name: 'Wrist Curl', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Full Body C', duration_minutes: 45,
    exercises: [
      { name: 'Leg Press', sets: 3, reps: '10-12', rest_seconds: 90 },
      { name: 'Développé Incliné', sets: 3, reps: '8-12', rest_seconds: 90 },
      { name: 'Tirage Nuque Poulie', sets: 3, reps: '10-12', rest_seconds: 90 },
      { name: 'Curl Biceps', sets: 3, reps: '10-15', rest_seconds: 60 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
    ],
  },
];

// Upper/Lower split — used for the 2-day format (Haut/Bas) and as the 4th
// and 5th days of the higher-frequency formats below. Each session covers
// its half of the body in one sitting rather than the PPL split's
// push/pull separation, since at only 2 sessions/week there isn't enough
// weekly frequency to justify three separate splits.
const sessionsHautBas = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Haut du corps', duration_minutes: 60,
    exercises: [
      { name: 'Développé Couché', sets: 4, reps: '8-10', rest_seconds: 90 },
      { name: 'Tirage Horizontal Barre', sets: 4, reps: '8-10', rest_seconds: 90 },
      { name: 'Développé Militaire', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Traction Pronation', sets: 3, reps: '6-10', rest_seconds: 90 },
      { name: 'Écartés Haltères', sets: 3, reps: '10-15', rest_seconds: 60 },
      { name: 'Élévations Latérales', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Curl Biceps', sets: 2, reps: '10-15', rest_seconds: 60 },
      { name: 'Extension Triceps', sets: 2, reps: '10-15', rest_seconds: 60 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Jeudi', session_type: 'Bas du corps', duration_minutes: 60,
    exercises: [
      { name: 'Squat Barre', sets: 4, reps: '6-8', rest_seconds: 120 },
      { name: 'Leg Press', sets: 3, reps: '10-12', rest_seconds: 90 },
      { name: 'Leg Curl Assis', sets: 3, reps: '10-12', rest_seconds: 60 },
      { name: 'Leg Extension', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Fentes', sets: 3, reps: '10 par jambe', rest_seconds: 75 },
      { name: 'Mollets Debout', sets: 4, reps: '15-20', rest_seconds: 45 },
      { name: 'Gainage Dynamique', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
];

// Explicit training split per weekly frequency, exactly as decided: with
// day selection now capped at 6 (always one full rest day — see
// EXERCISE_ROTATION_PERIOD_WEEKS / buildWeeklySchedule's day cap), each
// frequency maps to ONE specific, deliberately-chosen split rather than a
// generic pool that happens to get cycled/repeated to fill the slot count:
//   1j = Full Body · 2j = Haut/Bas · 3j = PPL · 4j = PPL + Full Body
//   5j = PPL + Haut/Bas · 6j = PPL x2 (the standard "PPL PPL" 6-day split)
// Returns sessions in day-order with placeholder `day` fields — the
// caller (buildWeeklySchedule) overwrites `day` with the real weekday, so
// only the ORDER and COUNT of this array matter here.
function sessionsSelonFrequence(freq: number): Seance[] {
  const [push, pull, jambes] = sessionsPPL();
  const [fullBody] = sessionsFullBody();
  const [haut, bas] = sessionsHautBas();
  const clamped = Math.max(1, Math.min(6, Math.round(freq) || 3));
  switch (clamped) {
    case 1:
      return [fullBody];
    case 2:
      return [haut, bas];
    case 3:
      return [push, pull, jambes];
    case 4:
      return [push, pull, jambes, fullBody];
    case 5:
      return [push, pull, jambes, haut, bas];
    case 6:
    default:
      // Second PPL pass, labeled so the UI reads clearly as a repeat of
      // the split rather than an accidental duplicate — same convention
      // buildWeeklySchedule already uses when a pool repeats.
      return [
        push, pull, jambes,
        { ...push, session_type: `${push.session_type} (2)` },
        { ...pull, session_type: `${pull.session_type} (2)` },
        { ...jambes, session_type: `${jambes.session_type} (2)` },
      ];
  }
}

// Sessions athlétisme (sport collectif: football, basket, rugby, etc.)
const sessionsAthlSportCollectif = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force & Explosivité', duration_minutes: 60,
    exercises: [
      { name: 'Squat Barre', sets: 4, reps: '5-6', rest_seconds: 120 },
      { name: 'Soulevé de Terre Roumain', sets: 3, reps: '6-8', rest_seconds: 120 },
      { name: 'Fentes Sautées', sets: 3, reps: '8 par jambe', rest_seconds: 90 },
      { name: 'Box Jump', sets: 4, reps: '6', rest_seconds: 90 },
      { name: 'Farmer Walk', sets: 3, reps: '30-40 pas', rest_seconds: 90 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Haut du Corps & Core', duration_minutes: 55,
    exercises: [
      { name: 'Développé Couché', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Tirage Horizontal Barre', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Développé Militaire', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Farmer Walk', sets: 3, reps: '30-40 pas', rest_seconds: 90 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Vitesse & Puissance', duration_minutes: 55,
    exercises: [
      { name: 'Squat Jump', sets: 4, reps: '8', rest_seconds: 90 },
      { name: 'Fentes Marchées', sets: 3, reps: '10 par jambe', rest_seconds: 90 },
      { name: 'Step Up Haltères', sets: 3, reps: '10 par jambe', rest_seconds: 75 },
      { name: 'Traction Pronation', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Sprint Interval', sets: 6, reps: '20s effort', rest_seconds: 40 },
      { name: 'Plank Up-Down', sets: 3, reps: '10', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
];

// Sessions running / endurance
const sessionsRunning = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Renforcement Jambes', duration_minutes: 50,
    exercises: [
      { name: 'Squat Goblet', sets: 3, reps: '12-15', rest_seconds: 75 },
      { name: 'Fentes Marchées', sets: 3, reps: '12 par jambe', rest_seconds: 75 },
      { name: 'Step Up', sets: 3, reps: '12 par jambe', rest_seconds: 60 },
      { name: 'Ischio Hip Thrust', sets: 3, reps: '12-15', rest_seconds: 75 },
      { name: 'Mollets Debout', sets: 4, reps: '20', rest_seconds: 45 },
      { name: 'Gainage Dynamique', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Gainage & Stabilité', duration_minutes: 40,
    exercises: [
      { name: 'Gainage Planche', sets: 4, reps: '45-60s', rest_seconds: 45 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Superman', sets: 3, reps: '12-15', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '8 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Mobilité & Prévention', duration_minutes: 45,
    exercises: [
      { name: 'Hip Thrust', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Nordic Hamstring', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Single Leg RDL', sets: 3, reps: '10 par jambe', rest_seconds: 60 },
      { name: 'Calf Raises Excentrique', sets: 3, reps: '15', rest_seconds: 60 },
      { name: 'Gainage Dynamique', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
];

// Sessions arts martiaux / boxe
const sessionsArtsMartiaux = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force Fonctionnelle', duration_minutes: 55,
    exercises: [
      { name: 'Développé Couché', sets: 4, reps: '5-6', rest_seconds: 120 },
      { name: 'Tirage Horizontal Barre', sets: 4, reps: '5-6', rest_seconds: 120 },
      { name: 'Développé Militaire', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Traction Pronation', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Gainage Planche', sets: 4, reps: '45s', rest_seconds: 45 },
      { name: 'Landmine Rotation', sets: 3, reps: '10 par côté', rest_seconds: 60 },
      { name: 'Wrist Curl', sets: 3, reps: '15', rest_seconds: 30 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Explosivité & Conditionnement', duration_minutes: 55,
    exercises: [
      { name: 'Squat Jump', sets: 5, reps: '5', rest_seconds: 90 },
      { name: 'Medicine Ball Slam', sets: 4, reps: '10', rest_seconds: 75 },
      { name: 'Box Jump', sets: 4, reps: '5', rest_seconds: 90 },
      { name: 'Burpees', sets: 3, reps: '10', rest_seconds: 60 },
      { name: 'Russian Twist Lesté', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Plank Up-Down', sets: 3, reps: '10', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Endurance & Gainage', duration_minutes: 50,
    exercises: [
      { name: 'Burpees', sets: 4, reps: '10', rest_seconds: 45 },
      { name: 'Mountain Climber', sets: 4, reps: '20', rest_seconds: 30 },
      { name: 'Squat Jump', sets: 4, reps: '12', rest_seconds: 45 },
      { name: 'Plank Up-Down', sets: 3, reps: '10', rest_seconds: 45 },
      { name: 'High Knees', sets: 4, reps: '20s', rest_seconds: 30 },
      { name: 'Face Pull', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Hip Thrust', sets: 3, reps: '12', rest_seconds: 75 },
      { name: 'Wrist Curl Inversé', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 30 },
      { name: 'Étirements Ischio-Jambiers (toucher orteils)', sets: 2, reps: '30s', rest_seconds: 15 },
      { name: 'Étirements Psoas', sets: 2, reps: '30s par côté', rest_seconds: 15 },
      { name: 'Étirements Poitrine (mains derrière dos)', sets: 2, reps: '30s', rest_seconds: 15 },
    ],
  },
];

// ── Boxe anglaise ("les poings") ────────────────────────────────────────────
// Poings uniquement : puissance de frappe (rotation du buste + épaules/bras),
// jeu de jambes latéral, endurance par rounds. Pas de travail spécifique
// jambes/genoux — contrairement au Muay Thaï ou au kickboxing.
const sessionsBoxeAnglaise = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Puissance de Frappe & Haut du Corps', duration_minutes: 55,
    exercises: [
      { name: 'Développé Couché', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Rowing Haltère Un Bras', sets: 3, reps: '8-10 par bras', rest_seconds: 75 },
      { name: 'Développé Militaire', sets: 3, reps: '8-10', rest_seconds: 90 },
      {
        name: 'Medicine Ball Slam', sets: 4, reps: '10', rest_seconds: 60,
        instructions: "Frappez le sol de toutes vos forces avec la médecine ball, bras tendus au-dessus de la tête puis contraction abdominale explosive vers le bas — recrute la même chaîne que la frappe (hanches → tronc → épaules).",
        instructionsLocked: true,
      },
      { name: 'Landmine Rotation', sets: 3, reps: '10 par côté', rest_seconds: 60 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Vitesse de Bras & Jeu de Jambes', duration_minutes: 50,
    exercises: [
      {
        name: 'Jab Cross', sets: 6, reps: '2 min (round)', rest_seconds: 60,
      },
      {
        name: 'Hook Uppercut', sets: 5, reps: '90s (round)', rest_seconds: 60,
      },
      { name: 'Squat Jump', sets: 4, reps: '8', rest_seconds: 60 },
      {
        name: 'Corde à Sauter Intervalles', sets: 5, reps: '1 min', rest_seconds: 30,
        instructions: "Corde à sauter à rythme soutenu façon échauffement de boxeur : appuis légers sur l'avant du pied, poignets qui tournent, regard droit devant.",
        instructionsLocked: true,
      },
      { name: 'Russian Twist', sets: 3, reps: '20', rest_seconds: 45 },
      { name: 'Gainage Planche', sets: 3, reps: '30-45s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Endurance Rounds & Gainage', duration_minutes: 50,
    exercises: [
      { name: 'Burpees', sets: 5, reps: '10', rest_seconds: 45 },
      { name: 'Mountain Climber', sets: 4, reps: '30s', rest_seconds: 30 },
      { name: 'Battle Rope Wave', sets: 6, reps: '30s', rest_seconds: 45 },
      {
        name: 'Punching Bag Combo (Boxe Anglaise)', sets: 5, reps: '2 min (round)', rest_seconds: 60,
      },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Wrist Curl', sets: 3, reps: '15', rest_seconds: 30 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
];

// ── Boxe thaïlandaise (Muay Thaï) ───────────────────────────────────────────
// "L'art des 8 membres" : poings, coudes, genoux, tibias. Nécessite des
// jambes puissantes (genoux/low kicks), une bonne mobilité de hanche, et de
// la force de préhension/dos pour le clinch — absent de la boxe anglaise.
const sessionsBoxeThai = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force Jambes & Puissance de Genou', duration_minutes: 55,
    exercises: [
      { name: 'Squat Barre', sets: 4, reps: '6-8', rest_seconds: 120 },
      { name: 'Hip Thrust', sets: 4, reps: '8-10', rest_seconds: 90 },
      {
        name: 'Fentes Sautées', sets: 3, reps: '8 par jambe', rest_seconds: 75,
        instructions: "Fentes sautées explosives, alternez la jambe avant à chaque saut. Recrute la même puissance de jambe que le genou sauté (knee strike) en Muay Thaï. Chaque série compte pour les deux côtés : les 8 répétitions par jambe se font en alternant à chaque saut (8 sur chaque jambe, soit 16 sauts au total), avant de prendre le repos indiqué.",
        instructionsLocked: true,
      },
      {
        name: 'Medicine Ball Slam', sets: 4, reps: '10', rest_seconds: 60,
        instructions: "Frappe explosive au sol, bras tendus au-dessus de la tête puis contraction abdominale — même chaîne de puissance que le coup de genou en clinch.",
        instructionsLocked: true,
      },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '8 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Rotation & Puissance de Coup de Pied', duration_minutes: 50,
    exercises: [
      { name: 'Landmine Rotation', sets: 4, reps: '10 par côté', rest_seconds: 60 },
      { name: 'Russian Twist Lesté', sets: 3, reps: '15', rest_seconds: 45 },
      {
        name: 'Kick Drill (Muay Thaï)', sets: 5, reps: '10 par jambe', rest_seconds: 60,
      },
      { name: 'Fentes Marchées', sets: 3, reps: '10 par jambe', rest_seconds: 75 },
      {
        name: 'Équilibre Unipodal', sets: 3, reps: '30s par pied', rest_seconds: 30,
        instructions: "Restez en équilibre sur un pied, genou légèrement fléchi, tronc gainé — reproduit la stabilité nécessaire pour tenir la garde après un coup de pied haut. Chaque série compte pour les deux pieds : tenez 30 secondes sur un pied, puis enchaînez immédiatement 30 secondes sur l'autre, avant de prendre le repos indiqué.",
        instructionsLocked: true,
      },
      { name: 'Mollets Debout', sets: 4, reps: '20', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Clinch & Endurance Combat', duration_minutes: 50,
    exercises: [
      { name: 'Farmer Walk', sets: 4, reps: '40-50 pas', rest_seconds: 90 },
      { name: 'Traction Pronation', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Kettlebell Swing', sets: 4, reps: '15', rest_seconds: 60 },
      {
        name: 'Punching Bag Combo (Muay Thaï)', sets: 5, reps: '2 min (round)', rest_seconds: 60,
      },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Plank Up-Down', sets: 3, reps: '10', rest_seconds: 45 },
    ],
  },
];

// ── Boxe française (Savate) ─────────────────────────────────────────────────
// Poings ET pieds chaussés (chausson), mais ni genoux ni coudes ni clinch —
// technique et précision priment sur la puissance brute. Beaucoup plus de
// mobilité/souplesse de hanche que les autres boxes (coups de pied hauts).
const sessionsBoxeFrancaise = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Mobilité & Force Jambes', duration_minutes: 50,
    exercises: [
      { name: 'Squat Goblet', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Fentes Profondes', sets: 3, reps: '10 par jambe', rest_seconds: 60 },
      {
        name: 'Rotation Hanche Assise', sets: 3, reps: '10 par côté', rest_seconds: 30,
        instructions: "Assis, genou fléchi à 90°, faites tourner la hanche vers l'extérieur puis l'intérieur en gardant le buste stable — mobilité indispensable pour armer un fouetté ou un chassé haut sans se blesser. Chaque série compte pour les deux côtés : faites les 10 répétitions d'une jambe, puis enchaînez les 10 de l'autre, avant de prendre le repos indiqué.",
        instructionsLocked: true,
      },
      { name: 'Étirements Ischio-Jambiers (toucher orteils)', sets: 2, reps: '30s', rest_seconds: 15 },
      { name: 'Étirements Psoas', sets: 2, reps: '30s par côté', rest_seconds: 15 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Vitesse & Précision', duration_minutes: 50,
    exercises: [
      {
        name: 'Jab Cross (Boxe Française)', sets: 5, reps: '2 min (round)', rest_seconds: 60,
      },
      { name: 'Squat Jump', sets: 4, reps: '8', rest_seconds: 60 },
      {
        name: 'Kick Drill (Boxe Française)', sets: 5, reps: '10 par jambe', rest_seconds: 60,
      },
      {
        name: 'Slalom Cônes', sets: 3, reps: '30s', rest_seconds: 45,
        instructions: "Déplacements latéraux rapides entre les cônes, appuis courts et légers — reproduit le jeu de jambes d'esquive typique de la Savate.",
        instructionsLocked: true,
      },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Gainage & Endurance', duration_minutes: 45,
    exercises: [
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Mountain Climber', sets: 4, reps: '20', rest_seconds: 30 },
      { name: 'Corde à Sauter Intervalles', sets: 5, reps: '1 min', rest_seconds: 30 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Étirements Poitrine (mains derrière dos)', sets: 2, reps: '30s', rest_seconds: 15 },
    ],
  },
];

// ── Kickboxing ───────────────────────────────────────────────────────────────
// Poings + coups de pied (au-dessus de la ceinture le plus souvent) mais pas
// de coudes/genoux/clinch — un vrai mélange boxe anglaise + coups de pied,
// avec une puissance de rotation (hanches) à travailler autant que les bras.
const sessionsKickboxing = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force Complète Haut/Bas du Corps', duration_minutes: 55,
    exercises: [
      { name: 'Squat Barre', sets: 4, reps: '6-8', rest_seconds: 120 },
      { name: 'Développé Couché', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Tirage Horizontal Barre', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Hip Thrust', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Rotation & Puissance de Frappe', duration_minutes: 50,
    exercises: [
      { name: 'Landmine Rotation', sets: 4, reps: '10 par côté', rest_seconds: 60 },
      { name: 'Fentes Sautées', sets: 3, reps: '8 par jambe', rest_seconds: 75 },
      {
        name: 'Kick Drill (Kickboxing)', sets: 5, reps: '10 par jambe', rest_seconds: 60,
      },
      {
        name: 'Medicine Ball Slam', sets: 4, reps: '10', rest_seconds: 60,
        instructions: "Frappe explosive au sol, bras tendus au-dessus de la tête puis contraction abdominale — développe la même puissance de rotation que les coups de poing et de pied.",
        instructionsLocked: true,
      },
      { name: 'Mollets Debout', sets: 3, reps: '20', rest_seconds: 45 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Cardio Rounds & Gainage', duration_minutes: 50,
    exercises: [
      {
        name: 'Punching Bag Combo (Kickboxing)', sets: 6, reps: '2 min (round)', rest_seconds: 60,
      },
      { name: 'Burpees', sets: 4, reps: '10', rest_seconds: 45 },
      { name: 'High Knees', sets: 4, reps: '20s', rest_seconds: 30 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Corde à Sauter Intervalles', sets: 5, reps: '1 min', rest_seconds: 30 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
];
const sessionsEscalade = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force Traction & Doigts', duration_minutes: 55,
    exercises: [
      { name: 'Traction Pronation Lestée', sets: 4, reps: '4-6', rest_seconds: 120 },
      { name: 'Traction Supination', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Deadhang', sets: 5, reps: '15s', rest_seconds: 90 },
      { name: 'Tirage Horizontal', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Curl Concentré', sets: 3, reps: '10-12', rest_seconds: 60 },
      { name: 'Wrist Curl Inversé', sets: 3, reps: '15', rest_seconds: 30 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Gainage & Mobilité', duration_minutes: 45,
    exercises: [
      { name: 'Gainage Planche', sets: 4, reps: '45-60s', rest_seconds: 45 },
      { name: 'L-Sit', sets: 3, reps: '10-20s', rest_seconds: 60 },
      { name: 'Dragon Flag', sets: 3, reps: '6-8', rest_seconds: 75 },
      { name: 'Rotation Thoracique', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Dips', sets: 3, reps: '8-10', rest_seconds: 75 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Épaules & Stabilité', duration_minutes: 50,
    exercises: [
      { name: 'Face Pull', sets: 4, reps: '15', rest_seconds: 60 },
      { name: 'Élévations Latérales', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Shrugs Haltères', sets: 3, reps: '15', rest_seconds: 60 },
      { name: 'Wrist Curl', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Finger Board', sets: 4, reps: '5s par prise', rest_seconds: 60 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
];

// Sessions yoga / pilates
// Genuine calisthenics programming (Push / Pull / Legs & Core), built around
// bar/rings/parallettes work rather than free weights. The anchor exercise
// (first of each session) deliberately stays on the most broadly-achievable
// progression in each pattern (Pompes, Traction Pronation, Pistol Squat
// Assisté) rather than an elite skill like Muscle-up or a strict Pistol
// Squat — the generator doesn't yet vary WHICH exercise a beginner vs.
// advanced person gets (adjustForFitnessLevel only tunes sets/reps/rest),
// so prescribing an elite-only movement as the default for everyone would
// be unrealistic for most people starting out. Harder skill variants
// (Muscle-up, Pompes Archer, a strict Pistol Squat) are still in the
// exercise database and reachable through the manual "swap exercise"
// picker for anyone who wants to push toward them.
const sessionsCalisthenie = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Poussée (Push)', duration_minutes: 60,
    exercises: [
      { name: 'Pompes', sets: 4, reps: '10-15', rest_seconds: 90 },
      { name: 'Dips', sets: 4, reps: '8-12', rest_seconds: 90 },
      { name: 'Pompes Épaules', sets: 3, reps: '8-10', rest_seconds: 75 },
      { name: 'Pompes Diamant', sets: 3, reps: '10-12', rest_seconds: 60 },
      { name: 'Wrist Curl Inversé', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Tirage (Pull)', duration_minutes: 60,
    exercises: [
      { name: 'Traction Pronation', sets: 4, reps: '6-10', rest_seconds: 90 },
      { name: 'Traction Supination', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Traction Australienne', sets: 3, reps: '10-12', rest_seconds: 60 },
      { name: 'Deadhang', sets: 3, reps: '30s', rest_seconds: 60 },
      { name: 'Wrist Curl', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Jambes & Gainage', duration_minutes: 55,
    exercises: [
      { name: 'Pistol Squat Assisté', sets: 4, reps: '6-8 par jambe', rest_seconds: 90 },
      { name: 'Fentes', sets: 3, reps: '10 par jambe', rest_seconds: 75 },
      { name: 'Nordic Hamstring', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Mollets Debout', sets: 3, reps: '15-20', rest_seconds: 45 },
      { name: 'L-Sit', sets: 3, reps: '15-20s', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
];

const sessionsYogaPilates = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Gainage Profond & Core', duration_minutes: 45,
    exercises: [
      { name: 'Gainage Planche', sets: 4, reps: '45-60s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 60 },
      { name: 'Hip Hinge Kettlebell', sets: 3, reps: '12', rest_seconds: 60 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Mobilité & Force', duration_minutes: 50,
    exercises: [
      { name: 'Squat Goblet Lent', sets: 3, reps: '10-12', rest_seconds: 60 },
      { name: 'Fentes Profondes', sets: 3, reps: '10 par jambe', rest_seconds: 60 },
      { name: 'Tirage Élastique Horizontal', sets: 3, reps: '15', rest_seconds: 60 },
      { name: 'Cat-Cow', sets: 3, reps: '10', rest_seconds: 30 },
      { name: 'Rotation Hanche Assise', sets: 3, reps: '10 par côté', rest_seconds: 30 },
      { name: 'Wrist Curl', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Gainage Dynamique', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Équilibre & Souplesse', duration_minutes: 45,
    exercises: [
      { name: 'Équilibre Unipodal', sets: 3, reps: '30s par pied', rest_seconds: 30 },
      { name: 'Hip Flexor Stretch', sets: 3, reps: '30s par côté', rest_seconds: 20 },
      { name: 'Warrior Flow', sets: 1, reps: '5 min', rest_seconds: 0 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Respiration Diaphragmatique', sets: 1, reps: '5 min', rest_seconds: 0 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
];

// Sessions CrossFit / Functional — jusqu'ici cette discipline retombait sur
// le split musculation générique (PPL/Full Body), ce qui ne reflète pas du
// tout l'entraînement CrossFit réel (mouvements variés à haute intensité,
// complexes haltérophilie, conditionnement). Ce template dédié combine
// force barre, complexes fonctionnels et metcon cardio.
const sessionsCrossfit = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force & Complexe', duration_minutes: 55,
    exercises: [
      { name: 'Squat Barre', sets: 5, reps: '5', rest_seconds: 120 },
      { name: 'Soulevé de Terre', sets: 4, reps: '5', rest_seconds: 120 },
      { name: 'Thruster', sets: 4, reps: '8', rest_seconds: 90 },
      { name: 'Traction Pronation', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Farmer Walk', sets: 3, reps: '30-40 pas', rest_seconds: 90 },
      { name: 'Russian Twist Lesté', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Metcon & Cardio', duration_minutes: 45,
    exercises: [
      { name: 'Box Jump', sets: 5, reps: '8', rest_seconds: 60 },
      { name: 'Kettlebell Swing', sets: 5, reps: '15', rest_seconds: 45 },
      { name: 'Wall Ball Shot', sets: 5, reps: '15', rest_seconds: 60 },
      { name: 'Burpees', sets: 4, reps: '12', rest_seconds: 45 },
      { name: 'Assault Bike Intervalles', sets: 8, reps: '20s', rest_seconds: 40 },
      { name: 'GHD Sit-up', sets: 3, reps: '12', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Force Fonctionnelle & Endurance', duration_minutes: 55,
    exercises: [
      { name: 'Sandbag Clean', sets: 5, reps: '6', rest_seconds: 90 },
      { name: 'Sled Push', sets: 5, reps: '20m', rest_seconds: 90 },
      { name: 'Farmer Walk', sets: 4, reps: '40-50 pas', rest_seconds: 90 },
      { name: 'Développé Militaire', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Russian Twist Lesté', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
    ],
  },
];

// Sessions Cyclisme — jusqu'ici mélangé avec la course à pied, alors que
// les besoins diffèrent : le vélo est un effort concentrique, assis, sans
// impact (contrairement à la course), donc la force brute des quadriceps
// et la stabilité du gainage en position aéro comptent davantage que le
// travail excentrique/proprioceptif type Nordic Hamstring de la course.
const sessionsCyclisme = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force Jambes & Puissance', duration_minutes: 55,
    exercises: [
      { name: 'Squat Barre', sets: 4, reps: '6-8', rest_seconds: 120 },
      { name: 'Leg Press', sets: 4, reps: '10-12', rest_seconds: 90 },
      { name: 'Fentes Marchées', sets: 3, reps: '10 par jambe', rest_seconds: 75 },
      { name: 'Mollets Debout', sets: 4, reps: '15-20', rest_seconds: 45 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Gainage & Position Aéro', duration_minutes: 40,
    exercises: [
      { name: 'Gainage Planche', sets: 4, reps: '45-60s', rest_seconds: 45 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Superman', sets: 3, reps: '12-15', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Rotation Thoracique', sets: 3, reps: '10 par côté', rest_seconds: 30 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Puissance & Cadence', duration_minutes: 50,
    exercises: [
      { name: 'Squat Jump', sets: 4, reps: '8', rest_seconds: 90 },
      { name: 'Step Up', sets: 3, reps: '12 par jambe', rest_seconds: 60 },
      { name: 'Kettlebell Swing', sets: 4, reps: '15', rest_seconds: 60 },
      { name: 'Fentes Sautées', sets: 3, reps: '8 par jambe', rest_seconds: 75 },
      { name: 'Mollets Debout', sets: 3, reps: '20', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
    ],
  },
];

// Sessions Golf — mouvement de rotation explosive à un seul plan, très
// différent des autres disciplines déjà couvertes. Profite de l'équipement
// landmine (rotation contrôlée) et du travail de gainage anti-rotation.
const sessionsGolf = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Puissance de Rotation', duration_minutes: 50,
    exercises: [
      { name: 'Landmine Rotation', sets: 4, reps: '10 par côté', rest_seconds: 75 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Medicine Ball Slam', sets: 4, reps: '10', rest_seconds: 60 },
      { name: 'Squat Goblet', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Wrist Curl', sets: 3, reps: '15', rest_seconds: 30 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Gainage & Stabilité', duration_minutes: 40,
    exercises: [
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '8 par côté', rest_seconds: 45 },
      { name: 'Rotation Thoracique', sets: 3, reps: '10 par côté', rest_seconds: 30 },
      { name: 'Équilibre Unipodal', sets: 3, reps: '30s par pied', rest_seconds: 30 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Mobilité & Prévention', duration_minutes: 40,
    exercises: [
      { name: 'Rotation Hanche Assise', sets: 3, reps: '10 par côté', rest_seconds: 30 },
      { name: 'Étirements Poitrine', sets: 2, reps: '30s', rest_seconds: 15 },
      { name: 'Cat-Cow', sets: 3, reps: '10', rest_seconds: 30 },
      { name: 'Hip Flexor Stretch', sets: 2, reps: '30s par côté', rest_seconds: 15 },
      { name: 'Landmine Press', sets: 3, reps: '10', rest_seconds: 60 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
];
// split musculation générique. Le renforcement "à sec" d'un nageur cible
// surtout la santé/stabilité des épaules (très sollicitées et exposées aux
// tendinites), la puissance de tirage (mime la phase de traction en nage)
// et le gainage (position de coque/streamline). Utilise l'équipement déjà
// largement disponible (poulies, élastiques, TRX, haltères) plus
// l'élastique de nage dédié si sélectionné.
const sessionsNatation = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Épaules & Prévention', duration_minutes: 45,
    exercises: [
      { name: 'Face Pull', sets: 4, reps: '15', rest_seconds: 60 },
      { name: 'Élévations Latérales', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Rotation Thoracique', sets: 3, reps: '10 par côté', rest_seconds: 30 },
      { name: 'Étirements Poitrine', sets: 2, reps: '30s', rest_seconds: 15 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Puissance de Tirage', duration_minutes: 50,
    exercises: [
      { name: 'Traction Pronation', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Tirage Horizontal Barre', sets: 4, reps: '8-10', rest_seconds: 90 },
      { name: 'Lat Pulldown', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Kettlebell Swing', sets: 3, reps: '15', rest_seconds: 60 },
      { name: 'Tirage Élastique Nage', sets: 3, reps: '20', rest_seconds: 45 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Wrist Curl', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Gainage & Streamline', duration_minutes: 40,
    exercises: [
      { name: 'Gainage Planche', sets: 4, reps: '45-60s', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
];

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

function getSessions(discipline: string, freq: number, equipment: string[] = [], preferredDays?: string[]): Seance[] {
  switch (discipline) {
    case 'calisthenie':
      return buildWeeklySchedule(sessionsCalisthenie(), freq, preferredDays);
    case 'football':
    case 'basketball':
    case 'rugby':
    case 'volleyball':
    case 'tennis':
    case 'handball':
    case 'hockey':
    case 'badminton':
    case 'ski':
      return buildWeeklySchedule(sessionsAthlSportCollectif(), freq, preferredDays);
    case 'running':
    case 'athletisme':
    case 'triathlon':
      return buildWeeklySchedule(sessionsRunning(), freq, preferredDays);
    case 'cyclisme':
      return buildWeeklySchedule(sessionsCyclisme(), freq, preferredDays);
    case 'arts_martiaux':
      return buildWeeklySchedule(sessionsArtsMartiaux(), freq, preferredDays);
    case 'boxe_anglaise':
      return buildWeeklySchedule(sessionsBoxeAnglaise(), freq, preferredDays);
    case 'boxe_thai':
      return buildWeeklySchedule(sessionsBoxeThai(), freq, preferredDays);
    case 'boxe_francaise':
      return buildWeeklySchedule(sessionsBoxeFrancaise(), freq, preferredDays);
    case 'kickboxing':
      return buildWeeklySchedule(sessionsKickboxing(), freq, preferredDays);
    case 'escalade':
    case 'gymnastique':
      return buildWeeklySchedule(sessionsEscalade(), freq, preferredDays);
    case 'yoga_pilates':
    case 'danse':
      return buildWeeklySchedule(sessionsYogaPilates(), freq, preferredDays);
    case 'crossfit':
      return buildWeeklySchedule(sessionsCrossfit(), freq, preferredDays);
    case 'natation':
    case 'aviron':
      return buildWeeklySchedule(sessionsNatation(), freq, preferredDays);
    case 'golf':
      return buildWeeklySchedule(sessionsGolf(), freq, preferredDays);
    case 'musculation':
    case 'aucun':
      // No specific sport (or plain "musculation/fitness"): if the
      // person's equipment has no conventional gym gear at all, a
      // calisthenics-style program actually matches what they can train
      // with far better than a barbell-shaped PPL split full of
      // equipment substitutions — give them the real thing instead.
      if (isCalisthenicsEquipmentProfile(equipment)) {
        return buildWeeklySchedule(sessionsCalisthenie(), freq, preferredDays);
      }
      return buildWeeklySchedule(sessionsSelonFrequence(freq), freq, preferredDays);
    default:
      // Explicit split per weekly frequency (see sessionsSelonFrequence):
      // 1j Full Body, 2j Haut/Bas, 3j PPL, 4j PPL+Full Body,
      // 5j PPL+Haut/Bas, 6j PPL x2 — each one a deliberate choice rather
      // than a generic pool mechanically repeated to fill the slot count.
      return buildWeeklySchedule(sessionsSelonFrequence(freq), freq, preferredDays);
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
  const alternatives = EXERCISE_ALTERNATIVES[exerciseName];
  if (alternatives) {
    for (const altName of alternatives) {
      if (!excludeNames.has(altName) && hasRequiredEquipment(altName, userEquipment)) {
        return altName;
      }
    }
  }

  // Nothing in the curated list worked (or there was no entry at all) —
  // search the full pool of exercises sharing the same movement pattern
  // instead of giving up. This is what guarantees the generator picks
  // among ALL compatible exercises, not just the hand-picked few.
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

// Adjust session to STRICTLY match time constraints with ±2 min tolerance
function adjustSessionForTime(session: Seance, targetMinutes: number, userEquipment: string[], healthIssues = '', age?: number): Seance {
  // Warmup and cooldown reserved
  const warmupSeconds = 5 * 60;
  const cooldownSeconds = 3 * 60;
  const targetSeconds = targetMinutes * 60;
  const availableSeconds = targetSeconds - warmupSeconds - cooldownSeconds;
  const toleranceSeconds = 2 * 60; // ±2 minutes tolerance
  const healthCategories = detectHealthCategories(healthIssues);
  const ageCaution = typeof age === 'number' && age >= 65;

  // Bodyweight fallbacks - always equipment compatible. Also filtered
  // through the health exclusion predicate: a session left short after
  // health-based exclusion (e.g. ankle issues removing jump work) must
  // never get padded back out with 'Burpees'/'Squat'/'Fentes' if any of
  // those is exactly what was just excluded for that user. For
  // mobilite_reduite specifically, the standard pool is almost entirely
  // standing-dependent, so it uses the small dedicated seated pool instead.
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
    ].filter(ex => !isExcludedForHealth(ex.name, healthCategories, ageCaution));

  // First pass: collect ONLY equipment-compatible exercises, and make sure
  // two different original exercises never resolve to the same substitute
  // name (which previously produced sessions like "Squat Goblet, Squat
  // Goblet, Squat Goblet" whenever several leg exercises lacked their
  // equipment and all fell back to the same single alternative).
  const validExercises: { original: Exercice; name: string; time: number }[] = [];
  const usedNames = new Set<string>();

  for (const ex of session.exercises) {
    // MANDATORY: Check equipment compatibility FIRST
    let exerciseName = ex.name;
    const canDoOriginal = hasRequiredEquipment(exerciseName, userEquipment);

    if (!canDoOriginal || usedNames.has(exerciseName)) {
      // Try to find an equipment-compatible alternative that isn't already
      // used elsewhere in this session.
      const alternative = findAlternativeExercise(exerciseName, userEquipment, usedNames);
      if (alternative) {
        exerciseName = alternative;
      } else if (!canDoOriginal) {
        // No compatible exercise found at all - skip this exercise entirely
        continue;
      } else {
        // Equipment is fine but every alternative is already used in this
        // session: skip rather than add an exact duplicate.
        continue;
      }
    }

    usedNames.add(exerciseName);

    // Calculate base time
    const baseTime = calculateExerciseTimeSeconds(ex.sets, ex.reps, ex.rest_seconds);
    validExercises.push({ original: ex, name: exerciseName, time: baseTime });
  }

  // Filter bodyweight fallbacks to only include equipment-compatible ones
  const compatibleFallbacks = bodyweightFallbacks.filter(ex =>
    hasRequiredEquipment(ex.name, userEquipment)
  );

  // Build the exercise list once: every valid template exercise, equipment-
  // safe and de-duplicated (done above). Then fit it to the time budget by
  // adjusting IN PLACE — never by rebuilding from scratch — so that set
  // increases/decreases actually accumulate instead of being discarded.
  const exercises: Exercice[] = validExercises.map(item => ({
    name: item.name,
    sets: item.original.sets,
    reps: item.original.reps,
    rest_seconds: item.original.rest_seconds,
    instructions: item.original.instructions,
  }));

  const recompute = () =>
    exercises.reduce((sum, ex) => sum + calculateExerciseTimeSeconds(ex.sets, ex.reps, ex.rest_seconds), 0);

  let currentSeconds = recompute();

  // Ensure at least 3 exercises before fine-tuning volume, so a short
  // template pool (or heavily equipment-filtered one) still gets baseline
  // variety rather than 1-2 exercises stretched to fill the whole session.
  for (const fallback of compatibleFallbacks) {
    if (exercises.length >= 3) break;
    if (!exercises.find(e => e.name === fallback.name)) {
      exercises.push({ ...fallback });
      currentSeconds += calculateExerciseTimeSeconds(fallback.sets, fallback.reps, fallback.rest_seconds);
    }
  }

  const MAX_SETS = 6;
  const MIN_SETS = 2;
  const MAX_STEPS = 300; // safety guard against any pathological loop

  // Phase 1 — too short: increase sets round-robin (favoring whichever
  // exercise currently has the fewest, for an even spread) and, once every
  // current exercise is maxed out, pull in additional compatible fallback
  // exercises and keep going — so a long session (e.g. 90-120 min) isn't
  // capped by a small template pool topping out well below target.
  {
    const usedNames = new Set(exercises.map(e => e.name));
    const fallbackQueue = compatibleFallbacks.filter(f => !usedNames.has(f.name));

    // Single alternating loop: each step re-evaluates the current diff and
    // takes ONE corrective action, then loops. This is what lets the
    // generator recover if a "too long" correction (especially popping a
    // whole exercise, a coarse ±several-minutes move) overshoots into
    // "too short" territory — the next step immediately adds volume back,
    // rather than each direction only getting a single one-way pass.
    for (let step = 0; step < MAX_STEPS; step++) {
      const diff = currentSeconds - availableSeconds;
      if (Math.abs(diff) <= toleranceSeconds) break;

      if (diff < 0) {
        // Too short: increase sets round-robin (fewest first), else pull
        // in a fallback exercise, else extend rest as a last resort.
        const adjustable = exercises.filter(ex => !isDurationBasedReps(ex.reps) && ex.sets < MAX_SETS);
        if (adjustable.length > 0) {
          adjustable.sort((a, b) => a.sets - b.sets);
          adjustable[0].sets += 1;
        } else if (fallbackQueue.length > 0) {
          const candidate = fallbackQueue.shift()!;
          exercises.push({ ...candidate });
          usedNames.add(candidate.name);
        } else {
          const adjustableRest = exercises.filter(ex => !isDurationBasedReps(ex.reps) && ex.rest_seconds < 180);
          if (adjustableRest.length > 0) {
            adjustableRest.sort((a, b) => a.rest_seconds - b.rest_seconds);
            adjustableRest[0].rest_seconds += 15;
          } else {
            break; // truly nothing left to add or increase
          }
        }
      } else {
        // Too long: reduce sets round-robin (most first), then trim a
        // whole exercise if still over — but only ever pop down to a
        // minimum of 3 exercises.
        const adjustable = exercises.filter(ex => !isDurationBasedReps(ex.reps) && ex.sets > MIN_SETS);
        if (adjustable.length > 0) {
          adjustable.sort((a, b) => b.sets - a.sets);
          adjustable[0].sets -= 1;
        } else if (exercises.length > 3) {
          // Templates consistently place the core/gainage exercise LAST in
          // the list (it's the "finisher"), which meant naively popping
          // from the end made core work the first thing cut whenever a
          // session ran over the time budget — even though core stability
          // is what underpins power transfer in sports like boxing. Prefer
          // trimming the last NON-core exercise instead, so gainage is only
          // ever removed once nothing else is left to cut.
          let idxToRemove = exercises.length - 1;
          for (let i = exercises.length - 1; i >= 0; i--) {
            if (!isCoreExercise(exercises[i].name)) {
              idxToRemove = i;
              break;
            }
          }
          exercises.splice(idxToRemove, 1);
        } else {
          break; // can't shrink further without dropping below 3 exercises
        }
      }
      currentSeconds = recompute();
    }
  }

  // Ensure at least 3 exercises (safety net if the above still left fewer,
  // e.g. an extremely short target session).
  if (exercises.length < 3) {
    for (const fallback of compatibleFallbacks) {
      if (exercises.length >= 3) break;
      if (!exercises.find(e => e.name === fallback.name)) {
        exercises.push({ ...fallback });
        currentSeconds += calculateExerciseTimeSeconds(fallback.sets, fallback.reps, fallback.rest_seconds);
      }
    }
  }

  // Calculate final duration
  const finalSeconds = currentSeconds + warmupSeconds + cooldownSeconds;
  const finalMinutes = Math.round(finalSeconds / 60);

  return {
    ...session,
    duration_minutes: finalMinutes,
    exercises,
  };
}

// Adjust for fitness level - MUST preserve equipment compatibility
function adjustForFitnessLevel(exercises: Exercice[], level: string, userEquipment: string[]): Exercice[] {
  const allNames = new Set(exercises.map(e => e.name));

  const adjusted = exercises.map(ex => {
    // Verify equipment compatibility before modifying
    if (!hasRequiredEquipment(ex.name, userEquipment)) {
      const alt = findAlternativeExercise(ex.name, userEquipment, allNames);
      if (alt) {
        allNames.delete(ex.name);
        allNames.add(alt);
        ex = { ...ex, name: alt };
      } else {
        return null; // Will be filtered out
      }
    }

    if (isDurationBasedReps(ex.reps)) return ex;

    switch (level) {
      case 'debutant':
        return {
          ...ex,
          sets: Math.max(2, ex.sets - 1),
          reps: ex.reps.includes('-') && !ex.reps.includes('s')
            ? `${parseInt(ex.reps.split('-')[1])}-${parseInt(ex.reps.split('-')[1]) + 2}`
            : ex.reps,
          rest_seconds: Math.min(120, ex.rest_seconds + 30),
        };
      case 'avance':
        return {
          ...ex,
          sets: ex.sets + 1,
          rest_seconds: Math.max(45, ex.rest_seconds - 15),
        };
      default:
        return ex;
    }
  });

  // Final safety net: if two exercises still ended up with the same name
  // (e.g. both had no distinct alternative left), keep only the first.
  const seen = new Set<string>();
  return adjusted.filter((ex): ex is Exercice => {
    if (ex === null) return false;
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

const RED_FLAG_KEYWORDS = [
  'douleur thoracique', 'douleur a la poitrine', 'douleur dans la poitrine', 'douleur poitrine',
  'perte de conscience', 'evanouissement', 'malaise cardiaque',
  'urgence vitale', 'urgence medicale',
  'essoufflement au repos', 'difficulte a respirer au repos',
  'vertiges severes', 'vertiges intenses',
];

export function detectRedFlags(healthIssues: string): string[] {
  if (!healthIssues.trim()) return [];
  const normalized = normalizeHealthText(healthIssues);
  return RED_FLAG_KEYWORDS.filter(kw => keywordMatches(normalized, kw));
}

export type HealthCategory =
  | 'dos' | 'epaule' | 'clavicule' | 'genou' | 'poignet' | 'coude'
  | 'hanche' | 'cheville' | 'pied' | 'nuque' | 'ischio_jambiers' | 'mollet' | 'aine' | 'cotes'
  | 'grossesse' | 'cardio_respiratoire'
  | 'condition_grave' | 'mobilite_reduite';

export const HEALTH_CATEGORY_LABELS: Record<HealthCategory, string> = {
  dos: 'Dos / lombaires',
  epaule: 'Épaule',
  clavicule: 'Clavicule',
  genou: 'Genou',
  poignet: 'Poignet',
  coude: 'Coude',
  hanche: 'Hanche',
  cheville: 'Cheville',
  pied: 'Pied / voûte plantaire',
  nuque: 'Nuque / cervicales',
  ischio_jambiers: 'Ischio-jambiers',
  mollet: 'Mollet',
  aine: 'Aine / adducteurs',
  cotes: 'Côtes / thorax',
  grossesse: 'Grossesse',
  cardio_respiratoire: 'Cardio-respiratoire',
  condition_grave: 'Condition médicale sérieuse / post-opératoire',
  mobilite_reduite: 'Mobilité réduite / fauteuil roulant',
};

// Categories where automated, keyword-based exercise adaptation genuinely
// cannot substitute for individualized medical guidance. The generator
// still applies its most conservative general adjustments for these (see
// adjustForHealthIssues), but the UI requires an explicit confirmation of
// medical clearance before generating anything — a passive disclaimer isn't
// a strong enough safeguard for this level of risk.
//
// 'mobilite_reduite' is deliberately NOT in this list: a permanent mobility
// difference isn't itself a medical risk requiring clearance to exercise —
// treating it that way would be patronizing. It gets its own dedicated,
// respectful messaging instead (see HealthNotesFeedback).
export const HIGH_RISK_HEALTH_CATEGORIES: HealthCategory[] = ['grossesse', 'cardio_respiratoire', 'condition_grave'];

const HEALTH_CATEGORY_KEYWORDS: Record<HealthCategory, string[]> = {
  dos: ['dos', 'back', 'colonne', 'lombalgie', 'lombaire', 'sciatique', 'hernie discale', 'hernie', 'sacro', 'vertebre', 'scoliose'],
  // Bare 'luxation' stays here (in addition to 'luxation epaule'): an
  // unqualified "je me suis fait une luxation" overwhelmingly means the
  // shoulder in everyday French, so this is a sane default rather than a
  // silent non-match — the aine/hanche categories still catch it too when
  // a hip/groin word is also present, since detection is additive.
  epaule: ['epaule', 'shoulder', 'coiffe', 'rotateurs', 'luxation', 'luxation epaule', 'impingement', 'bursite epaule', 'capsulite', 'tendinite epaule', 'labrum epaule'],
  clavicule: ['clavicule', 'collarbone', 'acromio-claviculaire', 'acromioclaviculaire'],
  genou: [
    'genou', 'genoux', 'knee', 'menisque', 'rotule', 'ligament', 'ligaments croises', 'lca', 'lcp',
    'tendinite rotulienne', 'tendinopathie rotulienne', "syndrome de l'essuie-glace", 'bandelette ilio-tibiale',
    "patte d'oie", 'chondromalacie', 'runner knee', "genou du coureur",
  ],
  poignet: ['poignet', 'wrist', 'canal carpien', 'tfcc'],
  coude: ['coude', 'elbow', 'epicondylite', 'tennis elbow', 'golfeur', 'epitrochleite'],
  hanche: ['hanche', 'hip', 'bassin', 'piriforme', 'labrum hanche', 'conflit femoro-acetabulaire', 'bursite hanche', 'trochanter'],
  // Bare 'entorse' stays here for the same reason as 'luxation' above: an
  // unqualified sprain overwhelmingly means the ankle colloquially.
  cheville: ['cheville', 'ankle', 'entorse', 'entorse cheville', 'entorse de cheville', 'foulure', "tendon d'achille", 'tendinite achille', 'rupture du tendon'],
  pied: [
    'pied', 'pieds', 'foot', 'fasciite plantaire', 'aponevrosite plantaire', 'voute plantaire',
    'metatarsalgie', 'nevrome de morton', 'epine calcaneenne', 'orteil', 'hallux valgus', "oignon",
  ],
  nuque: ['nuque', 'cervical', 'torticolis', 'cervicalgie'],
  ischio_jambiers: [
    'ischio', 'ischio-jambier', 'ischio jambier', 'ischios', 'hamstring', 'arriere de cuisse',
    'claquage ischio', 'dechirure ischio', 'elongation ischio',
  ],
  mollet: ['mollet', 'mollets', 'calf', 'claquage mollet', 'dechirure mollet', 'elongation mollet', 'crampe mollet'],
  aine: [
    'aine', 'groin', 'adducteur', 'adducteurs', 'pubalgie', 'pubalgie sportive',
    'claquage adducteur', 'dechirure adducteur', 'tendinite adducteur',
  ],
  cotes: ['cote', 'cotes', 'thorax', 'thoracique', 'sternum', 'intercostal', 'cage thoracique'],
  grossesse: ['grossesse', 'enceinte', 'pregnant', 'pregnancy'],
  cardio_respiratoire: ['cardiaque', 'coeur', 'hypertension', 'asthme', 'souffle court', 'essoufflement', 'tension arterielle', 'diabete'],
  condition_grave: [
    'operation', 'chirurgie', 'opere', 'operee', 'post-operatoire', 'postoperatoire',
    'fracture', 'fissure osseuse', 'avc', 'infarctus', 'cancer', 'osteoporose', 'osteopenie', 'fibromyalgie',
    'epilepsie', 'sclerose en plaques', 'prothese', 'implant', 'anevrisme', 'arthrose', 'arthrite', 'polyarthrite',
  ],
  mobilite_reduite: [
    'fauteuil roulant', 'fauteuil', 'paraplegie', 'paraplegique', 'tetraplegie', 'tetraplegique',
    'amputation', 'amputee', 'amputé', 'paralysie', 'hemiplegie', 'mobilite reduite', 'handicap moteur',
  ],
};

function normalizeHealthText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, ''); // strip accents (é→e, etc.)
}

// Word-boundary-safe substring check: keeps every keyword list free-form
// (multi-word phrases like "tennis elbow" still match fine, since \b only
// needs to align at the phrase's own start/end) while preventing short
// single-word keywords from firing inside an unrelated longer word — e.g.
// 'aine' (groin) matching inside "la sem-AINE dernière", or 'dos' (back)
// matching inside "mon dos-SIER médical". Plain .includes() can't tell the
// difference; this can. Regexes are precompiled once (not per call) since
// this runs across every keyword for every generated program.
const KEYWORD_REGEX_CACHE = new Map<string, RegExp>();
function keywordMatches(normalized: string, keyword: string): boolean {
  let re = KEYWORD_REGEX_CACHE.get(keyword);
  if (!re) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    re = new RegExp(`\\b${escaped}\\b`);
    KEYWORD_REGEX_CACHE.set(keyword, re);
  }
  return re.test(normalized);
}

export function detectHealthCategories(healthIssues: string): HealthCategory[] {
  if (!healthIssues.trim()) return [];
  const normalized = normalizeHealthText(healthIssues);
  return (Object.keys(HEALTH_CATEGORY_KEYWORDS) as HealthCategory[])
    .filter(category => HEALTH_CATEGORY_KEYWORDS[category].some(kw => keywordMatches(normalized, kw)));
}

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
function isHealthSensitive(exerciseName: string, categories: HealthCategory[], ageCaution: boolean): boolean {
  if (categories.length === 0 && !ageCaution) return false;
  const n = exerciseName.toLowerCase();
  if (categories.includes('dos') && (n.includes('soulevé') || n.includes('deadlift') || n.includes('rowing'))) return true;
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
    const alt = getPatternAlternatives(ex.name, userEquipment, used, 8).find(
      name => !isHealthSensitive(name, categories, ageCaution)
    );
    if (alt) {
      used.add(alt);
      const swapped = withForcedDuration({ ...ex, name: alt });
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
      const swapped = withForcedDuration({ ...ex, name: alt });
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
  if ((categories.includes('cheville') || categories.includes('condition_grave') || categories.includes('mollet') || categories.includes('pied') || ageCaution) && isJumpBased) return true;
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
      if (nameLower.includes('soulevé') || nameLower.includes('deadlift') || nameLower.includes('rowing')) {
        modifiedEx.name = ex.name.includes('Soulevé') ? 'Hip Thrust' : ex.name;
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
        modifiedEx = {
          ...ex,
          name: 'Leg Press',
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
    const maxMinutes = Math.max(5, Math.round((availableBodySeconds * 0.4) / 60));
    const scaled = Math.min(original, maxMinutes);
    return reps.replace(/\d+\s*min\b/i, `${scaled} min`);
  };

  return sessions.map((session, idx) => {
    const bonus = bonusExercises[idx % bonusExercises.length];
    const alreadyPresent = session.exercises.some(ex => ex.name === bonus.name);
    if (alreadyPresent) return session;

    const scaledReps = scaleBonusReps(bonus.reps);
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

export function creerProgramme(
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

  let sessions = mobiliteReduiteDetectee
    ? buildWeeklySchedule(sessionsAdaptees(), effectiveFreq, constraints?.preferredDays)
    : getSessions(discipline, effectiveFreq, constraints?.equipment ?? [], constraints?.preferredDays);
  const archetype = determineArchetype(objectifs);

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
      exercises: adjustForFitnessLevel(session.exercises, constraints.fitnessLevel, constraints.equipment),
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

  const weeks = buildSemaines(sessions, dureeWeeks, archetype, constraints);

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
    description: `Programme adapté à la discipline: ${disciplineLabel}. Objectifs: ${objectifsStr}.${constraints ? ` Durée séances: ${constraints.sessionDurationMinutes} min.` : ''}`,
    ai_notes: `Sport: ${disciplineLabel} | Objectifs: ${objectifsStr} | Fréquence: ${effectiveFreq}x/sem | Phases: ${phasesStr}${constraintNotes}.`,
    weeks,
  };
}

// Calcul nutritionnel basé sur profil réel
export function calculerNutrition(
  poids: number,
  taille: number,
  age: number,
  genre: string,
  activityLevel: string,
  objectif: string,
): { calories: number; proteines: number; glucides: number; lipides: number } {
  // Harris-Benedict revisé (Mifflin-St Jeor)
  const bmrFemme = 10 * poids + 6.25 * taille - 5 * age - 161;
  const bmrHomme = 10 * poids + 6.25 * taille - 5 * age + 5;
  const bmr =
    genre === 'femme' ? bmrFemme
    : genre === 'homme' ? bmrHomme
    : (bmrFemme + bmrHomme) / 2; // 'autre' : moyenne des deux formules plutôt que de retomber silencieusement sur la formule homme

  const facteurs: Record<string, number> = {
    sedentaire: 1.2,
    leger: 1.375,
    modere: 1.55,
    actif: 1.725,
    tres_actif: 1.9,
  };
  const tdee = bmr * (facteurs[activityLevel] ?? 1.55);

  let calories = tdee;
  if (objectif === 'perte_de_poids') calories -= 400;
  else if (objectif === 'prise_de_masse') calories += 300;

  // Garde-fou de sécurité : quelle que soit la combinaison poids/taille/âge
  // (le formulaire autorise 30-300kg, 100-250cm, 10-100 ans indépendamment,
  // ce qui permet des combinaisons extrêmes), on ne recommande jamais un
  // apport calorique en dessous d'un minimum de sécurité reconnu.
  const CALORIE_FLOOR = genre === 'femme' ? 1200 : 1500;
  calories = Math.max(CALORIE_FLOOR, Math.round(calories));

  // Répartition macros
  // Protéines cibles à 2g/kg (recommandation courante pour une personne
  // active), mais plafonnées pour ne jamais laisser les glucides devenir
  // négatifs — ce qui pouvait arriver pour une personne très corpulente en
  // déficit calorique, où 2g/kg à elles seules dépassaient tout le budget
  // calorique.
  const proteinesCiblesG = poids * 2.0;
  const lipides = Math.round((calories * 0.25) / 9);
  const GLUCIDES_PLANCHER_KCAL = 200; // ~50g de glucides minimum
  const proteinesMaxKcal = Math.max(0, calories - lipides * 9 - GLUCIDES_PLANCHER_KCAL);
  const proteines = Math.round(Math.min(proteinesCiblesG, proteinesMaxKcal / 4));
  const glucides = Math.max(50, Math.round((calories - proteines * 4 - lipides * 9) / 4));

  return { calories, proteines, glucides, lipides };
}