import { useEffect, useState, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import {
  ChefHat, ChevronDown, ChevronUp, Clock, Flame, Settings2,
  Search, Sparkles, X, Plus, Minus, CircleAlert as AlertCircle, CircleCheck as Check,
  Heart, CalendarDays, ShoppingCart, Share2, BookmarkCheck, ThumbsUp, ThumbsDown, Compass,
  Download, Copy,
} from 'lucide-react';
import type { Recipe } from '../lib/recipeDatabase';
import {
  suggestPersonalizedRecipes, suggestFromInventory, generateMealPlan, buildShoppingList,
  normalizeMealSplit, browseRecipes, scaleQuantity, ALL_CUISINES, isRecognizedFoodTerm,
  scaleMacros, formatQuantity, AISLE_ORDER,
  DIET_OPTIONS, ALLERGEN_OPTIONS, MEAL_SLOT_OPTIONS,
  DEFAULT_FOOD_PREFERENCES, DEFAULT_MEAL_SPLIT_3, DEFAULT_MEAL_SPLIT_4,
  type FoodPreferences, type InventoryMatch, type MealSlot, type DayPlan, type ShoppingListItem,
  type DietTag, type BrowseFilters, type RecipeWithSubstitutions,
} from '../lib/recipeEngine';
import { RECIPES } from '../lib/recipeDatabase';
import {
  fetchSavedRecipeIds, saveRecipe, unsaveRecipe, addMealLogEntry,
  fetchRecentRecipeIds, recordSuggestedRecipes, todayISO,
  fetchRecipeRatings, rateRecipe, unrateRecipe,
} from '../lib/mealLog';
import { checkNutritionAchievements, formatBadgeUnlockedMessage } from '../lib/achievements';
import NutrientInfoBadge from './NutrientInfoBadge';
import { getRecipePhoto } from '../lib/recipePhotos';

interface RecipeGeneratorProps {
  dailyCalories: number;
  dailyProteinG: number;
  goal: string | null;
  onMealLogged?: () => void;
}

type SubTab = 'personnalisees' | 'frigo' | 'planning' | 'favoris' | 'parcourir';

const COUNT_OPTIONS = [1, 3, 5, 7, 10];
const PLAN_DAY_OPTIONS = [1, 3, 5, 7];
const MEAL_SLOT_ANY_OPTIONS: { value: MealSlot | 'peu_importe'; label: string }[] = [
  { value: 'peu_importe', label: 'Peu importe' },
  ...MEAL_SLOT_OPTIONS,
];

function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function TagInput({ values, onChange, placeholder }: { values: string[]; onChange: (v: string[]) => void; placeholder: string }) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');

  const addTag = () => {
    const v = draft.trim();
    if (!v) return;
    if (!isRecognizedFoodTerm(v)) {
      setError(`"${v}" ne correspond à aucun aliment, plat ou cuisine reconnu.`);
      return;
    }
    setError('');
    if (!values.some(x => x.toLowerCase() === v.toLowerCase())) {
      onChange([...values, v]);
    }
    setDraft('');
  };

  return (
    <div>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          onChange={e => { setDraft(e.target.value); if (error) setError(''); }}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addTag(); } }}
          placeholder={placeholder}
          className="input flex-1"
        />
        <button type="button" onClick={addTag} className="icon-btn" aria-label="Ajouter">
          <Plus className="w-4 h-4" />
        </button>
      </div>
      {error && (
        <p role="alert" className="text-xs mt-1.5" style={{ color: '#e0a060' }}>{error}</p>
      )}
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-2">
          {values.map(v => (
            <span key={v} className="px-2.5 py-1 rounded-lg text-xs font-medium flex items-center gap-1.5"
              style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)', color: '#c0c2d8' }}>
              {v}
              <button type="button" onClick={() => onChange(values.filter(x => x !== v))} aria-label={`Retirer ${v}`}>
                <X className="w-3 h-3" style={{ color: '#8083a9' }} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function MacroPill({ label, value, unit, color, nutrientKey }: { label: string; value: number; unit: string; color: string; nutrientKey: string }) {
  return (
    <div className="text-center">
      <p className="text-xs inline-flex items-center gap-1 justify-center" style={{ color: '#8083a9' }}>
        {label}
        <NutrientInfoBadge nutrientKey={nutrientKey} />
      </p>
      <p className="text-sm font-bold" style={{ color }}>{value}{unit}</p>
    </div>
  );
}

function DifficultyBadge({ difficulty }: { difficulty: Recipe['difficulty'] }) {
  const map = {
    facile: { label: 'Facile', color: '#4de8ff' },
    moyen: { label: 'Moyen', color: '#c8a060' },
    difficile: { label: 'Difficile', color: '#e0a060' },
  } as const;
  const d = map[difficulty];
  return <span className="text-xs font-medium" style={{ color: d.color }}>{d.label}</span>;
}

function CostBadge({ costTier }: { costTier: Recipe['costTier'] }) {
  const map = { faible: '€', moyen: '€€', eleve: '€€€' } as const;
  return <span className="text-xs font-medium" style={{ color: '#8083a9' }}>{map[costTier]}</span>;
}

const ALLERGEN_LABEL: Record<string, string> = Object.fromEntries(ALLERGEN_OPTIONS.map(o => [o.value, o.label]));
const DIET_LABEL: Record<string, string> = Object.fromEntries(DIET_OPTIONS.map(o => [o.value, o.label]));

function fmtPortion(p: number): string {
  return p.toString().replace('.', ',');
}

interface RecipeCardProps {
  recipe: RecipeWithSubstitutions;
  /** Recommended portions to eat for this meal (from the generator). */
  portion?: number;
  inventoryInfo?: InventoryMatch;
  isSaved: boolean;
  onToggleSave: (recipe: Recipe) => void;
  onLog: (recipe: Recipe, slot: MealSlot, portionsEaten: number) => void;
  defaultSlot?: MealSlot;
  rating?: 1 | -1;
  onRate?: (recipe: Recipe, rating: 1 | -1) => void;
}

// Photo of the dish (free licence, Wikimedia Commons) with its credit, as the
// licences require. Hidden if the image can't load (offline, removed file).
function RecipePhotoBanner({ recipeId, name }: { recipeId: string; name: string }) {
  const photo = getRecipePhoto(recipeId);
  const [failed, setFailed] = useState(false);
  if (!photo || failed) return null;
  return (
    <figure className="relative -mx-6 -mt-6 mb-4 overflow-hidden" style={{ height: 150, borderRadius: '13px 13px 0 0', background: '#0c0e15' }}>
      <img
        src={photo.src}
        alt={`Photo d'illustration : ${name}`}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
      />
      <figcaption className="absolute right-0 bottom-0 px-2 py-0.5 text-xs" style={{ background: 'rgba(8,9,14,0.72)', color: '#a4a7c2', borderTopLeftRadius: 4 }}>
        <a href={photo.source} target="_blank" rel="noopener noreferrer" style={{ color: '#a4a7c2' }}>
          Photo : {photo.author}, licence {photo.license}
        </a>
      </figcaption>
    </figure>
  );
}

function RecipeCard({ recipe, portion, inventoryInfo, isSaved, onToggleSave, onLog, defaultSlot, rating, onRate }: RecipeCardProps) {
  const recommended = portion ?? recipe.portion;
  const [open, setOpen] = useState(false);
  const [logging, setLogging] = useState(false);
  const [logged, setLogged] = useState(false);
  // "portions" scales the ingredient list for batch cooking (e.g. doubling a
  // recipe to have leftovers). "portionsEaten" is independent: it's how many
  // serving-sized portions you're actually logging to the journal right now.
  // Keeping these separate avoids over-logging calories when someone cooks a
  // bigger batch than they eat in one sitting.
  const [portions, setPortions] = useState(recipe.servings);
  const [portionsEaten, setPortionsEaten] = useState(recommended ?? 1);
  const [shared, setShared] = useState(false);

  const factor = portions / recipe.servings;

  const handleLog = (slot: MealSlot) => {
    onLog(recipe, slot, portionsEaten);
    setLogging(false);
    setLogged(true);
    setTimeout(() => setLogged(false), 2000);
  };

  const handleShare = async () => {
    const lines = [
      recipe.name,
      `${recipe.cuisine} - ${recipe.prepTimeMinutes} min - ${portions} portion${portions > 1 ? 's' : ''}`,
      '',
      `Calories : ${recipe.perServing.calories} kcal/portion, Protéines : ${recipe.perServing.protein_g}g, Glucides: ${recipe.perServing.carbs_g}g, Lipides: ${recipe.perServing.fat_g}g`,
      '',
      'Ingrédients :',
      ...recipe.ingredients.map(ing => `- ${scaleQuantity(ing.quantity, recipe.servings, portions)} ${ing.unit} ${ing.name}`),
      '',
      'Préparation :',
      ...recipe.steps.map((s, i) => `${i + 1}. ${s}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setShared(true);
      setTimeout(() => setShared(false), 2000);
    } catch {
      // clipboard unavailable -- non-critical
    }
  };

  return (
    <div className="card">
      <RecipePhotoBanner recipeId={recipe.id} name={recipe.name} />
      <div className="w-full flex items-start justify-between gap-3">
        <button onClick={() => setOpen(o => !o)} className="flex-1 min-w-0 text-left">
          <p className="font-bold text-sm" style={{ color: '#d8daf0' }}>{recipe.name}</p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
            <span className="text-xs" style={{ color: '#8083a9' }}>{recipe.cuisine}</span>
            <span className="text-xs flex items-center gap-1" style={{ color: '#8083a9' }}>
              <Clock className="w-3 h-3" />{recipe.prepTimeMinutes} min
            </span>
            <DifficultyBadge difficulty={recipe.difficulty} />
            <CostBadge costTier={recipe.costTier} />
            {inventoryInfo && (
              <span className="text-xs font-semibold" style={{ color: '#4de8ff' }}>
                {inventoryInfo.matchedIngredients.length}/{recipe.ingredients.length} ingredients dispo
              </span>
            )}
          </div>
        </button>
        <div className="flex items-center gap-1 flex-shrink-0">
          {onRate && (
            <>
              <button onClick={() => onRate(recipe, 1)} aria-label="J'aime cette recette">
                <ThumbsUp className="w-4 h-4" style={{ color: rating === 1 ? '#4de8ff' : '#8083a9', fill: rating === 1 ? '#4de8ff' : 'none' }} />
              </button>
              <button onClick={() => onRate(recipe, -1)} aria-label="Je n'aime pas cette recette">
                <ThumbsDown className="w-4 h-4" style={{ color: rating === -1 ? '#e0a060' : '#8083a9', fill: rating === -1 ? '#e0a060' : 'none' }} />
              </button>
            </>
          )}
          <button onClick={() => onToggleSave(recipe)} aria-label={isSaved ? 'Retirer des favoris' : 'Ajouter aux favoris'}>
            <Heart className="w-4 h-4" style={{ color: isSaved ? '#ff6090' : '#8083a9', fill: isSaved ? '#ff6090' : 'none' }} />
          </button>
          <button onClick={() => setOpen(o => !o)} aria-label="Afficher les détails">
            {open ? <ChevronUp className="w-4 h-4" style={{ color: '#8083a9' }} /> : <ChevronDown className="w-4 h-4" style={{ color: '#8083a9' }} />}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2 mt-3 pt-3" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <MacroPill label="Calories" value={recipe.perServing.calories} unit=" kcal" color="#4de8ff" nutrientKey="calories" />
        <MacroPill label="Protéines" value={recipe.perServing.protein_g} unit=" g" color="#00c8ff" nutrientKey="proteines" />
        <MacroPill label="Glucides" value={recipe.perServing.carbs_g} unit=" g" color="#c8a060" nutrientKey="glucides" />
        <MacroPill label="Lipides" value={recipe.perServing.fat_g} unit=" g" color="#e0a060" nutrientKey="lipides" />
      </div>
      <p className="text-xs text-center mt-1.5" style={{ color: '#8d90ad' }}>Valeurs par portion (recette de base : {recipe.servings} portion{recipe.servings > 1 ? 's' : ''})</p>

      {recommended !== undefined && recommended !== 1 && (() => {
        const m = scaleMacros(recipe, recommended);
        return (
          <p className="text-xs text-center mt-1.5 font-semibold" style={{ color: '#4de8ff' }}>
            Pour ton objectif : {fmtPortion(recommended)} portion{recommended > 1 ? 's' : ''} = {m.calories} kcal et {m.protein_g} g de protéines
          </p>
        );
      })()}

      {(recipe.allergens.length > 0 || recipe.dietTags.length > 0) && (
        <div className="flex flex-wrap gap-1 mt-2 justify-center">
          {recipe.dietTags.map(d => (
            <span key={d} className="px-1.5 py-0.5 rounded text-xs font-medium" style={{ background: 'rgba(0,200,255,0.08)', color: '#4de8ff' }}>{DIET_LABEL[d] ?? d}</span>
          ))}
          {recipe.allergens.map(a => (
            <span key={a} className="px-1.5 py-0.5 rounded text-xs font-medium" style={{ background: 'rgba(200,100,0,0.10)', color: '#e0a060' }} title="Allergène présent">⚠ {ALLERGEN_LABEL[a] ?? a}</span>
          ))}
        </div>
      )}

      {open && (
        <div className="mt-4 space-y-4 animate-fade-in">
          {inventoryInfo && inventoryInfo.missingIngredients.length > 0 && (
            <div className="p-2.5 rounded-lg text-xs" style={{ background: 'rgba(200,100,0,0.08)', border: '1px solid rgba(200,100,0,0.20)', color: '#e0a060' }}>
              A acheter ou remplacer : {inventoryInfo.missingIngredients.join(', ')}
            </div>
          )}

          {recipe.substitutions && recipe.substitutions.length > 0 && (
            <div className="p-2.5 rounded-lg text-xs space-y-1" style={{ background: 'rgba(0,200,255,0.06)', border: '1px solid rgba(0,200,255,0.18)', color: '#4de8ff' }}>
              <p className="font-semibold">Remplacements possibles selon tes goûts :</p>
              {recipe.substitutions.map(s => (
                <p key={s.original} style={{ color: '#a0c8d8' }}>{s.original} : remplace par {s.suggestion}</p>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
            <span className="text-xs font-semibold" style={{ color: '#a0a2b8' }}>Nombre de portions à préparer</span>
            <div className="flex items-center gap-2">
              <button onClick={() => setPortions(p => Math.max(1, p - 1))} className="icon-btn" aria-label="Moins de portions">
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="text-sm font-bold w-6 text-center" style={{ color: '#4de8ff' }}>{portions}</span>
              <button onClick={() => setPortions(p => p + 1)} className="icon-btn" aria-label="Plus de portions">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div>
            <p className="stat-label mb-2">
              Ingrédients {factor !== 1 ? `(ajusté pour ${portions} portion${portions > 1 ? 's' : ''})` : `(pour ${recipe.servings} portion${recipe.servings > 1 ? 's' : ''})`}
            </p>
            <ul className="space-y-1">
              {recipe.ingredients.map((ing, idx) => {
                const isMissing = inventoryInfo?.missingIngredients.includes(ing.name);
                const scaledQty = scaleQuantity(ing.quantity, recipe.servings, portions);
                return (
                  <li key={`${ing.name}-${idx}`} className="flex items-center justify-between text-xs">
                    <span style={{ color: isMissing ? '#e0a060' : '#a0a2b8' }}>{ing.name}</span>
                    <span style={{ color: '#8083a9' }}>{scaledQty} {ing.unit}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div>
            <p className="stat-label mb-2">Préparation</p>
            <ol className="space-y-2">
              {recipe.steps.map((s, i) => (
                <li key={i} className="flex gap-2 text-xs" style={{ color: '#a0a2b8' }}>
                  <span className="flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-xs font-bold"
                    style={{ background: 'rgba(0,200,255,0.12)', color: '#4de8ff' }}>{i + 1}</span>
                  {s}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}

      <div className="mt-3 pt-3 flex flex-col gap-2" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="flex items-center justify-between gap-3">
          {logged ? (
            <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: '#4de8ff' }}>
              <Check className="w-3.5 h-3.5" />Ajouté au journal du jour
            </div>
          ) : logging ? (
            <div className="flex flex-wrap gap-1.5">
              {MEAL_SLOT_OPTIONS.map(opt => (
                <button key={opt.value} onClick={() => handleLog(opt.value)}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium"
                  style={{ background: 'rgba(0,200,255,0.10)', border: '1px solid rgba(0,200,255,0.25)', color: '#4de8ff' }}>
                  {opt.label}
                </button>
              ))}
              <button onClick={() => setLogging(false)} className="px-2.5 py-1 rounded-lg text-xs" style={{ color: '#8083a9' }}>Annuler</button>
            </div>
          ) : (
            <button onClick={() => (defaultSlot ? handleLog(defaultSlot) : setLogging(true))}
              className="text-xs font-semibold flex items-center gap-1.5" style={{ color: '#8083a9' }}>
              <Plus className="w-3.5 h-3.5" />Ajouter au journal
            </button>
          )}
          <button onClick={handleShare} className="text-xs font-semibold flex items-center gap-1.5 flex-shrink-0" style={{ color: shared ? '#4de8ff' : '#8083a9' }}>
            <Copy className="w-3.5 h-3.5" />{shared ? 'Copié' : 'Partager'}
          </button>
        </div>
        {!logged && (
          <div className="flex items-center gap-2">
            <span className="text-xs" style={{ color: '#8083a9' }}>Portions mangées, pour le journal</span>
            <button onClick={() => setPortionsEaten(p => Math.max(0.25, p - 0.25))} className="icon-btn" aria-label="Moins de portions mangées">
              <Minus className="w-3 h-3" />
            </button>
            <span className="text-xs font-bold w-10 text-center" style={{ color: '#4de8ff' }}>{fmtPortion(portionsEaten)}</span>
            <button onClick={() => setPortionsEaten(p => Math.min(4, p + 0.25))} className="icon-btn" aria-label="Plus de portions mangées">
              <Plus className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function RecipeGenerator({ dailyCalories, dailyProteinG, goal, onMealLogged }: RecipeGeneratorProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [expanded, setExpanded] = useState(false);
  // Planning et liste de courses gardés sur l'appareil : la liste sert au
  // magasin, elle ne doit pas disparaître si la page se recharge.
  const cleCourses = user ? `spartan_courses_v1_${user.id}` : null;
  const sauvegarde = useMemo(() => {
    if (!cleCourses) return null;
    try { return JSON.parse(localStorage.getItem(cleCourses) ?? 'null') as { plan: DayPlan[]; liste: ShoppingListItem[] | null; coches: string[]; people: number } | null; }
    catch { return null; }
  }, [cleCourses]);
  const [subTab, setSubTab] = useState<SubTab>(() => (sauvegarde?.liste?.length ? 'planning' : 'personnalisees'));

  const [prefs, setPrefs] = useState<FoodPreferences>(DEFAULT_FOOD_PREFERENCES);
  const [loadingPrefs, setLoadingPrefs] = useState(true);
  const [editingPrefs, setEditingPrefs] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsError, setPrefsError] = useState('');
  const [prefsSaved, setPrefsSaved] = useState(false);

  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [ratings, setRatings] = useState<Record<string, 1 | -1>>({});

  const [count, setCount] = useState(5);
  const [mealSlot, setMealSlot] = useState<MealSlot | 'peu_importe'>('peu_importe');
  const [inventoryInput, setInventoryInput] = useState<string[]>([]);
  const [personalized, setPersonalized] = useState<Recipe[]>([]);
  const [inventoryResults, setInventoryResults] = useState<InventoryMatch[]>([]);
  const [searched, setSearched] = useState(false);

  const [planDays, setPlanDays] = useState(3);
  const [people, setPeople] = useState(() => sauvegarde?.people ?? 1);
  const [hidePantry, setHidePantry] = useState(true);
  const [mealPlan, setMealPlan] = useState<DayPlan[]>(() => sauvegarde?.plan ?? []);
  const [shoppingList, setShoppingList] = useState<ShoppingListItem[] | null>(() => sauvegarde?.liste ?? null);
  const [checkedItems, setCheckedItems] = useState<Set<string>>(() => new Set(sauvegarde?.coches ?? []));
  useEffect(() => {
    if (!cleCourses) return;
    try {
      if (mealPlan.length === 0 && !shoppingList) localStorage.removeItem(cleCourses);
      else localStorage.setItem(cleCourses, JSON.stringify({ plan: mealPlan, liste: shoppingList, coches: [...checkedItems], people }));
    } catch { /* stockage plein ou navigation privée : la liste reste en mémoire */ }
  }, [cleCourses, mealPlan, shoppingList, checkedItems, people]);
  const [copiedList, setCopiedList] = useState(false);
  const [copiedPlan, setCopiedPlan] = useState(false);

  const [browseSearch, setBrowseSearch] = useState('');
  const [browseCuisine, setBrowseCuisine] = useState<string>('toutes');
  const [browseDiets, setBrowseDiets] = useState<DietTag[]>([]);
  const [browseMaxTime, setBrowseMaxTime] = useState<number | null>(null);
  const [browseRespectAllergies, setBrowseRespectAllergies] = useState(true);
  const [browseDifficulty, setBrowseDifficulty] = useState<'facile' | 'moyen' | 'difficile' | 'toutes'>('toutes');
  const [browseCostTier, setBrowseCostTier] = useState<'faible' | 'moyen' | 'eleve' | 'tous'>('tous');

  const chargerDonnees = useCallback(async () => {
    if (!user) return;
    setLoadingPrefs(true);
    try {
      const [{ data }, saved, recent, ratingsMap] = await Promise.all([
        supabase.from('food_preferences').select('*').eq('user_id', user.id).maybeSingle(),
        fetchSavedRecipeIds(user.id).catch(() => []),
        fetchRecentRecipeIds(user.id).catch(() => []),
        fetchRecipeRatings(user.id).catch(() => ({})),
      ]);
      if (data) {
        const mealsPerDay = (data.meals_per_day === 3 ? 3 : 4) as 3 | 4;
        setPrefs({
          likes: data.likes || [],
          dislikes: data.dislikes || [],
          allergies: data.allergies || [],
          diets: data.diets || [],
          cooking_time_minutes: data.cooking_time_minutes ?? 60,
          meals_per_day: mealsPerDay,
          meal_split: data.meal_split || (mealsPerDay === 3 ? DEFAULT_MEAL_SPLIT_3 : DEFAULT_MEAL_SPLIT_4),
        });
      } else {
        setEditingPrefs(true);
      }
      setSavedIds(saved);
      setRecentIds(recent);
      setRatings(ratingsMap);
    } catch {
      setPrefsError('Impossible de charger tes préférences alimentaires.');
    } finally {
      setLoadingPrefs(false);
    }
  }, [user]);

  useEffect(() => {
    if (expanded && user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-expand
      chargerDonnees();
    }
  }, [expanded, user, chargerDonnees]);

  const savePrefs = async () => {
    if (!user) return;
    setSavingPrefs(true);
    setPrefsError('');
    try {
      const normalizedSplit = normalizeMealSplit(prefs.meal_split, prefs.meals_per_day);
      const { error } = await supabase.from('food_preferences').upsert({
        user_id: user.id,
        likes: prefs.likes,
        dislikes: prefs.dislikes,
        allergies: prefs.allergies,
        diets: prefs.diets,
        cooking_time_minutes: prefs.cooking_time_minutes,
        meals_per_day: prefs.meals_per_day,
        meal_split: normalizedSplit,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });
      if (error) throw new Error(error.message);
      setPrefs(p => ({ ...p, meal_split: normalizedSplit }));
      setEditingPrefs(false);
      setPrefsSaved(true);
      setTimeout(() => setPrefsSaved(false), 2500);
    } catch (err) {
      setPrefsError(err instanceof Error ? err.message : "Erreur lors de l'enregistrement.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const toggleListValue = <T,>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter(v => v !== value) : [...list, value];

  const handleToggleSave = async (recipe: Recipe) => {
    if (!user) return;
    const isSaved = savedIds.includes(recipe.id);
    setSavedIds(prev => (isSaved ? prev.filter(id => id !== recipe.id) : [...prev, recipe.id]));
    try {
      if (isSaved) await unsaveRecipe(user.id, recipe.id);
      else await saveRecipe(user.id, recipe.id);
      checkNutritionAchievements(user.id).then(unlocked => {
        unlocked.forEach(badge => showToast(formatBadgeUnlockedMessage(badge), 'success'));
      }).catch(() => {});
    } catch {
      setSavedIds(prev => (isSaved ? [...prev, recipe.id] : prev.filter(id => id !== recipe.id)));
      showToast("Impossible d'enregistrer ce favori pour le moment. Réessaie dans un instant.", 'error');
    }
  };

  const handleRate = async (recipe: Recipe, r: 1 | -1) => {
    if (!user) return;
    const previous = ratings[recipe.id];
    const next = previous === r ? undefined : r;
    setRatings(prev => {
      const copy = { ...prev };
      if (next) copy[recipe.id] = next; else delete copy[recipe.id];
      return copy;
    });
    try {
      if (next) await rateRecipe(user.id, recipe.id, next);
      else await unrateRecipe(user.id, recipe.id);
    } catch {
      // Revert the optimistic update so what's shown matches what's saved.
      setRatings(prev => {
        const copy = { ...prev };
        if (previous) copy[recipe.id] = previous; else delete copy[recipe.id];
        return copy;
      });
    }
  };

  const handleLog = async (recipe: Recipe, slot: MealSlot, portionsEaten: number) => {
    if (!user) return;
    try {
      await addMealLogEntry({
        user_id: user.id,
        log_date: todayISO(),
        meal_slot: slot,
        recipe_id: recipe.id,
        recipe_name: portionsEaten !== 1 ? `${recipe.name} (${String(portionsEaten).replace('.', ',')} portion${portionsEaten > 1 ? 's' : ''})` : recipe.name,
        calories: Math.round(recipe.perServing.calories * portionsEaten),
        protein_g: Math.round(recipe.perServing.protein_g * portionsEaten),
        carbs_g: Math.round(recipe.perServing.carbs_g * portionsEaten),
        fat_g: Math.round(recipe.perServing.fat_g * portionsEaten),
      });
      onMealLogged?.();
      checkNutritionAchievements(user.id).then(unlocked => {
        unlocked.forEach(badge => showToast(formatBadgeUnlockedMessage(badge), 'success'));
      }).catch(() => {});
      showToast(`${recipe.name} ajouté à ton journal.`, 'success');
    } catch {
      showToast("Le repas n'a pas pu être enregistré dans ton journal. Vérifie ta connexion et réessaie.", 'error');
    }
  };

  const generatePersonalized = async () => {
    const slot = mealSlot === 'peu_importe' ? null : mealSlot;
    const results = suggestPersonalizedRecipes(prefs, {
      dailyCalories, dailyProteinG, goal, count, mealSlot: slot, recentRecipeIds: recentIds, ratings,
    });
    setPersonalized(results);
    setSearched(true);
    if (user) {
      const ids = results.map(r => r.id);
      setRecentIds(prev => Array.from(new Set([...prev, ...ids])));
      recordSuggestedRecipes(user.id, ids).catch(() => {});
    }
  };

  const generateFromInventory = () => {
    const results = suggestFromInventory(prefs, inventoryInput, count);
    setInventoryResults(results);
    setSearched(true);
  };

  const generatePlan = async () => {
    const plan = generateMealPlan(prefs, dailyCalories, dailyProteinG, planDays, recentIds, ratings, goal);
    setMealPlan(plan);
    setShoppingList(null);
    setCheckedItems(new Set());
    if (user) {
      const ids = Array.from(new Set(plan.flatMap(d => d.meals.map(m => m.recipe.id))));
      setRecentIds(prev => Array.from(new Set([...prev, ...ids])));
      recordSuggestedRecipes(user.id, ids).catch(() => {});
    }
  };

  const generateShoppingList = () => {
    setShoppingList(buildShoppingList(mealPlan, { people }));
  };

  const toggleChecked = (name: string) => {
    setCheckedItems(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      return next;
    });
  };

  const planAsText = useMemo(() => {
    if (mealPlan.length === 0) return '';
    const lines: string[] = [`Planning de repas généré le ${new Date().toLocaleDateString('fr-FR')}`, ''];
    for (const day of mealPlan) {
      lines.push(`Jour ${day.day}`, '-'.repeat(20));
      for (const m of day.meals) {
        const slotLabel = MEAL_SLOT_OPTIONS.find(o => o.value === m.slot)?.label || m.slot;
        const sm = scaleMacros(m.recipe, m.portion);
        lines.push(`${slotLabel} : ${m.recipe.name}, ${fmtPortion(m.portion)} portion${m.portion > 1 ? 's' : ''} (${sm.calories} kcal, P:${sm.protein_g}g G:${sm.carbs_g}g L:${sm.fat_g}g)`);
      }
      lines.push(`Total : ${day.totals.calories} / ${day.targets.calories} kcal, protéines ${day.totals.protein_g} / ${day.targets.protein_g} g`);
      lines.push('');
    }
    return lines.join('\n');
  }, [mealPlan]);

  const visibleShoppingList = useMemo(
    () => (shoppingList ?? []).filter(item => !(hidePantry && item.pantry)),
    [shoppingList, hidePantry],
  );

  const shoppingListAsText = useMemo(() => {
    if (!shoppingList) return '';
    const lines: string[] = [`Liste de courses pour ${people} personne${people > 1 ? 's' : ''}, générée le ${new Date().toLocaleDateString('fr-FR')}`, ''];
    for (const aisle of AISLE_ORDER) {
      const items = visibleShoppingList.filter(i => i.aisle === aisle);
      if (items.length === 0) continue;
      lines.push(aisle.toUpperCase());
      for (const item of items) {
        lines.push(`[ ] ${item.name} - ${item.entries.map(e => formatQuantity(e.quantity, e.unit)).join(' + ')}`);
      }
      lines.push('');
    }
    return lines.join('\n');
  }, [shoppingList, visibleShoppingList, people]);

  const copyToClipboard = async (text: string, setCopied: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard API unavailable — user can still download the file
    }
  };

  const favoriteRecipes = useMemo(
    () => RECIPES.filter(r => savedIds.includes(r.id)),
    [savedIds],
  );

  const browsedRecipes = useMemo(() => {
    const filters: BrowseFilters = {
      search: browseSearch,
      cuisine: browseCuisine as string | 'toutes',
      diets: browseDiets,
      maxTime: browseMaxTime,
      respectAllergies: browseRespectAllergies,
      difficulty: browseDifficulty,
      costTier: browseCostTier,
    };
    return browseRecipes(filters, prefs.allergies);
  }, [browseSearch, browseCuisine, browseDiets, browseMaxTime, browseRespectAllergies, browseDifficulty, browseCostTier, prefs.allergies]);

  const activeMealSlots: MealSlot[] = prefs.meals_per_day === 3
    ? ['petit_dejeuner', 'dejeuner', 'diner']
    : ['petit_dejeuner', 'dejeuner', 'diner', 'collation'];

  const prefsSummary = useMemo(() => {
    const parts: string[] = [];
    if (prefs.diets.length) parts.push(prefs.diets.map(d => DIET_OPTIONS.find(o => o.value === d)?.label).join(', '));
    if (prefs.allergies.length) parts.push(`Allergies : ${prefs.allergies.map(a => ALLERGEN_OPTIONS.find(o => o.value === a)?.label).join(', ')}`);
    parts.push(`<= ${prefs.cooking_time_minutes} min`);
    parts.push(`${prefs.meals_per_day} repas/jour`);
    return parts.join(' - ');
  }, [prefs]);

  return (
    <div className="card space-y-4">
      <button onClick={() => setExpanded(e => !e)} className="w-full flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <ChefHat className="w-5 h-5" style={{ color: '#4de8ff' }} />
          <div className="text-left">
            <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Générateur de recettes</h2>
            <p className="text-xs" style={{ color: '#8083a9' }}>Recettes adaptées à ton régime et à tes goûts, si tu veux t'en servir.</p>
          </div>
        </div>
        {expanded ? <ChevronUp className="w-5 h-5" style={{ color: '#8083a9' }} /> : <ChevronDown className="w-5 h-5" style={{ color: '#8083a9' }} />}
      </button>

      {expanded && (
        <div className="space-y-5 animate-fade-in">
          {loadingPrefs ? (
            <div className="h-24 rounded-xl animate-pulse" style={{ background: 'rgba(255,255,255,0.03)' }} />
          ) : editingPrefs ? (
            <div className="space-y-4 p-4 rounded-xl" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold" style={{ color: '#d8daf0' }}>Tes préférences alimentaires</h3>
                {prefs.likes.length + prefs.dislikes.length + prefs.allergies.length + prefs.diets.length > 0 && (
                  <button onClick={() => setEditingPrefs(false)} className="text-xs" style={{ color: '#8083a9' }}>Annuler</button>
                )}
              </div>

              {prefsError && (
                <div role="alert" className="flex items-center gap-2 p-2.5 rounded-lg text-xs" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{prefsError}
                </div>
              )}

              <div>
                <label className="stat-label mb-1.5 block">Régimes alimentaires</label>
                <div className="flex flex-wrap gap-1.5">
                  {DIET_OPTIONS.map(opt => {
                    const sel = prefs.diets.includes(opt.value);
                    return (
                      <button key={opt.value} type="button"
                        onClick={() => setPrefs(p => ({ ...p, diets: toggleListValue(p.diets, opt.value) }))}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium transition-all"
                        style={sel
                          ? { background: 'rgba(0,200,255,0.12)', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
                          : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
                        {sel ? '\u2713 ' : ''}{opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="stat-label mb-1.5 block">Allergies</label>
                <div className="flex flex-wrap gap-1.5">
                  {ALLERGEN_OPTIONS.map(opt => {
                    const sel = prefs.allergies.includes(opt.value);
                    return (
                      <button key={opt.value} type="button"
                        onClick={() => setPrefs(p => ({ ...p, allergies: toggleListValue(p.allergies, opt.value) }))}
                        className="px-2.5 py-1 rounded-lg text-xs font-medium transition-all"
                        style={sel
                          ? { background: 'rgba(200,100,0,0.14)', border: '1px solid rgba(200,100,0,0.35)', color: '#e0a060' }
                          : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
                        {sel ? '\u2713 ' : ''}{opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="stat-label mb-1.5 block">Aliments que tu aimes</label>
                <TagInput values={prefs.likes} onChange={v => setPrefs(p => ({ ...p, likes: v }))} placeholder="poulet, saumon, avocat" />
              </div>

              <div>
                <label className="stat-label mb-1.5 block">Aliments que tu n'aimes pas</label>
                <TagInput values={prefs.dislikes} onChange={v => setPrefs(p => ({ ...p, dislikes: v }))} placeholder="champignons, olives" />
              </div>

              <div>
                <label className="stat-label mb-1.5 block">Temps disponible pour cuisiner</label>
                <select
                  value={prefs.cooking_time_minutes}
                  onChange={e => setPrefs(p => ({ ...p, cooking_time_minutes: parseInt(e.target.value) }))}
                  className="select"
                >
                  {[15, 30, 45, 60, 90, 120].map(m => <option key={m} value={m}>{m} minutes maximum</option>)}
                </select>
              </div>

              <div>
                <label className="stat-label mb-1.5 block">Nombre de repas par jour</label>
                <div className="flex gap-1.5">
                  {[3, 4].map(n => (
                    <button key={n} type="button"
                      onClick={() => setPrefs(p => ({
                        ...p,
                        meals_per_day: n as 3 | 4,
                        meal_split: n === 3 ? DEFAULT_MEAL_SPLIT_3 : DEFAULT_MEAL_SPLIT_4,
                      }))}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                      style={prefs.meals_per_day === n
                        ? { background: 'rgba(0,200,255,0.12)', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
                        : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
                      {n} repas {n === 3 ? '(sans collation)' : '(avec collation)'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="stat-label mb-1.5 block">Répartition des calories par repas, en %</label>
                <div className="space-y-2">
                  {activeMealSlots.map(slot => {
                    const opt = MEAL_SLOT_OPTIONS.find(o => o.value === slot)!;
                    return (
                      <div key={slot} className="flex items-center gap-3">
                        <span className="text-xs w-28 flex-shrink-0" style={{ color: '#a0a2b8' }}>{opt.label}</span>
                        <input
                          type="range" min={5} max={60} step={5}
                          value={prefs.meal_split[slot]}
                          onChange={e => setPrefs(p => ({ ...p, meal_split: { ...p.meal_split, [slot]: parseInt(e.target.value) } }))}
                          className="flex-1"
                        />
                        <span className="text-xs font-bold w-10 text-right" style={{ color: '#4de8ff' }}>{prefs.meal_split[slot]}%</span>
                      </div>
                    );
                  })}
                  <p className="text-xs" style={{ color: '#8083a9' }}>Les pourcentages sont ramenés à 100 % au moment d'enregistrer.</p>
                </div>
              </div>

              <button onClick={savePrefs} disabled={savingPrefs} className="btn-primary w-full justify-center">
                {savingPrefs ? (
                  <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Enregistrement...</>
                ) : (
                  <><Check className="w-4 h-4" />Enregistrer mes préférences</>
                )}
              </button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <p className="text-xs" style={{ color: '#a0a2b8' }}>{prefsSummary}</p>
              <button onClick={() => setEditingPrefs(true)} className="icon-btn flex-shrink-0" aria-label="Modifier mes préférences">
                <Settings2 className="w-4 h-4" />
              </button>
            </div>
          )}

          {prefsSaved && (
            <div role="status" aria-live="polite" className="p-2.5 rounded-lg text-xs font-semibold" style={{ background: 'rgba(0,200,255,0.08)', border: '1px solid rgba(0,200,255,0.25)', color: '#4de8ff' }}>
              Préférences enregistrées.
            </div>
          )}

          {!editingPrefs && !loadingPrefs && (
            <>
              <div className="flex gap-1.5 p-1.5 rounded-xl flex-wrap" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
                {([
                  ['personnalisees', 'Personnalisées', Sparkles],
                  ['frigo', 'Mes ingrédients', Search],
                  ['planning', 'Planning', CalendarDays],
                  ['parcourir', 'Parcourir', Compass],
                  ['favoris', 'Favoris', BookmarkCheck],
                ] as const).map(([val, lbl, Icon]) => (
                  <button key={val} onClick={() => { setSubTab(val); setSearched(false); }}
                    className="flex-1 min-w-[30%] flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold transition-all"
                    style={subTab === val
                      ? { background: 'linear-gradient(135deg, rgba(0,200,255,0.20), rgba(0,144,192,0.12))', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
                      : { background: 'transparent', border: '1px solid transparent', color: '#8083a9' }}>
                    <Icon className="w-3.5 h-3.5" />
                    {lbl}
                  </button>
                ))}
              </div>

              {subTab === 'personnalisees' && (
                <div className="space-y-4">
                  <p className="text-xs" style={{ color: '#8083a9' }}>
                    Les recettes proposées respectent tes préférences et se rapprochent de ton plan calorique et de tes macros. Les pouces haut et bas que tu donnes aux recettes comptent pour les prochaines suggestions.
                  </p>
                  <div>
                    <label className="stat-label mb-1.5 block">Pour quel repas ?</label>
                    <select value={mealSlot} onChange={e => setMealSlot(e.target.value as MealSlot | 'peu_importe')} className="select">
                      {MEAL_SLOT_ANY_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="stat-label mb-1.5 block">Nombre de recettes</label>
                    <div className="flex flex-wrap gap-1.5">
                      {COUNT_OPTIONS.map(c => (
                        <button key={c} type="button" onClick={() => setCount(c)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                          style={count === c
                            ? { background: 'rgba(0,200,255,0.12)', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
                            : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button onClick={generatePersonalized} className="btn-primary w-full justify-center">
                    <Sparkles className="w-4 h-4" />Générer mes recettes
                  </button>
                  {searched && (
                    personalized.length === 0 ? (
                      <p className="text-xs text-center py-4" style={{ color: '#8083a9' }}>
                        Aucune recette ne correspond à ces critères. Retire un régime ou un aliment évité pour élargir le choix.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {personalized.map(r => (
                          <RecipeCard key={r.id} recipe={r} isSaved={savedIds.includes(r.id)} onToggleSave={handleToggleSave} onLog={handleLog}
                            defaultSlot={mealSlot === 'peu_importe' ? undefined : mealSlot}
                            rating={ratings[r.id]} onRate={handleRate} />
                        ))}
                      </div>
                    )
                  )}
                </div>
              )}

              {subTab === 'frigo' && (
                <div className="space-y-4">
                  <div>
                    <label className="stat-label mb-1.5 block">Ingrédients que tu as chez toi</label>
                    <TagInput values={inventoryInput} onChange={setInventoryInput} placeholder="riz, poulet, tomate" />
                  </div>
                  <div>
                    <label className="stat-label mb-1.5 block">Nombre de recettes</label>
                    <div className="flex flex-wrap gap-1.5">
                      {COUNT_OPTIONS.map(c => (
                        <button key={c} type="button" onClick={() => setCount(c)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                          style={count === c
                            ? { background: 'rgba(0,200,255,0.12)', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
                            : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="text-xs" style={{ color: '#8083a9' }}>
                    Tous les ingrédients ne seront pas utilisés : les plats proposés restent cohérents avec ce que tu as.
                  </p>
                  <button onClick={generateFromInventory} disabled={inventoryInput.length === 0} className="btn-primary w-full justify-center" style={{ opacity: inventoryInput.length === 0 ? 0.5 : 1 }}>
                    <Search className="w-4 h-4" />Trouver des recettes possibles
                  </button>
                  {searched && (
                    inventoryResults.length === 0 ? (
                      <p className="text-xs text-center py-4" style={{ color: '#8083a9' }}>
                        Aucun plat cohérent avec ces ingrédients. Ajoutes-en d'autres pour élargir la recherche.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {inventoryResults.map(m => (
                          <RecipeCard key={m.recipe.id} recipe={m.recipe} inventoryInfo={m} isSaved={savedIds.includes(m.recipe.id)}
                            onToggleSave={handleToggleSave} onLog={handleLog} rating={ratings[m.recipe.id]} onRate={handleRate} />
                        ))}
                      </div>
                    )
                  )}
                </div>
              )}

              {subTab === 'planning' && (
                <div className="space-y-4">
                  <p className="text-xs" style={{ color: '#8083a9' }}>
                    Génère un planning de repas sur plusieurs jours, selon tes préférences et ta répartition des calories, avec la liste de courses qui va avec.
                  </p>
                  <div>
                    <label className="stat-label mb-1.5 block">Sur combien de jours ?</label>
                    <div className="flex flex-wrap gap-1.5">
                      {PLAN_DAY_OPTIONS.map(d => (
                        <button key={d} type="button" onClick={() => setPlanDays(d)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold transition-all"
                          style={planDays === d
                            ? { background: 'rgba(0,200,255,0.12)', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
                            : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
                          {d} jour{d > 1 ? 's' : ''}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button onClick={generatePlan} className="btn-primary w-full justify-center">
                    <CalendarDays className="w-4 h-4" />Générer le planning
                  </button>

                  {mealPlan.length > 0 && (
                    <div className="space-y-4">
                      <div className="flex gap-2">
                        <button onClick={() => copyToClipboard(planAsText, setCopiedPlan)} className="btn-primary flex-1 justify-center" style={{ background: 'rgba(255,255,255,0.06)' }}>
                          <Copy className="w-4 h-4" />{copiedPlan ? 'Copié' : 'Copier le planning'}
                        </button>
                        <button onClick={() => downloadText(`planning_repas_${Date.now()}.txt`, planAsText)} className="btn-primary flex-1 justify-center" style={{ background: 'rgba(255,255,255,0.06)' }}>
                          <Download className="w-4 h-4" />Télécharger (.txt)
                        </button>
                      </div>

                      {mealPlan.map(day => (
                        <div key={day.day} className="space-y-2">
                          <div className="flex items-baseline justify-between gap-2">
                            <p className="text-xs font-bold" style={{ color: '#c0c2d8' }}>Jour {day.day}</p>
                            <p className="text-xs" style={{ color: Math.abs(day.totals.calories - day.targets.calories) <= day.targets.calories * 0.05 ? '#4de8ff' : '#e0a060' }}>
                              {day.totals.calories} / {day.targets.calories} kcal, {day.totals.protein_g} / {day.targets.protein_g} g de protéines
                            </p>
                          </div>
                          <div className="h-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.06)' }}>
                            <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.round((day.totals.calories / Math.max(1, day.targets.calories)) * 100))}%`, background: '#4de8ff' }} />
                          </div>
                          {day.meals.map(m => (
                            <RecipeCard key={`${day.day}-${m.slot}`} recipe={m.recipe} portion={m.portion} isSaved={savedIds.includes(m.recipe.id)}
                              onToggleSave={handleToggleSave} onLog={handleLog} defaultSlot={m.slot}
                              rating={ratings[m.recipe.id]} onRate={handleRate} />
                          ))}
                        </div>
                      ))}

                      <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                        <span className="text-xs font-semibold" style={{ color: '#a0a2b8' }}>Nombre de personnes</span>
                        <div className="flex items-center gap-2">
                          <button onClick={() => setPeople(p => Math.max(1, p - 1))} className="icon-btn" aria-label="Moins de personnes"><Minus className="w-3.5 h-3.5" /></button>
                          <span className="text-sm font-bold w-6 text-center" style={{ color: '#4de8ff' }}>{people}</span>
                          <button onClick={() => setPeople(p => Math.min(12, p + 1))} className="icon-btn" aria-label="Plus de personnes"><Plus className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                      <button onClick={generateShoppingList} className="btn-primary w-full justify-center">
                        <ShoppingCart className="w-4 h-4" />{shoppingList ? 'Refaire la liste de courses' : 'Générer la liste de courses'}
                      </button>

                      {shoppingList && (
                        <div className="p-3 rounded-xl space-y-1.5" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                          <div className="flex items-center justify-between mb-1 gap-2">
                            <p className="stat-label">Liste de courses : {visibleShoppingList.filter(i => !checkedItems.has(i.name)).length} à prendre sur {visibleShoppingList.length}, {people} pers.</p>
                            <label className="flex items-center gap-1.5 text-xs cursor-pointer" style={{ color: '#8083a9' }}>
                              <input type="checkbox" checked={hidePantry} onChange={e => setHidePantry(e.target.checked)} />
                              Masquer le placard (sel, huile, épices...)
                            </label>
                          </div>
                          {AISLE_ORDER.map(aisle => {
                            const items = visibleShoppingList.filter(i => i.aisle === aisle);
                            if (items.length === 0) return null;
                            return (
                              <div key={aisle} className="pt-1.5">
                                <p className="text-xs font-bold mb-1" style={{ color: '#8083a9' }}>{aisle}</p>
                                {[...items].sort((a, b) => Number(checkedItems.has(a.name)) - Number(checkedItems.has(b.name))).map(item => (
                                  <label key={item.name} className="flex items-center gap-3 text-sm cursor-pointer" style={{ minHeight: 44 }}>
                                    <input type="checkbox" checked={checkedItems.has(item.name)} onChange={() => toggleChecked(item.name)} className="w-5 h-5 flex-shrink-0" />
                                    <span style={{
                                      color: checkedItems.has(item.name) ? '#6e7196' : '#c0c2d8',
                                      textDecoration: checkedItems.has(item.name) ? 'line-through' : 'none',
                                    }}>
                                      {item.name} - {item.entries.map(e => formatQuantity(e.quantity, e.unit)).join(' + ')}
                                    </span>
                                  </label>
                                ))}
                              </div>
                            );
                          })}
                          <div className="flex gap-2 pt-2 flex-wrap">
                            {typeof navigator !== 'undefined' && 'share' in navigator && (
                              <button onClick={() => { navigator.share({ title: 'Liste de courses', text: shoppingListAsText }).catch(() => {}); }} className="btn-primary flex-1 justify-center text-xs py-2" style={{ background: 'rgba(255,255,255,0.06)' }}>
                                <Share2 className="w-3.5 h-3.5" />Envoyer
                              </button>
                            )}
                            <button onClick={() => copyToClipboard(shoppingListAsText, setCopiedList)} className="btn-primary flex-1 justify-center text-xs py-2" style={{ background: 'rgba(255,255,255,0.06)' }}>
                              <Copy className="w-3.5 h-3.5" />{copiedList ? 'Copié' : 'Copier la liste'}
                            </button>
                            <button onClick={() => downloadText(`liste_courses_${Date.now()}.txt`, shoppingListAsText)} className="btn-primary flex-1 justify-center text-xs py-2" style={{ background: 'rgba(255,255,255,0.06)' }}>
                              <Download className="w-3.5 h-3.5" />Télécharger (.txt)
                            </button>
                          </div>
                          <p className="text-xs pt-1" style={{ color: '#8083a9' }}>
                            Quantités calculées pour les portions du planning et le nombre de personnes choisi, arrondies vers le haut.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {subTab === 'parcourir' && (
                <div className="space-y-4">
                  <p className="text-xs" style={{ color: '#8083a9' }}>
                    Toute la base de recettes, à parcourir sans sélection automatique.
                  </p>
                  <input type="text" value={browseSearch} onChange={e => setBrowseSearch(e.target.value)}
                    placeholder="Rechercher par nom ou ingrédient" className="input w-full" />
                  <div className="grid grid-cols-2 gap-2">
                    <select value={browseCuisine} onChange={e => setBrowseCuisine(e.target.value)} className="select">
                      <option value="toutes">Toutes les cuisines</option>
                      {ALL_CUISINES.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <select value={browseMaxTime ?? ''} onChange={e => setBrowseMaxTime(e.target.value ? parseInt(e.target.value) : null)} className="select">
                      <option value="">Tous les temps</option>
                      {[15, 30, 45, 60, 90].map(m => <option key={m} value={m}>≤ {m} min</option>)}
                    </select>
                    <select value={browseDifficulty} onChange={e => setBrowseDifficulty(e.target.value as typeof browseDifficulty)} className="select">
                      <option value="toutes">Toutes difficultés</option>
                      <option value="facile">Facile</option>
                      <option value="moyen">Moyen</option>
                      <option value="difficile">Difficile</option>
                    </select>
                    <select value={browseCostTier} onChange={e => setBrowseCostTier(e.target.value as typeof browseCostTier)} className="select">
                      <option value="tous">Tous budgets</option>
                      <option value="faible">€ Economique</option>
                      <option value="moyen">€€ Moyen</option>
                      <option value="eleve">€€€ Eleve</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {DIET_OPTIONS.map(opt => {
                      const sel = browseDiets.includes(opt.value);
                      return (
                        <button key={opt.value} type="button" onClick={() => setBrowseDiets(toggleListValue(browseDiets, opt.value))}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium transition-all"
                          style={sel
                            ? { background: 'rgba(0,200,255,0.12)', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
                            : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
                          {sel ? '\u2713 ' : ''}{opt.label}
                        </button>
                      );
                    })}
                  </div>
                  <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: '#a0a2b8' }}>
                    <input type="checkbox" checked={browseRespectAllergies} onChange={e => setBrowseRespectAllergies(e.target.checked)} />
                    Respecter mes allergies déclarées
                  </label>

                  <p className="text-xs font-semibold" style={{ color: '#c0c2d8' }}>{browsedRecipes.length} recette{browsedRecipes.length > 1 ? 's' : ''} trouvee{browsedRecipes.length > 1 ? 's' : ''}</p>

                  <div className="space-y-3">
                    {browsedRecipes.map(r => (
                      <RecipeCard key={r.id} recipe={r} isSaved={savedIds.includes(r.id)} onToggleSave={handleToggleSave} onLog={handleLog}
                        rating={ratings[r.id]} onRate={handleRate} />
                    ))}
                  </div>
                </div>
              )}

              {subTab === 'favoris' && (
                <div className="space-y-3">
                  {favoriteRecipes.length === 0 ? (
                    <p className="text-xs text-center py-4" style={{ color: '#8083a9' }}>
                      Aucune recette favorite pour l'instant. Touche le cœur d'une recette pour l'ajouter ici.
                    </p>
                  ) : (
                    favoriteRecipes.map(r => (
                      <RecipeCard key={r.id} recipe={r} isSaved onToggleSave={handleToggleSave} onLog={handleLog}
                        rating={ratings[r.id]} onRate={handleRate} />
                    ))
                  )}
                </div>
              )}

              <p className="text-xs flex items-center gap-1.5" style={{ color: '#8d90ad' }}>
                <Flame className="w-3 h-3" />Calories et macros affichees par portion, selon la recette.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}