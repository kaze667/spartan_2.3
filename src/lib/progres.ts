import { maxEstime, meilleurDeLaSeance, type PerfBilan } from './bilanSemaine';
import type { SeanceLog } from './progression';

// Ce qui a bougé : la progression visible est la meilleure raison de
// revenir. Deux usages : la carte « Tes progrès » de l'accueil, et le récap
// de fin de séance (records du jour face aux séances d'avant).

export interface ProgresExercice {
  exercice: string;
  premier: number;
  dernier: number;
  /** Écart en %, arrondi au dixième. */
  gain: number;
  points: { date: string; valeur: number }[];
}

/** Les exercices qui ont le plus progressé (max estimé sur une répétition,
 * meilleure série de chaque séance), entre la première et la dernière
 * séance depuis `depuis`. Deux séances au moins, charges réelles. */
export function meilleursProgres(perfs: PerfBilan[], depuis: string, max = 3): ProgresExercice[] {
  const parExo = new Map<string, Map<string, number>>();
  for (const p of perfs) {
    if (p.training_date < depuis || p.sets_data?.allegee) continue;
    const v = meilleurDeLaSeance(p);
    if (v <= 0) continue;
    const jours = parExo.get(p.exercise_name) ?? new Map<string, number>();
    jours.set(p.training_date, Math.max(jours.get(p.training_date) ?? 0, v));
    parExo.set(p.exercise_name, jours);
  }
  const liste: ProgresExercice[] = [];
  for (const [exercice, jours] of parExo) {
    const points = [...jours.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, valeur]) => ({ date, valeur }));
    if (points.length < 2) continue;
    const premier = points[0].valeur, dernier = points[points.length - 1].valeur;
    liste.push({ exercice, premier, dernier, gain: Math.round(((dernier - premier) / premier) * 1000) / 10, points });
  }
  return liste.filter(x => x.gain > 0).sort((a, b) => b.gain - a.gain).slice(0, max);
}

export interface RecordDuJour {
  exercice: string;
  type: 'max' | 'reps';
  texte: string;
  /** Pour l'image à partager : « 40 kg × 11 » et une phrase courte. */
  chiffre: string;
  detail: string;
}

/** Records de la séance qui vient de finir : meilleur max estimé jamais
 * atteint, ou plus de répétitions qu'avant à la même charge. */
export function recordsDuJour(series: { exercice: string; kg: number | null; reps?: number }[], historiques: Record<string, SeanceLog[]>, aujourdhui: string): RecordDuJour[] {
  const records: RecordDuJour[] = [];
  const noms = [...new Set(series.map(s => s.exercice))];
  for (const exercice of noms) {
    const du = series.filter(s => s.exercice === exercice && s.kg && s.kg > 0 && typeof s.reps === 'number');
    if (!du.length) continue;
    const avant = (historiques[exercice] ?? []).filter(h => h.date < aujourdhui && !h.allegee);
    if (!avant.length) continue;
    const seriesAvant = avant.flatMap(h => (h.series ?? []).filter(x => x.kg && typeof x.reps === 'number').map(x => ({ kg: x.kg as number, reps: x.reps as number })));
    const meilleurAvant = Math.max(0, ...seriesAvant.map(x => maxEstime(x.kg, x.reps)), ...avant.map(h => h.weight ?? 0));
    const top = du.reduce((a, b) => (maxEstime(b.kg!, b.reps) > maxEstime(a.kg!, a.reps) ? b : a));
    const v = maxEstime(top.kg!, top.reps);
    const kg = String(top.kg).replace('.', ',');
    if (meilleurAvant > 0 && v > meilleurAvant) {
      records.push({ exercice, type: 'max', texte: `${kg} kg × ${top.reps}, ton meilleur niveau (max estimé ${String(v).replace('.', ',')} kg)`, chiffre: `${kg} kg × ${top.reps}`, detail: `Max estimé ${String(v).replace('.', ',')} kg, mon meilleur niveau sur cet exercice` });
      continue;
    }
    // Même charge, plus de répétitions que la meilleure série d'avant.
    const memeCharge = seriesAvant.filter(x => x.kg === top.kg);
    if (memeCharge.length) {
      const repsAvant = Math.max(...memeCharge.map(x => x.reps));
      if ((top.reps ?? 0) > repsAvant) records.push({ exercice, type: 'reps', texte: `${top.reps} répétitions à ${kg} kg, contre ${repsAvant} avant`, chiffre: `${kg} kg × ${top.reps}`, detail: `${top.reps} répétitions à cette charge, contre ${repsAvant} avant` });
    }
  }
  return records;
}
