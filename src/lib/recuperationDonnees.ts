import { supabase } from './supabase';
import { ajouterJours } from './dates';
import { detteSommeil, type NuitSommeil } from './sommeil';
import { rapportCharge, type RapportCharge } from './charge';
import { scoreRecuperation, type ScoreRecuperation } from './recuperation';
import type { PerfBilan } from './bilanSemaine';

// Tout ce qu'il faut pour le score de récupération du jour, chargé en une
// fois. Chaque requête est isolée : si une table ou une colonne manque
// (migration pas encore lancée), on continue avec ce qu'on a.

export interface DonneesRecuperation {
  nuits: NuitSommeil[];
  besoin: number;
  aujourdhui: string;
  nuitDuJour: NuitSommeil | null;
  dette: { heures: number; nuits: number };
  charge: RapportCharge;
  perfs: PerfBilan[];
  score: ScoreRecuperation | null;
}

export const COLONNES_NUIT = 'log_date, hours, quality, bedtime, wake_time, energy, soreness';

const versNuit = (n: Record<string, unknown>): NuitSommeil => ({
  log_date: String(n.log_date),
  hours: Number(n.hours),
  quality: (n.quality as number | null) ?? null,
  bedtime: typeof n.bedtime === 'string' ? n.bedtime.slice(0, 5) : null,
  wake_time: typeof n.wake_time === 'string' ? n.wake_time.slice(0, 5) : null,
  energy: (n.energy as number | null) ?? null,
  soreness: (n.soreness as number | null) ?? null,
});

export function calculerRecuperation(nuits: NuitSommeil[], perfs: PerfBilan[], besoin: number, aujourdhui: string): Omit<DonneesRecuperation, 'nuits' | 'perfs' | 'besoin' | 'aujourdhui'> {
  const nuitDuJour = nuits.find(n => n.log_date === aujourdhui) ?? null;
  const dette = detteSommeil(nuits, besoin, aujourdhui);
  const charge = rapportCharge(perfs, aujourdhui);
  const score = scoreRecuperation({
    heuresNuit: nuitDuJour?.hours ?? null,
    qualite: nuitDuJour?.quality ?? null,
    besoin,
    detteHeures: dette.nuits >= 3 ? dette.heures : null,
    energie: nuitDuJour?.energy ?? null,
    courbatures: nuitDuJour?.soreness ?? null,
    rapportCharge: charge.rapport,
  });
  return { nuitDuJour, dette, charge, score };
}

export async function chargerRecuperation(userId: string, aujourdhui: string, joursNuits = 28, joursPerfs = 28): Promise<DonneesRecuperation> {
  const [nuitsR, profilR, perfsR] = await Promise.all([
    supabase.from('sleep_log').select(COLONNES_NUIT).eq('user_id', userId).gte('log_date', ajouterJours(aujourdhui, -(joursNuits - 1))).order('log_date'),
    supabase.from('profiles').select('sleep_target_hours').eq('id', userId).maybeSingle(),
    supabase.from('exercise_performances').select('exercise_name, training_date, weight_kg, sets_reps, target_sets, sets_data').eq('user_id', userId).gte('training_date', ajouterJours(aujourdhui, -(joursPerfs - 1))),
  ]);
  // Avant la migration du suivi détaillé, les nouvelles colonnes manquent :
  // on relit les nuits avec les colonnes de base.
  let brutes = nuitsR.data as Record<string, unknown>[] | null;
  if (nuitsR.error) {
    const { data } = await supabase.from('sleep_log').select('log_date, hours, quality').eq('user_id', userId).gte('log_date', ajouterJours(aujourdhui, -(joursNuits - 1))).order('log_date');
    brutes = data as Record<string, unknown>[] | null;
  }
  const nuits = (brutes ?? []).map(versNuit);
  const besoin = Number((profilR.data as { sleep_target_hours?: number } | null)?.sleep_target_hours) || 8;
  const perfs = (perfsR.data ?? []) as PerfBilan[];
  return { nuits, besoin, aujourdhui, perfs, ...calculerRecuperation(nuits, perfs, besoin, aujourdhui) };
}

export { versNuit };
