import { ajouterJours } from './dates';

// Suivi du sommeil : une ligne par nuit, datée du matin du réveil (la nuit
// du lundi au mardi est notée le mardi). Durée en heures, au demi-heure
// près, et une qualité ressentie de 1 (mauvaise) à 3 (bonne).

export interface NuitSommeil {
  log_date: string;
  hours: number;
  quality: number | null;
}

export const QUALITES = [
  { v: 1, label: 'Mauvaise' },
  { v: 2, label: 'Correcte' },
  { v: 3, label: 'Bonne' },
] as const;

/** Moyenne des nuits notées sur les `jours` derniers jours (aujourd'hui
 * compris), arrondie au dixième. null si aucune nuit notée. */
export function moyenneSommeil(nuits: NuitSommeil[], aujourdhui: string, jours = 7): number | null {
  const debut = ajouterJours(aujourdhui, -(jours - 1));
  const dedans = nuits.filter(n => n.log_date >= debut && n.log_date <= aujourdhui && n.hours > 0);
  if (!dedans.length) return null;
  return Math.round(dedans.reduce((s, n) => s + Number(n.hours), 0) / dedans.length * 10) / 10;
}

/** Les `jours` dernières dates (la plus ancienne d'abord) avec la nuit
 * notée ce jour-là, ou null. */
export function derniersJours(nuits: NuitSommeil[], aujourdhui: string, jours = 7): { date: string; nuit: NuitSommeil | null }[] {
  const parDate = new Map(nuits.map(n => [n.log_date, n]));
  return Array.from({ length: jours }, (_, i) => {
    const date = ajouterJours(aujourdhui, i - (jours - 1));
    return { date, nuit: parDate.get(date) ?? null };
  });
}

export const heures = (h: number) => `${String(h).replace('.', ',')} h`;

export interface ContexteForme {
  aujourdhui: string;
  heure: number;
  nuits: NuitSommeil[];
  seanceAujourdhui: boolean;
  /** Jours des 7 derniers jours où au moins un repas a été noté. */
  joursAvecRepas: string[];
}

export interface AlerteForme {
  type: 'sommeil' | 'repas';
  message: string;
  allegee: boolean;
}

/**
 * Alerte du jour sur l'accueil, la plus importante seulement.
 * Nuit courte un jour de séance : proposer la version allégée.
 * Dette de sommeil sur la semaine : prévenir que les charges vont stagner.
 * Repas : seulement pour qui note ses repas d'habitude (au moins 3 jours
 * sur 7), un jour de séance, à partir de 13 h, rien noté aujourd'hui.
 */
export function alerteForme(c: ContexteForme): AlerteForme | null {
  const cetteNuit = c.nuits.find(n => n.log_date === c.aujourdhui);
  if (c.seanceAujourdhui && cetteNuit && cetteNuit.hours < 6) {
    return {
      type: 'sommeil',
      allegee: true,
      message: `Nuit courte (${heures(cetteNuit.hours)}). Fais la séance en version allégée, ou décale-la si tu te sens vidé.`,
    };
  }
  const moyenne = moyenneSommeil(c.nuits, c.aujourdhui);
  const notees = c.nuits.filter(n => n.log_date >= ajouterJours(c.aujourdhui, -6) && n.log_date <= c.aujourdhui).length;
  if (moyenne !== null && notees >= 3 && moyenne < 6.5) {
    return {
      type: 'sommeil',
      allegee: false,
      message: `${heures(moyenne)} de sommeil en moyenne cette semaine. En dessous de 7 h, la récupération ralentit et les charges risquent de stagner.`,
    };
  }
  const debut = ajouterJours(c.aujourdhui, -6);
  const joursSuivis = new Set(c.joursAvecRepas.filter(d => d >= debut && d < c.aujourdhui)).size;
  if (c.seanceAujourdhui && c.heure >= 13 && joursSuivis >= 3 && !c.joursAvecRepas.includes(c.aujourdhui)) {
    return {
      type: 'repas',
      allegee: false,
      message: "Aucun repas noté aujourd'hui alors que tu as séance. Mange quelque chose 1 à 3 h avant de t'entraîner.",
    };
  }
  return null;
}
