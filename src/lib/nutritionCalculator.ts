// Calcule les macros réelles d'une recette à partir de ses ingrédients et de leurs
// quantités, au lieu de dépendre d'une estimation manuelle figée. Utilisable partout
// dans l'appli (générateur de recettes, futur éditeur de recette, etc.) : il suffit de
// lui passer la liste d'ingrédients actuelle et le nombre de portions.
import { FOOD_DB, SPICE_KEYWORDS, PIECE_WEIGHTS, UNIT_GRAMS_DEFAULT, SPOON_OVERRIDES } from './foodDatabase';
import type { RecipeIngredient } from './recipeDatabase';

export interface ComputedNutrition {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  /** Segments de noms d'ingrédients qu'on n'a pas su reconnaître (pour debug/amélioration de la base) */
  unmatched: string[];
}

function normalize(s: string): string {
  return s.toLowerCase()
    .replace(/œ/g, 'oe').replace(/æ/g, 'ae') // ligatures non gérées par la normalisation Unicode standard
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // retire les accents
    .replace(/\([^)]*\)/g, ' ') // retire les précisions entre parenthèses
    .replace(/['’,.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitCompoundName(rawName: string): string[] {
  let n = normalize(rawName);
  // "X ou Y" = alternative (l'un OU l'autre) : on ne garde que la première option,
  // pour ne pas compter deux fois la quantité comme si les deux ingrédients étaient combinés.
  n = n.split(/\bou\b/)[0].trim();
  // "X et Y" / "X, Y" = compound réel : les deux sont bien présents, on répartit la quantité.
  return n.split(/\bet\b|,/).map(s => s.trim()).filter(Boolean);
}

const SORTED_KEYS = Object.keys(FOOD_DB).filter(k => k !== '__epice__').sort((a, b) => b.length - a.length);

function resolveFoodKey(segment: string): string | null {
  for (const key of SORTED_KEYS) {
    if (segment.includes(key)) return key;
  }
  for (const kw of SPICE_KEYWORDS) {
    if (segment.includes(kw)) return '__epice__';
  }
  return null;
}

function resolvePieceWeight(segment: string): number {
  for (const [kw, g] of PIECE_WEIGHTS) {
    if (segment.includes(kw)) return g;
  }
  return UNIT_GRAMS_DEFAULT.piece;
}

function unitToGrams(unit: string, quantity: number, foodKey: string | null): number | null {
  const u = unit.toLowerCase();
  if ((u === 'cs' || u === 'cc') && foodKey && SPOON_OVERRIDES[foodKey]) {
    return quantity * SPOON_OVERRIDES[foodKey][u as 'cs' | 'cc'];
  }
  const perUnit = UNIT_GRAMS_DEFAULT[u];
  if (perUnit === undefined) return null;
  return quantity * perUnit;
}

/**
 * Calcule les macros par portion d'une recette à partir de ses ingrédients réels.
 * Les segments d'ingrédients non reconnus sont ignorés dans le calcul (pas de valeur
 * inventée) et remontés dans `unmatched` pour pouvoir enrichir la base si besoin.
 */
export function computeRecipeMacros(ingredients: RecipeIngredient[], servings: number): ComputedNutrition {
  const totals = { kcal: 0, p: 0, c: 0, f: 0 };
  const unmatched: string[] = [];

  for (const ing of ingredients) {
    const segments = splitCompoundName(ing.name);
    const perSegmentQty = ing.quantity / segments.length;

    for (const seg of segments) {
      const key = resolveFoodKey(seg);
      if (!key) { unmatched.push(ing.name); continue; }

      const unitRaw = (ing.unit || 'piece(s)').replace(/\(s\)$/, '').toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const unit = unitRaw === 'piece' ? 'piece' : unitRaw;

      let grams: number;
      if (unit === 'piece') {
        grams = perSegmentQty * resolvePieceWeight(seg);
      } else {
        const g = unitToGrams(unit, perSegmentQty, key === '__epice__' ? null : key);
        grams = g === null ? perSegmentQty * 5 : g; // unité inconnue : approximation prudente basse
      }

      const ref = FOOD_DB[key];
      const factor = grams / 100;
      totals.kcal += ref.kcal * factor;
      totals.p += ref.p * factor;
      totals.c += ref.c * factor;
      totals.f += ref.f * factor;
    }
  }

  const s = servings || 1;
  return {
    calories: Math.round(totals.kcal / s),
    protein_g: Math.round((totals.p / s) * 10) / 10,
    carbs_g: Math.round((totals.c / s) * 10) / 10,
    fat_g: Math.round((totals.f / s) * 10) / 10,
    unmatched,
  };
}