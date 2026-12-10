import { supabase } from './supabase';

// Suppression avec possibilité d'annuler : la ligne est supprimée tout de
// suite, mais on en garde une copie complète. « Annuler » la remet telle
// quelle (même identifiant). Plus rapide qu'une fenêtre de confirmation pour
// les petites suppressions (une pesée, une mesure).

export async function supprimerAvecCopie(table: string, id: string, userId: string): Promise<Record<string, unknown> | null> {
  const { data: copie, error: e1 } = await supabase.from(table).select('*').eq('id', id).eq('user_id', userId).maybeSingle();
  if (e1) throw e1;
  const { error } = await supabase.from(table).delete().eq('id', id).eq('user_id', userId);
  if (error) throw error;
  return copie;
}

export async function restaurer(table: string, copie: Record<string, unknown>): Promise<void> {
  const { error } = await supabase.from(table).insert(copie);
  if (error) throw error;
}
