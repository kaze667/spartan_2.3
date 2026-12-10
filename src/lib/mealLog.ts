import { supabase } from './supabase';
import type { MealSlot } from './recipeEngine';
import { dateLocale } from './dates';

export interface MealLogEntry {
  id: string;
  user_id: string;
  log_date: string; // YYYY-MM-DD
  meal_slot: MealSlot;
  recipe_id: string | null;
  recipe_name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  created_at: string;
}

export function todayISO(): string {
  return dateLocale();
}

export async function fetchMealLogForDate(userId: string, date: string): Promise<MealLogEntry[]> {
  const { data, error } = await supabase
    .from('meal_log_entries')
    .select('*')
    .eq('user_id', userId)
    .eq('log_date', date)
    .order('created_at', { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

export async function fetchMealLogRange(userId: string, startDate: string, endDate: string): Promise<MealLogEntry[]> {
  const { data, error } = await supabase
    .from('meal_log_entries')
    .select('*')
    .eq('user_id', userId)
    .gte('log_date', startDate)
    .lte('log_date', endDate)
    .order('log_date', { ascending: true });
  if (error) throw new Error(error.message);
  return data || [];
}

export async function addMealLogEntry(entry: {
  user_id: string;
  log_date: string;
  meal_slot: MealSlot;
  recipe_id: string | null;
  recipe_name: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}): Promise<void> {
  const { error } = await supabase.from('meal_log_entries').insert(entry);
  if (error) throw new Error(error.message);
}

export async function deleteMealLogEntry(id: string): Promise<void> {
  const { error } = await supabase.from('meal_log_entries').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export function computeDailyTotals(entries: MealLogEntry[]) {
  return entries.reduce(
    (acc, e) => ({
      calories: acc.calories + Number(e.calories),
      protein_g: acc.protein_g + Number(e.protein_g),
      carbs_g: acc.carbs_g + Number(e.carbs_g),
      fat_g: acc.fat_g + Number(e.fat_g),
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  );
}

// ── Favorites (saved recipes) ──────────────────────────────────────────────

export async function fetchSavedRecipeIds(userId: string): Promise<string[]> {
  const { data, error } = await supabase.from('saved_recipes').select('recipe_id').eq('user_id', userId);
  if (error) throw new Error(error.message);
  return (data || []).map(r => r.recipe_id as string);
}

export async function saveRecipe(userId: string, recipeId: string): Promise<void> {
  const { error } = await supabase.from('saved_recipes').insert({ user_id: userId, recipe_id: recipeId });
  if (error) throw new Error(error.message);
}

export async function unsaveRecipe(userId: string, recipeId: string): Promise<void> {
  const { error } = await supabase.from('saved_recipes').delete().eq('user_id', userId).eq('recipe_id', recipeId);
  if (error) throw new Error(error.message);
}

// ── Suggestion history (for variety over time) ─────────────────────────────

export async function fetchRecentRecipeIds(userId: string, sinceDays = 14): Promise<string[]> {
  const since = new Date();
  since.setDate(since.getDate() - sinceDays);
  const { data, error } = await supabase
    .from('recipe_suggestion_history')
    .select('recipe_id')
    .eq('user_id', userId)
    .gte('last_suggested_at', since.toISOString());
  if (error) throw new Error(error.message);
  return (data || []).map(r => r.recipe_id as string);
}

export async function recordSuggestedRecipes(userId: string, recipeIds: string[]): Promise<void> {
  if (recipeIds.length === 0) return;
  const rows = recipeIds.map(recipe_id => ({
    user_id: userId,
    recipe_id,
    last_suggested_at: new Date().toISOString(),
  }));
  const { error } = await supabase.from('recipe_suggestion_history').upsert(rows, { onConflict: 'user_id,recipe_id' });
  if (error) throw new Error(error.message);
}

// ── Ratings (thumbs up / thumbs down feedback) ─────────────────────────────

export async function fetchRecipeRatings(userId: string): Promise<Record<string, 1 | -1>> {
  const { data, error } = await supabase.from('recipe_ratings').select('recipe_id, rating').eq('user_id', userId);
  if (error) throw new Error(error.message);
  const map: Record<string, 1 | -1> = {};
  for (const row of data || []) map[row.recipe_id as string] = row.rating as 1 | -1;
  return map;
}

export async function rateRecipe(userId: string, recipeId: string, rating: 1 | -1): Promise<void> {
  const { error } = await supabase.from('recipe_ratings').upsert({
    user_id: userId,
    recipe_id: recipeId,
    rating,
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id,recipe_id' });
  if (error) throw new Error(error.message);
}

/** Removes a rating (clicking the same thumb again). Requires the DELETE
 * policy added in migration 20261206100000_recipe_ratings_delete_policy. */
export async function unrateRecipe(userId: string, recipeId: string): Promise<void> {
  const { error } = await supabase.from('recipe_ratings').delete().eq('user_id', userId).eq('recipe_id', recipeId);
  if (error) throw new Error(error.message);
}

// ── Hydration (glasses of water per day) ───────────────────────────────────

export async function fetchWaterCount(userId: string, date: string): Promise<number> {
  const { data, error } = await supabase.from('water_log').select('glasses').eq('user_id', userId).eq('log_date', date).maybeSingle();
  if (error) throw new Error(error.message);
  return data?.glasses ?? 0;
}

export async function setWaterCount(userId: string, date: string, glasses: number): Promise<void> {
  const { error } = await supabase.from('water_log').upsert({
    user_id: userId,
    log_date: date,
    glasses: Math.max(0, glasses),
    updated_at: new Date().toISOString(),
  }, { onConflict: 'user_id,log_date' });
  if (error) throw new Error(error.message);
}