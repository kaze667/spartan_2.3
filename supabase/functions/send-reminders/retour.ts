// Rappel de retour : après 3 jours sans séance, un message écrit avec les
// vraies données de la personne (la séance qui l'attend, sa dernière charge
// sur le premier exercice de cette séance). Sans dépendance à Deno, pour
// être testé avec le reste de l'appli.

export const DELAI_RETOUR = 3;    // jours sans séance avant le premier rappel
export const ARRET_RETOUR = 21;   // au-delà, on arrête d'insister
export const ECART_RETOUR = 3;    // jours entre deux rappels de retour

export interface PerfRetour { exercise_name: string; training_date: string; weight_kg: number | null; sets_data?: { series?: { kg: number | null; reps?: number | null }[] } | null }
export interface SeanceRetour { session_type: string; exercises: { name: string }[] }

const joursEntre = (a: string, b: string) => Math.round((new Date(`${b}T12:00:00Z`).getTime() - new Date(`${a}T12:00:00Z`).getTime()) / 86_400_000);

/** Doit-on envoyer un rappel de retour aujourd'hui ? */
export function retourDu(derniereSeance: string | null, aujourdhui: string, dernierRappel: string | null): boolean {
  if (!derniereSeance) return false;
  const ecart = joursEntre(derniereSeance, aujourdhui);
  if (ecart < DELAI_RETOUR || ecart > ARRET_RETOUR) return false;
  return !dernierRappel || joursEntre(dernierRappel, aujourdhui) >= ECART_RETOUR;
}

const kg = (n: number) => String(n).replace('.', ',');

/** Texte du rappel : la séance qui attend et la dernière charge connue. */
export function messageRetour(derniereSeance: string, aujourdhui: string, seance: SeanceRetour | null, perfs: PerfRetour[]): string {
  const ecart = joursEntre(derniereSeance, aujourdhui);
  const debut = `${ecart} jours sans séance.`;
  if (!seance) return `${debut} Une séance courte suffit pour reprendre le fil.`;
  for (const ex of seance.exercises) {
    const derniere = perfs.filter(p => p.exercise_name === ex.name && (p.weight_kg ?? 0) > 0).sort((a, b) => b.training_date.localeCompare(a.training_date))[0];
    if (!derniere) continue;
    const series = (derniere.sets_data?.series ?? []).filter(s => s.kg);
    const top = series.length ? series.reduce((a, b) => ((b.kg ?? 0) > (a.kg ?? 0) ? b : a)) : null;
    const charge = top?.kg ?? derniere.weight_kg!;
    const reps = top?.reps ? ` × ${top.reps}` : '';
    return `${debut} ${seance.session_type} t'attend : la dernière fois, ${ex.name.toLowerCase()} à ${kg(charge)} kg${reps}. La version allégée suffit pour reprendre.`;
  }
  return `${debut} ${seance.session_type} t'attend. La version allégée suffit pour reprendre.`;
}
