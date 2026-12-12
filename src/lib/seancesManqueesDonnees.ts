import { ajouterJours, dateLocale } from './dates';
import { supabase } from './supabase';
import type { Deplacement } from './seancesManquees';

// À part de seancesManquees.ts, qui reste sans accès réseau (testable sans
// configuration Supabase).

/** Déplacements des deux dernières semaines ; liste vide sans la table. */
export async function chargerDeplacements(userId: string): Promise<Deplacement[]> {
  const { data, error } = await supabase.from('session_moves').select('source_date, week_number, session_day, mode, target_date')
    .eq('user_id', userId).gte('source_date', ajouterJours(dateLocale(), -14));
  return error ? [] : ((data ?? []) as Deplacement[]);
}
