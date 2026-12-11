import { supabase } from './supabase';
import { replaceExerciseAcrossProgram, type Semaine } from './programTemplates';

/** Remplace un exercice dans toutes les séances du programme actif, sans
 * créer de nouvelle version (même effet que le remplacement « pour toujours »
 * de la séance guidée). Renvoie false si rien n'a pu être enregistré. */
export async function remplacerDansProgrammeActif(userId: string, ancien: string, nouveau: string): Promise<boolean> {
  const { data, error } = await supabase.from('training_programs').select('id, program_data')
    .eq('user_id', userId).eq('is_active', true).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error || !data) return false;
  const pd = data.program_data as { weeks?: Semaine[] };
  const weeks = replaceExerciseAcrossProgram(pd.weeks ?? [], ancien, nouveau);
  const { error: e2 } = await supabase.from('training_programs').update({ program_data: { ...pd, weeks } }).eq('id', data.id).eq('user_id', userId);
  return !e2;
}
