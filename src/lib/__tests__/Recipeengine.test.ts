import { describe, it, expect } from 'vitest';
import { filterByPreferences, DEFAULT_FOOD_PREFERENCES } from '../recipeEngine';
import { RECIPES } from '../recipeDatabase';

describe('word boundary matching fix', () => {
  it('does not exclude boeuf recipes when disliking oeuf', () => {
    const prefs = { ...DEFAULT_FOOD_PREFERENCES, dislikes: ['oeuf'], cooking_time_minutes: 999 };
    const filtered = filterByPreferences(RECIPES, prefs);
    const boeufBourguignon = RECIPES.find(r => r.id === 'boeuf-bourguignon');
    expect(boeufBourguignon).toBeDefined();
    expect(filtered.some(r => r.id === 'boeuf-bourguignon')).toBe(true);
  });

  it('still excludes recipes with real oeufs when disliking oeuf', () => {
    const prefs = { ...DEFAULT_FOOD_PREFERENCES, dislikes: ['oeuf'] };
    const filtered = filterByPreferences(RECIPES, prefs);
    const shakshuka = RECIPES.find(r => r.id === 'shakshuka');
    expect(shakshuka).toBeDefined();
    expect(filtered.some(r => r.id === 'shakshuka')).toBe(false);
  });

  it('still matches plural forms like tomates when disliking tomate', () => {
    const prefs = { ...DEFAULT_FOOD_PREFERENCES, dislikes: ['tomate'] };
    const filtered = filterByPreferences(RECIPES, prefs);
    const ratatouille = RECIPES.find(r => r.id === 'ratatouille');
    expect(ratatouille).toBeDefined();
    expect(filtered.some(r => r.id === 'ratatouille')).toBe(false);
  });
});