import { describe, it, expect, vi, beforeEach } from 'vitest';

// ── Minimal chainable Supabase query-builder mock ──────────────────────────
// Every chain method returns the same object so tests don't care about call
// order (.select().eq().eq().order() vs .delete().eq(), etc.), and the
// object itself is thenable — exactly how the real supabase-js builder
// resolves to `{ data, error }` when awaited.
function createQueryBuilder(result: { data: unknown; error: { message: string } | null }) {
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  builder.select = vi.fn(chain);
  builder.eq = vi.fn(chain);
  builder.gte = vi.fn(chain);
  builder.lte = vi.fn(chain);
  builder.order = vi.fn(chain);
  builder.insert = vi.fn(chain);
  builder.delete = vi.fn(chain);
  builder.upsert = vi.fn(chain);
  builder.maybeSingle = vi.fn(() => Promise.resolve(result));
  builder.then = (resolve: (v: typeof result) => unknown) => Promise.resolve(result).then(resolve);
  return builder;
}

const fromMock = vi.fn();

vi.mock('../supabase', () => ({
  supabase: { from: (...args: unknown[]) => fromMock(...args) },
}));

// Imported after the mock so the module under test picks up the mocked client.
const {
  todayISO,
  computeDailyTotals,
  fetchMealLogForDate,
  addMealLogEntry,
  deleteMealLogEntry,
  setWaterCount,
  fetchWaterCount,
  saveRecipe,
} = await import('../mealLog');

beforeEach(() => {
  fromMock.mockReset();
});

describe('todayISO', () => {
  it('renvoie une date au format YYYY-MM-DD', () => {
    expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('computeDailyTotals', () => {
  it('additionne les macros de toutes les entrées', () => {
    const entries = [
      { calories: 500, protein_g: 30, carbs_g: 40, fat_g: 20 },
      { calories: 300, protein_g: 20, carbs_g: 25, fat_g: 10 },
    ] as never[];
    expect(computeDailyTotals(entries)).toEqual({
      calories: 800,
      protein_g: 50,
      carbs_g: 65,
      fat_g: 30,
    });
  });

  it('renvoie des totaux à zéro pour un journal vide', () => {
    expect(computeDailyTotals([])).toEqual({ calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0 });
  });

  it('convertit les valeurs numériques renvoyées sous forme de chaîne par Supabase', () => {
    // Postgres numeric columns can come back as strings over the JS client;
    // computeDailyTotals must coerce them or NaN silently poisons the totals.
    const entries = [{ calories: '500', protein_g: '30', carbs_g: '40', fat_g: '20' }] as never[];
    const totals = computeDailyTotals(entries);
    expect(totals.calories).toBe(500);
    expect(Number.isNaN(totals.calories)).toBe(false);
  });
});

describe('fetchMealLogForDate', () => {
  it('renvoie un tableau vide quand Supabase renvoie data: null', async () => {
    fromMock.mockReturnValue(createQueryBuilder({ data: null, error: null }));
    const result = await fetchMealLogForDate('user-1', '2026-07-17');
    expect(result).toEqual([]);
  });

  it("relance une Error exploitable quand Supabase renvoie une erreur, plutôt que d'échouer en silence", async () => {
    fromMock.mockReturnValue(createQueryBuilder({ data: null, error: { message: 'network error' } }));
    await expect(fetchMealLogForDate('user-1', '2026-07-17')).rejects.toThrow('network error');
  });

  it('interroge bien la table meal_log_entries', async () => {
    const builder = createQueryBuilder({ data: [], error: null });
    fromMock.mockReturnValue(builder);
    await fetchMealLogForDate('user-1', '2026-07-17');
    expect(fromMock).toHaveBeenCalledWith('meal_log_entries');
  });
});

describe('addMealLogEntry — le point d\'entrée précédemment "silently ignore"', () => {
  const entry = {
    user_id: 'user-1',
    log_date: '2026-07-17',
    meal_slot: 'dejeuner' as const,
    recipe_id: 'r1',
    recipe_name: 'Poulet riz',
    calories: 600,
    protein_g: 40,
    carbs_g: 60,
    fat_g: 15,
  };

  it("propage une erreur exploitable si l'insertion échoue", async () => {
    fromMock.mockReturnValue(createQueryBuilder({ data: null, error: { message: 'insert failed' } }));
    await expect(addMealLogEntry(entry)).rejects.toThrow('insert failed');
  });

  it('ne lève rien quand la sauvegarde réussit', async () => {
    fromMock.mockReturnValue(createQueryBuilder({ data: null, error: null }));
    await expect(addMealLogEntry(entry)).resolves.toBeUndefined();
  });
});

describe('deleteMealLogEntry', () => {
  it('propage une erreur exploitable si la suppression échoue', async () => {
    fromMock.mockReturnValue(createQueryBuilder({ data: null, error: { message: 'delete failed' } }));
    await expect(deleteMealLogEntry('entry-1')).rejects.toThrow('delete failed');
  });
});

describe('setWaterCount', () => {
  it('ne descend jamais sous zéro verre même si un delta négatif est passé', async () => {
    const builder = createQueryBuilder({ data: null, error: null });
    fromMock.mockReturnValue(builder);
    await setWaterCount('user-1', '2026-07-17', -3);
    expect(builder.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ glasses: 0 }),
      expect.anything(),
    );
  });
});

describe('fetchWaterCount', () => {
  it('renvoie 0 quand aucune entrée n\'existe pour ce jour (data: null)', async () => {
    fromMock.mockReturnValue(createQueryBuilder({ data: null, error: null }));
    const count = await fetchWaterCount('user-1', '2026-07-17');
    expect(count).toBe(0);
  });
});

describe('saveRecipe (favoris)', () => {
  it("propage une erreur exploitable si l'enregistrement échoue", async () => {
    fromMock.mockReturnValue(createQueryBuilder({ data: null, error: { message: 'duplicate key' } }));
    await expect(saveRecipe('user-1', 'recipe-1')).rejects.toThrow('duplicate key');
  });
});