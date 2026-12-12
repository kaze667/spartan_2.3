import { ajouterJours, dateLocale } from './dates';
import { supabase } from './supabase';
import { findTodaysSession, getFrenchDayName, type TodaysSession } from './workoutIntegration';
import { getExerciseMeta } from './exerciseMeta';
import type { Seance, Semaine } from './programTemplates';

// Séance ratée : une séance prévue un jour récent où rien n'a été noté.
// Plutôt que de la laisser en retard, l'utilisateur la décale (aujourd'hui
// si c'est un jour de repos, sinon demain), l'ajoute à la séance du jour
// (fusion) ou la laisse tomber. Le choix est gardé dans session_moves, par
// date d'origine, pour survivre aux nouvelles versions du programme.

export type ModeDeplacement = 'decaler' | 'fusionner' | 'abandonner';

export interface Deplacement {
  source_date: string;
  week_number: number;
  session_day: string;
  mode: ModeDeplacement;
  target_date: string | null;
}

export interface ProgrammeCalendrier {
  weeks: Semaine[];
  duration_weeks: number;
  created_at: string;
}

const date = (iso: string) => new Date(iso + 'T12:00:00');

export interface SeanceManquee { date: string; weekNumber: number; session: Seance }

/** La séance ratée la plus récente des `jours` derniers jours (hier compris),
 * si elle n'a été ni faite, ni rattrapée un autre jour, ni déjà traitée. */
export function seanceManquee(p: ProgrammeCalendrier, aujourdhui: string, joursEntraines: Set<string>, deplacements: Deplacement[], jours = 3): SeanceManquee | null {
  const debutProgramme = dateLocale(new Date(p.created_at));
  for (let k = 1; k <= jours; k++) {
    const d = ajouterJours(aujourdhui, -k);
    if (d < debutProgramme) break;
    const prevue = findTodaysSession(p.weeks, p.duration_weeks, p.created_at, date(d));
    if (!prevue) continue;
    if (joursEntraines.has(d)) return null; // la dernière séance prévue a été faite : rien à rattraper
    if (deplacements.some(m => m.source_date === d)) return null;
    // Rattrapée un jour sans séance prévue, entre-temps ?
    for (let j = 1; j < k; j++) {
      const apres = ajouterJours(d, j);
      if (joursEntraines.has(apres) && !findTodaysSession(p.weeks, p.duration_weeks, p.created_at, date(apres))) return null;
    }
    return { date: d, weekNumber: prevue.weekNumber, session: prevue.session };
  }
  return null;
}

/** Ajoute à une séance les exercices de la séance ratée qui travaillent des
 * muscles absents, trois au plus, deux séries chacun : de quoi ne pas
 * perdre le travail sans doubler la séance. */
export function fusionnerSeances(base: Seance, ratee: Seance, maxAjouts = 3): Seance {
  const couverts = new Set(base.exercises.flatMap(e => getExerciseMeta(e.name).primary));
  const noms = new Set(base.exercises.map(e => e.name));
  const ajouts = ratee.exercises
    .filter(e => !noms.has(e.name) && getExerciseMeta(e.name).primary.some(m => !couverts.has(m)))
    .slice(0, maxAjouts)
    .map(e => ({ ...e, sets: Math.min(2, Math.max(1, e.sets)) }));
  return {
    ...base,
    session_type: ajouts.length ? `${base.session_type} + rattrapage` : base.session_type,
    duration_minutes: base.duration_minutes + ajouts.length * 8,
    exercises: [...base.exercises, ...ajouts],
  };
}

function seanceDe(p: ProgrammeCalendrier, m: Deplacement): Seance | null {
  const sem = p.weeks.find(w => w.week_number === m.week_number);
  return sem?.sessions.find(s => s.day === m.session_day) ?? null;
}

export interface SeanceEffective extends TodaysSession { rattrapage?: { mode: 'decaler' | 'fusionner'; jour: string } }

/** La séance à faire aujourd'hui, une fois les décalages et fusions appliqués. */
export function seanceEffective(p: ProgrammeCalendrier, today: Date, deplacements: Deplacement[]): SeanceEffective | null {
  const base = findTodaysSession(p.weeks, p.duration_weeks, p.created_at, today);
  const iso = dateLocale(today);
  const ici = deplacements.find(m => m.target_date === iso && m.mode !== 'abandonner');
  const venue = ici ? seanceDe(p, ici) : null;
  if (!ici || !venue) return base;
  if (ici.mode === 'decaler' && !base) {
    return { weekNumber: ici.week_number, session: { ...venue, day: getFrenchDayName(today) }, rattrapage: { mode: 'decaler', jour: ici.session_day } };
  }
  if (ici.mode === 'fusionner' && base) {
    return { ...base, session: fusionnerSeances(base.session, venue), rattrapage: { mode: 'fusionner', jour: ici.session_day } };
  }
  return base;
}

export interface ChoixRattrapage { mode: ModeDeplacement; target_date: string | null; libelle: string }

/** Ce qu'on peut proposer pour une séance ratée, selon le programme des deux
 * prochains jours (et ce qui a déjà été déplacé). */
export function choixRattrapage(p: ProgrammeCalendrier, aujourdhui: string, deplacements: Deplacement[]): ChoixRattrapage[] {
  const occupe = (iso: string) => !!findTodaysSession(p.weeks, p.duration_weeks, p.created_at, date(iso)) || deplacements.some(m => m.target_date === iso && m.mode === 'decaler');
  const demain = ajouterJours(aujourdhui, 1);
  const choix: ChoixRattrapage[] = [];
  if (!occupe(aujourdhui)) choix.push({ mode: 'decaler', target_date: aujourdhui, libelle: 'La faire aujourd\'hui' });
  else {
    choix.push({ mode: 'fusionner', target_date: aujourdhui, libelle: 'L\'ajouter à la séance du jour' });
    if (!occupe(demain)) choix.push({ mode: 'decaler', target_date: demain, libelle: 'La faire demain' });
  }
  choix.push({ mode: 'abandonner', target_date: null, libelle: 'Laisser tomber' });
  return choix;
}

/** Déplacements des deux dernières semaines ; liste vide sans la table. */
export async function chargerDeplacements(userId: string): Promise<Deplacement[]> {
  const { data, error } = await supabase.from('session_moves').select('source_date, week_number, session_day, mode, target_date')
    .eq('user_id', userId).gte('source_date', ajouterJours(dateLocale(), -14));
  return error ? [] : ((data ?? []) as Deplacement[]);
}
