import { ajouterJours } from './dates';
import { calculerBilan, meilleurDeLaSeance, type PerfBilan } from './bilanSemaine';
import { getVolumeTargets, ciblesAvecPointsFaibles, VOLUME_MUSCLES, type Archetype, type Level } from './programCoaching';
import type { VolumeMuscle } from './exerciseMeta';

// Analyse de l'entraînement : volume par muscle face aux fourchettes
// conseillées, et exercices qui bloquent.

// ── Volume par muscle ───────────────────────────────────────────────────────

export interface VolumeMuscleEtat {
  muscle: VolumeMuscle;
  fait: number;
  bas: number;
  haut: number;
  etat: 'sous' | 'dans' | 'au-dessus';
}

/** Séries de travail des 7 derniers jours par muscle (1 pour un muscle
 * principal, 0,5 pour un muscle secondaire), comparées aux fourchettes du
 * niveau et de l'objectif. Seuls les muscles qui ont une fourchette sont
 * jugés. */
export function volumeParMuscle(perfs: PerfBilan[], aujourdhui: string, niveau: Level, archetype: Archetype, pointsFaibles: VolumeMuscle[] = []): VolumeMuscleEtat[] {
  const series = calculerBilan(perfs, 0, aujourdhui).series;
  const cibles = ciblesAvecPointsFaibles(getVolumeTargets(niveau, archetype), pointsFaibles);
  return VOLUME_MUSCLES.filter(m => cibles[m]).map(m => {
    const [bas, haut] = cibles[m]!;
    const fait = Math.round((series[m] ?? 0) * 2) / 2;
    return { muscle: m, fait, bas, haut, etat: fait < bas ? 'sous' : fait > haut ? 'au-dessus' : 'dans' };
  });
}

// ── Exercices qui bloquent ─────────────────────────────────────────────────

export interface Stagnation {
  exercice: string;
  /** Séances faites depuis le dernier record de max estimé. */
  seancesSansRecord: number;
  record: number;
  dateRecord: string;
}

/**
 * Un exercice bloque quand ses 3 dernières séances (hors séances allégées)
 * n'ont pas dépassé le meilleur max estimé d'avant, sur les 10 dernières
 * semaines, avec au moins 5 séances au total. On compte les séances depuis
 * le dernier record pour classer du plus ancien blocage au plus récent.
 */
export function exercicesQuiBloquent(perfs: PerfBilan[], aujourdhui: string): Stagnation[] {
  const debut = ajouterJours(aujourdhui, -70);
  const parExo = new Map<string, { d: string; m: number }[]>();
  for (const p of perfs) {
    if (p.training_date < debut || p.sets_data?.allegee) continue;
    const m = meilleurDeLaSeance(p);
    if (m <= 0) continue;
    parExo.set(p.exercise_name, [...(parExo.get(p.exercise_name) ?? []), { d: p.training_date, m }]);
  }
  const out: Stagnation[] = [];
  for (const [exercice, liste] of parExo) {
    const chrono = liste.sort((a, b) => a.d.localeCompare(b.d));
    if (chrono.length < 5) continue;
    const dernieres = chrono.slice(-3);
    const avant = chrono.slice(0, -3);
    const recordAvant = Math.max(...avant.map(x => x.m));
    if (Math.max(...dernieres.map(x => x.m)) > recordAvant * 1.005) continue;
    const iRecord = chrono.findIndex(x => x.m === recordAvant);
    out.push({ exercice, seancesSansRecord: chrono.length - 1 - iRecord, record: recordAvant, dateRecord: chrono[iRecord].d });
  }
  return out.sort((a, b) => b.seancesSansRecord - a.seancesSansRecord);
}

// ── Ajustement de la série suivante ────────────────────────────────────────

export interface AjustementSerie {
  kg: number;
  raison: string;
}

const arrondir = (kg: number, palier: number) => Math.round(kg / palier) * palier;
const fmt = (kg: number) => String(Math.round(kg * 100) / 100).replace('.', ',');

/**
 * Charge proposée pour la série suivante du même exercice, d'après la série
 * qu'on vient de faire (autorégulation). null quand il faut garder la charge.
 *   facile et haut de la fourchette atteint ou dépassé : + 1 palier
 *   au moins 3 répétitions au-dessus du haut, quel que soit le ressenti : + 2 paliers
 *   dur et sous le bas de la fourchette : - 5 % (au palier près, au moins 1 palier)
 */
export function ajusterSerieSuivante(s: { kg: number | null; repsFaites: number | null; repsBas: number | null; repsHaut: number | null; ressenti?: string | null; palier?: number }): AjustementSerie | null {
  const palier = s.palier ?? 2.5;
  if (!s.kg || s.repsFaites == null || s.repsHaut == null) return null;
  const bas = s.repsBas ?? s.repsHaut;
  if (s.repsFaites >= s.repsHaut + 3) {
    return { kg: s.kg + 2 * palier, raison: `${s.repsFaites} répétitions, bien au-dessus de l'objectif : monte à ${fmt(s.kg + 2 * palier)} kg.` };
  }
  if (s.ressenti === 'facile' && s.repsFaites >= s.repsHaut) {
    return { kg: s.kg + palier, raison: `Série facile avec ${s.repsFaites} répétitions : monte à ${fmt(s.kg + palier)} kg.` };
  }
  if (s.ressenti === 'dur' && s.repsFaites < bas) {
    const kg = Math.max(palier, Math.min(s.kg - palier, arrondir(s.kg * 0.95, palier)));
    return { kg, raison: `Série dure et ${s.repsFaites} répétitions seulement : descends à ${fmt(kg)} kg pour rester dans la fourchette.` };
  }
  return null;
}
