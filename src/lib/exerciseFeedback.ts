import { supabase } from './supabase';

export async function reportExercise(userId: string, exerciseName: string, reason: string): Promise<void> {
  const { error } = await supabase.from('exercise_feedback').insert({
    user_id: userId,
    exercise_name: exerciseName,
    reason: reason.slice(0, 300),
  });
  if (error) throw new Error(error.message);
}

// ── Exercises to automatically avoid in future generated programs ──────────
// Distinct from reportExercise above: that's a one-way report log with no
// effect on generation. This list is actually read back by creerProgramme
// (programTemplates.ts) at generation time to substitute or drop each
// listed exercise.

export interface ExcludedExercise {
  exercise_name: string;
  reason: string | null;
}

export async function fetchExcludedExercises(userId: string): Promise<ExcludedExercise[]> {
  const { data, error } = await supabase
    .from('excluded_exercises')
    .select('exercise_name, reason')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function addExcludedExercise(userId: string, exerciseName: string, reason = ''): Promise<void> {
  const { error } = await supabase
    .from('excluded_exercises')
    .upsert(
      { user_id: userId, exercise_name: exerciseName, reason: reason.slice(0, 300) || null },
      { onConflict: 'user_id,exercise_name' }
    );
  if (error) throw new Error(error.message);
}

export async function removeExcludedExercise(userId: string, exerciseName: string): Promise<void> {
  const { error } = await supabase
    .from('excluded_exercises')
    .delete()
    .eq('user_id', userId)
    .eq('exercise_name', exerciseName);
  if (error) throw new Error(error.message);
}