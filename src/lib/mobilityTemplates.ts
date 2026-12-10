import { hasRequiredEquipment } from './equipment';
import {
  type Exercice,
  calculateExerciseTimeSeconds,
  detectHealthCategories,
  isExcludedForHealth,
} from './programTemplates';

// ─────────────────────────────────────────────────────────────────────────────
// DAILY MOBILITY / STRETCHING ROUTINE
//
// A single fixed routine (no weeks, no periodization — see product decision:
// "une seule routine fixe, répétée chaque jour jusqu'à régénération
// manuelle"), meant to be done every day regardless of training schedule.
// Reuses the exact same equipment-compatibility and health-exclusion rules
// as the training program generator, so the two systems never disagree
// about what's safe/possible for a given person.
// ─────────────────────────────────────────────────────────────────────────────

export interface MobilityConstraints {
  dureeMinutes: number;
  equipment: string[];
  healthIssues: string;
  age?: number;
}

export interface RoutineMobilite {
  title: string;
  duration_minutes: number;
  exercises: Exercice[];
}

interface PoolEntry {
  name: string;
  sets: number;
  reps: string;
  rest_seconds: number;
  instructions: string;
  // Exercises needing a specific prop (strap, yoga block, massage ball,
  // mat) are "bonus" additions — only included when the person actually
  // has that equipment, and trimmed first if the routine runs long, since
  // the core bodyweight sequence below already covers a full-body routine
  // on its own.
  bonus?: boolean;
}

// Ordered roughly head-to-toe. Order matters: it's also the trim order used
// by fitRoutineToDuration (core sequence trimmed last, bonus/equipment
// extras trimmed first).
const POOL_MOBILITE: PoolEntry[] = [
  {
    name: 'Étirement Nuque (flexion latérale)',
    sets: 2, reps: '20s par côté', rest_seconds: 10,
    instructions: "Nuque : penche doucement la tête vers une épaule sans forcer, laisse le poids de la tête faire le travail, respire profondément. Change de côté.",
  },
  {
    name: 'Rotation Thoracique',
    sets: 2, reps: '8 par côté', rest_seconds: 15,
    instructions: "À quatre pattes ou assis, une main derrière la tête, tourne le buste pour amener le coude vers le plafond en suivant le mouvement du regard, puis reviens lentement.",
  },
  {
    name: 'Cat-Cow',
    sets: 1, reps: '10', rest_seconds: 15,
    instructions: "À quatre pattes, alterne dos rond (expiration, menton vers la poitrine) et dos creux (inspiration, regard vers l'avant). Mouvement lent, synchronisé à la respiration.",
  },
  {
    name: 'Étirements Poitrine (mains derrière dos)',
    sets: 2, reps: '30s', rest_seconds: 15,
    instructions: "Mains jointes derrière le dos, redresse la poitrine et remonte légèrement les bras jusqu'à sentir l'étirement à l'avant des épaules. Respiration lente.",
  },
  {
    name: 'Rotation Hanche Assise',
    sets: 2, reps: '8 par côté', rest_seconds: 15,
    instructions: "Assis ou allongé, genou plié ramené vers la poitrine puis vers l'extérieur en cercle contrôlé, pour mobiliser l'articulation de la hanche sur toute son amplitude.",
  },
  {
    name: 'Hip Flexor Stretch',
    sets: 2, reps: '30s par côté', rest_seconds: 15,
    instructions: "Fente basse genou au sol, bassin poussé légèrement vers l'avant sans cambrer le bas du dos, jusqu'à sentir l'étirement à l'avant de la hanche arrière.",
  },
  {
    name: 'Étirements Ischio-Jambiers (toucher orteils)',
    sets: 2, reps: '30s', rest_seconds: 15,
    instructions: "Debout ou assis jambes tendues, penche-toi vers l'avant depuis les hanches (dos relâché, pas de rebond) jusqu'à sentir l'étirement à l'arrière des cuisses.",
  },
  {
    name: 'Cercles de Chevilles',
    sets: 2, reps: '10 par côté', rest_seconds: 10,
    instructions: "Assis ou en appui, effectue des cercles amples avec le pied dans un sens puis dans l'autre, pour mobiliser l'articulation de la cheville.",
  },
  {
    name: 'Étirements Ischio-Jambiers (sangle)',
    sets: 2, reps: '30s par jambe', rest_seconds: 20, bonus: true,
    instructions: "Sangle d'étirement : allongé sur le dos, jambe tendue à la verticale, tire doucement vers toi jusqu'à sentir un étirement (pas de douleur).",
  },
  {
    name: 'Étirements Assistés (bloc)',
    sets: 2, reps: '45s', rest_seconds: 20, bonus: true,
    instructions: "Blocs de yoga sous les mains ou le bassin pour réduire l'amplitude nécessaire et tenir la posture sans forcer.",
  },
  {
    name: 'Auto-massage Dos (balle)',
    sets: 1, reps: '5 min', rest_seconds: 0, bonus: true,
    instructions: "Balle de massage entre le dos et un mur ou au sol : déplace-toi lentement pour localiser les points tendus, maintiens 20-30s sur chaque zone sensible.",
  },
  {
    name: 'Auto-massage Pieds (balle)',
    sets: 1, reps: '3 min', rest_seconds: 0, bonus: true,
    instructions: "Debout ou assis, fais rouler la balle sous la voûte plantaire en appuyant modérément, environ 1min30 par pied.",
  },
];

