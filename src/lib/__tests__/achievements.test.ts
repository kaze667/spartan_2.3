import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  diffInDays,
  longestConsecutiveDayRun,
  slugifyExerciseName,
} from '../achievements';

// ── Pure helpers — no mocking needed ────────────────────────────────────────

describe('diffInDays', () => {
  it('renvoie 0 pour la même date', () => {
    expect(diffInDays('2026-07-01', '2026-07-01')).toBe(0);
  });

  it('renvoie 1 pour deux jours consécutifs', () => {
    expect(diffInDays('2026-07-01', '2026-07-02')).toBe(1);
  });

  it('renvoie un écart correct sur plusieurs jours', () => {
    expect(diffInDays('2026-07-01', '2026-07-15')).toBe(14);
  });

  it('renvoie une valeur négative si b est antérieur à a', () => {
    expect(diffInDays('2026-07-15', '2026-07-01')).toBe(-14);
  });
});

describe('longestConsecutiveDayRun', () => {
  it('renvoie 0 pour un tableau vide', () => {
    expect(longestConsecutiveDayRun([])).toBe(0);
  });

  it('renvoie 1 pour une seule date', () => {
    expect(longestConsecutiveDayRun(['2026-07-01'])).toBe(1);
  });

  it('compte une série de jours consécutifs', () => {
    const dates = ['2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04'];
    expect(longestConsecutiveDayRun(dates)).toBe(4);
  });

  it('trouve la plus longue série même si elle n\'est pas la dernière', () => {
    // Série de 5 jours au début, puis une série de 2 jours plus tard.
    const dates = [
      '2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04', '2026-07-05',
      '2026-07-10', '2026-07-11',
    ];
    expect(longestConsecutiveDayRun(dates)).toBe(5);
  });

  it('ignore les doublons de date', () => {
    const dates = ['2026-07-01', '2026-07-01', '2026-07-02'];
    expect(longestConsecutiveDayRun(dates)).toBe(2);
  });

  it('fonctionne indépendamment de l\'ordre des dates en entrée', () => {
    const dates = ['2026-07-03', '2026-07-01', '2026-07-02'];
    expect(longestConsecutiveDayRun(dates)).toBe(3);
  });

  it('remet le compteur à 1 après un trou', () => {
    const dates = ['2026-07-01', '2026-07-02', '2026-07-10'];
    expect(longestConsecutiveDayRun(dates)).toBe(2);
  });
});

describe('slugifyExerciseName', () => {
  it('met en minuscules et remplace les espaces par des underscores', () => {
    expect(slugifyExerciseName('Développé Couché')).toBe('developpe_couche');
  });

  it('retire les accents', () => {
    expect(slugifyExerciseName('Épaule Élévations')).toBe('epaule_elevations');
  });

  it('remplace les caractères spéciaux par un underscore unique', () => {
    expect(slugifyExerciseName('Tirage (poulie basse) !!')).toBe('tirage_poulie_basse');
  });

  it('retire les underscores en début et fin de chaîne', () => {
    expect(slugifyExerciseName('  Squat  ')).toBe('squat');
  });

  it('tronque à 60 caractères pour rester compatible avec un badge_type', () => {
    const nomTresLong = 'Exercice '.repeat(20); // bien plus de 60 caractères
    const slug = slugifyExerciseName(nomTresLong);
    expect(slug.length).toBeLessThanOrEqual(60);
  });

  it('deux noms différents ne doivent normalement pas produire le même slug (pas de collision triviale)', () => {
    expect(slugifyExerciseName('Développé Couché')).not.toBe(slugifyExerciseName('Développé Militaire'));
  });
});

// ── Integration behaviour: the module's core defensive guarantee ───────────
// Every exported function in achievements.ts wraps its body in try/catch and
// must NEVER throw, no matter what Supabase returns — because it's always
// called fire-and-forget after a real user action (saving a workout, a
// measurement...) that must not fail because badge-checking hiccuped.

function createQueryBuilder(result: { data: unknown; error: unknown; count?: number | null }) {
  const builder: Record<string, unknown> = {};
  const chain = () => builder;
  builder.select = vi.fn(chain);
  builder.eq = vi.fn(chain);
  builder.in = vi.fn(chain);
  builder.not = vi.fn(chain);
  builder.gte = vi.fn(chain);
  builder.order = vi.fn(chain);
  builder.limit = vi.fn(chain);
  builder.insert = vi.fn(chain);
  builder.update = vi.fn(chain);
  builder.maybeSingle = vi.fn(() => Promise.resolve(result));
  builder.then = (resolve: (v: typeof result) => unknown) => Promise.resolve(result).then(resolve);
  return builder;
}

const fromMock = vi.fn();

vi.mock('../supabase', () => ({
  supabase: { from: (...args: unknown[]) => fromMock(...args) },
}));

const {
  recordWorkoutAndCheckAchievements,
  checkAchievementsAfterUpdate,
  checkNutritionAchievements,
  checkPersonalRecords,
} = await import('../achievements');

beforeEach(() => {
  fromMock.mockReset();
  // Every table resolves to "no rows / no error" by default — good enough
  // for these tests, which only care that failures never escape as a throw.
  fromMock.mockReturnValue(createQueryBuilder({ data: null, error: null, count: 0 }));
});

describe('comportement défensif (aucune fonction ne doit jamais throw)', () => {
  it('recordWorkoutAndCheckAchievements ne lève rien même si Supabase renvoie une erreur sur chaque table', async () => {
    fromMock.mockReturnValue(createQueryBuilder({ data: null, error: { message: 'boom' } }));
    await expect(recordWorkoutAndCheckAchievements('user-1')).resolves.toEqual({ unlockedBadges: [], streak: null });
  });

  it('recordWorkoutAndCheckAchievements ne lève rien même si le client Supabase rejette (panne réseau)', async () => {
    // This is what actually exercises the try/catch: an {error} response
    // object is handled gracefully by the code either way, but a genuinely
    // rejected/thrown call (network failure, client exception) is the real
    // reason every function here is wrapped in try/catch.
    fromMock.mockImplementation(() => { throw new Error('network down'); });
    await expect(recordWorkoutAndCheckAchievements('user-1')).resolves.toEqual({ unlockedBadges: [], streak: null });
  });

  it('checkAchievementsAfterUpdate ne lève rien même si le client Supabase rejette', async () => {
    fromMock.mockImplementation(() => { throw new Error('network down'); });
    await expect(checkAchievementsAfterUpdate('user-1')).resolves.toEqual([]);
  });

  it('checkNutritionAchievements ne lève rien même si le client Supabase rejette', async () => {
    fromMock.mockImplementation(() => { throw new Error('network down'); });
    await expect(checkNutritionAchievements('user-1')).resolves.toEqual([]);
  });

  it('checkPersonalRecords ne lève rien même si le client Supabase rejette', async () => {
    fromMock.mockImplementation(() => { throw new Error('network down'); });
    await expect(checkPersonalRecords('user-1', ['Squat Barre'])).resolves.toEqual([]);
  });

  it("checkPersonalRecords n'appelle même pas Supabase quand aucun exercice n'a battu de record", async () => {
    await checkPersonalRecords('user-1', []);
    expect(fromMock).not.toHaveBeenCalled();
  });

  it('un jeu de données propre (aucune erreur) se termine aussi sans exception', async () => {
    await expect(recordWorkoutAndCheckAchievements('user-1')).resolves.toHaveProperty('unlockedBadges');
  });
});