// ─────────────────────────────────────────────────────────────────────────────
// FOOD SAFETY — allergens and diets checked against the INGREDIENTS, not only
// against the hand-written tags of each recipe.
//
// The Dec. 2026 audit found recipes whose tags contradicted their own
// ingredient list: soy sauce (wheat) in "sans gluten" dishes, oats/granola/
// bread tagged gluten-free, peanuts without the peanut allergen, almonds
// without "fruits à coque", tahini without sesame, honey in vegan recipes,
// lardons or gelatine in vegetarian ones. For someone with an allergy that
// is a safety issue, so tags are now derived defensively: an allergen found
// in the ingredients is ALWAYS added, and a diet tag contradicted by an
// ingredient is ALWAYS removed. Declared tags can only be made stricter.
// ─────────────────────────────────────────────────────────────────────────────

import type { Allergen, DietTag } from './recipeDatabase';

interface HasIngredients {
  ingredients: { name: string }[];
  allergens: Allergen[];
  dietTags: DietTag[];
}

export function normalizeFoodText(s: string): string {
  return s
    .toLowerCase()
    .replace(/œ/g, 'oe')
    .replace(/æ/g, 'ae')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/['’-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Each rule: a list of patterns that mean "contains", and exceptions that,
// when they match the same text, cancel it (lait de coco ≠ lait).
interface Rule { hit: RegExp; except?: RegExp }

const W = (s: string) => new RegExp(`(?:^|[^a-z])(?:${s})(?:[^a-z]|$)`);

const GLUTEN: Rule = {
  hit: W('farines?|pates?|spaghettis?|penne|tagliatelles?|linguine|lasagnes?|fusilli|macaronis?|nouilles?|pain|pains|chapelure|panko|semoule|boulgour|ble|orge|seigle|epeautre|couscous|tortillas?|biscuits?|brioche|croissants?|gnocchis?|wraps?|pitas?|naan|seitan|avoine|vermicelles?|muesli|granola|udon|ramen|croutons?|gyozas?|wontons?|empanadas?|biere|sauce soja|kecap manis|doubanjiang|hoisin|teriyaki|chapati|bao|crackers?|cracottes?|galettes? de ble|pate brisee|pate feuilletee|pate sablee|pate a pizza|filo|phyllo|graham'),
  except: W('farines? de (?:riz|mais|pois chiches?|sarrasin|coco|amande|chataigne|manioc)|semoule de mais|nouilles? de (?:riz|patate douce|haricot|konjac)|vermicelles? de riz|pates? de riz|tortillas? de mais|pates? (?:miso|d arachide|de curry|de tamarin|de sesame|de dattes|de piment|de haricots? pimentee)|pate de|sans gluten|tamari'),
};

const LACTOSE: Rule = {
  hit: W('lait|laits|beurre|creme|cremes|fromages?|parmesan|mozzarella|feta|gruyere|emmental|cheddar|ricotta|mascarpone|yaourts?|skyr|reblochon|comte|chevre|paneer|ghee|halloumi|burrata|cottage|petits? suisses?|kefir|babeurre|lait concentre|kefalotyri|pecorino|gorgonzola|roquefort|camembert|brie|raclette|tzatziki|labneh|bechamel|whey|poudre de proteine|proteine en poudre'),
  except: W('lait de coco|lait d amande|lait d avoine|lait de soja|lait vegetal|lait de riz|lait de cajou|beurre de cacahuetes?|beurre de cacahouetes?|beurre d arachide|beurre d amande|beurre de cajou|beurre de coco|creme de coco|creme vegetale|creme de soja|creme de marrons?|fromage vegetal|poudre de proteine vegetale|proteine de pois|yaourt vegetal|yaourt de soja|yaourt au soja|yaourt coco|sans lactose'),
};

const RULES: Record<Allergen, Rule> = {
  gluten: GLUTEN,
  lactose: LACTOSE,
  oeufs: { hit: W('oeufs?|jaunes? d oeufs?|blancs? d oeufs?|mayonnaise|meringues?|brioche|biscuits? a la cuillere|pates? fraiches?') },
  arachide: { hit: W('arachides?|cacahuetes?|cacahouetes?|satay') },
  fruits_a_coque: {
    hit: W('amandes?|noix|noisettes?|cajou|pistaches?|pecans?|macadamia|praline|nougat|frangipane|lait d amande|beurre d amande'),
    except: W('noix de coco|noix de muscade|coco rapee'),
  },
  poisson: { hit: W('saumon|thon|cabillaud|poissons?|sardines?|maquereaux?|anchois|truites?|colin|merlu|dorade|bar|sole|lieu|tilapia|haddock|nuoc mam|sauce poisson|bonite|dashi|worcestershire|surimi') },
  crustaces: { hit: W('crevettes?|crabes?|homards?|langoustines?|langoustes?|ecrevisses?|gambas') },
  mollusques: { hit: W('moules?|calamars?|seiches?|poulpes?|encornets?|palourdes?|coques|huitres?|saint jacques|escargots?|sauce huitre|sauce d huitre') },
  soja: {
    hit: W('soja|tofu|edamame|miso|tempeh|tamari|kecap manis'),
    except: W('pousses? de soja|germes? de soja'),
  },
  sesame: { hit: W('sesame|tahini|tahin|houmous|hummus|za atar|zaatar|gomasio|halva') },
  celeri: { hit: W('celeri|celeri rave|sel de celeri') },
  moutarde: { hit: W('moutarde') },
  lupin: { hit: W('lupin') },
};

function matches(text: string, rule: Rule): boolean {
  if (!rule.hit.test(text)) return false;
  if (!rule.except) return true;
  // Remove the exception phrases, then test again: "lait de coco et lait"
  // still contains lait.
  const cleaned = text.replace(new RegExp(rule.except.source, 'g'), ' ');
  return rule.hit.test(cleaned);
}

const MEAT_OR_FISH = W('poulet|dinde|boeuf|porc|lardons?|saucisses?|canard|jambon|agneau|merguez|guanciale|veau|chorizo|bacon|pancetta|viande|viandes|steak|magret|foie|gelatine|bouillon de (?:poulet|boeuf|volaille|veau)|fond de (?:veau|volaille)|salami|prosciutto|coppa|pepperoni|andouille|boudin|cuisses? de|blancs? de poulet|aiguillettes|escalopes?|cotes? d agneau|cotelettes?|filet mignon|saucisson|rillettes|pate de campagne|lapin|chevreuil|mouton|kebab|nuggets');
const ANIMAL = W('oeufs?|miel|ghee|gelatine|mayonnaise|meringues?');
const PORK = W('porc|lardons?|bacon|pancetta|guanciale|chorizo|saucisson|salami|prosciutto|coppa|pepperoni|andouille|boudin|rillettes|jambon(?! de dinde)(?! de poulet)(?! halal)');
const ALCOHOL = W('vin|vins|biere|rhum|cognac|calvados|kirsch|liqueur|marsala|sake|mirin|alcool|whisky|vodka|porto|madere|cidre|grand marnier|amaretto|armagnac|pastis|gin|xeres(?! \\(vinaigre\\))');
const VINEGAR = W('vinaigres?(?: de [a-z ]+)?');

function anyIngredient(recipe: HasIngredients, test: (t: string) => boolean): boolean {
  return recipe.ingredients.some(i => test(normalizeFoodText(i.name)));
}

export function detectAllergens(recipe: HasIngredients): Allergen[] {
  return (Object.keys(RULES) as Allergen[]).filter(a => anyIngredient(recipe, t => matches(t, RULES[a])));
}

export function detectDietViolations(recipe: HasIngredients): DietTag[] {
  const violations = new Set<DietTag>();
  const allergens = new Set([...recipe.allergens, ...detectAllergens(recipe)]);
  const fish = allergens.has('poisson') || allergens.has('crustaces') || allergens.has('mollusques');
  if (fish || anyIngredient(recipe, t => MEAT_OR_FISH.test(t))) {
    violations.add('vegetarien');
    violations.add('vegan');
  }
  if (allergens.has('lactose') || allergens.has('oeufs') || anyIngredient(recipe, t => ANIMAL.test(t) && !/sirop d agave|vegetal/.test(t))) {
    violations.add('vegan');
  }
  if (allergens.has('gluten')) violations.add('sans_gluten');
  if (allergens.has('lactose')) violations.add('sans_lactose');
  if (anyIngredient(recipe, t => PORK.test(t) || (ALCOHOL.test(t.replace(new RegExp(VINEGAR.source, 'g'), ' '))) || (/gelatine/.test(t) && !/halal|vegetale|agar/.test(t)))) {
    violations.add('halal');
  }
  return [...violations];
}

/** Returns a copy whose allergens include everything found in the
 * ingredients and whose diet tags exclude anything an ingredient breaks. */
export function sanitizeRecipeTags<T extends HasIngredients>(recipe: T): T {
  const allergens = Array.from(new Set([...recipe.allergens, ...detectAllergens(recipe)]));
  const withAllergens = { ...recipe, allergens };
  const violations = new Set(detectDietViolations(withAllergens));
  const dietTags = recipe.dietTags.filter(d => !violations.has(d));
  return { ...withAllergens, dietTags };
}
