import { meilleurDeLaSeance, type PerfBilan } from './bilanSemaine';
import { ajouterJours } from './dates';

// Objectifs personnels datés (« 100 kg au squat d'ici mars »). On compare
// au max estimé sur une répétition (meilleure série de chaque séance) et on
// estime la date d'arrivée au rythme des 8 dernières semaines (droite de
// régression sur les séances).

export interface Objectif { id: string; exercise_name: string; target_kg: number; target_date: string; created_at?: string }

export interface EtatObjectif {
  actuel: number | null;
  /** Part du chemin faite, de 0 à 1 (depuis le niveau au moment de créer l'objectif). */
  avancement: number;
  atteint: boolean;
  /** Progression récente en kg par semaine, null sans assez de séances. */
  rythme: number | null;
  /** Date d'arrivée estimée au rythme actuel, null si on ne progresse pas. */
  arrivee: string | null;
  /** Rythme nécessaire pour tenir la date, en kg par semaine. */
  rythmeNecessaire: number | null;
  verdict: 'atteint' | 'en_avance' | 'dans_les_temps' | 'en_retard' | 'pas_de_progression' | 'pas_assez_de_donnees';
}

const arrondi = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;
const jours = (a: string, b: string) => Math.round((new Date(b + 'T12:00:00').getTime() - new Date(a + 'T12:00:00').getTime()) / 86_400_000);

export function etatObjectif(o: Objectif, perfs: PerfBilan[], aujourdhui: string): EtatObjectif {
  const parJour = new Map<string, number>();
  for (const p of perfs) {
    if (p.exercise_name !== o.exercise_name || p.sets_data?.allegee) continue;
    const v = meilleurDeLaSeance(p);
    if (v > 0) parJour.set(p.training_date, Math.max(parJour.get(p.training_date) ?? 0, v));
  }
  const points = [...parJour.entries()].sort(([a], [b]) => a.localeCompare(b));
  const vide: EtatObjectif = { actuel: null, avancement: 0, atteint: false, rythme: null, arrivee: null, rythmeNecessaire: null, verdict: 'pas_assez_de_donnees' };
  if (!points.length) return vide;
  const meilleur = Math.max(...points.map(([, v]) => v));
  const actuel = points[points.length - 1][1];
  const creation = o.created_at?.slice(0, 10) ?? points[0][0];
  const depart = points.filter(([d]) => d <= creation).at(-1)?.[1] ?? points[0][1];
  const avancement = o.target_kg > depart ? Math.max(0, Math.min(1, (meilleur - depart) / (o.target_kg - depart))) : 1;
  if (meilleur >= o.target_kg) return { ...vide, actuel: arrondi(meilleur), avancement: 1, atteint: true, verdict: 'atteint' };

  const recents = points.filter(([d]) => d >= ajouterJours(aujourdhui, -56));
  const restant = Math.max(0, jours(aujourdhui, o.target_date)) / 7;
  const rythmeNecessaire = restant > 0 ? arrondi((o.target_kg - actuel) / restant) : null;
  if (recents.length < 3) return { ...vide, actuel: arrondi(actuel), avancement, rythmeNecessaire };
  // Droite de régression : kg en fonction des semaines.
  const xs = recents.map(([d]) => jours(recents[0][0], d) / 7), ys = recents.map(([, v]) => v);
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length;
  const den = xs.reduce((n, x) => n + (x - mx) ** 2, 0);
  const pente = den > 0 ? xs.reduce((n, x, i) => n + (x - mx) * (ys[i] - my), 0) / den : 0;
  const rythme = arrondi(pente, 2);
  if (pente <= 0.05) return { actuel: arrondi(actuel), avancement, atteint: false, rythme, arrivee: null, rythmeNecessaire, verdict: 'pas_de_progression' };
  const semaines = (o.target_kg - actuel) / pente;
  const arrivee = ajouterJours(aujourdhui, Math.ceil(semaines * 7));
  const marge = jours(arrivee, o.target_date);
  const verdict = marge > 14 ? 'en_avance' : marge >= 0 ? 'dans_les_temps' : 'en_retard';
  return { actuel: arrondi(actuel), avancement, atteint: false, rythme, arrivee, rythmeNecessaire, verdict };
}
