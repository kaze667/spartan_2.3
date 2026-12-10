// ─────────────────────────────────────────────────────────────────────────────
// PROGRAM COACHING — the "coach's brain" layered on top of the templates:
//   • rep/rest/effort prescriptions by exercise ROLE (a heavy squat and a
//     lateral raise never get the same reps any more),
//   • phase-by-phase intensity progression (reps + RIR), not only sets,
//   • weekly volume per muscle group, with targets by level/objective and a
//     time-neutral balancer that moves sets from over-served muscles to
//     under-served ones inside the same session.
// Kept separate from programTemplates.ts so the logic can be tested alone.
// ─────────────────────────────────────────────────────────────────────────────

import { getExerciseMeta, type ExerciseRole, type VolumeMuscle } from './exerciseMeta';

export type Archetype = 'force' | 'hypertrophie' | 'endurance' | 'explosivite' | 'prevention' | 'definition' | 'mobilite' | 'general';
export type Level = 'debutant' | 'intermediaire' | 'avance';
export type Phase = 0 | 1 | 2 | 3;

export interface RepScheme {
  low: number;
  high: number;
  restMin: number;
  restMax: number;
}

type RoleKey = 'principal' | 'secondaire' | 'isolation';

const SCHEMES: Record<Archetype, Record<RoleKey, RepScheme>> = {
  force: {
    principal: { low: 3, high: 5, restMin: 150, restMax: 240 },
    secondaire: { low: 6, high: 8, restMin: 105, restMax: 150 },
    isolation: { low: 10, high: 12, restMin: 60, restMax: 90 },
  },
  hypertrophie: {
    principal: { low: 6, high: 8, restMin: 120, restMax: 180 },
    secondaire: { low: 8, high: 12, restMin: 90, restMax: 120 },
    isolation: { low: 10, high: 15, restMin: 60, restMax: 75 },
  },
  general: {
    principal: { low: 6, high: 8, restMin: 120, restMax: 150 },
    secondaire: { low: 8, high: 12, restMin: 75, restMax: 105 },
    isolation: { low: 12, high: 15, restMin: 60, restMax: 75 },
  },
  mobilite: {
    principal: { low: 8, high: 10, restMin: 90, restMax: 120 },
    secondaire: { low: 10, high: 12, restMin: 60, restMax: 90 },
    isolation: { low: 12, high: 15, restMin: 45, restMax: 60 },
  },
  definition: {
    principal: { low: 8, high: 10, restMin: 90, restMax: 120 },
    secondaire: { low: 10, high: 12, restMin: 60, restMax: 90 },
    isolation: { low: 12, high: 15, restMin: 45, restMax: 60 },
  },
  endurance: {
    principal: { low: 12, high: 15, restMin: 60, restMax: 75 },
    secondaire: { low: 15, high: 20, restMin: 45, restMax: 60 },
    isolation: { low: 15, high: 20, restMin: 30, restMax: 45 },
  },
  explosivite: {
    principal: { low: 3, high: 5, restMin: 150, restMax: 180 },
    secondaire: { low: 6, high: 8, restMin: 90, restMax: 120 },
    isolation: { low: 10, high: 12, restMin: 60, restMax: 75 },
  },
  prevention: {
    principal: { low: 8, high: 10, restMin: 90, restMax: 120 },
    secondaire: { low: 10, high: 12, restMin: 75, restMax: 90 },
    isolation: { low: 12, high: 15, restMin: 60, restMax: 75 },
  },
};

const PHASED_ARCHETYPES: Archetype[] = ['force', 'hypertrophie', 'general', 'explosivite', 'definition', 'prevention', 'mobilite'];

function roleKey(role: ExerciseRole): RoleKey | null {
  if (role === 'principal' || role === 'secondaire' || role === 'isolation') return role;
  return null;
}

