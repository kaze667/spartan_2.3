import { ajouterJours } from './dates';

// Calendrier de régularité : une colonne par semaine (lundi en haut), une
// case par jour, colorée les jours d'entraînement.

export interface CaseJour { date: string; fait: boolean; futur: boolean }

function lundiDe(iso: string): string {
  const j = new Date(iso + 'T12:00:00').getDay(); // 0 dimanche
  return ajouterJours(iso, -((j + 6) % 7));
}

export function grilleRegularite(dates: Iterable<string>, aujourdhui: string, semaines = 16): CaseJour[][] {
  const faits = new Set(dates);
  const premierLundi = ajouterJours(lundiDe(aujourdhui), -7 * (semaines - 1));
  return Array.from({ length: semaines }, (_, s) =>
    Array.from({ length: 7 }, (_, j) => {
      const date = ajouterJours(premierLundi, s * 7 + j);
      return { date, fait: faits.has(date), futur: date > aujourdhui };
    }));
}

export interface StatsRegularite { jours: number; semainesActives: number; meilleureSuite: number; suiteEnCours: number }

/** Semaines actives : au moins une séance. Suites de semaines actives
 * consécutives, la semaine en cours ne casse pas la suite tant qu'elle
 * n'est pas finie. */
export function statsRegularite(grille: CaseJour[][]): StatsRegularite {
  const actives = grille.map(sem => sem.some(c => c.fait));
  let meilleure = 0, courante = 0;
  for (const a of actives) { courante = a ? courante + 1 : 0; meilleure = Math.max(meilleure, courante); }
  let enCours = 0;
  for (let i = actives.length - 1; i >= 0; i--) {
    if (actives[i]) enCours++;
    else if (i === actives.length - 1) continue; // semaine en cours pas encore faite
    else break;
  }
  return { jours: grille.flat().filter(c => c.fait).length, semainesActives: actives.filter(Boolean).length, meilleureSuite: meilleure, suiteEnCours: enCours };
}
