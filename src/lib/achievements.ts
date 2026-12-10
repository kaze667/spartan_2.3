import { supabase } from './supabase';
import type { StreakInfo } from './encouragement';
import { dateLocale } from './dates';

// ─────────────────────────────────────────────────────────────────────────────
// ACHIEVEMENT ENGINE
//
// Nothing in the app previously wrote to the `achievements` or
// `workout_streaks` tables — the Achievements page could only ever display
// zero badges and a zero-day streak for every user, forever. This module
// is the single place that computes streaks and awards badges; it's called
// from the few places in the app where a user action could plausibly
// unlock something (logging a workout, saving measurements, logging a
// weight entry).
//
// Every function here is defensive: achievement tracking is a nice-to-have
// enhancement, never a critical path, so failures are swallowed rather than
// surfaced to the user or allowed to block the action that triggered them
// (saving a workout should never fail just because badge-checking hiccuped).
// ─────────────────────────────────────────────────────────────────────────────

export interface BadgeDefinition {
  type: string;
  name: string;
  description: string;
}

const BADGE_DEFINITIONS: BadgeDefinition[] = [
  { type: 'first_workout', name: 'Premier Pas', description: 'Complétez votre premier entraînement' },
  { type: 'streak_3', name: 'Régulier', description: "3 jours consécutifs d'entraînement" },
  { type: 'streak_7', name: 'Semaine Parfaite', description: '7 jours consécutifs' },
  { type: 'streak_30', name: 'Inarrêtable', description: '30 jours consécutifs' },
  { type: 'streak_60', name: 'Deux Mois de Suite', description: '60 jours consécutifs' },
  { type: 'streak_100', name: 'Centurion', description: '100 jours consécutifs' },
  { type: 'workouts_10', name: 'Dixième', description: '10 entraînements complétés' },
  { type: 'workouts_50', name: 'Vétéran', description: '50 entraînements complétés' },
  { type: 'workouts_100', name: 'Cent Séances', description: '100 entraînements complétés' },
  { type: 'workouts_200', name: 'Légende de la Salle', description: '200 entraînements complétés' },
  { type: 'weight_milestone', name: 'Objectif Poids', description: 'Atteignez votre poids cible' },
  { type: 'measurements_5', name: 'Précis', description: '5 prises de mesures enregistrées' },
  { type: 'first_measurement', name: 'Point de Départ', description: 'Enregistrez votre première mesure corporelle' },
  { type: 'weight_logged_20', name: 'Suivi de Précision', description: '20 pesées enregistrées' },
  { type: 'program_complete', name: 'Programme Terminé', description: 'Complétez un programme de 8 semaines' },
  { type: 'first_program', name: 'Sur Mesure', description: 'Créez votre premier programme' },
  { type: 'programs_created_5', name: 'Architecte', description: '5 versions de programme générées' },
  { type: 'all_exercises', name: 'Polyvalent', description: 'Entraînez 15 exercices différents' },
  { type: 'all_exercises_30', name: 'Encyclopédie Vivante', description: '30 exercices différents entraînés' },
  { type: 'recipes_favorited_5', name: 'Gourmet', description: '5 recettes ajoutées en favoris' },
  { type: 'recipes_favorited_15', name: 'Cordon Bleu', description: '15 recettes ajoutées en favoris' },
  { type: 'meals_logged_10', name: 'Chef Cuisinier', description: '10 repas enregistrés dans le journal alimentaire' },
  { type: 'meals_logged_50', name: 'Discipline Alimentaire', description: '50 repas enregistrés dans le journal' },
  { type: 'journal_streak_7', name: 'Journal Assidu', description: '7 jours consécutifs de journal alimentaire rempli' },
  { type: 'hydration_streak_7', name: 'Bien Hydraté', description: "7 jours consécutifs à l'objectif d'hydratation" },
];

