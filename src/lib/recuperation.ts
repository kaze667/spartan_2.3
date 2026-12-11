// Score de récupération du jour, sur 100.
//
// Cinq éléments, chacun ramené entre 0 et 1, puis pondérés :
//   nuit         35  durée de la nuit face au besoin (60 % du besoin ou
//                    moins donne 0, 100 % donne 1), un peu baissée si la
//                    nuit a été jugée mauvaise
//   dette        15  dette de sommeil sur 7 jours (0 h donne 1, 7 h ou plus 0)
//   énergie      20  bilan du matin
//   courbatures  15  bilan du matin
//   charge       15  rapport charge aiguë / chronique (lib/charge.ts)
// Un élément inconnu (nuit pas notée, pas encore d'historique) est retiré
// et les autres gardent leurs proportions. Sans nuit ni bilan, pas de score.
//
// Trois zones et leur effet sur la séance :
//   70 et plus  prêt     séance normale
//   45 à 69     moyen    pas de hausse de charge aujourd'hui
//   moins de 45 bas      version allégée choisie par défaut

export type ZoneRecuperation = 'pret' | 'moyen' | 'bas';

export interface EntreesRecuperation {
  heuresNuit?: number | null;
  qualite?: number | null;
  besoin: number;
  detteHeures?: number | null;
  energie?: number | null;
  courbatures?: number | null;
  /** Rapport charge aiguë / chronique, null sans historique suffisant. */
  rapportCharge?: number | null;
}

export interface ScoreRecuperation {
  score: number;
  zone: ZoneRecuperation;
  /** Ce qui tire le score vers le bas, du plus lourd au plus léger. */
  freins: string[];
}

const borne = (x: number) => Math.min(1, Math.max(0, x));
const BILAN = [1, 0.6, 0.15];

export function scoreRecuperation(e: EntreesRecuperation): ScoreRecuperation | null {
  const parts: { poids: number; valeur: number; frein: string }[] = [];
  if (e.heuresNuit != null && e.heuresNuit > 0) {
    let v = borne((e.heuresNuit / e.besoin - 0.6) / 0.4);
    if (e.qualite === 1) v *= 0.8;
    parts.push({ poids: 35, valeur: v, frein: e.qualite === 1 && v > 0.8 ? 'nuit de mauvaise qualité' : 'nuit courte' });
  }
  if (e.detteHeures != null) parts.push({ poids: 15, valeur: borne(1 - e.detteHeures / 7), frein: 'dette de sommeil' });
  if (e.energie != null) parts.push({ poids: 20, valeur: BILAN[e.energie] ?? 1, frein: e.energie === 2 ? 'énergie à plat' : 'énergie moyenne' });
  if (e.courbatures != null) parts.push({ poids: 15, valeur: [1, 0.65, 0.2][e.courbatures] ?? 1, frein: e.courbatures === 2 ? 'fortes courbatures' : 'courbatures légères' });
  if (!parts.some(p => p.poids === 35 || p.poids === 20)) return null;
  if (e.rapportCharge != null) {
    const r = e.rapportCharge;
    parts.push({ poids: 15, valeur: r <= 1.3 ? 1 : r <= 1.5 ? 0.6 : 0.25, frein: 'charge d\'entraînement en forte hausse' });
  }
  const total = parts.reduce((s, p) => s + p.poids, 0);
  const score = Math.round(parts.reduce((s, p) => s + p.poids * p.valeur, 0) / total * 100);
  const freins = parts
    .filter(p => p.valeur < 0.75)
    .sort((a, b) => b.poids * (1 - b.valeur) - a.poids * (1 - a.valeur))
    .map(p => p.frein);
  return { score, zone: score >= 70 ? 'pret' : score >= 45 ? 'moyen' : 'bas', freins };
}

export const LIBELLE_ZONE: Record<ZoneRecuperation, string> = {
  pret: 'Prêt pour une séance normale',
  moyen: "Charges gardées aujourd'hui, pas de hausse",
  bas: 'Version allégée conseillée',
};

export const COULEUR_ZONE: Record<ZoneRecuperation, string> = {
  pret: '#4de8ff',
  moyen: '#e0c080',
  bas: '#e0a060',
};
