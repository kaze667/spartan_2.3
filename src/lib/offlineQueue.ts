import { supabase } from './supabase';

// ─────────────────────────────────────────────────────────────────────────────
// FILE D'ATTENTE HORS LIGNE
//
// En salle, le réseau lâche souvent au moment d'enregistrer. Plutôt que de
// perdre la séance, les lignes à insérer sont gardées sur l'appareil
// (localStorage) et renvoyées dès que la connexion revient, ou au prochain
// lancement de l'appli. Chaque ligne porte son propre identifiant, fixé
// avant le premier essai : si un envoi est arrivé à la base mais que la
// réponse s'est perdue, le renvoi est ignoré au lieu de créer un doublon.
// ─────────────────────────────────────────────────────────────────────────────

const CLE = 'spartan_offline_queue_v1';

interface Lot {
  id: string;
  table: string;
  rows: Record<string, unknown>[];
  creeLe: string;
  /** Nombre de refus de la base (pas de coupure réseau). */
  refus?: number;
}

/** Au-delà, une ligne refusée à chaque essai est abandonnée pour ne pas
 * bloquer la file. Un seul refus ne suffit pas : après une coupure, le
 * premier renvoi est souvent refusé parce que la connexion n'a pas encore
 * été renouvelée. */
const REFUS_MAX = 5;

/** Donne un identifiant à chaque ligne qui n'en a pas (à faire avant le
 * premier envoi, pour que le renvoi éventuel soit reconnu comme le même). */
export function avecIdentifiants<T extends Record<string, unknown>>(rows: T[]): (T & { id: string })[] {
  return rows.map(r => ({ ...r, id: typeof r.id === 'string' ? r.id : crypto.randomUUID() }));
}

/** Insère des lignes ; une ligne déjà présente (même identifiant) est ignorée. */
export function insererSansDoublon(table: string, rows: Record<string, unknown>[]) {
  return supabase.from(table).upsert(rows, { onConflict: 'id', ignoreDuplicates: true });
}

/** Refus lié à la connexion (jeton expiré ou pas encore renouvelé) : on
 * réessaiera, la séance n'est pas en cause. */
export function estErreurConnexion(err: unknown): boolean {
  const e = err as { code?: string; message?: string; status?: number };
  const msg = String(e?.message ?? '').toLowerCase();
  return e?.code === 'PGRST301' || e?.code === 'PGRST303' || e?.code === '42501' || e?.status === 401 ||
    msg.includes('jwt') || msg.includes('row-level security') || msg.includes('not authenticated');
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
  lots.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, table, rows: avecIdentifiants(rows), creeLe: new Date().toISOString() });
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
      const { error } = await insererSansDoublon(lot.table, avecIdentifiants(lot.rows));
      if (error) {
        if (estErreurReseau(error) || estErreurConnexion(error)) break; // on réessaiera plus tard
        // Refus de la base : on garde le lot pour quelques essais, puis on
        // l'abandonne pour ne pas bloquer la file indéfiniment.
        const refus = (lot.refus ?? 0) + 1;
        ecrire(refus >= REFUS_MAX
          ? lire().filter(l => l.id !== lot.id)
          : lire().map(l => (l.id === lot.id ? { ...l, refus } : l)));
        continue;
      }
      envoyees += lot.rows.length;
      ecrire(lire().filter(l => l.id !== lot.id));
    }
  } finally {
    envoiEnCours = false;
  }
  return envoyees;
}