async function awardBadgeIfNew(userId: string, type: string, existingTypes: Set<string>): Promise<BadgeDefinition | null> {
  if (existingTypes.has(type)) return null;
  const def = BADGE_DEFINITIONS.find(b => b.type === type);
  if (!def) return null;
  const { error } = await supabase.from('achievements').insert({
    user_id: userId,
    badge_type: def.type,
    badge_name: def.name,
    badge_description: def.description,
  });
  if (error) return null;
  existingTypes.add(type); // avoid a duplicate insert attempt later in the same run
  return def;
}

export function diffInDays(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);
}

// Update (or create) the workout streak for "today". Consecutive calendar
// days increment the streak; a gap of more than one day resets it to 1;
// logging again on the same day the streak was already counted is a no-op.
async function updateStreak(userId: string): Promise<StreakInfo | null> {
  const today = dateLocale();
  const { data: existing } = await supabase.from('workout_streaks').select('*').eq('user_id', userId).maybeSingle();

  if (!existing) {
    const { data } = await supabase.from('workout_streaks').insert({
      user_id: userId,
      current_streak: 1,
      longest_streak: 1,
      last_workout_date: today,
    }).select().maybeSingle();
    return data;
  }

  if (existing.last_workout_date === today) {
    return existing;
  }

  const gap = diffInDays(existing.last_workout_date, today);
  const newCurrent = gap === 1 ? existing.current_streak + 1 : 1;
  const newLongest = Math.max(existing.longest_streak, newCurrent);

  const { data } = await supabase.from('workout_streaks').update({
    current_streak: newCurrent,
    longest_streak: newLongest,
    last_workout_date: today,
    updated_at: new Date().toISOString(),
  }).eq('user_id', userId).select().maybeSingle();

  return data;
}

// Re-evaluate every badge that doesn't depend on today's streak update —
// safe to call from any page after a relevant save (workout, measurements,
// weight log), since it only ever adds badges that are newly earned.
async function checkGeneralBadges(userId: string, existingTypes: Set<string>): Promise<BadgeDefinition[]> {
  const [{ data: perfs }, { data: profile }, { count: measurementsCount }, { data: programs }, { count: weightLogCount }] = await Promise.all([
    supabase.from('exercise_performances').select('exercise_name, training_date').eq('user_id', userId),
    supabase.from('profiles').select('weight_kg, target_weight_kg').eq('id', userId).maybeSingle(),
    supabase.from('body_measurements').select('id', { count: 'exact', head: true }).eq('user_id', userId),
    supabase.from('training_programs').select('created_at, duration_weeks, version').eq('user_id', userId),
    supabase.from('progress_logs').select('id', { count: 'exact', head: true }).eq('user_id', userId).not('weight_kg', 'is', null),
  ]);

  const distinctDates = new Set((perfs ?? []).map(p => p.training_date)).size;
  const distinctExercises = new Set((perfs ?? []).map(p => p.exercise_name)).size;
  const unlocked: BadgeDefinition[] = [];
  const award = async (type: string) => {
    const badge = await awardBadgeIfNew(userId, type, existingTypes);
    if (badge) unlocked.push(badge);
  };

  if (distinctDates >= 1) await award('first_workout');
  if (distinctDates >= 10) await award('workouts_10');
  if (distinctDates >= 50) await award('workouts_50');
  if (distinctDates >= 100) await award('workouts_100');
  if (distinctDates >= 200) await award('workouts_200');
  if (distinctExercises >= 15) await award('all_exercises');
  if (distinctExercises >= 30) await award('all_exercises_30');

  if (profile?.weight_kg != null && profile?.target_weight_kg != null) {
    if (Math.abs(profile.weight_kg - profile.target_weight_kg) <= 0.5) {
      await award('weight_milestone');
    }
  }

  if ((measurementsCount ?? 0) >= 1) await award('first_measurement');
  if ((measurementsCount ?? 0) >= 5) await award('measurements_5');
  if ((weightLogCount ?? 0) >= 20) await award('weight_logged_20');

  if ((programs ?? []).length >= 1) await award('first_program');
  const maxVersion = Math.max(0, ...(programs ?? []).map(p => p.version ?? 0));
  if (maxVersion >= 5) await award('programs_created_5');

  const now = Date.now();
  const aProgramRanItsCourse = (programs ?? []).some(p => {
    if (!p.created_at || !p.duration_weeks) return false;
    const endTime = new Date(p.created_at).getTime() + p.duration_weeks * 7 * 86_400_000;
    return endTime <= now;
  });
  if (aProgramRanItsCourse) await award('program_complete');

  return unlocked;
}

