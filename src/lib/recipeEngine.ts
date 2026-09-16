// ─────────────────────────────────────────────────────────────────────────────
// RECIPE ENGINE
// Filters and scores recipes from RECIPES against a user's declared food
// preferences (diets, allergies, dislikes, cooking time), their meal-split
// (how daily calories are distributed across meals), and depending on mode,
// either the user's nutrition plan, a list of ingredients on hand, or a
// request for a multi-day meal plan + shopping list.
// ─────────────────────────────────────────────────────────────────────────────

import { RECIPES, type Recipe, type DietTag, type Allergen, type RecipeIngredient, type Difficulty, type CostTier } from './recipeDatabase';
import { FOOD_DB, SPICE_KEYWORDS } from './foodDatabase';

export type { DietTag, Allergen, Difficulty, CostTier };

export type MealSlot = 'petit_dejeuner' | 'dejeuner' | 'diner' | 'collation';

export type MealSplit = Record<MealSlot, number>;

export interface FoodPreferences {
  likes: string[];
  dislikes: string[];
  allergies: Allergen[];
  diets: DietTag[];
  cooking_time_minutes: number;
  meals_per_day: 3 | 4;
  meal_split: MealSplit;
}

export const DEFAULT_MEAL_SPLIT_4: MealSplit = { petit_dejeuner: 25, dejeuner: 35, diner: 30, collation: 10 };
export const DEFAULT_MEAL_SPLIT_3: MealSplit = { petit_dejeuner: 25, dejeuner: 40, diner: 35, collation: 0 };

export const DEFAULT_FOOD_PREFERENCES: FoodPreferences = {
  likes: [],
  dislikes: [],
  allergies: [],
  diets: [],
  cooking_time_minutes: 60,
  meals_per_day: 4,
  meal_split: DEFAULT_MEAL_SPLIT_4,
};

export const MEAL_SLOT_OPTIONS: { value: MealSlot; label: string }[] = [
  { value: 'petit_dejeuner', label: 'Petit-déjeuner' },
  { value: 'dejeuner', label: 'Déjeuner' },
  { value: 'diner', label: 'Dîner' },
  { value: 'collation', label: 'Collation' },
];

export const DIET_OPTIONS: { value: DietTag; label: string }[] = [
  { value: 'vegetarien', label: 'Végétarien' },
  { value: 'vegan', label: 'Végan' },
  { value: 'sans_gluten', label: 'Sans gluten' },
  { value: 'sans_lactose', label: 'Sans lactose' },
  { value: 'halal', label: 'Halal' },
];

export const ALLERGEN_OPTIONS: { value: Allergen; label: string }[] = [
  { value: 'gluten', label: 'Gluten' },
  { value: 'lactose', label: 'Lactose' },
  { value: 'oeufs', label: 'Œufs' },
  { value: 'arachide', label: 'Arachide' },
  { value: 'fruits_a_coque', label: 'Fruits à coque' },
  { value: 'poisson', label: 'Poisson' },
  { value: 'crustaces', label: 'Crustacés' },
  { value: 'soja', label: 'Soja' },
  { value: 'sesame', label: 'Sésame' },
  { value: 'celeri', label: 'Céleri' },
  { value: 'moutarde', label: 'Moutarde' },
  { value: 'mollusques', label: 'Mollusques' },
  { value: 'lupin', label: 'Lupin' },
];

