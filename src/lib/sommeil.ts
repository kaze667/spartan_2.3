import { ajouterJours } from './dates';

// Suivi du sommeil : une ligne par nuit, datée du matin du réveil (la nuit
// du lundi au mardi est notée le mardi). Durée en heures, au demi-heure
// près, et une qualité ressentie de 1 (mauvaise) à 3 (bonne).

export interface NuitSommeil {
  log_date: string;
  hours: number;
  quality: number | null;
  /** Heures de coucher et de lever, « HH:MM » (null pour les nuits notées en durée seule). */
  bedtime?: string | null;
  wake_time?: string | null;
  /** Bilan du matin : 0 bien, 1 moyen, 2 mauvais. */
  energy?: number | null;
  soreness?: number | null;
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

// ── Suivi détaillé ──────────────────────────────────────────────────────────

const enMinutes = (hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + (m || 0); };
const enHeure = (min: number) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

/** Durée en heures entre le coucher et le lever (passage de minuit
 * compris), arrondie au quart d'heure. */
export function dureeNuit(coucher: string, lever: string): number {
  const d = (enMinutes(lever) - enMinutes(coucher) + 1440) % 1440;
  return Math.round(d / 15) / 4;
}

/** Dette de sommeil sur les `jours` dernières nuits notées : somme de ce
 * qui manque face au besoin, moins les nuits plus longues qui rattrapent
 * (jamais négative). Les nuits non notées ne comptent pas. */
export function detteSommeil(nuits: NuitSommeil[], besoin: number, aujourdhui: string, jours = 7): { heures: number; nuits: number } {
  const debut = ajouterJours(aujourdhui, -(jours - 1));
  const dedans = nuits.filter(n => n.log_date >= debut && n.log_date <= aujourdhui && n.hours > 0);
  const total = dedans.reduce((s, n) => s + (besoin - n.hours), 0);
  return { heures: Math.max(0, Math.round(total * 4) / 4), nuits: dedans.length };
}

// Les heures de coucher passent minuit : on les ramène autour de minuit
// (de 18 h à 6 h le lendemain devient -360 à +360) pour pouvoir les moyenner.
const autourDeMinuit = (hhmm: string) => { const m = enMinutes(hhmm); return m >= 18 * 60 ? m - 1440 : m; };

/** Régularité des couchers sur 14 jours : heure moyenne et écart moyen à
 * cette heure, en minutes. null sous 4 nuits avec heure de coucher. */
export function regulariteCoucher(nuits: NuitSommeil[], aujourdhui: string, jours = 14): { moyenne: string; ecartMinutes: number; nuits: number } | null {
  const debut = ajouterJours(aujourdhui, -(jours - 1));
  const m = nuits.filter(n => n.bedtime && n.log_date >= debut && n.log_date <= aujourdhui).map(n => autourDeMinuit(n.bedtime as string));
  if (m.length < 4) return null;
  const moy = m.reduce((a, b) => a + b, 0) / m.length;
  const ecart = m.reduce((a, b) => a + Math.abs(b - moy), 0) / m.length;
  return { moyenne: enHeure(moy), ecartMinutes: Math.round(ecart), nuits: m.length };
}

/** Décalage du week-end : écart entre le milieu de nuit des nuits de
 * vendredi et samedi (réveil samedi et dimanche) et celui des autres nuits,
 * sur 28 jours. Positif quand le week-end est plus tardif. */
export function decalageWeekend(nuits: NuitSommeil[], aujourdhui: string, jours = 28): number | null {
  const debut = ajouterJours(aujourdhui, -(jours - 1));
  const milieu = (n: NuitSommeil) => { const c = autourDeMinuit(n.bedtime as string); return c + (n.hours * 60) / 2; };
  const avec = nuits.filter(n => n.bedtime && n.log_date >= debut && n.log_date <= aujourdhui);
  const jourSemaine = (d: string) => new Date(d + 'T12:00:00').getDay();
  const we = avec.filter(n => [0, 6].includes(jourSemaine(n.log_date))).map(milieu);
  const sem = avec.filter(n => ![0, 6].includes(jourSemaine(n.log_date))).map(milieu);
  if (we.length < 2 || sem.length < 3) return null;
  const moy = (t: number[]) => t.reduce((a, b) => a + b, 0) / t.length;
  return Math.round(moy(we) - moy(sem));
}

export const duree = (minutes: number) => {
  const h = Math.floor(Math.abs(minutes) / 60), m = Math.abs(minutes) % 60;
  return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : `${m} min`;
};
