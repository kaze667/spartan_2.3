import type { Seance, Semaine, Exercice } from './programTemplates';
import { getExerciseMeta } from './exerciseMeta';

// ─────────────────────────────────────────────────────────────────────────────
// WORKOUT INTEGRATION — closes the loop between the generated program
// (training_programs.program_data) and the actual workout log
// (exercise_performances). Previously these were completely disconnected:
// the app could tell you "today do Squat Barre 4x8" on the Program screen,
// but the Workout screen had no idea and made you retype everything from a
// blank form. This module answers three questions:
//   1. What session (if any) is scheduled for today? (findTodaysSession)
//   2. Given my last logged weight/RPE on an exercise, what should I aim
//      for today? (suggestNextWeight)
//   3. Have I stalled on this lift across recent sessions, and should I
//      consider an early deload? (detectStagnation)
// ─────────────────────────────────────────────────────────────────────────────

// Day names exactly as used by DAY_ROTATION_BY_FREQ in programTemplates.ts.
// JS's Date.getDay() is 0=Sunday..6=Saturday; index accordingly.
const JOURS_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

export function getFrenchDayName(date: Date = new Date()): string {
  return JOURS_FR[date.getDay()];
}

// Which week of the program "today" falls into, assuming the program's
// first week started the day it was created. Clamped to the program's
// actual duration so a program that's run past its end still resolves to
// its last (deload/taper) week rather than undefined.
export function getCurrentWeekNumber(createdAt: string, durationWeeks: number, today: Date = new Date()): number {
  const start = new Date(createdAt);
  const msPerDay = 24 * 60 * 60 * 1000;
  const daysSinceStart = Math.floor((today.getTime() - start.getTime()) / msPerDay);
  const weekIndex = Math.floor(daysSinceStart / 7); // 0-based
  return Math.min(Math.max(weekIndex + 1, 1), Math.max(durationWeeks, 1));
}

export interface TodaysSession {
  weekNumber: number;
  session: Seance;
}

// Looks up today's scheduled session from the program's week data. Returns
// null when there's no session today (rest day) — a normal, expected result,
// not an error; callers should fall back to free-text logging in that case.
export function findTodaysSession(weeks: Semaine[], durationWeeks: number, createdAt: string, today: Date = new Date()): TodaysSession | null {
  if (weeks.length === 0) return null;
  const weekNumber = getCurrentWeekNumber(createdAt, durationWeeks, today);
  const semaine = weeks.find(w => w.week_number === weekNumber) ?? weeks[weeks.length - 1];
  const dayName = getFrenchDayName(today);
  const session = semaine.sessions.find(s => s.day === dayName);
  if (!session) return null;
  return { weekNumber: semaine.week_number, session };
}

// ─────────────────────────────────────────────────────────────────────────────
// PROGRESSIVE LOAD SUGGESTION
//
// Deliberately simple and transparent rather than a black-box algorithm:
//   - No previous log for this exercise -> no suggestion (nothing to base it on).
//   - Last RPE was very high (>=9, near failure) -> hold the same weight.
//   - Last RPE was moderate/unrecorded (<=8 or missing) -> classic linear
//     progression, +2.5kg (the standard smallest barbell plate increment).
// This mirrors what a coach would actually tell a beginner/intermediate
// lifter; it is a suggestion only, always shown alongside the last result
// and always editable, never silently auto-filled without explanation.
// ─────────────────────────────────────────────────────────────────────────────

export interface LoadSuggestion {
  suggestedKg: number | null;
  rationale: string;
}

