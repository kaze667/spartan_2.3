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
  /** Recommended number of portions for the requested meal (see recommendPortion). */
  portion?: number;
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

// ─────────────────────────────────────────────────────────────────────────────
// PORTIONS — a recipe is never "one size fits all". Instead of only picking
// the recipe whose single serving happens to be closest to the target (which
// pushed everyone towards the same few dishes and ignored that a 3 000 kcal
// plan needs bigger plates than a 1 600 kcal one), each recipe gets a
// recommended number of portions (by quarters, 0.5 to 2) that brings it to
// the meal's calorie target. Scoring then compares recipes at that portion.
// ─────────────────────────────────────────────────────────────────────────────

export const PORTION_MIN = 0.5;
export const PORTION_MAX = 2;

export function roundPortion(x: number): number {
  return Math.min(PORTION_MAX, Math.max(PORTION_MIN, Math.round(x * 4) / 4));
}

export function recommendPortion(recipe: Recipe, targetCalories: number): number {
  if (!recipe.perServing.calories || targetCalories <= 0) return 1;
  return roundPortion(targetCalories / recipe.perServing.calories);
}

export interface ScaledMacros {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export function scaleMacros(recipe: Recipe, portion: number): ScaledMacros {
  return {
    calories: Math.round(recipe.perServing.calories * portion),
    protein_g: Math.round(recipe.perServing.protein_g * portion),
    carbs_g: Math.round(recipe.perServing.carbs_g * portion),
    fat_g: Math.round(recipe.perServing.fat_g * portion),
  };
}

function goalAdjustment(recipe: Recipe, goal: string | null | undefined): number {
  const kcal = recipe.perServing.calories || 1;
  const fatShare = (recipe.perServing.fat_g * 9) / kcal;
  const carbShare = (recipe.perServing.carbs_g * 4) / kcal;
  const protShare = (recipe.perServing.protein_g * 4) / kcal;
  switch (goal) {
    case 'perte_de_poids':
    case 'recomposition_corporelle':
      // Satiety: favour protein-dense, not-too-fatty plates.
      return (fatShare > 0.45 ? 0.12 : 0) - Math.min(0.1, Math.max(0, protShare - 0.25) * 0.5);
    case 'prise_de_masse':
    case 'force':
      return protShare < 0.15 ? 0.08 : 0;
    case 'endurance':
      return carbShare < 0.4 ? 0.08 : 0;
    default:
      return 0;
  }
}

/** Lower = better fit for this slot, once the recipe is scaled to its
 * recommended portion. */
function macroScore(recipe: Recipe, dailyCalories: number, dailyProteinG: number, split: MealSplit, slot: MealSlot | null, goal?: string | null): number {
  const target = targetForSlot(dailyCalories, dailyProteinG, split, slot);
  const portion = recommendPortion(recipe, target.calories);
  const m = scaleMacros(recipe, portion);
  const calDiff = target.calories > 0 ? Math.abs(m.calories - target.calories) / target.calories : 0;
  const proteinTarget = target.calories * target.proteinRatio / 4;
  const proteinGap = proteinTarget > 0 ? Math.max(0, proteinTarget - m.protein_g) / proteinTarget : 0;
  const portionPenalty = Math.abs(Math.log(portion)) * 0.15;
  const proteinWeight = goal === 'perte_de_poids' || goal === 'recomposition_corporelle' ? 0.9 : 0.6;
  return calDiff * 0.5 + proteinGap * proteinWeight + portionPenalty + goalAdjustment(recipe, goal);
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
    score: macroScore(recipe, input.dailyCalories, input.dailyProteinG, prefs.meal_split, input.mealSlot ?? null, input.goal)
      - likesBonus(recipe, prefs.likes)
      + historyPenalty(recipe.id, recent)
      + ratingAdjustment(recipe.id, input.ratings)
      + (recipe.substitutions?.length ? 0.1 : 0), // slight preference for recipes that need no substitution
  }));
  scored.sort((a, b) => a.score - b.score);
  const target = targetForSlot(input.dailyCalories, input.dailyProteinG, prefs.meal_split, input.mealSlot ?? null);
  return scored.slice(0, input.count).map(s => ({ ...s.recipe, portion: recommendPortion(s.recipe, target.calories) }));
}

