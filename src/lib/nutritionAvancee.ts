import { ajouterJours } from './dates';
import { caloriesPourObjectif, repartirMacros } from './programNutrition';

// ── Poids lissé ─────────────────────────────────────────────────────────────
// Le poids du matin bouge de 1 à 2 kg d'un jour à l'autre avec l'eau, le sel
// et le contenu de l'intestin. Une moyenne mobile exponentielle (chaque pesée
// pèse pour 10 % par jour écoulé) donne la vraie tendance.

export interface PointPoids { date: string; kg: number; tendance: number }

const jours = (a: string, b: string) => Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 86_400_000);

export function tendancePoids(pesees: { date: string; kg: number }[]): PointPoids[] {
  const triees = [...pesees].filter(p => p.kg > 0).sort((a, b) => a.date.localeCompare(b.date));
  // Une seule pesée par jour : la dernière de la journée.
  const parJour = new Map<string, number>();
  for (const p of triees) parJour.set(p.date, p.kg);
  const out: PointPoids[] = [];
  let t: number | null = null;
  let precedente = '';
  for (const [date, kg] of parJour) {
    if (t === null) t = kg;
    else {
      const alpha = 1 - Math.pow(0.9, Math.max(1, jours(precedente, date)));
      t = t + alpha * (kg - t);
    }
    out.push({ date, kg, tendance: Math.round(t * 100) / 100 });
    precedente = date;
  }
  return out;
}

/** Vitesse de la tendance en kg par semaine sur les `nbJours` derniers jours.
 * null sans au moins 2 pesées couvrant 10 jours. */
export function vitessePoids(serie: PointPoids[], aujourdhui: string, nbJours = 21): number | null {
  const dedans = serie.filter(p => p.date >= ajouterJours(aujourdhui, -nbJours) && p.date <= aujourdhui);
  if (dedans.length < 2) return null;
  const a = dedans[0], b = dedans[dedans.length - 1];
  const ecart = jours(a.date, b.date);
  if (ecart < 10) return null;
  return Math.round((b.tendance - a.tendance) / ecart * 7 * 100) / 100;
}

// ── Dépense réelle ──────────────────────────────────────────────────────────
// Dépense = apport moyen - variation de la tendance x 7 700 kcal par kilo,
// ramenée par jour. Les journées notées sous 1 000 kcal sont jugées
// incomplètes et ignorées : un repas oublié ferait croire à un gros déficit.

export interface DepenseReelle {
  depense: number;
  apportMoyen: number;
  joursNotes: number;
  jours: number;
  variationKg: number;
  /** Assez de journées notées pour s'y fier (au moins 70 % des jours). */
  fiable: boolean;
}

export function depenseReelle(serie: PointPoids[], repasParJour: Map<string, number>, aujourdhui: string, nbJours = 28): DepenseReelle | null {
  const debut = ajouterJours(aujourdhui, -(nbJours - 1));
  const poids = serie.filter(p => p.date >= debut && p.date <= aujourdhui);
  if (poids.length < 3) return null;
  const premier = poids[0], dernier = poids[poids.length - 1];
  const duree = jours(premier.date, dernier.date);
  if (duree < 14) return null;
  const apports = [...repasParJour.entries()].filter(([d, kcal]) => d >= premier.date && d <= dernier.date && kcal >= 1000).map(([, k]) => k);
  if (apports.length < 10) return null;
  const apportMoyen = apports.reduce((a, b) => a + b, 0) / apports.length;
  const variationKg = dernier.tendance - premier.tendance;
  const depense = Math.round((apportMoyen - variationKg * 7700 / duree) / 10) * 10;
  return { depense, apportMoyen: Math.round(apportMoyen), joursNotes: apports.length, jours: duree + 1, variationKg: Math.round(variationKg * 100) / 100, fiable: apports.length >= 0.7 * (duree + 1) };
}

/** Nouveau plan à partir de la dépense réelle : mêmes règles que le calcul
 * initial (objectif, plancher de sécurité, répartition des macros). */
export function planDepuisDepense(depense: number, objectif: string, genre: string | null, poids: number, taille: number) {
  const calories = caloriesPourObjectif(depense, objectif, genre);
  return { calories, ...repartirMacros(calories, poids, taille, objectif) };
}

// ── Glucides selon le jour ─────────────────────────────────────────────────
// Plus de glucides les jours de séance, moins les jours de repos, même total
// sur la semaine. Protéines et lipides ne bougent pas. Les jours de repos ne
// descendent jamais sous 60 % de la ration habituelle de glucides.

export interface MacrosJour { calories: number; proteines: number; glucides: number; lipides: number }

export function macrosDuJour(plan: MacrosJour, jourDeSeance: boolean, seancesParSemaine: number, hausse = 0.2): MacrosJour {
  const n = Math.min(6, Math.max(0, Math.round(seancesParSemaine)));
  if (n === 0 || n === 7) return plan;
  let plus = hausse;
  let moins = plus * n / (7 - n);
  if (moins > 0.4) { moins = 0.4; plus = moins * (7 - n) / n; }
  const g = Math.round(plan.glucides * (jourDeSeance ? 1 + plus : 1 - moins));
  return { ...plan, glucides: g, calories: plan.calories + (g - plan.glucides) * 4 };
}

// ── Protéines repas par repas ──────────────────────────────────────────────
// Au-delà de 20 à 25 g par repas, l'apport en protéines suffit à lancer la
// synthèse musculaire. On vise au moins 25 g par repas principal (petit
// déjeuner, déjeuner, dîner), et la part du total quotidien sinon.

export const REPAS_PRINCIPAUX = ['petit_dejeuner', 'dejeuner', 'diner'];

export interface ProteinesRepas { slot: string; proteines: number; cible: number; manque: boolean }

export function proteinesParRepas(entrees: { meal_slot: string; protein_g: number }[], proteinesJour: number): ProteinesRepas[] {
  const cible = Math.max(25, Math.round(proteinesJour / 4));
  const parSlot = new Map<string, number>();
  for (const e of entrees) parSlot.set(e.meal_slot, (parSlot.get(e.meal_slot) ?? 0) + Number(e.protein_g));
  return REPAS_PRINCIPAUX.filter(s => parSlot.has(s)).map(slot => {
    const p = Math.round(parSlot.get(slot)!);
    return { slot, proteines: p, cible, manque: p < cible - 5 };
  });
}
