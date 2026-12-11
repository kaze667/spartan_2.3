import { ajouterJours } from './dates';
import type { PerfBilan } from './bilanSemaine';

// Charge d'entraînement aiguë / chronique.
//
// La charge d'un jour est le nombre de séries de travail faites, chacune
// pondérée par son ressenti (facile 0,8, correct 1, dur 1,25). Les kilos ne
// servent pas ici : ils ne disent rien pour les exercices au poids du corps
// et pas grand-chose d'un exercice à l'autre.
//
// Charge aiguë : les 7 derniers jours. Charge chronique : la moyenne par
// semaine des 28 derniers jours. Le rapport des deux dit si la semaine en
// cours monte vite par rapport à l'habitude :
//   moins de 0,8   semaine plus légère que d'habitude
//   0,8 à 1,3      zone habituelle
//   1,3 à 1,5      hausse marquée, à surveiller
//   plus de 1,5    hausse brutale, le moment où les blessures arrivent le plus
// Pas de rapport avant 3 semaines d'historique.

type PerfCharge = PerfBilan;

const POIDS: Record<string, number> = { facile: 0.8, correct: 1, dur: 1.25 };

export function chargeParJour(perfs: PerfCharge[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const p of perfs) {
    const series = p.sets_data?.series;
    const c = series?.length
      ? series.reduce((s, x) => s + (POIDS[x.ressenti ?? 'correct'] ?? 1), 0)
      : (p.target_sets ?? 0);
    m.set(p.training_date, (m.get(p.training_date) ?? 0) + c);
  }
  return m;
}

export interface RapportCharge {
  aigue: number;
  chronique: number;
  rapport: number | null;
  zone: 'legere' | 'habituelle' | 'hausse' | 'brutale' | null;
}

export function rapportCharge(perfs: PerfCharge[], aujourdhui: string): RapportCharge {
  const parJour = chargeParJour(perfs);
  const somme = (jours: number) => {
    let s = 0;
    for (let i = 0; i < jours; i++) s += parJour.get(ajouterJours(aujourdhui, -i)) ?? 0;
    return s;
  };
  const aigue = Math.round(somme(7) * 10) / 10;
  const chronique = Math.round(somme(28) / 4 * 10) / 10;
  const premiere = [...parJour.keys()].sort()[0];
  const assez = premiere !== undefined && premiere <= ajouterJours(aujourdhui, -20) && chronique > 0;
  const rapport = assez ? Math.round(aigue / chronique * 100) / 100 : null;
  const zone = rapport === null ? null : rapport < 0.8 ? 'legere' : rapport <= 1.3 ? 'habituelle' : rapport <= 1.5 ? 'hausse' : 'brutale';
  return { aigue, chronique, rapport, zone };
}

export const LIBELLE_CHARGE: Record<NonNullable<RapportCharge['zone']>, string> = {
  legere: 'Semaine plus légère que ton habitude',
  habituelle: 'Charge dans ta zone habituelle',
  hausse: 'Hausse marquée de ta charge, à surveiller',
  brutale: "Hausse brutale de ta charge. C'est là que les blessures arrivent le plus : allège ou ajoute un jour de repos",
};
