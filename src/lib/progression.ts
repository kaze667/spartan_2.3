import { getExerciseMeta } from './exerciseMeta';
import { dateLocale, ajouterJours } from './dates';

// ─────────────────────────────────────────────────────────────────────────────
// SURCHARGE PROGRESSIVE AUTOMATIQUE
//
// Calcule la charge visée pour un exercice à partir des séances enregistrées
// (séance guidée ou saisie manuelle). C'est une progression "double" simple,
// celle que l'on retrouve dans la plupart des méthodes éprouvées pour les
// pratiquants débutants à intermédiaires :
//   - Dernière séance complète et aucune série jugée dure : on monte d'un
//     palier (5 kg sur les gros mouvements du bas du corps à la barre,
//     2,5 kg sur les autres mouvements à la barre, 2 kg aux haltères,
//     1 kg sur les machines et isolations).
//   - Séance incomplète ou au moins une série dure : on garde la charge.
//   - Trois séances de suite à la même charge (ou moins) sans réussir :
//     décharge à environ 90 %, puis on remonte. Une stagnation de trois
//     séances est le signal classique de fatigue accumulée.
//   - Plus de trois semaines sans l'exercice : reprise à 90 %.
// Les séances allégées ne comptent ni pour monter ni pour décharger : elles
// ne reflètent pas la forme normale.
// ─────────────────────────────────────────────────────────────────────────────

export type Ressenti = 'facile' | 'correct' | 'dur';

export interface SerieLog {
  kg: number | null;
  /** Répétitions réellement faites (séance guidée, depuis décembre 2026). */
  reps?: number | null;
  ressenti?: Ressenti;
}

export interface SeanceLog {
  date: string;              // AAAA-MM-JJ
  weight: number | null;     // charge principale de la séance
  completed: boolean | null; // null : inconnu (ancienne saisie manuelle)
  allegee?: boolean;
  rpe?: number | null;
  series?: SerieLog[];
  /** Bas de la fourchette de répétitions visée ce jour-là. */
  repsObjectif?: number | null;
  /** Haut de la fourchette (double progression : on monte la charge quand
   * toutes les séries l'atteignent). */
  repsHaut?: number | null;
}

export type TypeObjectif = 'premiere' | 'hausse' | 'maintien' | 'decharge' | 'reprise' | 'baisse' | 'plafond';

export interface Objectif {
  kg: number | null;
  type: TypeObjectif;
  raison: string;
  palier: number;
}

const BAS_DU_CORPS = new Set(['Quadriceps', 'Ischio-jambiers', 'Fessiers']);

// Femmes : à la barre, palier divisé par deux (2,5 kg sur les gros
// mouvements du bas du corps, 1,25 kg ailleurs). Les charges de départ sont
// en moyenne plus basses, surtout pour le haut du corps : +2,5 kg sur un
// développé à 30 kg, c'est +8 %, une marche trop haute pour progresser
// séance après séance. Les haltères gardent 2 kg : c'est l'écart réel entre
// deux paires dans une salle.
export function palierDeCharge(name: string, sexe?: string | null): number {
  const meta = getExerciseMeta(name);
  const n = name.toLowerCase();
  if (/halt[eè]re|kettlebell/.test(n)) return 2;
  if (meta.tier === 'lourde') {
    const basDuCorps = meta.primary.some(m => BAS_DU_CORPS.has(m));
    const palier = basDuCorps && meta.role === 'principal' ? 5 : 2.5;
    return sexe === 'femme' ? palier / 2 : palier;
  }
  return 1;
}

function arrondir(kg: number, palier: number): number {
  const pas = palier === 1.25 ? 1.25 : palier >= 2.5 ? 2.5 : palier >= 2 ? 1 : 0.5;
  return Math.max(0, Math.round(kg / pas) * pas);
}

function fmt(kg: number): string {
  return Number.isInteger(kg) ? String(kg) : String(kg).replace('.', ',');
}

function joursEntre(a: string, b: string): number {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 86_400_000);
}

