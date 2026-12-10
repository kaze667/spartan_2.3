import { describe, it, expect, beforeEach, vi } from 'vitest';

// Base simulée : garde les lignes reçues par identifiant, comme une vraie
// table avec une clé primaire. `reponses` permet d'imposer une erreur.
const base = new Map<string, Record<string, unknown>>();
const reponses: ({ error: { message: string; code?: string } | null })[] = [];
let reponsePerdue = false;

vi.mock('../supabase', () => ({
  supabase: {
    from: () => ({
      upsert: async (rows: Record<string, unknown>[], opts: { ignoreDuplicates?: boolean }) => {
        const forcee = reponses.shift();
        if (forcee?.error) return forcee;
        for (const r of rows) {
          if (base.has(r.id as string) && opts.ignoreDuplicates) continue;
          base.set(r.id as string, r);
        }
        if (reponsePerdue) { reponsePerdue = false; return { error: { message: 'Failed to fetch' } }; }
        return { error: null };
      },
    }),
  },
}));

const stockage = new Map<string, string>();
vi.stubGlobal('localStorage', {
  getItem: (k: string) => stockage.get(k) ?? null,
  setItem: (k: string, v: string) => { stockage.set(k, v); },
  removeItem: (k: string) => { stockage.delete(k); },
});
vi.stubGlobal('navigator', { onLine: true });

const { mettreEnAttente, viderFile, nombreEnAttente } = await import('../offlineQueue');

const seance = () => [{ exercise_name: 'Squat Barre', weight_kg: 100 }, { exercise_name: 'Leg Curl', weight_kg: 40 }];

describe('file hors ligne', () => {
  beforeEach(() => { base.clear(); stockage.clear(); reponses.length = 0; reponsePerdue = false; });

  it('envoie la séance au retour du réseau puis vide la file', async () => {
    mettreEnAttente('exercise_performances', seance());
    expect(await viderFile()).toBe(2);
    expect(base.size).toBe(2);
    expect(nombreEnAttente()).toBe(0);
  });

  it('ne perd pas la séance si le jeton de connexion a expiré', async () => {
    mettreEnAttente('exercise_performances', seance());
    reponses.push({ error: { message: 'JWT expired', code: 'PGRST301' } });
    expect(await viderFile()).toBe(0);
    expect(nombreEnAttente()).toBe(2);
    expect(await viderFile()).toBe(2);
    expect(base.size).toBe(2);
  });

  it('pas de doublon si la réponse se perd alors que la base a bien reçu', async () => {
    mettreEnAttente('exercise_performances', seance());
    reponsePerdue = true;
    expect(await viderFile()).toBe(0);
    expect(base.size).toBe(2);
    await viderFile();
    expect(base.size).toBe(2);
    expect(nombreEnAttente()).toBe(0);
  });

  it('abandonne une séance refusée à chaque essai, sans bloquer les suivantes', async () => {
    mettreEnAttente('exercise_performances', [{ exercise_name: 'Invalide' }]);
    mettreEnAttente('exercise_performances', seance());
    for (let i = 0; i < 5; i++) {
      reponses.push({ error: { message: 'violates check constraint', code: '23514' } });
      await viderFile();
    }
    expect(nombreEnAttente()).toBe(0);
    expect([...base.values()].map(r => r.exercise_name)).toEqual(['Squat Barre', 'Leg Curl']);
  });
});