const MIN_EXERCISES = 4;
const TOLERANCE_SECONDS = 90;

function toExercice(entry: PoolEntry): Exercice {
  return { name: entry.name, sets: entry.sets, reps: entry.reps, rest_seconds: entry.rest_seconds, instructions: entry.instructions };
}

function totalSeconds(exercises: Exercice[]): number {
  return exercises.reduce((sum, ex) => sum + calculateExerciseTimeSeconds(ex.sets, ex.reps, ex.rest_seconds), 0);
}

// Trims or pads a compatible pool down/up to roughly match the requested
// duration. Deliberately much simpler than adjustSessionForTime — there's
// no periodization here, just one fixed list to fit once.
function fitRoutineToDuration(compatible: PoolEntry[], targetMinutes: number): Exercice[] {
  const targetSeconds = Math.max(5, targetMinutes) * 60;
  // Core sequence first (always-available bodyweight moves), bonus/prop
  // exercises appended after — so trimming from the end favors keeping the
  // core full-body sequence intact.
  const ordered = [...compatible.filter(e => !e.bonus), ...compatible.filter(e => e.bonus)];
  const exercises = ordered.map(toExercice);

  // Too long: drop bonus/prop exercises first (from the end), then shrink
  // the core sequence itself if still needed, but never below MIN_EXERCISES.
  while (totalSeconds(exercises) - targetSeconds > TOLERANCE_SECONDS && exercises.length > MIN_EXERCISES) {
    exercises.pop();
  }

  // Too short (e.g. very little equipment, or a longer requested duration
  // than the base pool fills): extend rest slightly on each exercise —
  // more time to breathe and settle into a stretch is exactly what a
  // mobility routine should do with extra time, unlike a strength session.
  let guard = 0;
  while (targetSeconds - totalSeconds(exercises) > TOLERANCE_SECONDS && guard < 200) {
    for (const ex of exercises) {
      if (targetSeconds - totalSeconds(exercises) <= TOLERANCE_SECONDS) break;
      ex.rest_seconds += 10;
    }
    guard++;
  }

  return exercises;
}

export function genererRoutineMobilite(constraints: MobilityConstraints): RoutineMobilite {
  const categories = constraints.healthIssues ? detectHealthCategories(constraints.healthIssues) : [];
  const ageCaution = typeof constraints.age === 'number' && constraints.age >= 65;

  const compatible = POOL_MOBILITE.filter(
    entry => hasRequiredEquipment(entry.name, constraints.equipment) && !isExcludedForHealth(entry.name, categories, ageCaution)
  );

  const exercises = fitRoutineToDuration(compatible, constraints.dureeMinutes);

  return {
    title: 'Mobilité et étirements du jour',
    duration_minutes: Math.round(totalSeconds(exercises) / 60),
    exercises,
  };
}
/** Titre affiché d'une routine : celles enregistrées avant le changement de
 * nom gardent l'ancien titre en base. */
export function titreRoutine(titre: string | null | undefined): string {
  if (!titre || titre.startsWith('Routine quotidienne')) return 'Mobilité et étirements du jour';
  return titre;
}