export function suggestNextWeight(lastWeightKg: number | null, lastRpe: number | null): LoadSuggestion {
  if (lastWeightKg === null || lastWeightKg === undefined) {
    return { suggestedKg: null, rationale: '' };
  }
  if (lastRpe !== null && lastRpe !== undefined && lastRpe >= 9) {
    return {
      suggestedKg: lastWeightKg,
      rationale: `Dernière fois : ${lastWeightKg} kg, ressenti ${lastRpe}/10, proche de l'échec. Reste à ${lastWeightKg} kg cette fois.`,
    };
  }
  const suggested = Math.round((lastWeightKg + 2.5) * 2) / 2; // keep .5kg precision
  const rpeLabel = lastRpe !== null && lastRpe !== undefined ? `, ressenti ${lastRpe}/10` : '';
  return {
    suggestedKg: suggested,
    rationale: `Dernière fois : ${lastWeightKg} kg${rpeLabel}. Essaie ${suggested} kg aujourd'hui.`,
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// STAGNATION DETECTION
//
// Flags an exercise as "stagnating" when the last 3+ logged sessions show no
// upward movement in weight at all (flat or declining) — a classic signal
// that a deload or exercise variation is due before pushing further. Kept
// intentionally conservative (requires >=3 data points, and ANY increase
// anywhere in the window clears the flag) to avoid nagging over normal
// day-to-day fluctuation.
// ─────────────────────────────────────────────────────────────────────────────

export interface PerformanceLog {
  training_date: string;
  weight_kg: number | null;
}

export function detectStagnation(logs: PerformanceLog[]): boolean {
  const weighted = logs
    .filter((l): l is PerformanceLog & { weight_kg: number } => l.weight_kg !== null && l.weight_kg !== undefined)
    .sort((a, b) => a.training_date.localeCompare(b.training_date));

  if (weighted.length < 3) return false;

  const recent = weighted.slice(-3);
  for (let i = 1; i < recent.length; i++) {
    if (recent[i].weight_kg > recent[i - 1].weight_kg) return false; // any progress clears the flag
  }
  // Flat or declining across all 3 most recent logs.
  return recent[recent.length - 1].weight_kg <= recent[0].weight_kg;
}
// ─────────────────────────────────────────────────────────────────────────────
// SÉANCE ALLÉGÉE — version courte de la séance du jour pour les jours où
// l'énergie manque (mauvaise nuit, stress, fin de journée chargée).
//
// Le principe vient des études sur le maintien des acquis : tant que
// l'intensité reste correcte, environ un tiers à la moitié du volume
// habituel suffit à conserver force et masse musculaire sur plusieurs
// semaines (Bickel et al. 2011 ; Spiering et al. 2021). On garde donc les
// exercices de base, on retire des séries plutôt que des exercices clés, et
// on laisse une répétition de plus en réserve pour ne pas creuser la fatigue.
//   - Séries : 4 et plus → moins 2 ; 2 ou 3 → moins 1 ; 1 reste 1.
//   - Exercices : au-delà de 6, on retire les isolations et le gainage en
//     partant de la fin. Les exercices principaux ne sont jamais retirés.
//   - Effort : RIR + 1 (plafonné à 4), même charge ou un peu moins.
// ─────────────────────────────────────────────────────────────────────────────

export interface SeanceAllegee {
  exercises: Exercice[];
  retires: string[];
  seriesAvant: number;
  seriesApres: number;
}

function seriesAllegees(sets: number): number {
  if (sets >= 4) return sets - 2;
  if (sets >= 2) return sets - 1;
  return 1;
}

function effortAllege(intensite?: string): string | undefined {
  if (!intensite) return intensite;
  const m = intensite.match(/RIR\s*(\d+)/i);
  if (!m) return intensite; // consignes explosives ou autres : inchangées
  const rir = Math.min(4, Math.max(1, parseInt(m[1], 10)) + 1);
  return `RIR ${rir}, séance allégée. Garde ${rir} répétitions en réserve, à la même charge ou un peu moins.`;
}

export function alleger(exercises: Exercice[], maxExercices = 6): SeanceAllegee {
  const retirables = (e: Exercice) => {
    const role = getExerciseMeta(e.name).role;
    return role === 'isolation' || role === 'core';
  };
  const gardes = [...exercises];
  const retires: string[] = [];
  for (let i = gardes.length - 1; i >= 0 && gardes.length > maxExercices; i--) {
    if (retirables(gardes[i])) {
      retires.unshift(gardes[i].name);
      gardes.splice(i, 1);
    }
  }
  const result = gardes.map(e => ({
    ...e,
    sets: seriesAllegees(Math.max(1, e.sets)),
    intensite: effortAllege(e.intensite),
  }));
  const total = (list: Exercice[]) => list.reduce((n, e) => n + Math.max(1, e.sets), 0);
  // Garder au moins un tiers du volume (seuil de maintien) : quand la séance
  // compte beaucoup d'exercices à 2 séries, passer chacun à 1 et retirer les
  // accessoires pouvait descendre en dessous. On rend une série aux
  // mouvements principaux d'abord, sans dépasser leur nombre d'origine.
  const avant = total(exercises);
  const ordre = result
    .map((e, i) => ({ e, i, p: getExerciseMeta(e.name).role === 'principal' ? 0 : getExerciseMeta(e.name).role === 'secondaire' ? 1 : 2 }))
    .sort((a, b) => a.p - b.p || a.i - b.i);
  for (let n = 0; n < 40 && total(result) * 3 < avant; n++) {
    const cible = ordre.find(({ e }) => {
      const origine = exercises.find(x => x.name === e.name);
      return origine && e.sets < origine.sets - 1;
    });
    if (!cible) break;
    cible.e.sets += 1;
  }
  return { exercises: result, retires, seriesAvant: avant, seriesApres: total(result) };
}

/** Date de départ à enregistrer pour qu'aujourd'hui tombe au premier jour de
 * la semaine `semaine` du programme (réglage « je suis en semaine X »). */
export function dateDepartPourSemaine(semaine: number, today: Date = new Date()): Date {
  const debut = new Date(today);
  debut.setHours(0, 0, 0, 0);
  debut.setDate(debut.getDate() - (Math.max(1, semaine) - 1) * 7);
  return debut;
}
