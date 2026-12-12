import { describe, it, expect } from 'vitest';
import { RECIPES } from '../recipeDatabase';
import { detectAllergens, detectDietViolations } from '../foodSafety';
import {
  generateMealPlan, buildShoppingList, DEFAULT_FOOD_PREFERENCES, suggestPersonalizedRecipes,
  suggestFromInventory, filterByPreferences, formatQuantity, isPantryItem,
} from '../recipeEngine';

describe('sécurité alimentaire des recettes', () => {
  it('aucune recette ne cache un allergène présent dans ses ingrédients', () => {
    for (const r of RECIPES) {
      for (const a of detectAllergens(r)) expect(r.allergens, `${r.id} → ${a}`).toContain(a);
    }
  });

  it("aucune recette ne porte un régime contredit par ses ingrédients", () => {
    for (const r of RECIPES) {
      for (const d of detectDietViolations(r)) expect(r.dietTags, `${r.id} → ${d}`).not.toContain(d);
    }
  });

  it('cas concrets relevés par l’audit', () => {
    const byId = (id: string) => RECIPES.find(r => r.id === id)!;
    expect(byId('skyr-fruits-granola').dietTags).not.toContain('sans_gluten');
    expect(byId('poke-bowl-saumon').allergens).toContain('gluten'); // sauce soja
    expect(byId('kung-pao-poulet').allergens).toContain('arachide');
    expect(byId('salade-fruits-frais-menthe').dietTags).not.toContain('vegan'); // miel
    expect(byId('quiche-lorraine').dietTags).not.toContain('vegetarien'); // lardons
  });

  it("une allergie déclarée exclut toujours les recettes concernées", () => {
    for (const allergy of ['gluten', 'arachide', 'fruits_a_coque', 'sesame', 'lactose'] as const) {
      const ok = filterByPreferences(RECIPES, { ...DEFAULT_FOOD_PREFERENCES, allergies: [allergy], cooking_time_minutes: 999 });
      for (const r of ok) expect(detectAllergens(r), `${r.id}`).not.toContain(allergy);
    }
  });

  it("ne confond pas lait de coco avec du lait, ni nouilles de riz avec du blé", () => {
    expect(detectAllergens({ ingredients: [{ name: 'Lait de coco' }], allergens: [], dietTags: [] })).not.toContain('lactose');
    expect(detectAllergens({ ingredients: [{ name: 'Nouilles de riz' }], allergens: [], dietTags: [] })).not.toContain('gluten');
    expect(detectAllergens({ ingredients: [{ name: 'Radis, laitue' }], allergens: [], dietTags: [] })).not.toContain('lactose');
    expect(detectAllergens({ ingredients: [{ name: 'Noix de coco râpée' }], allergens: [], dietTags: [] })).not.toContain('fruits_a_coque');
  });
});

describe('générateur de recettes', () => {
  it('le planning tombe à ±8 % des calories du jour et propose des portions réalistes', () => {
    for (const kcal of [1600, 2200, 3000]) {
      const plan = generateMealPlan({ ...DEFAULT_FOOD_PREFERENCES }, kcal, kcal * 0.075, 5);
      for (const d of plan) {
        expect(Math.abs(d.totals.calories - kcal) / kcal, `jour ${d.day} @${kcal}`).toBeLessThanOrEqual(0.08);
        for (const m of d.meals) {
          expect(m.portion).toBeGreaterThanOrEqual(0.5);
          expect(m.portion).toBeLessThanOrEqual(2);
        }
      }
    }
  });

  it('pas deux fois la même recette dans un planning de 3 jours quand le choix existe', () => {
    const plan = generateMealPlan({ ...DEFAULT_FOOD_PREFERENCES }, 2200, 150, 3);
    const ids = plan.flatMap(d => d.meals.map(m => m.recipe.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('la liste de courses suit les portions et le nombre de personnes', () => {
    const plan = generateMealPlan({ ...DEFAULT_FOOD_PREFERENCES }, 2200, 150, 1);
    const one = buildShoppingList(plan, { people: 1 });
    const two = buildShoppingList(plan, { people: 2 });
    const q = (l: typeof one) => l.filter(i => i.entries[0].unit === 'g').reduce((s, i) => s + i.entries[0].quantity, 0);
    expect(q(two)).toBeCloseTo(q(one) * 2, 0);
  });

  it('quantités lisibles', () => {
    expect(formatQuantity(1234, 'g')).toBe('1,2 kg');
    expect(formatQuantity(0.6, 'gousse(s)')).toBe('1 gousse(s)');
    expect(formatQuantity(1.5, 'pièce(s)')).toBe('2 pièces');
    expect(formatQuantity(0.5, 'pièce(s)')).toBe('1 pièce');
    expect(formatQuantity(1.02, 'pièce(s)')).toBe('1 pièce');
  });

  it("les produits du placard ne comptent pas comme manquants dans « Mes ingrédients »", () => {
    expect(isPantryItem("Huile d'olive")).toBe(true);
    expect(isPantryItem('Sel')).toBe(true);
    expect(isPantryItem('Poulet')).toBe(false);
    const res = suggestFromInventory({ ...DEFAULT_FOOD_PREFERENCES, cooking_time_minutes: 999 }, ['poulet', 'riz', 'oignon', 'tomate'], 10);
    for (const m of res) for (const miss of m.missingIngredients) expect(isPantryItem(miss)).toBe(false);
  });

  it('les suggestions indiquent une portion adaptée au repas', () => {
    const r = suggestPersonalizedRecipes({ ...DEFAULT_FOOD_PREFERENCES }, { dailyCalories: 3200, dailyProteinG: 180, count: 5, mealSlot: 'dejeuner' });
    expect(r.length).toBe(5);
    for (const x of r) expect(x.portion).toBeDefined();
  });
});

import { RECIPE_PHOTOS } from '../recipePhotos';

describe('photos des recettes', () => {
  it('chaque photo correspond à une recette existante, avec auteur, licence et URL Wikimedia à une taille standard', () => {
    const ids = new Set(RECIPES.map(r => r.id));
    for (const [id, p] of Object.entries(RECIPE_PHOTOS)) {
      expect(ids.has(id), id).toBe(true);
      expect(p.src.startsWith('https://upload.wikimedia.org/'), id).toBe(true);
      expect(/\/thumb\//.test(p.src) ? /\/(250|330|500|960)px-/.test(p.src) : true, id).toBe(true);
      expect(p.author.length > 0 && p.license.length > 0, id).toBe(true);
    }
    expect(Object.keys(RECIPE_PHOTOS).length).toBeGreaterThanOrEqual(RECIPES.length - 15);
  });
});