/** Rep scheme for an exercise, given objective, level and (optional) phase. */
export function getRepScheme(name: string, archetype: Archetype, level: Level, phase?: Phase): RepScheme | null {
  const key = roleKey(getExerciseMeta(name).role);
  if (!key) return null;
  const base = { ...SCHEMES[archetype][key] };
  // Beginners: no very low-rep work on big lifts — technique first.
  if (level === 'debutant' && base.low < 6 && key !== 'isolation') {
    base.low = Math.max(base.low + 2, 5);
    base.high = Math.max(base.high + 2, base.low + 2);
  }
  if (phase !== undefined && PHASED_ARCHETYPES.includes(archetype) && key !== 'isolation') {
    // Linear periodisation: lighter/higher reps when adapting, heavier/lower
    // reps at the peak. Deload keeps the base reps (fewer sets elsewhere).
    const shift = phase === 0 ? 2 : phase === 2 ? -2 : 0;
    const floor = level === 'debutant' ? 5 : 2;
    base.low = Math.max(floor, base.low + shift);
    base.high = Math.max(base.low + 1, base.high + shift);
  }
  return base;
}

function formatReps(low: number, high: number): string {
  return low === high ? `${low}` : `${low}-${high}`;
}

const PER_SIDE_RE = /^(\d+)(?:-(\d+))?\s+(par (?:bras|jambe|côté))$/i;

/**
 * Applies a rep scheme to an exercise's reps string, only when it is a plain
 * rep count ("8-10", "12") or a per-side rep count ("10 par jambe"). Holds,
 * durations, distances and steps are left untouched on purpose.
 */
export function applySchemeToReps(reps: string, scheme: RepScheme): string {
  const trimmed = reps.trim();
  if (/^\d+(-\d+)?$/.test(trimmed)) return formatReps(scheme.low, scheme.high);
  const perSide = trimmed.match(PER_SIDE_RE);
  if (perSide) {
    // Unilateral work stays a little higher in reps (balance, control).
    const low = Math.max(scheme.low, 6);
    const high = Math.max(scheme.high, low + 2);
    return `${formatReps(low, high)} ${perSide[3]}`;
  }
  return reps;
}

export function clampRest(rest: number, scheme: RepScheme): number {
  return Math.min(scheme.restMax, Math.max(scheme.restMin, rest));
}

// ── Effort (RIR) cues ──────────────────────────────────────────────────────

const RIR_BY_PHASE: Record<RoleKey, [number, number, number, number]> = {
  principal: [3, 2, 1, 4],
  secondaire: [3, 2, 1, 4],
  isolation: [2, 1, 0, 3],
};

/** Human-readable effort target for this exercise in this phase, or undefined. */
export function getIntensityCue(name: string, phase: Phase, level: Level, archetype: Archetype): string | undefined {
  const role = getExerciseMeta(name).role;
  if (role === 'plio') return 'Explosif : arrête la série dès que la vitesse ou la hauteur baisse';
  if (role === 'technique' || role === 'cardio' || role === 'mobilite' || role === 'core' || role === 'prehension') return undefined;
  const key = roleKey(role);
  if (!key) return undefined;
  let rir = RIR_BY_PHASE[key][phase];
  if (level === 'debutant') rir = Math.max(2, rir);
  if (archetype === 'endurance' && phase !== 3) rir = Math.max(1, rir);
  if (phase === 3) return `RIR ${rir}, semaine allégée avec des charges réduites d'environ 10 %`;
  if (rir === 0) return 'RIR 0-1, dernière série proche de l\'échec en gardant une technique propre';
  const reserve = rir === 1 ? '1 répétition' : `${rir} répétitions`;
  return `RIR ${rir}, garde environ ${reserve} en réserve`;
}

// ── Sets limits by role ────────────────────────────────────────────────────

export const MAX_SETS_BY_ROLE: Record<ExerciseRole, number> = {
  principal: 5, secondaire: 4, isolation: 4, core: 4, plio: 5,
  cardio: 8, mobilite: 3, technique: 8, prehension: 4,
};