function reussie(s: SeanceLog): boolean {
  if (s.completed === false) return false;
  if (s.series?.some(x => x.ressenti === 'dur')) return false;
  // Une série sous le bas de la fourchette (6 reps pour un objectif de 8-10)
  // veut dire que la charge était trop lourde : pas de hausse.
  if (s.repsObjectif && s.series?.some(x => typeof x.reps === 'number' && x.reps < s.repsObjectif!)) return false;
  if (s.rpe !== null && s.rpe !== undefined && s.rpe >= 9) return false;
  return true;
}

export function objectifDeCharge(name: string, historique: SeanceLog[], aujourdhui = dateLocale(), sexe?: string | null): Objectif {
  const palier = palierDeCharge(name, sexe);
  const valides = historique
    .filter(s => s.weight !== null && s.weight !== undefined && s.weight > 0 && !s.allegee)
    .sort((a, b) => b.date.localeCompare(a.date));

  if (valides.length === 0) {
    return { kg: null, type: 'premiere', palier, raison: 'Première fois : prends une charge qui te laisse la réserve indiquée, puis note-la.' };
  }

  const derniere = valides[0];
  const kg = derniere.weight as number;

  // Reprise après une pause : plus elle est longue, plus on repart bas
  // (environ 10 % de force perdue en 2 à 4 semaines, plus au-delà).
  const pause = joursEntre(derniere.date, aujourdhui);
  if (pause > 14) {
    const pct = pause > 56 ? 0.7 : pause > 28 ? 0.8 : 0.9;
    const cible = arrondir(kg * pct, palier);
    const duree = pause > 56 ? 'Plus de 8 semaines' : pause > 28 ? 'Plus de 4 semaines' : 'Plus de 2 semaines';
    return { kg: cible, type: 'reprise', palier, raison: `${duree} sans cet exercice : reprise à ${fmt(cible)} kg (${Math.round(pct * 100)} %).` };
  }

  const trois = valides.slice(0, 3);
  if (trois.length === 3 && trois.every(s => (s.weight as number) <= (trois[2].weight as number)) && trois.every(s => !reussie(s))) {
    const cible = arrondir(kg * 0.9, palier);
    return { kg: cible, type: 'decharge', palier, raison: `3 séances sans réussir à ${fmt(kg)} kg : décharge à ${fmt(cible)} kg, puis on remonte.` };
  }

  // Répétitions réellement notées (séance guidée) : double progression.
  // On ajoute d'abord des répétitions, et la charge monte quand chaque série
  // atteint le haut de la fourchette. Deux séances de suite avec une série
  // sous le bas : la charge est trop lourde, on la baisse un peu.
  const repsNotees = (s: SeanceLog) => !!s.series?.length && s.series.every(x => typeof x.reps === 'number');
  const sousLeBas = (s: SeanceLog) => !!s.repsObjectif && !!s.series?.some(x => typeof x.reps === 'number' && x.reps < s.repsObjectif!);
  if (repsNotees(derniere) && sousLeBas(derniere) && valides[1] && valides[1].weight === kg && sousLeBas(valides[1])) {
    const cible = arrondir(kg * 0.95, palier);
    if (cible < kg) {
      return { kg: cible, type: 'baisse', palier, raison: `Deux séances sous ${derniere.repsObjectif} répétitions à ${fmt(kg)} kg : on passe à ${fmt(cible)} kg pour retrouver la bonne fourchette.` };
    }
  }
  if (repsNotees(derniere) && derniere.repsHaut && reussie(derniere) && derniere.series!.some(x => (x.reps as number) < derniere.repsHaut!)) {
    return { kg, type: 'maintien', palier, raison: `On garde ${fmt(kg)} kg : vise ${derniere.repsHaut} répétitions sur chaque série, la charge montera ensuite.` };
  }

  if (reussie(derniere)) {
    const cible = arrondir(kg + palier, palier);
    const detail = derniere.completed === null ? 'dernière fois' : 'dernière séance réussie';
    return { kg: cible, type: 'hausse', palier, raison: `${fmt(kg)} kg ${detail} : on passe à ${fmt(cible)} kg (+${fmt(palier)}).` };
  }

  const pourquoi = derniere.completed === false ? 'séance incomplète' : 'séries difficiles';
  return { kg, type: 'maintien', palier, raison: `Dernière fois à ${fmt(kg)} kg, ${pourquoi} : on garde ${fmt(kg)} kg.` };
}

