import { ajouterJours, dateLocale } from './dates';
import { maxEstime, type PerfBilan } from './bilanSemaine';

// Historique des programmes : un cycle par date de départ. Une même date
// regroupe toutes les versions d'un programme (échange de séances,
// remplacement d'exercice), dont on garde la plus récente. Pour chaque
// cycle : dates, séances faites face aux séances prévues, et l'évolution du
// max estimé sur les exercices les plus pratiqués pendant le cycle.

export interface VersionProgramme {
  version: number;
  title: string | null;
  created_at: string;
  duration_weeks: number;
  is_active: boolean;
  /** Séances de la première semaine (sert à compter les séances prévues). */
  semaine1?: unknown;
}

export interface CycleProgramme {
  titre: string;
  debut: string;
  fin: string;
  actif: boolean;
  semaines: number;
  seancesPrevues: number;
  seancesFaites: number;
  progres: { exercice: string; avant: number; apres: number }[];
}

function meilleurMax(p: PerfBilan): number {
  const series = (p.sets_data?.series ?? []).filter(x => x.kg && typeof x.reps === 'number');
  if (series.length) return Math.max(...series.map(x => maxEstime(x.kg as number, x.reps)));
  if (!p.weight_kg) return 0;
  const m = p.sets_reps?.match(/[×x]\s*(\d+)/);
  return maxEstime(p.weight_kg, m ? Number(m[1]) : null);
}

export function construireHistorique(versions: VersionProgramme[], perfs: PerfBilan[], aujourdhui: string): CycleProgramme[] {
  const parDebut = new Map<string, VersionProgramme>();
  for (const v of versions) {
    const cle = v.created_at;
    const deja = parDebut.get(cle);
    if (!deja || v.version > deja.version) parDebut.set(cle, v);
  }
  const tries = [...parDebut.values()].sort((a, b) => a.created_at.localeCompare(b.created_at));

  return tries.map((v, i) => {
    const debut = dateLocale(new Date(v.created_at));
    const finPrevue = ajouterJours(debut, v.duration_weeks * 7);
    const suivant = tries[i + 1] ? dateLocale(new Date(tries[i + 1].created_at)) : null;
    // Fin exclue : le cycle s'arrête au départ du suivant, à sa fin prévue,
    // ou demain s'il est en cours.
    let fin = suivant && suivant < finPrevue ? suivant : finPrevue;
    if (fin > ajouterJours(aujourdhui, 1)) fin = ajouterJours(aujourdhui, 1);
    const jours = Math.max(0, Math.round((Date.parse(fin) - Date.parse(debut)) / 86_400_000));
    const semaines = Math.min(v.duration_weeks, Math.ceil(jours / 7));
    const parSemaine = Array.isArray(v.semaine1) ? v.semaine1.length : 0;

    const dedans = perfs.filter(p => p.training_date >= debut && p.training_date < fin);
    const parExo = new Map<string, PerfBilan[]>();
    for (const p of dedans) parExo.set(p.exercise_name, [...(parExo.get(p.exercise_name) ?? []), p]);
    const progres = [...parExo.entries()]
      .filter(([, ps]) => ps.length >= 2)
      .sort((a, b) => b[1].length - a[1].length)
      .slice(0, 3)
      .map(([exercice, ps]) => {
        const chrono = [...ps].sort((a, b) => a.training_date.localeCompare(b.training_date));
        return { exercice, avant: meilleurMax(chrono[0]), apres: Math.max(...chrono.map(meilleurMax)) };
      })
      .filter(x => x.avant > 0);

    return {
      titre: v.title || 'Programme',
      debut,
      fin: ajouterJours(fin, -1),
      actif: v.is_active,
      semaines,
      seancesPrevues: parSemaine * semaines,
      seancesFaites: new Set(dedans.map(p => p.training_date)).size,
      progres,
    };
  }).reverse();
}