export const MIN_SETS_BY_ROLE: Record<ExerciseRole, number> = {
  principal: 3, secondaire: 2, isolation: 2, core: 2, plio: 2,
  cardio: 1, mobilite: 1, technique: 1, prehension: 2,
};

/** Lower = more important to keep when a session must be shortened. */
export const ROLE_PRIORITY: Record<ExerciseRole, number> = {
  principal: 0, plio: 1, technique: 1, secondaire: 2, cardio: 3, prehension: 4,
  isolation: 5, core: 5, mobilite: 6,
};

export const REST_FLOOR_BY_ROLE: Record<ExerciseRole, number> = {
  principal: 90, secondaire: 60, plio: 60, isolation: 45, core: 30,
  prehension: 45, cardio: 20, technique: 30, mobilite: 15,
};

// ── Weekly volume ──────────────────────────────────────────────────────────

export const VOLUME_MUSCLES: VolumeMuscle[] = [
  'Pectoraux', 'Dos', 'Épaules', 'Biceps', 'Triceps', 'Quadriceps',
  'Ischio-jambiers', 'Fessiers', 'Mollets', 'Abdominaux', 'Trapèzes', 'Avant-bras',
];

interface ExLike { name: string; sets: number; reps: string }

/** Les mouvements principaux sont les derniers à perdre une série. */
function estPrincipal(e: ExLike): boolean {
  return getExerciseMeta(e.name).role === 'principal';
}
interface SessionLike<E extends ExLike = ExLike> { exercises: E[] }

/** Hard sets per muscle for one week (primary = 1 set, secondary = 0.5). */
export function computeWeeklyVolume(sessions: SessionLike[]): Record<VolumeMuscle, number> {
  const vol = Object.fromEntries(VOLUME_MUSCLES.map(m => [m, 0])) as Record<VolumeMuscle, number>;
  for (const s of sessions) {
    for (const ex of s.exercises) {
      if (/\d+\s*min\b/i.test(ex.reps)) continue;
      const meta = getExerciseMeta(ex.name);
      for (const m of meta.primary) vol[m] += ex.sets;
      for (const m of meta.secondary) vol[m] += ex.sets * 0.5;
    }
  }
  return vol;
}

/** Muscles the balancer actively manages (big + arm muscles). */
const MANAGED: VolumeMuscle[] = ['Pectoraux', 'Dos', 'Épaules', 'Biceps', 'Triceps', 'Quadriceps', 'Ischio-jambiers', 'Fessiers', 'Mollets'];
const SMALL: VolumeMuscle[] = ['Biceps', 'Triceps', 'Épaules', 'Mollets'];

/**
 * Weekly set targets per muscle. Based on the usual evidence-based ranges
 * (≈10-20 hard sets/muscle/week for hypertrophy, less for beginners, less
 * direct work for small muscles that already get indirect volume).
 */
export function getVolumeTargets(level: Level, archetype: Archetype): Partial<Record<VolumeMuscle, [number, number]>> {
  const base: Record<Level, [number, number]> = {
    debutant: [8, 12],
    intermediaire: [10, 16],
    avance: [12, 20],
  };
  let [lo, hi] = base[level];
  if (archetype === 'force' || archetype === 'explosivite') { lo = Math.round(lo * 0.8); hi = Math.round(hi * 0.8); }
  if (archetype === 'endurance') { hi = Math.round(hi * 0.85); }
  const targets: Partial<Record<VolumeMuscle, [number, number]>> = {};
  for (const m of MANAGED) {
    targets[m] = SMALL.includes(m) ? [Math.round(lo * 0.6), Math.round(hi * 0.8)] : [lo, hi];
  }
  return targets;
}

// ── Points faibles (spécialisation) ───────────────────────────────────────

