import { supabase } from './supabase';

// ─────────────────────────────────────────────────────────────────────────────
// FILE D'ATTENTE HORS LIGNE
//
// En salle, le réseau lâche souvent au moment d'enregistrer. Plutôt que de
// perdre la séance, les lignes à insérer sont gardées sur l'appareil
// (localStorage) et renvoyées dès que la connexion revient, ou au prochain
// lancement de l'appli. Chaque lot porte un identifiant pour ne jamais être
// envoyé deux fois.
// ─────────────────────────────────────────────────────────────────────────────

const CLE = 'spartan_offline_queue_v1';

interface Lot {
  id: string;
  table: string;
  rows: Record<string, unknown>[];
  creeLe: string;
}

function lire(): Lot[] {
  try {
    const brut = localStorage.getItem(CLE);
    return brut ? (JSON.parse(brut) as Lot[]) : [];
  } catch {
    return [];
  }
}

function ecrire(lots: Lot[]) {
  try {
    localStorage.setItem(CLE, JSON.stringify(lots));
  } catch {
    // Stockage plein ou indisponible : rien de plus à faire ici.
  }
}

export function mettreEnAttente(table: string, rows: Record<string, unknown>[]) {
  const lots = lire();
  lots.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, table, rows, creeLe: new Date().toISOString() });
  ecrire(lots);
}

export function nombreEnAttente(): number {
  return lire().reduce((n, l) => n + l.rows.length, 0);
}

/** Une erreur qui ressemble à une coupure réseau (pas un refus de la base). */
export function estErreurReseau(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const msg = String((err as { message?: string })?.message ?? err ?? '').toLowerCase();
  return msg.includes('failed to fetch') || msg.includes('network') || msg.includes('load failed') || msg.includes('fetch');
}

let envoiEnCours = false;

/** Renvoie les lots en attente. Retourne le nombre de lignes envoyées. */
export async function viderFile(): Promise<number> {
  if (envoiEnCours) return 0;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return 0;
  envoiEnCours = true;
  let envoyees = 0;
  try {
    for (const lot of lire()) {
      const { error } = await supabase.from(lot.table).insert(lot.rows);
      if (error) {
        if (estErreurReseau(error)) break; // on réessaiera plus tard
        // Refus de la base (données invalides) : on retire le lot pour ne
        // pas bloquer la file indéfiniment.
      } else {
        envoyees += lot.rows.length;
      }
      ecrire(lire().filter(l => l.id !== lot.id));
    }
  } finally {
    envoiEnCours = false;
  }
  return envoyees;
}