export interface InventoryMatch {
  recipe: Recipe;
  matchedIngredients: string[];
  missingIngredients: string[];
  matchRatio: number;
}

// Basics almost every kitchen has: never counted as "missing" when looking
// for what can be cooked with what's in the fridge, and optional in the
// shopping list.
const PANTRY_RE = /^(?:sel|poivre|sel et poivre|eau|huile|huiles?\b.*|vinaigre.*|sucre|epices?.*|herbes de provence|bouquet garni|laurier|thym|cannelle|cumin.*|paprika.*|curcuma.*|origan|piment.*|levure chimique|bicarbonate|ail|gousses? d ail|farine)$/;

export function isPantryItem(ingredientName: string): boolean {
  const n = normalize(ingredientName).replace(/['’]/g, ' ').replace(/\([^)]*\)/g, '').trim();
  return PANTRY_RE.test(n);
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
    let considered = 0;
    let matchedConsidered = 0;
    for (const ing of recipe.ingredients) {
      const nIng = normalize(ing.name);
      const isMatched = cleanedAvailable.some(a => wordBoundaryIncludes(nIng, a) || wordBoundaryIncludes(a, nIng));
      const pantry = isPantryItem(ing.name);
      if (isMatched) matched.push(ing.name);
      else if (!pantry) missing.push(ing.name);
      if (!pantry) { considered++; if (isMatched) matchedConsidered++; }
    }
    const matchRatio = considered > 0 ? matchedConsidered / considered : 0;
    return { recipe, matchedIngredients: matched, missingIngredients: missing, matchRatio };
  });

  const MIN_MATCH_RATIO = 0.45;
  const MIN_MATCHED_COUNT = 2;

  const feasible = matches.filter(m => m.matchRatio >= MIN_MATCH_RATIO && m.matchedIngredients.length >= MIN_MATCHED_COUNT);

  feasible.sort((a, b) => {
    if (b.matchRatio !== a.matchRatio) return b.matchRatio - a.matchRatio;
    if (a.missingIngredients.length !== b.missingIngredients.length) return a.missingIngredients.length - b.missingIngredients.length;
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
  /** Portions to eat for this meal (0.5 to 2, by quarters). */
  portion: number;
}

export interface DayPlan {
  day: number;
  meals: PlannedMeal[];
  totals: ScaledMacros;
  targets: { calories: number; protein_g: number };
}

const PLAN_CANDIDATES_PER_SLOT = 6;

function mainTag(recipe: Recipe): string {
  return recipe.mainIngredientTags[0] ?? recipe.id;
}

/**
 * Builds a plan across `days` days. Each day is optimised as a WHOLE (not
 * slot by slot): the best few candidates of each slot are combined, portions
 * of lunch and dinner are adjusted so the day lands on the calorie target,
 * and the combination with the best day-level fit wins — calories within a
 * few %, protein target reached, variety (no recipe twice in the plan while
 * there are alternatives, no same cuisine twice in a day, main ingredient
 * changing from one day to the next).
 */
export function generateMealPlan(
  prefs: FoodPreferences,
  dailyCalories: number,
  dailyProteinG: number,
  days: number,
  recentRecipeIds: string[] = [],
  ratings?: Record<string, 1 | -1>,
  goal?: string | null,
): DayPlan[] {
  const activeSlots: MealSlot[] = prefs.meals_per_day === 3
    ? ['petit_dejeuner', 'dejeuner', 'diner']
    : ['petit_dejeuner', 'dejeuner', 'diner', 'collation'];
  const split = normalizeMealSplit(prefs.meal_split, prefs.meals_per_day);
  const base = filterByPreferences(RECIPES, prefs);

  const usedInPlan = new Map<string, number>(); // id -> last day used
  const plan: DayPlan[] = [];
  let previousMainTags = new Set<string>();

  for (let day = 1; day <= days; day++) {
    const perSlot = activeSlots.map(slot => {
      const types = slotToRecipeMealTypes(slot);
      const pool = base.filter(r => types.includes(r.mealType));
      const scored = pool.map(recipe => ({
        recipe,
        score: macroScore(recipe, dailyCalories, dailyProteinG, split, slot, goal)
          - likesBonus(recipe, prefs.likes)
          + historyPenalty(recipe.id, recentRecipeIds)
          + ratingAdjustment(recipe.id, ratings)
          + (usedInPlan.has(recipe.id) ? 0.6 + 0.2 / Math.max(1, day - (usedInPlan.get(recipe.id) ?? 0)) : 0),
      }));
      scored.sort((a, b) => a.score - b.score);
      return { slot, candidates: scored.slice(0, PLAN_CANDIDATES_PER_SLOT) };
    });

    if (perSlot.some(p => p.candidates.length === 0)) {
      // A slot with no eligible recipe at all (very restrictive preferences):
      // plan what we can.
      const meals = perSlot.filter(p => p.candidates.length > 0).map(p => {
        const r = p.candidates[0].recipe;
        return { slot: p.slot, recipe: r, portion: recommendPortion(r, dailyCalories * (split[p.slot] / 100)) };
      });
      meals.forEach(m => usedInPlan.set(m.recipe.id, day));
      plan.push({ day, meals, totals: sumMacros(meals), targets: { calories: Math.round(dailyCalories), protein_g: Math.round(dailyProteinG) } });
      continue;
    }

    let best: { meals: PlannedMeal[]; cost: number } | null = null;
    const combo: { recipe: Recipe; score: number }[] = [];
    const explore = (i: number) => {
      if (i === perSlot.length) {
        const meals = evaluateDay(combo.map(c => c.recipe), activeSlots, split, dailyCalories);
        const totals = sumMacros(meals);
        const calDev = dailyCalories > 0 ? Math.abs(totals.calories - dailyCalories) / dailyCalories : 0;
        const protGap = dailyProteinG > 0 ? Math.max(0, dailyProteinG - totals.protein_g) / dailyProteinG : 0;
        const cuisines = combo.map(c => c.recipe.cuisine);
        const sameCuisine = cuisines.length - new Set(cuisines).size;
        const repeatedMain = combo.filter(c => previousMainTags.has(mainTag(c.recipe))).length;
        const portionPenalty = meals.reduce((sum, m) => sum + Math.abs(Math.log(m.portion)) * 0.08, 0);
        const cost = calDev * 1.2 + protGap * 1.3 + sameCuisine * 0.06 + repeatedMain * 0.05 + portionPenalty
          + combo.reduce((sum, c) => sum + c.score * 0.15, 0);
        if (!best || cost < best.cost) best = { meals, cost };
        return;
      }
      for (const cand of perSlot[i].candidates) {
        if (combo.some(c => c.recipe.id === cand.recipe.id)) continue;
        combo.push(cand);
        explore(i + 1);
        combo.pop();
      }
    };
    explore(0);

    const chosen = (best as { meals: PlannedMeal[]; cost: number } | null)?.meals ?? [];
    chosen.forEach(m => usedInPlan.set(m.recipe.id, day));
    previousMainTags = new Set(chosen.filter(m => m.slot === 'dejeuner' || m.slot === 'diner').map(m => mainTag(m.recipe)));
    plan.push({
      day,
      meals: chosen,
      totals: sumMacros(chosen),
      targets: { calories: Math.round(dailyCalories), protein_g: Math.round(dailyProteinG) },
    });
  }

  return plan;
}

function sumMacros(meals: PlannedMeal[]): ScaledMacros {
  return meals.reduce((t, m) => {
    const s = scaleMacros(m.recipe, m.portion);
    return { calories: t.calories + s.calories, protein_g: t.protein_g + s.protein_g, carbs_g: t.carbs_g + s.carbs_g, fat_g: t.fat_g + s.fat_g };
  }, { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
}

// Portions for one candidate day: each meal starts at its slot's target,
// then lunch and dinner absorb what's left so the day total hits the plan.
function evaluateDay(recipes: Recipe[], slots: MealSlot[], split: MealSplit, dailyCalories: number): PlannedMeal[] {
  const meals: PlannedMeal[] = recipes.map((recipe, i) => ({
    slot: slots[i],
    recipe,
    portion: recommendPortion(recipe, dailyCalories * ((split[slots[i]] || 0) / 100)),
  }));
  for (let pass = 0; pass < 3; pass++) {
    const total = sumMacros(meals).calories;
    const gap = dailyCalories - total;
    if (Math.abs(gap) < dailyCalories * 0.03) break;
    const flexible = meals.filter(m => m.slot === 'dejeuner' || m.slot === 'diner');
    const flexKcal = flexible.reduce((sum, m) => sum + m.recipe.perServing.calories * m.portion, 0);
    if (flexKcal <= 0) break;
    const ratio = (flexKcal + gap) / flexKcal;
    for (const m of flexible) m.portion = roundPortion(m.portion * ratio);
  }
  return meals;
}

// ─────────────────────────────────────────────────────────────────────────────
// SHOPPING LIST
// ─────────────────────────────────────────────────────────────────────────────

export type Aisle =
  | 'Fruits et légumes' | 'Viandes et poissons' | 'Crèmerie et œufs' | 'Féculents et céréales'
  | 'Épicerie' | 'Épices, sauces et condiments' | 'Autres';

export const AISLE_ORDER: Aisle[] = [
  'Fruits et légumes', 'Viandes et poissons', 'Crèmerie et œufs', 'Féculents et céréales',
  'Épicerie', 'Épices, sauces et condiments', 'Autres',
];

const AISLE_RULES: [Aisle, RegExp][] = [
  ['Épicerie', /tomates? concassees|coulis|conserve|en boite|lait de coco|pois chiches? cuits|haricots? (?:rouges|blancs|noirs) cuits|mais en boite/],
  ['Viandes et poissons', /poulet|dinde|boeuf|porc|agneau|veau|canard|jambon|lardon|saucisse|merguez|chorizo|bacon|steak|viande|saumon|thon|cabillaud|poisson|crevette|moule|calamar|sardine|maquereau|truite|dorade|sole|morue|palourde|gambas|lieu|colin|anchois/],
  ['Crèmerie et œufs', /oeuf|lait(?! de coco)|beurre(?! de cacahuete)|creme(?! de coco)|fromage|yaourt|skyr|feta|mozzarella|parmesan|gruyere|emmental|comte|ricotta|mascarpone|cheddar|reblochon|paneer|chevre/],
  ['Féculents et céréales', /riz|pates|spaghetti|penne|tagliatelle|nouilles|vermicelle|semoule|boulgour|quinoa|couscous|pain|tortilla|flocons|avoine|granola|farine|lentille|pois chiche|haricots (?:rouges|blancs|noirs)|pomme de terre|pommes de terre|patate douce|polenta|gnocchi|wrap|pita|bagel|muesli/],
  ['Fruits et légumes', /tomate|oignon|echalote|ail|carotte|courgette|aubergine|poivron|concombre|salade|laitue|epinard|brocoli|chou|champignon|avocat|citron|banane|pomme|poire|mangue|ananas|fraise|framboise|myrtille|fruits|cerise|peche|abricot frais|radis|celeri|poireau|fenouil|haricots verts|petits pois|mais|gingembre|persil|coriandre|menthe|basilic|aneth|ciboulette|roquette|patate|papaye|kale|courge|potiron|betterave|asperge|grenade|raisin(?! sec)|orange|kiwi|datte/],
  ['Épices, sauces et condiments', /sel|poivre|epice|cumin|paprika|curry|curcuma|cannelle|piment|origan|thym|laurier|herbes|muscade|safran|sauce|moutarde|vinaigre|ketchup|mayonnaise|harissa|pate de|miso|bouillon|fond de|cube|tahini|nuoc|wasabi|gingembre moulu|vanille/],
  ['Épicerie', /huile|sucre|miel|chocolat|cacao|amande|noix|noisette|cacahuete|beurre de cacahuete|graines|raisins secs|abricots secs|conserve|tomates concassees|lait de coco|levure|sirop|confiture|cafe|the|biscuit|olive|capres|pignon|dattes/],
];

function aisleFor(name: string): Aisle {
  const n = normalize(name).replace(/['’]/g, ' ');
  for (const [aisle, re] of AISLE_RULES) if (re.test(n)) return aisle;
  return 'Autres';
}

function normalizeUnit(unit: string, quantity: number): { unit: string; quantity: number } {
  const u = normalize(unit).replace(/\(s\)$/, '').replace(/s$/, '');
  if (u === 'kg') return { unit: 'g', quantity: quantity * 1000 };
  if (u === 'g') return { unit: 'g', quantity };
  if (u === 'l') return { unit: 'ml', quantity: quantity * 1000 };
  if (u === 'cl') return { unit: 'ml', quantity: quantity * 10 };
  if (u === 'ml') return { unit: 'ml', quantity };
  if (u === 'piece') return { unit: 'pièce(s)', quantity };
  return { unit, quantity };
}

export function formatQuantity(quantity: number, unit: string): string {
  if (unit === 'g' && quantity >= 1000) return `${(Math.round(quantity / 100) / 10).toString().replace('.', ',')} kg`;
  if (unit === 'ml' && quantity >= 1000) return `${(Math.round(quantity / 100) / 10).toString().replace('.', ',')} l`;
  // Au magasin, un oignon ou un poivron s'achète entier.
  if (unit === 'pièce(s)') { const n = Math.max(1, Math.ceil(quantity - 0.05)); return `${n} ${n > 1 ? 'pièces' : 'pièce'}`; }
  if (unit === 'g' || unit === 'ml') return `${Math.ceil(quantity / 5) * 5} ${unit}`;
  // Countable things (gousses, tranches, bouquets, cuillères...): you buy or
  // measure them by halves at most — never "0,6 gousse".
  const rounded = Math.max(0.5, Math.ceil(quantity * 2) / 2);
  return `${rounded.toString().replace('.', ',')} ${unit}`;
}

export interface ShoppingListItem {
  name: string;
  aisle: Aisle;
  pantry: boolean;
  entries: { quantity: number; unit: string; recipeName: string }[];
}

export interface ShoppingListOptions {
  /** Number of people eating the planned portions (default 1). */
  people?: number;
}

/**
 * Aggregates ingredients from every meal in the plan into a shopping list,
 * scaled to what is actually eaten (planned portions × people) rather than
 * the recipe's base yield — the old list bought for 4 when cooking for 1.
 */
export function buildShoppingList(plan: DayPlan[], options: ShoppingListOptions = {}): ShoppingListItem[] {
  const people = Math.max(1, options.people ?? 1);
  const byName = new Map<string, ShoppingListItem>();

  for (const day of plan) {
    for (const meal of day.meals) {
      const factor = ((meal.portion ?? 1) * people) / (meal.recipe.servings || 1);
      for (const ing of meal.recipe.ingredients as RecipeIngredient[]) {
        const key = normalize(ing.name);
        if (!byName.has(key)) {
          byName.set(key, { name: ing.name, aisle: aisleFor(ing.name), pantry: isPantryItem(ing.name), entries: [] });
        }
        const { unit, quantity } = normalizeUnit(ing.unit, ing.quantity * factor);
        byName.get(key)!.entries.push({ quantity, unit, recipeName: meal.recipe.name });
      }
    }
  }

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
    list.push({ ...item, entries: Array.from(byUnit.values()) });
  }

  return list.sort((a, b) => AISLE_ORDER.indexOf(a.aisle) - AISLE_ORDER.indexOf(b.aisle) || a.name.localeCompare(b.name, 'fr'));
}