/** Groupes qu'on peut déclarer comme point faible. */
export const POINTS_FAIBLES: VolumeMuscle[] = [
  'Pectoraux', 'Dos', 'Épaules', 'Biceps', 'Triceps', 'Quadriceps',
  'Ischio-jambiers', 'Fessiers', 'Mollets', 'Abdominaux',
];

/** Au-delà de 3, la spécialisation n'en est plus une : le volume en plus
 * se dilue et la récupération ne suit pas. */
export const MAX_POINTS_FAIBLES = 3;

export function normaliserPointsFaibles(liste: readonly string[] | null | undefined): VolumeMuscle[] {
  const ok = new Set<string>(POINTS_FAIBLES);
  const vus = new Set<string>();
  const out: VolumeMuscle[] = [];
  for (const m of liste ?? []) {
    if (ok.has(m) && !vus.has(m)) { vus.add(m); out.push(m as VolumeMuscle); }
    if (out.length >= MAX_POINTS_FAIBLES) break;
  }
  return out;
}

/**
 * Cibles hebdomadaires relevées pour les points faibles : le bas de la
 * fourchette passe à l'ancien haut, le haut gagne 4 séries (plafond 22 pour
 * un grand muscle, 16 pour un petit). Les autres muscles gardent leur cible
 * normale : on continue de les développer, on ne les sacrifie pas.
 */
export function ciblesAvecPointsFaibles(
  targets: Partial<Record<VolumeMuscle, [number, number]>>,
  pointsFaibles: readonly VolumeMuscle[],
): Partial<Record<VolumeMuscle, [number, number]>> {
  const out = { ...targets };
  for (const m of pointsFaibles) {
    const petit = SMALL.includes(m) || m === 'Abdominaux';
    const base = out[m] ?? (petit ? [6, 10] : [8, 12]) as [number, number];
    const plafond = petit ? 16 : 22;
    out[m] = [Math.min(base[1], plafond - 2), Math.min(base[1] + 4, plafond)];
  }
  return out;
}

/**
 * Time-neutral balancing: inside one session, moves one set from an
 * exercise whose muscles are above target to an exercise working a muscle
 * below target. Sets stay within role limits; total session time changes
 * by a few seconds at most (rest/set lengths are similar), and the program
 * builder refits every week to the requested duration afterwards anyway.
 */