// Call this after successfully logging a workout (WorkoutPage). Updates
// the daily streak, then checks every badge that a workout could unlock.
export interface WorkoutRecordResult {
  unlockedBadges: BadgeDefinition[];
  streak: StreakInfo | null;
}

export async function recordWorkoutAndCheckAchievements(userId: string): Promise<WorkoutRecordResult> {
  try {
    const streak = await updateStreak(userId);
    const { data: existingBadges } = await supabase.from('achievements').select('badge_type').eq('user_id', userId);
    const existingTypes = new Set((existingBadges ?? []).map(b => b.badge_type));
    const unlocked: BadgeDefinition[] = [];

    if (streak) {
      const streakTiers: [number, string][] = [[3, 'streak_3'], [7, 'streak_7'], [30, 'streak_30'], [60, 'streak_60'], [100, 'streak_100']];
      for (const [threshold, type] of streakTiers) {
        if (streak.current_streak >= threshold) {
          const badge = await awardBadgeIfNew(userId, type, existingTypes);
          if (badge) unlocked.push(badge);
        }
      }
    }

    unlocked.push(...await checkGeneralBadges(userId, existingTypes));
    return { unlockedBadges: unlocked, streak };
  } catch {
    // Non-critical: never let achievement tracking block or surface an
    // error on top of a successful workout save.
    return { unlockedBadges: [], streak: null };
  }
}

// Call this after saving measurements or a weight entry (MeasurementsPage,
// ProgressPage) — re-checks badges without touching the workout streak.
export async function checkAchievementsAfterUpdate(userId: string): Promise<BadgeDefinition[]> {
  try {
    const { data: existingBadges } = await supabase.from('achievements').select('badge_type').eq('user_id', userId);
    const existingTypes = new Set((existingBadges ?? []).map(b => b.badge_type));
    return await checkGeneralBadges(userId, existingTypes);
  } catch {
    // Non-critical, same reasoning as above.
    return [];
  }
}

// Longest run of consecutive calendar days found within a set of dates
// (not necessarily ending today) — used for the meal-journal streak badge.
export function longestConsecutiveDayRun(dates: string[]): number {
  const uniqueSorted = Array.from(new Set(dates)).sort();
  if (uniqueSorted.length === 0) return 0;
  let longest = 1;
  let current = 1;
  for (let i = 1; i < uniqueSorted.length; i++) {
    if (diffInDays(uniqueSorted[i - 1], uniqueSorted[i]) === 1) {
      current += 1;
      longest = Math.max(longest, current);
    } else {
      current = 1;
    }
  }
  return longest;
}