function normalize(s: string): string {
  return s
    .toLowerCase()
    // Ligatures (œ, æ) don't decompose via NFD like accented letters do, and
    // the recipe data inconsistently mixes "bœuf"/"boeuf", "Œufs"/"oeufs"
    // etc. Expanding them to their two-letter form before matching means a
    // user typing plain "oeuf" reliably matches ingredients spelled either way.
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Requires a boundary BEFORE the match (so a short term like "oeuf" doesn't
// falsely match inside "boeuf", or "riz" inside "chorizo"), while tolerating
// a simple French plural ending (s/es/x) AFTER the match, since ingredient
// names pluralize inconsistently ("tomate" -> "tomates", "oeuf" -> "oeufs").
function wordBoundaryIncludes(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegExp(needle)}(?:e?s|x)?(?:[^a-z0-9]|$)`, 'i');
  return pattern.test(haystack);
}

function containsAny(haystack: string, needles: string[]): boolean {
  const h = normalize(haystack);
  return needles.some(n => {
    const nn = normalize(n.trim());
    return nn.length > 0 && wordBoundaryIncludes(h, nn);
  });
}

// Every ingredient/recipe/cuisine name that genuinely exists in the app's
// data, used below to validate free-text "like"/"dislike"/"on hand" tags.
// Built once at module load (not per-keystroke) since RECIPES and FOOD_DB
// are static.
const RECOGNIZED_FOOD_TERMS: string[] = Array.from(new Set([
  ...Object.keys(FOOD_DB),
  ...SPICE_KEYWORDS,
  ...RECIPES.flatMap(r => [r.name, r.cuisine, ...r.ingredients.map(i => i.name)]),
]));

/**
 * Whether `term` matches a real food/ingredient/dish/cuisine name in the
 * app's data — i.e. whether saving it as a like/dislike/inventory item
 * could have ANY effect on recipe generation (the same word-boundary check
 * `containsAny` above uses when filtering/scoring recipes).
 *
 * This exists to close a gap in the "plats aimés/détestés" and "frigo"
 * fields: they used to accept and store completely arbitrary free text.
 * Since a term with no match in the food data has zero functional effect
 * anyway, requiring a real match is a simple, content-neutral way to keep
 * the field to what it's actually for — no denylist of specific words to
 * maintain (and inevitably fail to keep exhaustive), just "is this an
 * actual food term".
 */
export function isRecognizedFoodTerm(term: string): boolean {
  const t = normalize(term.trim());
  if (t.length < 2) return false;
  return RECOGNIZED_FOOD_TERMS.some(ref => wordBoundaryIncludes(normalize(ref), t));
}

/** Maps a meal slot (when the user eats) to the recipe categories that fit it. */
function slotToRecipeMealTypes(slot: MealSlot): Recipe['mealType'][] {
  if (slot === 'petit_dejeuner') return ['petit_dejeuner'];
  if (slot === 'collation') return ['collation', 'dessert'];
  return ['plat_principal']; // dejeuner & diner share the same pool of main dishes
}

/** Normalizes a meal_split so active slots sum to 100 (e.g. after disabling collation). */
export function normalizeMealSplit(split: MealSplit, mealsPerDay: 3 | 4): MealSplit {
  const activeSlots: MealSlot[] = mealsPerDay === 3
    ? ['petit_dejeuner', 'dejeuner', 'diner']
    : ['petit_dejeuner', 'dejeuner', 'diner', 'collation'];
  const total = activeSlots.reduce((sum, s) => sum + (split[s] || 0), 0) || 1;
  const result: MealSplit = { petit_dejeuner: 0, dejeuner: 0, diner: 0, collation: 0 };
  for (const s of activeSlots) {
    result[s] = Math.round(((split[s] || 0) / total) * 100);
  }
  return result;
}

/** Hard filter: applies diets, allergies, dislikes and cooking-time constraints. */
export function filterByPreferences(recipes: Recipe[], prefs: FoodPreferences): Recipe[] {
  return recipes.filter(recipe => {
    if (prefs.diets.length > 0 && !prefs.diets.every(d => recipe.dietTags.includes(d))) {
      return false;
    }
    if (prefs.allergies.length > 0 && recipe.allergens.some(a => prefs.allergies.includes(a))) {
      return false;
    }
    if (prefs.dislikes.length > 0) {
      const anyDisliked = recipe.ingredients.some(ing => containsAny(ing.name, prefs.dislikes));
      if (anyDisliked) return false;
    }
    if (prefs.cooking_time_minutes && recipe.prepTimeMinutes > prefs.cooking_time_minutes + 10) {
      return false;
    }
    return true;
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// INGREDIENT SUBSTITUTIONS
// Rather than hard-excluding a recipe over a single disliked ingredient,
// suggest a swap when a known substitute exists. This never applies to
// allergies — those stay a hard exclusion for safety.
// ─────────────────────────────────────────────────────────────────────────────

const SUBSTITUTIONS: { match: string; suggestion: string }[] = [
  { match: 'lait', suggestion: 'lait végétal (amande, avoine, soja)' },
  { match: 'crème fraîche', suggestion: 'crème de coco ou crème végétale' },
  { match: 'crème', suggestion: 'crème de coco ou crème végétale' },
  { match: 'beurre', suggestion: 'huile d\'olive ou margarine végétale' },
  { match: 'parmesan', suggestion: 'levure maltée ou parmesan végétal' },
  { match: 'gruyère', suggestion: 'fromage végétal râpé' },
  { match: 'mozzarella', suggestion: 'mozzarella végétale' },
  { match: 'feta', suggestion: 'tofu mariné ou feta végétale' },
  { match: 'yaourt', suggestion: 'yaourt végétal (soja, coco)' },
  { match: 'champignon', suggestion: 'courgette ou poivron' },
  { match: 'olive', suggestion: 'câpres' },
  { match: 'coriandre', suggestion: 'persil plat' },
  { match: 'persil', suggestion: 'coriandre fraîche' },
  { match: 'oignon', suggestion: 'échalote' },
  { match: 'aubergine', suggestion: 'courgette' },
  { match: 'poivron', suggestion: 'courgette ou carotte' },
  { match: 'câpres', suggestion: 'olives hachées' },
];

export function findSubstitution(ingredientName: string): string | null {
  const n = normalize(ingredientName);
  const found = SUBSTITUTIONS.find(s => wordBoundaryIncludes(n, normalize(s.match)));
  return found ? found.suggestion : null;
}

export interface RecipeSubstitution {
  original: string;
  suggestion: string;
}

export interface RecipeWithSubstitutions extends Recipe {
  substitutions?: RecipeSubstitution[];
}

/**
 * Same hard filters as filterByPreferences for diets/allergies/time, but for
 * dislikes it tries a substitution first instead of an outright exclusion.
 * A recipe is only dropped if a disliked ingredient has no known substitute.
 */
function filterByPreferencesWithSubstitutions(recipes: Recipe[], prefs: FoodPreferences): RecipeWithSubstitutions[] {
  const results: RecipeWithSubstitutions[] = [];

  for (const recipe of recipes) {
    if (prefs.diets.length > 0 && !prefs.diets.every(d => recipe.dietTags.includes(d))) continue;
    if (prefs.allergies.length > 0 && recipe.allergens.some(a => prefs.allergies.includes(a))) continue;
    if (prefs.cooking_time_minutes && recipe.prepTimeMinutes > prefs.cooking_time_minutes + 10) continue;

    let disqualified = false;
    const substitutions: RecipeSubstitution[] = [];
    if (prefs.dislikes.length > 0) {
      for (const ing of recipe.ingredients) {
        if (containsAny(ing.name, prefs.dislikes)) {
          const sub = findSubstitution(ing.name);
          if (sub) substitutions.push({ original: ing.name, suggestion: sub });
          else { disqualified = true; break; }
        }
      }
    }
    if (disqualified) continue;

    results.push(substitutions.length > 0 ? { ...recipe, substitutions } : recipe);
  }

  return results;
}

interface MacroTarget {
  calories: number;
  proteinRatio: number;
}

function targetForSlot(dailyCalories: number, dailyProteinG: number, split: MealSplit, slot: MealSlot | null): MacroTarget {
  const proteinRatio = dailyCalories > 0 ? (dailyProteinG * 4) / dailyCalories : 0.25;
  if (!slot) {
    // No specific slot requested: assume an "average" main-meal-sized portion
    return { calories: dailyCalories / 3.5, proteinRatio };
  }
  const percent = split[slot] ?? 25;
  return { calories: dailyCalories * (percent / 100), proteinRatio };
}

/** Lower score = better macro fit given the daily plan and requested meal slot. */
function macroScore(recipe: Recipe, dailyCalories: number, dailyProteinG: number, split: MealSplit, slot: MealSlot | null): number {
  const target = targetForSlot(dailyCalories, dailyProteinG, split, slot);
  const calDiff = target.calories > 0 ? Math.abs(recipe.perServing.calories - target.calories) / target.calories : 0;
  const recipeProteinRatio = recipe.perServing.calories > 0
    ? (recipe.perServing.protein_g * 4) / recipe.perServing.calories
    : 0;
  const proteinDiff = Math.abs(recipeProteinRatio - target.proteinRatio);
  return calDiff * 0.65 + proteinDiff * 2 * 0.35;
}

function likesBonus(recipe: Recipe, likes: string[]): number {
  if (likes.length === 0) return 0;
  const matchCount = recipe.ingredients.filter(ing => containsAny(ing.name, likes)).length
    + (containsAny(recipe.name, likes) ? 1 : 0);
  return matchCount * 0.04;
}

/** Small penalty for recipes suggested recently, so results feel varied over time. */
function historyPenalty(recipeId: string, recentRecipeIds: string[]): number {
  return recentRecipeIds.includes(recipeId) ? 0.35 : 0;
}

/** Bumps liked recipes up and pushes disliked ones down, based on explicit thumbs up/down feedback. */
function ratingAdjustment(recipeId: string, ratings?: Record<string, 1 | -1>): number {
  if (!ratings) return 0;
  const r = ratings[recipeId];
  if (r === 1) return -0.4;
  if (r === -1) return 0.7;
  return 0;
}

export const ALL_CUISINES: string[] = Array.from(new Set(RECIPES.map(r => r.cuisine))).sort((a, b) => a.localeCompare(b, 'fr'));

export interface BrowseFilters {
  search: string;
  cuisine: string | 'toutes';
  diets: DietTag[];
  maxTime: number | null;
  respectAllergies: boolean;
  difficulty: Difficulty | 'toutes';
  costTier: CostTier | 'tous';
}

/** Sub-tab "Parcourir": manual filtering over the whole recipe database, independent of macro targets. */
export function browseRecipes(filters: BrowseFilters, userAllergies: Allergen[]): Recipe[] {
  const search = normalize(filters.search);
  return RECIPES.filter(recipe => {
    if (search && !normalize(recipe.name).includes(search) && !recipe.ingredients.some(i => normalize(i.name).includes(search))) {
      return false;
    }
    if (filters.cuisine !== 'toutes' && recipe.cuisine !== filters.cuisine) return false;
    if (filters.diets.length > 0 && !filters.diets.every(d => recipe.dietTags.includes(d))) return false;
    if (filters.maxTime && recipe.prepTimeMinutes > filters.maxTime) return false;
    if (filters.difficulty !== 'toutes' && recipe.difficulty !== filters.difficulty) return false;
    if (filters.costTier !== 'tous' && recipe.costTier !== filters.costTier) return false;
    if (filters.respectAllergies && userAllergies.length > 0 && recipe.allergens.some(a => userAllergies.includes(a))) return false;
    return true;
  }).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

// ─────────────────────────────────────────────────────────────────────────────
// PORTION SCALING
// ─────────────────────────────────────────────────────────────────────────────

/** Scales an ingredient quantity for a target number of portions, rounded sensibly. */
export function scaleQuantity(baseQuantity: number, baseServings: number, targetServings: number): number {
  const scaled = (baseQuantity / baseServings) * targetServings;
  if (scaled >= 10) return Math.round(scaled);
  return Math.round(scaled * 10) / 10;
}
export interface PersonalizedSuggestionInput {
  dailyCalories: number;
  dailyProteinG: number;
  goal?: string | null;
  count: number;
  mealSlot?: MealSlot | null;
  recentRecipeIds?: string[];
  ratings?: Record<string, 1 | -1>;
}

/** Sub-tab 1: recipes matching the user's diet/preferences and their calorie/macro plan. */
export function suggestPersonalizedRecipes(
  prefs: FoodPreferences,
  input: PersonalizedSuggestionInput,
): RecipeWithSubstitutions[] {
  let eligible = filterByPreferencesWithSubstitutions(RECIPES, prefs);
  if (input.mealSlot) {
    const types = slotToRecipeMealTypes(input.mealSlot);
    eligible = eligible.filter(r => types.includes(r.mealType));
  }
  const recent = input.recentRecipeIds || [];
  const scored = eligible.map(recipe => ({
    recipe,
    score: macroScore(recipe, input.dailyCalories, input.dailyProteinG, prefs.meal_split, input.mealSlot ?? null)
      - likesBonus(recipe, prefs.likes)
      + historyPenalty(recipe.id, recent)
      + ratingAdjustment(recipe.id, input.ratings)
      + (recipe.substitutions?.length ? 0.1 : 0), // slight preference for recipes that need no substitution
  }));
  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, input.count).map(s => s.recipe);
}

export interface InventoryMatch {
  recipe: Recipe;
  matchedIngredients: string[];
  missingIngredients: string[];
  matchRatio: number;
}

/** Sub-tab 2: recipes feasible (fully or mostly) from a list of ingredients the user has on hand. */
export function suggestFromInventory(
  prefs: FoodPreferences,
  availableIngredients: string[],
  count: number,
): InventoryMatch[] {
  const eligible = filterByPreferences(RECIPES, prefs);
  const cleanedAvailable = availableIngredients.map(normalize).filter(Boolean);

  const matches: InventoryMatch[] = eligible.map(recipe => {
    const matched: string[] = [];
    const missing: string[] = [];
    for (const ing of recipe.ingredients) {
      const nIng = normalize(ing.name);
      const isMatched = cleanedAvailable.some(a => wordBoundaryIncludes(nIng, a) || wordBoundaryIncludes(a, nIng));
      if (isMatched) matched.push(ing.name);
      else missing.push(ing.name);
    }
    const matchRatio = recipe.ingredients.length > 0 ? matched.length / recipe.ingredients.length : 0;
    return { recipe, matchedIngredients: matched, missingIngredients: missing, matchRatio };
  });

  const MIN_MATCH_RATIO = 0.45;
  const MIN_MATCHED_COUNT = 2;

  const feasible = matches.filter(m => m.matchRatio >= MIN_MATCH_RATIO && m.matchedIngredients.length >= MIN_MATCHED_COUNT);

  feasible.sort((a, b) => {
    if (b.matchRatio !== a.matchRatio) return b.matchRatio - a.matchRatio;
    return b.matchedIngredients.length - a.matchedIngredients.length;
  });

  return feasible.slice(0, count);
}

// ─────────────────────────────────────────────────────────────────────────────
// MULTI-DAY MEAL PLAN + SHOPPING LIST
// ─────────────────────────────────────────────────────────────────────────────

export interface PlannedMeal {
  slot: MealSlot;
  recipe: Recipe;
}

export interface DayPlan {
  day: number;
  meals: PlannedMeal[];
}

/** Builds a plan across `days` days, picking one recipe per active meal slot each day. */
export function generateMealPlan(
  prefs: FoodPreferences,
  dailyCalories: number,
  dailyProteinG: number,
  days: number,
  recentRecipeIds: string[] = [],
  ratings?: Record<string, 1 | -1>,
): DayPlan[] {
  const activeSlots: MealSlot[] = prefs.meals_per_day === 3
    ? ['petit_dejeuner', 'dejeuner', 'diner']
    : ['petit_dejeuner', 'dejeuner', 'diner', 'collation'];

  const usedInPlan = new Set<string>();
  const plan: DayPlan[] = [];

  for (let day = 1; day <= days; day++) {
    const meals: PlannedMeal[] = [];
    for (const slot of activeSlots) {
      const types = slotToRecipeMealTypes(slot);
      let eligible = filterByPreferences(RECIPES, prefs).filter(r => types.includes(r.mealType));

      // Prefer recipes not already used elsewhere in this plan, for variety
      const notYetUsed = eligible.filter(r => !usedInPlan.has(r.id));
      if (notYetUsed.length > 0) eligible = notYetUsed;

      const recent = recentRecipeIds;
      const scored = eligible.map(recipe => ({
        recipe,
        score: macroScore(recipe, dailyCalories, dailyProteinG, prefs.meal_split, slot)
          - likesBonus(recipe, prefs.likes)
          + historyPenalty(recipe.id, recent)
          + ratingAdjustment(recipe.id, ratings),
      }));
      scored.sort((a, b) => a.score - b.score);

      const chosen = scored[0]?.recipe;
      if (chosen) {
        meals.push({ slot, recipe: chosen });
        usedInPlan.add(chosen.id);
      }
    }
    plan.push({ day, meals });
  }

  return plan;
}

export interface ShoppingListItem {
  name: string;
  entries: { quantity: number; unit: string; recipeName: string }[];
}

/** Aggregates ingredients from every meal in the plan into a simple shopping list. */
export function buildShoppingList(plan: DayPlan[]): ShoppingListItem[] {
  const byName = new Map<string, ShoppingListItem>();

  for (const day of plan) {
    for (const meal of day.meals) {
      for (const ing of meal.recipe.ingredients as RecipeIngredient[]) {
        const key = normalize(ing.name);
        if (!byName.has(key)) {
          byName.set(key, { name: ing.name, entries: [] });
        }
        byName.get(key)!.entries.push({ quantity: ing.quantity, unit: ing.unit, recipeName: meal.recipe.name });
      }
    }
  }

  // Merge entries that share the same unit so quantities are summed; keep others separate.
  const list: ShoppingListItem[] = [];
  for (const item of byName.values()) {
    const byUnit = new Map<string, { quantity: number; unit: string; recipeName: string }>();
    for (const e of item.entries) {
      const existing = byUnit.get(e.unit);
      if (existing) {
        existing.quantity += e.quantity;
        existing.recipeName = 'plusieurs recettes';
      } else {
        byUnit.set(e.unit, { ...e });
      }
    }
    list.push({ name: item.name, entries: Array.from(byUnit.values()) });
  }

  return list.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}