export function balanceWeeklyVolume<E extends ExLike, S extends SessionLike<E>>(sessions: S[], targets: Partial<Record<VolumeMuscle, [number, number]>>): S[] {
  const out = sessions.map(s => ({ ...s, exercises: s.exercises.map(e => ({ ...e })) }));
  const isAdjustable = (e: ExLike) => !/\d+\s*(min|s)\b/i.test(e.reps) && !!roleKey(getExerciseMeta(e.name).role);

  const managed = [...new Set<VolumeMuscle>([...MANAGED, ...(Object.keys(targets) as VolumeMuscle[])])];

  for (let iter = 0; iter < 60; iter++) {
    const vol = computeWeeklyVolume(out);
    const deficits = managed
      .filter(m => targets[m] && vol[m] < targets[m]![0])
      .sort((a, b) => (vol[a] - targets[a]![0]) - (vol[b] - targets[b]![0]));
    const excess = (m: VolumeMuscle) => (targets[m] ? vol[m] - targets[m]![1] : 0);
    const roomAbove = (m: VolumeMuscle) => (targets[m] ? vol[m] - targets[m]![0] : 99);

    let moved = false;
    // 1) Fill deficits, taking a set from a muscle that can spare one.
    for (const muscle of deficits) {
      for (const s of out) {
        const receiver = s.exercises
          .filter(e => isAdjustable(e) && getExerciseMeta(e.name).primary.includes(muscle) && e.sets < MAX_SETS_BY_ROLE[getExerciseMeta(e.name).role])
          .sort((a, b) => a.sets - b.sets)[0];
        if (!receiver) continue;
        const donor = s.exercises
          .filter(e => e !== receiver && isAdjustable(e) && e.sets > MIN_SETS_BY_ROLE[getExerciseMeta(e.name).role])
          .filter(e => {
            const prim = getExerciseMeta(e.name).primary;
            return prim.length > 0 && prim.every(m => !getExerciseMeta(receiver.name).primary.includes(m) && roomAbove(m) >= 1.5);
          })
          .sort((a, b) => (Number(estPrincipal(a)) - Number(estPrincipal(b))) || Math.min(...getExerciseMeta(b.name).primary.map(roomAbove)) - Math.min(...getExerciseMeta(a.name).primary.map(roomAbove)))[0];
        if (!donor) continue;
        donor.sets -= 1;
        receiver.sets += 1;
        moved = true;
        break;
      }
      if (moved) break;
    }
    if (moved) continue;

    // 2) Trim clear excesses towards muscles still below the middle of range.
    const over = managed.filter(m => excess(m) > 0).sort((a, b) => excess(b) - excess(a));
    for (const muscle of over) {
      for (const s of out) {
        // Never trim an exercise that would drag another of its primary
        // muscles under its own floor (a hip hinge trimmed for the glutes
        // used to take the hamstrings down with it).
        const donor = s.exercises
          .filter(e => isAdjustable(e) && getExerciseMeta(e.name).primary.includes(muscle) && e.sets > MIN_SETS_BY_ROLE[getExerciseMeta(e.name).role])
          .filter(e => getExerciseMeta(e.name).primary.every(m => m === muscle || !targets[m] || vol[m] - 1 >= targets[m]![0]))
          .sort((a, b) => (Number(estPrincipal(a)) - Number(estPrincipal(b))) || b.sets - a.sets)[0];
        if (!donor) continue;
        const receiver = s.exercises
          .filter(e => e !== donor && isAdjustable(e) && e.sets < MAX_SETS_BY_ROLE[getExerciseMeta(e.name).role])
          .filter(e => {
            const prim = getExerciseMeta(e.name).primary;
            return prim.length > 0 && prim.every(m => targets[m] && vol[m] + 1 <= (targets[m]![0] + targets[m]![1]) / 2);
          })[0];
        donor.sets -= 1;
        if (receiver) receiver.sets += 1; // otherwise the set is simply dropped (junk volume)
        moved = true;
        break;
      }
      if (moved) break;
    }
    if (!moved) break;
  }
  return out;
}

// ── Différences hommes / femmes ─────────────────────────────────────────────
// À volume égal, les femmes prennent autant de muscle que les hommes en
// valeur relative (Roberts et al. 2020, méta-analyse). Ce qui change : elles
// se fatiguent moins d'une série à l'autre et récupèrent plus vite entre
// les séries (Hunter 2014, revue sur la fatigabilité). Traduction prudente :
// un peu plus de marge en haut de la fourchette de volume et des repos un
// peu plus courts sur les exercices secondaires. Rien sur le choix des
// muscles : les priorités passent par les points faibles, pas par le sexe.

export type Sexe = 'homme' | 'femme' | null | undefined;

/** Femmes : haut de fourchette relevé de 2 séries par muscle. */
export function ciblesSelonSexe(
  targets: Partial<Record<VolumeMuscle, [number, number]>>,
  sexe: Sexe,
): Partial<Record<VolumeMuscle, [number, number]>> {
  if (sexe !== 'femme') return targets;
  const out: Partial<Record<VolumeMuscle, [number, number]>> = {};
  for (const m of Object.keys(targets) as VolumeMuscle[]) out[m] = [targets[m]![0], targets[m]![1] + 2];
  return out;
}

/** Femmes : repos 15 % plus courts sur tout sauf les mouvements principaux,
 * sans descendre sous le plancher du rôle. */