// Call this after saving a favorite recipe or a meal-log/water entry
// (RecipeGenerator, MealJournal). Re-checks the recipe/nutrition-journal/
// hydration badges only.
export async function checkNutritionAchievements(userId: string): Promise<BadgeDefinition[]> {
  try {
    const { data: existingBadges } = await supabase.from('achievements').select('badge_type').eq('user_id', userId);
    const existingTypes = new Set((existingBadges ?? []).map(b => b.badge_type));
    const unlocked: BadgeDefinition[] = [];
    const award = async (type: string) => {
      const badge = await awardBadgeIfNew(userId, type, existingTypes);
      if (badge) unlocked.push(badge);
    };

    const [{ count: savedCount }, { data: mealLogs }, { data: waterLogs }] = await Promise.all([
      supabase.from('saved_recipes').select('id', { count: 'exact', head: true }).eq('user_id', userId),
      supabase.from('meal_log_entries').select('log_date').eq('user_id', userId),
      supabase.from('water_log').select('log_date').eq('user_id', userId).gte('glasses', 8),
    ]);

    if ((savedCount ?? 0) >= 5) await award('recipes_favorited_5');
    if ((savedCount ?? 0) >= 15) await award('recipes_favorited_15');

    const logDates = (mealLogs ?? []).map(m => m.log_date as string);
    if (logDates.length >= 10) await award('meals_logged_10');
    if (logDates.length >= 50) await award('meals_logged_50');
    if (longestConsecutiveDayRun(logDates) >= 7) await award('journal_streak_7');

    // Hydration streak: consecutive days where the logged glass count hit
    // the 8-glass target (see WATER_TARGET_GLASSES in MealJournal.tsx) —
    // the query above already filters to glasses >= 8, so every returned
    // date already qualifies.
    const hydratedDates = (waterLogs ?? []).map(w => w.log_date as string);
    if (longestConsecutiveDayRun(hydratedDates) >= 7) await award('hydration_streak_7');

    return unlocked;
  } catch {
    // Non-critical, same reasoning as above.
    return [];
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PERSONAL RECORD BADGES
//
// Unlike every badge above (a small, fixed catalogue enumerated in
// BADGE_DEFINITIONS / mirrored in AchievementsPage's TOUS_BADGES grid), a PR
// badge exists PER EXERCISE — there's no way to know the full list ahead of
// time, since it depends entirely on what the user has ever logged. So this
// family uses a dynamic `pr_<slug>` badge_type that is never added to
// BADGE_DEFINITIONS, and is rendered by AchievementsPage in its own
// "Records personnels" section rather than mixed into the fixed grid (which
// would otherwise mis-count the fixed catalogue's progress ratio).
// ─────────────────────────────────────────────────────────────────────────────

export const PR_BADGE_PREFIX = 'pr_';

// Shared wording so every caller (WorkoutPage, MeasurementsPage,
// ProgressPage, RecipeGenerator, MealJournal) announces a newly-unlocked
// badge the same way, rather than five slightly different toast strings.
export function formatBadgeUnlockedMessage(badge: BadgeDefinition): string {
  return `🏆 Succès débloqué : ${badge.name} — ${badge.description}`;
}

export function slugifyExerciseName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // strip accents (é -> e)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

// Call this after a workout save, passing only the exercises whose logged
// weight beat every PRIOR logged weight for that exercise (the caller
// — WorkoutPage — is what knows the "before" state, since by the time this
// runs the new rows are already saved). Awards a one-time PR badge per
// exercise; safe to call repeatedly, a badge is never duplicated because the
// underlying (user_id, badge_type) DB constraint plus the existingTypes
// check both guard against it.
export async function checkPersonalRecords(userId: string, exerciseNamesWithNewRecord: string[]): Promise<BadgeDefinition[]> {
  if (exerciseNamesWithNewRecord.length === 0) return [];
  try {
    const { data: existingBadges } = await supabase.from('achievements').select('badge_type').eq('user_id', userId);
    const existingTypes = new Set((existingBadges ?? []).map(b => b.badge_type));
    const unlocked: BadgeDefinition[] = [];

    for (const name of exerciseNamesWithNewRecord) {
      const type = `${PR_BADGE_PREFIX}${slugifyExerciseName(name)}`;
      if (existingTypes.has(type)) continue;
      const def: BadgeDefinition = { type, name: `Record : ${name}`, description: `Nouveau record personnel sur ${name}` };
      const { error } = await supabase.from('achievements').insert({
        user_id: userId,
        badge_type: def.type,
        badge_name: def.name,
        badge_description: def.description,
      });
      if (!error) {
        existingTypes.add(type);
        unlocked.push(def);
      }
    }
    return unlocked;
  } catch {
    // Non-critical, same reasoning as every other function in this file.
    return [];
  }
}