// ── Échauffement guidé ─────────────────────────────────────────────────────
// Montée en charge avant le premier exercice de base : 50 % × 8, 70 % × 5,
// 85 % × 2 de la charge de travail (la dernière série seulement au-delà de
// 40 kg). Charges arrondies, jamais sous la barre à vide pour les exercices
// à la barre.

export interface SerieEchauffement { pct: number; reps: number; kg: number }

export function seriesEchauffement(name: string, chargeTravail: number | null, sexe?: string | null): SerieEchauffement[] {
  if (!chargeTravail || chargeTravail < 10) return [];
  const palier = palierDeCharge(name, sexe);
  const barre = palierDeCharge(name) >= 2.5;
  const plan = chargeTravail > 40 ? [[0.5, 8], [0.7, 5], [0.85, 2]] : [[0.5, 8], [0.75, 4]];
  const out: SerieEchauffement[] = [];
  for (const [pct, reps] of plan) {
    let kg = arrondir(chargeTravail * pct, palier);
    if (barre) kg = Math.max(20, kg);
    if (kg >= chargeTravail) continue;
    if (out.length && out[out.length - 1].kg === kg) continue;
    out.push({ pct, reps, kg });
  }
  return out;
}

// ── Bilan de forme avant séance ────────────────────────────────────────────
// Trois questions, chaque réponse vaut 0 (bien), 1 (moyen) ou 2 (mal).
// On propose la séance allégée si le total atteint 3, ou si l'énergie est
// au plus bas. Les seuils restent volontairement prudents : c'est une
// suggestion, la personne garde la main.

export interface BilanForme { sommeil: 0 | 1 | 2; courbatures: 0 | 1 | 2; energie: 0 | 1 | 2 }

export function conseillerAllegee(b: BilanForme): boolean {
  return b.sommeil + b.courbatures + b.energie >= 3 || b.energie === 2;
}

// ── Tendance de forme sur plusieurs séances ─────────────────────────────────
// Un mauvais jour se gère avec une séance allégée. Trois mauvais bilans de
// suite en deux semaines, c'est plutôt de la fatigue qui s'accumule : on
// propose une semaine de décharge (toutes les séances en version allégée).

export interface BilanDate { date: string; bilan: BilanForme }

export const DUREE_DECHARGE_JOURS = 7;

export function proposerDecharge(bilans: BilanDate[], aujourdhui: string): { proposer: boolean; mauvais: number; recents: number } {
  const limite = ajouterJours(aujourdhui, -14);
  const parDate = new Map<string, BilanForme>();
  for (const b of bilans) if (b.date.slice(0, 10) >= limite && !parDate.has(b.date)) parDate.set(b.date, b.bilan);
  const derniers = [...parDate.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 3);
  const mauvais = derniers.filter(([, b]) => conseillerAllegee(b)).length;
  return { proposer: derniers.length >= 3 && mauvais === 3, mauvais, recents: derniers.length };
}

const CLE_DECHARGE = 'spartan_decharge_jusqua';

/** Date de fin (incluse) de la décharge en cours, ou null. */
export function dechargeEnCours(aujourdhui: string): string | null {
  try {
    const fin = localStorage.getItem(CLE_DECHARGE);
    return fin && fin >= aujourdhui ? fin : null;
  } catch {
    return null;
  }
}

export function demarrerDecharge(aujourdhui: string): string {
  const iso = ajouterJours(aujourdhui, DUREE_DECHARGE_JOURS - 1);
  try { localStorage.setItem(CLE_DECHARGE, iso); } catch { /* stockage indisponible : la décharge vaut pour cette séance */ }
  return iso;
}

export function arreterDecharge(): void {
  try { localStorage.removeItem(CLE_DECHARGE); } catch { /* rien à faire */ }
}