export function reposSelonSexe<E extends ExLike & { rest_seconds: number }>(exercises: E[], sexe: Sexe): E[] {
  if (sexe !== 'femme') return exercises;
  return exercises.map(e => {
    const role = getExerciseMeta(e.name).role;
    if (role === 'principal' || /\d+\s*min\b/i.test(e.reps)) return e;
    const court = Math.round((e.rest_seconds * 0.85) / 5) * 5;
    return { ...e, rest_seconds: Math.max(REST_FLOOR_BY_ROLE[role], court) };
  });
}

/**
 * Plafond hebdomadaire par muscle selon la phase : le haut de la fourchette
 * en adaptation et en décharge, +15 % en phase de base, +30 % au pic. Au-delà,
 * les séries en plus récupèrent mal et ne font plus progresser (rendements
 * décroissants au-delà d'environ 20 séries par muscle et par semaine).
 */
export function plafondsSemaine(
  targets: Partial<Record<VolumeMuscle, [number, number]>>,
  phase: Phase,
): Partial<Record<VolumeMuscle, number>> {
  const facteur = phase === 2 ? 1.3 : phase === 1 ? 1.15 : 1;
  const out: Partial<Record<VolumeMuscle, number>> = {};
  for (const m of Object.keys(targets) as VolumeMuscle[]) out[m] = Math.round(targets[m]![1] * facteur);
  // Muscles sans cible de volume : un plafond quand même, sinon le temps à
  // remplir finissait en 6 séries de gainage ou de shrugs.
  const parDefaut: Partial<Record<VolumeMuscle, number>> = { Abdominaux: 16, 'Trapèzes': 12, 'Avant-bras': 10 };
  for (const m of Object.keys(parDefaut) as VolumeMuscle[]) {
    if (out[m] === undefined) out[m] = Math.round(parDefaut[m]! * facteur);
  }
  return out;
}

/**
 * Retire des séries tant qu'un muscle dépasse son plafond de la semaine.
 * On retire d'abord sur un exercice où le muscle est principal (le plus
 * chargé en séries d'abord), sans descendre sous le minimum du rôle ni faire
 * passer un autre muscle principal sous le bas de sa fourchette. À défaut,
 * sur un exercice où il est secondaire.
 */
