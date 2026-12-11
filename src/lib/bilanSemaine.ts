import { getExerciseMeta } from './exerciseMeta';
import { ajouterJours } from './dates';
import type { VolumeMuscle } from './exerciseMeta';

// Bilan de la semaine (depuis lundi, ou des 7 derniers jours) : séances faites face au programme, séries par
// muscle, records battus (max estimé sur une répétition supérieur à tout
// ce qui précède), et un conseil pour la semaine suivante.

export interface PerfBilan {
  exercise_name: string;
  training_date: string;
  weight_kg: number | null;
  sets_reps?: string | null;
  target_sets?: number | null;
  sets_data?: { series?: { kg: number | null; reps?: number | null; ressenti?: string }[]; allegee?: boolean } | null;
}

export interface BilanSemaine {
  debut: string;
  fin: string;
  seancesFaites: number;
  seancesPrevues: number;
  series: Partial<Record<VolumeMuscle, number>>;
  records: { exercice: string; kg: number }[];
  conseil: string;
}

/** Max estimé sur une répétition (Epley, répétitions plafonnées à 12). */
export function maxEstime(kg: number, reps: number | null | undefined): number {
  if (!reps || reps <= 1) return kg;
  return Math.round(kg * (1 + Math.min(reps, 12) / 30) * 10) / 10;
}

export function meilleurDeLaSeance(p: PerfBilan): number {
  const series = (p.sets_data?.series ?? []).filter(x => x.kg && typeof x.reps === 'number');
  if (series.length) return Math.max(...series.map(x => maxEstime(x.kg as number, x.reps)));
  if (!p.weight_kg) return 0;
  const m = p.sets_reps?.match(/[×x]\s*(\d+)/);
  return maxEstime(p.weight_kg, m ? Number(m[1]) : null);
}

function nbSeries(p: PerfBilan): number {
  return p.sets_data?.series?.length || p.target_sets || Number(p.sets_reps?.match(/^(\d+)/)?.[1] ?? 1);
}

/** `debut` : premier jour compté (par défaut les 7 derniers jours). */
export function calculerBilan(perfs: PerfBilan[], seancesPrevues: number, aujourdhui: string, debut = ajouterJours(aujourdhui, -6)): BilanSemaine {
  const semaine = perfs.filter(p => p.training_date >= debut && p.training_date <= aujourdhui);
  const avant = perfs.filter(p => p.training_date < debut);

  const series: Partial<Record<VolumeMuscle, number>> = {};
  for (const p of semaine) {
    const n = nbSeries(p);
    const meta = getExerciseMeta(p.exercise_name);
    for (const m of meta.primary) series[m] = (series[m] ?? 0) + n;
    for (const m of meta.secondary) series[m] = (series[m] ?? 0) + n * 0.5;
  }

  const records: { exercice: string; kg: number }[] = [];
  const noms = [...new Set(semaine.map(p => p.exercise_name))];
  for (const nom of noms) {
    const passe = avant.filter(p => p.exercise_name === nom).map(meilleurDeLaSeance);
    if (passe.length === 0) continue; // première fois : rien à battre
    const record = Math.max(...passe);
    const cetteSemaine = Math.max(...semaine.filter(p => p.exercise_name === nom).map(meilleurDeLaSeance));
    if (cetteSemaine > record) records.push({ exercice: nom, kg: cetteSemaine });
  }
  records.sort((a, b) => b.kg - a.kg);

  const seancesFaites = new Set(semaine.map(p => p.training_date)).size;
  const allegees = semaine.filter(p => p.sets_data?.allegee).length;

  let conseil: string;
  if (seancesPrevues > 0 && seancesFaites === 0) {
    conseil = 'Aucune séance cette semaine. Reprends avec la séance du jour, même en version allégée : la régularité compte plus que la séance parfaite.';
  } else if (seancesPrevues > 0 && seancesFaites < seancesPrevues) {
    conseil = `${seancesPrevues - seancesFaites} séance${seancesPrevues - seancesFaites > 1 ? 's' : ''} manquée${seancesPrevues - seancesFaites > 1 ? 's' : ''}. Si c'est souvent le cas, un programme avec un jour de moins sera plus facile à tenir.`;
  } else if (allegees > semaine.length / 2) {
    conseil = 'Beaucoup de séances allégées : la fatigue s\'accumule peut-être. Soigne le sommeil, et accepte une semaine de décharge si ça continue.';
  } else if (records.length > 0) {
    conseil = 'Semaine complète avec des records : continue comme ça, les charges proposées vont suivre.';
  } else {
    conseil = 'Semaine complète. Pas de record cette fois : c\'est normal, la progression se fait par paliers.';
  }

  return { debut, fin: aujourdhui, seancesFaites, seancesPrevues, series, records, conseil };
}