export function plafonnerVolume<E extends ExLike, S extends SessionLike<E>>(
  sessions: S[],
  plafonds: Partial<Record<VolumeMuscle, number>>,
  targets: Partial<Record<VolumeMuscle, [number, number]>>,
): S[] {
  const out = sessions.map(s => ({ ...s, exercises: s.exercises.map(e => ({ ...e })) }));
  const reductible = (e: ExLike) => !/\d+\s*min\b/i.test(e.reps) && e.sets > MIN_SETS_BY_ROLE[getExerciseMeta(e.name).role];
  for (let iter = 0; iter < 200; iter++) {
    const vol = computeWeeklyVolume(out);
    const depasse = (Object.keys(plafonds) as VolumeMuscle[])
      .filter(m => vol[m] > plafonds[m]!)
      .sort((a, b) => (vol[b] - plafonds[b]!) - (vol[a] - plafonds[a]!));
    if (depasse.length === 0) break;
    const protege = (e: ExLike, muscle: VolumeMuscle) => getExerciseMeta(e.name).primary
      .every(m => m === muscle || !targets[m] || vol[m] - 1 >= targets[m]![0]);
    let fait = false;
    // À égalité, on retire dans la séance la plus chargée : avant, c'était
    // toujours la première de la semaine qui perdait ses exercices (une
    // séance de poussée réduite à 3 exercices, l'autre en gardant 6).
    const charge = new Map<ExLike, number>();
    for (const s of out) {
      const total = s.exercises.reduce((n, e) => n + e.sets, 0);
      for (const e of s.exercises) charge.set(e, total);
    }
    const retirerRedondant = (muscle: VolumeMuscle, seulementRedondant: boolean): boolean => {
      // Tout est déjà au minimum de séries : on retire un accessoire entier
      // (jamais un mouvement principal, et une séance garde 4 exercices).
      // D'abord un accessoire où le muscle est principal, sinon un où il est
      // secondaire (souvent un remplissage hors thème, des pompes un jour de
      // tirage par exemple).
      // Parmi toutes les séances, on retire l'accessoire le plus redondant :
      // celui dont le muscle principal est déjà travaillé par le plus
      // d'autres exercices de la même séance (quatre exercices de pectoraux
      // le jeudi, deux le lundi : on retire le jeudi). Avant, on prenait la
      // première séance de la semaine, qui finissait avec 3 exercices.
      type Cand = { s: S; i: number; prim: boolean; redondance: number; taille: number; prio: number };
      const cands: Cand[] = [];
      for (const s of out) {
        if (s.exercises.length <= 4) continue;
        s.exercises.forEach((e, i) => {
          const meta = getExerciseMeta(e.name);
          if (meta.role === 'principal' || /\d+\s*min\b/i.test(e.reps)) return;
          if (!meta.primary.includes(muscle) && !meta.secondary.includes(muscle)) return;
          if (!meta.primary.every(m => m === muscle || !targets[m] || vol[m] - e.sets >= targets[m]![0])) return;
          const m0 = meta.primary[0];
          const redondance = s.exercises.filter(x => x !== e && getExerciseMeta(x.name).primary[0] === m0).length;
          cands.push({ s, i, prim: meta.primary.includes(muscle), redondance, taille: s.exercises.length, prio: ROLE_PRIORITY[meta.role] });
        });
      }
      cands.sort((a, b) => Number(b.prim) - Number(a.prim) || b.redondance - a.redondance || b.taille - a.taille || b.prio - a.prio);
      const choix = seulementRedondant ? cands.filter(c => c.redondance > 0) : cands;
      if (!choix[0]) return false;
      choix[0].s.exercises.splice(choix[0].i, 1);
      return true;
    };
    for (const muscle of depasse) {
      const tous = out.flatMap(s => s.exercises).filter(e => reductible(e) && protege(e, muscle));
      const ordre = (a: ExLike, b: ExLike) => (Number(estPrincipal(a)) - Number(estPrincipal(b))) || (b.sets - a.sets) || ((charge.get(b) ?? 0) - (charge.get(a) ?? 0)) || (ROLE_PRIORITY[getExerciseMeta(b.name).role] - ROLE_PRIORITY[getExerciseMeta(a.name).role]);
      const choisir = (liste: ExLike[]) => liste.filter(e => getExerciseMeta(e.name).primary.includes(muscle)).sort(ordre)[0]
        ?? liste.filter(e => getExerciseMeta(e.name).secondary.includes(muscle)).sort(ordre)[0];
      // D'abord les exercices à plus de 3 séries. En dessous, mieux vaut
      // retirer un exercice redondant (un 4e développé dans la même séance)
      // que finir avec neuf exercices à 2 séries chacun.
      const cible = choisir(tous.filter(e => e.sets > 3));
      if (cible) {
        cible.sets -= 1;
        fait = true;
        break;
      }
      if (retirerRedondant(muscle, true)) { fait = true; break; }
      const cible2 = choisir(tous);
      if (cible2) {
        cible2.sets -= 1;
        fait = true;
        break;
      }
      if (retirerRedondant(muscle, false)) { fait = true; break; }
      if (fait) break;
    }
    if (!fait) break;
  }
  return out;
}

/** "Pectoraux 12 · Dos 14 · ..." for the program notes. */
export function formatWeeklyVolume(vol: Record<VolumeMuscle, number>): string {
  return VOLUME_MUSCLES
    .filter(m => vol[m] >= 1)
    .map(m => `${m} ${Math.round(vol[m])}`)
    .join(', ');
}
