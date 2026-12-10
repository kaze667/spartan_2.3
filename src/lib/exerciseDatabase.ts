import { hasRequiredEquipment } from './equipment';

// ─────────────────────────────────────────────────────────────────────────────
// EXERCISE DATABASE
//
// This is the single catalogue of exercises the program generator can draw
// from for equipment that isn't covered by the strength templates in
// `programTemplates.ts` (cardio machines, sport-specific gear, functional
// training tools, mobility props). Every exercise here reuses the exact
// exercise names already defined in `equipment.ts`
// (EXERCISE_EQUIPMENT_REQUIREMENTS), so equipment compatibility is always
// checked through the single source of truth (`hasRequiredEquipment`) —
// nothing about "what equipment does X need" is duplicated here.
//
// Each entry also carries `instructions`: a short, concrete explanation of
// WHAT to do, HOW to do it, and for HOW LONG/how many reps — so that when an
// exercise using less-common equipment (cardio machine, punching bag,
// battle ropes, yoga block...) is inserted into a program, the user is told
// exactly how to use it, not just given a name.
// ─────────────────────────────────────────────────────────────────────────────

export type ExerciseCategory = 'cardio' | 'sport' | 'fonctionnel' | 'mobilite';

// Instructions can be a plain string (form cues with nothing numeric to
// keep in sync) OR a render function computed FROM the exercise's own
// current sets/reps/rest_seconds — so when a program varies an exercise's
// duration/round-count/rest from one week or session to the next (see
// varyContinuousExercise in programTemplates.ts), the prose describing it
// is always regenerated from those same numbers instead of quietly going
// stale or contradicting the displayed reps. `variantSeed` is only used by
// entries that also rotate between several pre-written phrasings (e.g.
// punching-bag combos) — see pickFromPool below.
export type InstructionsSource =
  | string
  | ((sets: number, reps: string, restSeconds: number, variantSeed: number) => string);

export interface LibraryExercise {
  name: string; // must match a key (or fuzzy-matchable name) in EXERCISE_EQUIPMENT_REQUIREMENTS
  category: ExerciseCategory;
  goals: string[]; // objective tags this exercise serves well
  levels: ('debutant' | 'intermediaire' | 'avance')[];
  sets: number;
  reps: string; // duration ("15 min"), isometric ("30s"), or rep count ("10")
  rest_seconds: number;
  instructions: InstructionsSource;
}

// Pulls the leading number out of a reps string ("18 min" -> 18), with a
// fallback for the rare case a caller passes something unparseable.
function parseNum(reps: string, fallback = 0): number {
  const m = reps.match(/\d+/);
  return m ? parseInt(m[0], 10) : fallback;
}

// Formats a rest duration in prose the way a coach would actually write it
// — "1 minute" / "90 secondes" — instead of restating the raw seconds.
function fmtRest(restSeconds: number): string {
  if (restSeconds > 0 && restSeconds % 60 === 0) {
    const m = restSeconds / 60;
    return `${m} minute${m > 1 ? 's' : ''}`;
  }
  return `${restSeconds} secondes`;
}

// Formats a distance-based reps value ("30m", "20-30m"...) for embedding
// mid-sentence — strips the trailing unit but preserves the number AS
// GIVEN, whether it's a single value or an already-authored range. Never
// reconstruct a range by hardcoding one bound and parsing the other out of
// reps: that's exactly what previously turned "20-30m" into "20-20 mètres"
// (parseNum only ever reads the first number in the string) and, even for
// a plain "30m", produced a range the displayed reps field never had.
function fmtDistance(reps: string, fallback: string): string {
  const m = reps.match(/^(\d+(?:-\d+)?)\s*m\b/i);
  return m ? m[1] : fallback;
}

// Same idea as fmtDistance above, but for reps expressed in steps ("30
// pas", "20-30 pas") rather than meters — used for loaded carries/crawls
// (Farmer Walk, Sandbag Carry, Bear Crawl), which are far easier to count
// by steps than to measure out a fixed distance in a home or small gym
// setup without a marked track.
function fmtSteps(reps: string, fallback: string): string {
  const m = reps.match(/^(\d+(?:-\d+)?)\s*pas\b/i);
  return m ? m[1] : fallback;
}

// Parses a duration-based reps value regardless of whether it's expressed
// in minutes ("1 min") or seconds ("30s") — normalizes to seconds so a
// caller written for one unit is never handed a raw number in the other
// (e.g. reps="1 min" must never render as "1 seconde").
function parseSecondsAnyUnit(reps: string, fallbackSeconds: number): number {
  const minMatch = reps.match(/(\d+)\s*min\b/i);
  if (minMatch) return parseInt(minMatch[1], 10) * 60;
  const secMatch = reps.match(/(\d+)\s*s\b/i);
  if (secMatch) return parseInt(secMatch[1], 10);
  return fallbackSeconds;
}

// Deterministically picks one phrasing from a pool given a variant seed, so
// the same exercise reads differently across sessions/weeks instead of
// repeating the exact same sentence every single time it comes up.
function pickFromPool(pool: string[], variantSeed: number): string {
  const idx = ((variantSeed % pool.length) + pool.length) % pool.length;
  return pool[idx];
}

function resolveInstructions(src: InstructionsSource, sets: number, reps: string, restSeconds: number, variantSeed: number): string {
  return typeof src === 'function' ? src(sets, reps, restSeconds, variantSeed) : src;
}

export const EXERCISE_LIBRARY: LibraryExercise[] = [
  // ── CARDIO ────────────────────────────────────────────────────────────────
  {
    name: 'Cycling',
    category: 'cardio',
    goals: ['Cardio', 'Perte de poids', 'Endurance', 'Récupération active'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 1,
    reps: '18 min',
    rest_seconds: 0,
    instructions:
      (_sets, reps) => {
        const min = parseNum(reps, 18);
        const surgeEvery = Math.max(3, Math.round(min / 4));
        return `Vélo stationnaire : pédalez ${min} minutes en continu à une cadence de 70-90 tr/min, intensité modérée (vous devez pouvoir parler, RPE 5-6/10). Toutes les ${surgeEvery} minutes environ, accélérez 30 secondes en résistance plus forte puis revenez à l'allure de base.`;
      },
  },
  {
    name: 'Rowing',
    category: 'cardio',
    goals: ['Cardio', 'Endurance', 'Perte de poids', 'Renforcement général'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 1,
    reps: '15 min',
    rest_seconds: 0,
    instructions:
      (_sets, reps) => `Rameur : ${parseNum(reps, 15)} minutes, technique jambes → bassin → bras à la traction puis bras → bassin → jambes au retour. Visez 20-24 coups/minute à effort régulier (RPE 6/10). Gardez le dos droit, ne l'arrondissez jamais en fin de traction.`,
  },
  {
    name: 'Elliptique',
    category: 'cardio',
    goals: ['Cardio', 'Endurance', 'Récupération active'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 1,
    reps: '20 min',
    rest_seconds: 0,
    instructions:
      (_sets, reps) => `Elliptique : ${parseNum(reps, 20)} minutes à allure régulière, poussez avec les jambes et tirez avec les bras pour solliciter le haut du corps. Intensité modérée (RPE 5/10), sans à-coups.`,
  },
  {
    name: 'Stairmaster',
    category: 'cardio',
    goals: ['Cardio', 'Perte de poids', 'Endurance'],
    levels: ['intermediaire', 'avance'],
    sets: 1,
    reps: '12 min',
    rest_seconds: 0,
    instructions:
      (_sets, reps) => `Stairmaster : ${parseNum(reps, 12)} minutes de montée continue, posture droite (ne vous penchez pas sur les accoudoirs), pas complets. Intensité soutenue (RPE 6-7/10).`,
  },
  {
    name: 'Sprint Interval',
    category: 'cardio',
    goals: ['Cardio', 'Perte de poids', 'Puissance'],
    levels: ['intermediaire', 'avance'],
    sets: 8,
    reps: '30s',
    rest_seconds: 60,
    instructions:
      (sets, reps, rest) => {
        const warmupSets = Math.max(1, Math.min(2, Math.round(sets / 4)));
        return `Tapis de course : ${sets} séries de ${parseNum(reps, 30)} secondes à allure rapide/sprint (RPE 8-9/10), suivies de ${fmtRest(rest)} de marche/récupération. Augmentez progressivement la vitesse sur les ${warmupSets} premières séries.`;
      },
  },
  {
    name: 'Corde à Sauter Intervalles',
    category: 'cardio',
    goals: ['Cardio', 'Perte de poids', 'Vitesse / Réactivité', 'Endurance rounds', 'Coordination'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 10,
    reps: '30s',
    rest_seconds: 20,
    instructions:
      (sets, reps, rest) => `Corde à sauter : ${sets} séries de ${fmtRest(parseSecondsAnyUnit(reps, 30))} de sauts réguliers (poignets qui tournent, pas les bras), amortissez sur l'avant du pied. ${fmtRest(rest)} de repos entre séries. Débutant : sautez à un rythme confortable sans viser la vitesse.`,
  },
  {
    name: 'Jump Rope',
    category: 'cardio',
    goals: ['Cardio', 'Perte de poids', 'Coordination', 'Vitesse / Réactivité'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 1,
    reps: '10 min',
    rest_seconds: 0,
    instructions:
      (_sets, reps) => {
        const min = parseNum(reps, 10);
        const chunk = Math.max(1, Math.min(2, Math.round(min / 5)));
        return `Corde à sauter : ${min} minutes en continu (fractionnez en périodes de ${chunk}-${chunk + 1} min si nécessaire au début), rythme régulier, genoux légèrement fléchis, regard droit devant.`;
      },
  },
  {
    name: 'Assault Bike Intervalles',
    category: 'cardio',
    goals: ['Cardio', 'Perte de poids', 'Explosivité', 'VO2 max', 'Puissance'],
    levels: ['intermediaire', 'avance'],
    sets: 8,
    reps: '20s',
    rest_seconds: 40,
    instructions:
      (sets, reps, rest) => `Assault bike : ${sets} séries de ${parseNum(reps, 20)} secondes à effort maximal (bras et jambes ensemble), ${fmtRest(rest)} de récupération à allure lente. Gardez le dos droit, propulsez avec tout le corps.`,
  },

  // ── SPORT (boxe / escalade) ──────────────────────────────────────────────
  {
    name: 'Speed Bag',
    category: 'sport',
    goals: ['Cardio', 'Coordination', 'Boxe'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 4,
    reps: '2 min',
    rest_seconds: 60,
    instructions:
      (sets, reps, rest) => `Speed bag : ${sets} rounds de ${parseNum(reps, 2)} minutes. Gardez les épaules relâchées, frappez avec un rythme régulier et léger (ce n'est pas un exercice de puissance mais de rythme et de coordination œil-main). ${fmtRest(rest)} de repos entre les rounds.`,
  },
  {
    name: 'Punching Bag Combo',
    category: 'sport',
    goals: ['Cardio', 'Puissance', 'Boxe', 'Perte de poids'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 5,
    reps: '2 min',
    rest_seconds: 60,
    instructions:
      (sets, reps, rest, variantSeed) => {
        const pool = [
          "enchaînant jab-cross-hook (1-2-3), gardez la garde haute entre les combos et engagez les hanches sur chaque coup",
          "enchaînant jab-jab-cross, en gardant les appuis mobiles et un retour systématique en garde",
          "alternant combos courts (2-3 coups) et déplacements, comme pour couper l'angle face à un adversaire",
          "variant la puissance : quelques coups légers pour la vitesse puis un combo appuyé pour la puissance",
        ];
        return `Sac de frappe : ${sets} rounds de ${parseNum(reps, 2)} minutes en ${pickFromPool(pool, variantSeed)}. ${fmtRest(rest)} de repos entre les rounds.`;
      },
  },
  {
    name: 'Finger Board',
    category: 'sport',
    goals: ['Escalade', 'Force des doigts'],
    levels: ['intermediaire', 'avance'],
    sets: 6,
    reps: '10s',
    rest_seconds: 180,
    instructions:
      (sets, reps, rest) => `Hangboard : ${sets} séries de ${parseNum(reps, 10)} secondes de suspension sur une prise moyenne, bras tendus, épaules engagées (pas relâchées). Récupération complète de ${fmtRest(rest)} entre séries : c'est un travail tendineux à haute intensité, ne réduisez pas le repos.`,
  },
  {
    name: 'Campus Board',
    category: 'sport',
    goals: ['Escalade', 'Puissance des doigts'],
    levels: ['avance'],
    sets: 5,
    reps: '5',
    rest_seconds: 150,
    instructions:
      (sets, reps, rest) => `Campus board : ${sets} séries de ${parseNum(reps, 5)} mouvements dynamiques bras-à-bras entre les lattes, sans les pieds. Réservé aux grimpeurs confirmés déjà à l'aise sur prises suspendues. Repos complet de ${fmtRest(rest)} entre séries.`,
  },
  {
    name: 'Tirage Élastique Nage',
    category: 'sport',
    goals: ['Endurance eau', 'Puissance propulsion', 'Technique de nage'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 3,
    reps: '20',
    rest_seconds: 45,
    instructions:
      (sets, reps, rest) => `Élastique fixé à un point stable : reproduisez le mouvement de traction de votre nage principale (crawl ou brasse), en insistant sur le passage sous l'eau à vitesse constante, coude haut. ${sets} séries de ${parseNum(reps, 20)} tirages, ${fmtRest(rest)} de repos.`,
  },

  // ── FONCTIONNEL ──────────────────────────────────────────────────────────
  {
    name: 'Box Jump',
    category: 'fonctionnel',
    goals: ['Puissance', 'Explosivité', 'Cardio'],
    levels: ['intermediaire', 'avance'],
    sets: 5,
    reps: '5',
    rest_seconds: 90,
    instructions:
      (sets, reps, rest) => `Box jump : ${sets} séries de ${parseNum(reps, 5)} sauts sur une box adaptée à votre niveau. Réception souple genoux fléchis, redescendez TOUJOURS en marchant (ne sautez jamais en arrière). ${fmtRest(rest)} de repos entre séries pour rester explosif.`,
  },
  {
    name: 'Battle Rope Wave',
    category: 'fonctionnel',
    goals: ['Cardio', 'Puissance', 'Endurance musculaire', 'Perte de poids'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 8,
    reps: '20s',
    rest_seconds: 40,
    instructions:
      (sets, reps, rest) => `Battle ropes : ${sets} séries de ${parseNum(reps, 20)} secondes d'effort maximal en vagues alternées (une main puis l'autre), genoux légèrement fléchis, gainage actif. ${fmtRest(rest)} de repos entre séries.`,
  },
  {
    name: 'Sledgehammer Swing',
    category: 'fonctionnel',
    goals: ['Puissance', 'Endurance musculaire', 'Cardio'],
    levels: ['intermediaire', 'avance'],
    sets: 4,
    reps: '10',
    rest_seconds: 60,
    instructions:
      (sets, reps, rest) => {
        const total = parseNum(reps, 10);
        const half = Math.round(total / 2);
        return `Marteau sur pneu : ${sets} séries de ${total} frappes alternées (${half} côté droit, ${total - half} côté gauche), pivotez avec les hanches et laissez le marteau accélérer dans la frappe. ${fmtRest(rest)} de repos entre séries.`;
      },
  },
  {
    name: 'Farmer Walk',
    category: 'fonctionnel',
    goals: ['Force', 'Préhension', 'Gainage'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 4,
    reps: '30-40 pas',
    rest_seconds: 90,
    instructions:
      (sets, reps, rest) => `Farmer walk : ${sets} séries de ${fmtSteps(reps, '30-40')} pas de marche chargée (une charge lourde dans chaque main), dos droit, épaules basses, pas contrôlés et réguliers. ${fmtRest(rest)} de repos entre séries.`,
  },
  {
    name: 'Sandbag Carry',
    category: 'fonctionnel',
    goals: ['Force', 'Préhension', 'Endurance musculaire', 'Force fonctionnelle', 'Puissance dans les contacts'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 4,
    reps: '30-40 pas',
    rest_seconds: 90,
    instructions:
      (_sets, reps, rest) => `Sac de sable : portez-le contre la poitrine (bear hug) ou sur une épaule sur ${fmtSteps(reps, '30-40')} pas, gainage actif, respiration régulière. Alternez l'épaule à chaque série si porté en position épaule. ${fmtRest(rest)} de repos.`,
  },
  {
    // Bear Crawl previously had no dedicated library entry at all: it only
    // appeared as a Farmer Walk equipment-fallback alternative (see
    // EXERCISE_ALTERNATIVES in programTemplates.ts) and in the pictogram
    // map, so anyone actually assigned it got NO instructions whatsoever.
    // Distance in meters doesn't map cleanly to a slow, awkward
    // hand-and-foot crawl either — like Farmer Walk/Sandbag Carry above,
    // steps are what's actually countable without a marked track.
    name: 'Bear Crawl',
    category: 'fonctionnel',
    goals: ['Force fonctionnelle', 'Gainage', 'Épaules', 'Coordination'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 3,
    reps: '20 pas',
    rest_seconds: 75,
    instructions:
      (sets, reps, rest) => `Bear crawl : à quatre pattes, genoux à quelques centimètres du sol sans les poser, avancez en déplaçant une main et le pied opposé en même temps, dos plat et bassin stable (ne pas monter les fesses). ${sets} séries de ${fmtSteps(reps, '20')} pas, ${fmtRest(rest)} de repos entre séries.`,
  },
  {
    name: 'Sandbag Clean',
    category: 'fonctionnel',
    goals: ['Puissance', 'Force fonctionnelle', 'Explosivité', 'Conditionnement général'],
    levels: ['intermediaire', 'avance'],
    sets: 5,
    reps: '6',
    rest_seconds: 90,
    instructions:
      (sets, reps, rest) => `Sandbag clean : depuis le sol, tirez explosivement le sac jusqu'aux épaules en utilisant les hanches (pas le bas du dos), réceptionnez en léger squat. Reposez le sac entre chaque répétition. ${sets} séries de ${parseNum(reps, 6)}, ${fmtRest(rest)} de repos entre séries.`,
  },
  {
    name: 'Échelle Agilité Ickey Shuffle',
    category: 'fonctionnel',
    goals: ['Agilité', 'Vitesse de déplacement', 'Vitesse', 'Coordination', 'Vitesse / Réactivité'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 6,
    reps: '20s',
    rest_seconds: 30,
    instructions:
      (sets, reps, rest) => `Échelle d'agilité : un pied dans chaque case puis un pied à l'extérieur en avançant (ickey shuffle), restez sur la pointe des pieds, regard devant. ${sets} passages de ${parseNum(reps, 20)} secondes, ${fmtRest(rest)} de repos entre chaque.`,
  },
  {
    name: 'Sprint Navette (cônes)',
    category: 'fonctionnel',
    goals: ['Agilité', 'Vitesse', 'Vitesse de déplacement', 'Endurance terrain'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 6,
    reps: '20s',
    rest_seconds: 40,
    instructions:
      (sets, _reps, rest) => `Cônes espacés de 5-10 mètres : sprintez d'un cône à l'autre en touchant le sol à chaque changement de direction, restez bas sur les appuis. ${sets} allers-retours, ${fmtRest(rest)} de repos entre séries.`,
  },
  {
    name: 'Sled Push',
    category: 'fonctionnel',
    goals: ['Puissance', 'Force', 'Puissance dans les contacts', 'Force en mêlée', 'Conditionnement général'],
    levels: ['intermediaire', 'avance'],
    sets: 5,
    reps: '20m',
    rest_seconds: 90,
    instructions:
      (_sets, reps, rest) => `Traîneau : poussez sur ${fmtDistance(reps, '15-20')} mètres avec les bras tendus (position haute) ou fléchis (position basse, plus intense), petits pas puissants, dos droit. ${fmtRest(rest)} de repos entre séries.`,
  },
  {
    name: 'Wall Ball Shot',
    category: 'fonctionnel',
    goals: ['Conditionnement général', 'Endurance musculaire', 'Puissance', 'Cardio'],
    levels: ['intermediaire', 'avance'],
    sets: 5,
    reps: '15',
    rest_seconds: 60,
    instructions:
      (sets, reps, rest) => `Wall ball : depuis un squat complet, projetez la balle vers une cible en hauteur en utilisant l'élan des jambes, réceptionnez et enchaînez directement le squat suivant. ${sets} séries de ${parseNum(reps, 15)}, ${fmtRest(rest)} de repos entre séries.`,
  },

  // ── MOBILITÉ ─────────────────────────────────────────────────────────────
  {
    name: 'Étirements Ischio-Jambiers (sangle)',
    category: 'mobilite',
    goals: ['Souplesse', 'Récupération', 'Mobilité'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 2,
    reps: '30s par jambe',
    rest_seconds: 20,
    instructions:
      (sets, reps) => `Sangle d'étirement : allongé sur le dos, passez la sangle sous la voûte plantaire, jambe tendue à la verticale, tirez doucement vers vous jusqu'à sentir un étirement (pas de douleur). Maintenez ${parseNum(reps, 30)} secondes, ${sets} fois par jambe, respiration lente.`,
  },
  {
    name: 'Étirements Assistés (bloc)',
    category: 'mobilite',
    goals: ['Souplesse', 'Mobilité', 'Récupération'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 2,
    reps: '45s',
    rest_seconds: 20,
    instructions:
      (sets, reps) => `Blocs de yoga : utilisez-les sous les mains (posture du triangle ou fente basse) ou sous le bassin (pont/bridge) pour réduire l'amplitude nécessaire et tenir la posture sans forcer. Maintenez chaque position ${parseNum(reps, 45)} secondes, ${sets} répétitions, respiration profonde.`,
  },
  {
    name: 'Mobilité Guidée (tapis de sol)',
    category: 'mobilite',
    goals: ['Souplesse', 'Mobilité', 'Récupération', 'Prévention blessures'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 1,
    reps: '10 min',
    rest_seconds: 0,
    // Deliberately doesn't itemize a fixed per-movement breakdown (e.g. "2
    // min de ceci, 30s de cela") — that breakdown would need to be
    // recomputed proportionally every time the total duration varies, and
    // would drift the moment it wasn't. Describing the flow qualitatively
    // and telling the person to split the total evenly stays correct at
    // any duration.
    instructions:
      (_sets, reps) => `Tapis de sol : enchaînez ${parseNum(reps, 10)} minutes de mobilité au sol — Cat-Cow, rotation thoracique, étirement des psoas en fente basse, respiration diaphragmatique — en répartissant le temps équitablement entre chaque mouvement. Mouvements lents et contrôlés, jamais de à-coups.`,
  },
  {
    name: 'Auto-massage Dos (balle)',
    category: 'mobilite',
    goals: ['Récupération', 'Mobilité', 'Prévention blessures', 'Récupération active'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 1,
    reps: '5 min',
    rest_seconds: 0,
    instructions:
      (_sets, reps) => `Balle de massage : placez la balle entre le dos et un mur (ou au sol), déplacez-vous lentement pour localiser les points tendus, maintenez 20-30 secondes sur chaque zone sensible. ${parseNum(reps, 5)} minutes au total, respiration profonde.`,
  },
  {
    name: 'Auto-massage Pieds (balle)',
    category: 'mobilite',
    goals: ['Récupération', 'Mobilité', 'Prévention blessures'],
    levels: ['debutant', 'intermediaire', 'avance'],
    sets: 1,
    reps: '3 min',
    rest_seconds: 0,
    instructions:
      (_sets, reps) => {
        const min = parseNum(reps, 3);
        const perFoot = Math.round((min * 60) / 2 / 30) * 30; // nearest 30s per foot
        const perFootLabel = perFoot >= 60 ? `${Math.floor(perFoot / 60)}min${perFoot % 60 ? perFoot % 60 : ''}` : `${perFoot}s`;
        return `Balle de massage : debout ou assis, faites rouler la balle sous la voûte plantaire en appuyant modérément, environ ${perFootLabel} par pied. Idéal en récupération après course ou séance debout prolongée.`;
      },
  },
];

// Returns the library exercises compatible with the user's equipment for a
// given category, sorted so exercises matching the user's objectives come
// first (best match), then by suitability for the user's level.
export function getCompatibleLibraryExercises(
  category: ExerciseCategory,
  userEquipment: string[],
  objectifs: string[] = [],
  level: 'debutant' | 'intermediaire' | 'avance' = 'intermediaire',
): LibraryExercise[] {
  const candidates = EXERCISE_LIBRARY.filter(
    ex => ex.category === category && hasRequiredEquipment(ex.name, userEquipment),
  );

  const score = (ex: LibraryExercise): number => {
    let s = 0;
    if (ex.goals.some(g => objectifs.includes(g))) s += 10;
    if (ex.levels.includes(level)) s += 5;
    return s;
  };

  return [...candidates].sort((a, b) => score(b) - score(a));
}

// ─────────────────────────────────────────────────────────────────────────────
// MOVEMENT PATTERNS — covers the strength-training catalogue (the exercises
// defined with equipment requirements in equipment.ts but not part of
// EXERCISE_LIBRARY above, which only covers cardio/sport/fonctionnel/mobilite).
//
// This serves two purposes:
//   1. Generate a short, useful "what to do / how / cue" instruction for any
//      strength exercise that doesn't already have one (keyword-matched, so
//      it also covers name variants not explicitly listed).
//   2. Act as a last-resort substitution pool: if a session exercise has no
//      equipment-compatible option in EXERCISE_ALTERNATIVES (the curated,
//      hand-picked substitutions in programTemplates.ts), we can still search
//      every other exercise sharing the same movement pattern and equipped
//      compatibly — instead of just dropping the exercise from the session.
// ─────────────────────────────────────────────────────────────────────────────

interface MovementPattern {
  pattern: string;
  keywords: string[]; // matched against the lowercased exercise name
  exercises: string[]; // known exercise names that belong to this pattern
  instructions: string;
  muscles: string[]; // muscle groups this pattern targets, for display
}

const MOVEMENT_PATTERNS: MovementPattern[] = [
  {
    pattern: 'poussee_horizontale',
    keywords: ['développé couché', 'développé incliné', 'pompes', 'dips'],
    exercises: [
      'Développé Couché', 'Développé Couché Haltères', 'Développé Couché Machine', 'Développé Incliné', 'Développé Incliné Haltères', 'Développé Incliné Machine', 'Développé Poitrine Assis', 'Pompes', 'Pompes Diamant', 'Pompes Inclinées', 'Pompes Déclinées', 'Pompes Serrées', 'Pompes sur poings', 'Dips', 'Pompes Lestées', 'Pompes Archer',
    ],
    instructions:
      "Mouvement de poussée horizontale (poitrine/triceps) : descendez la charge de façon contrôlée jusqu'à la poitrine, puis poussez en expirant. Gardez les omoplates serrées et les pieds ancrés au sol tout au long du mouvement.",
    muscles: ['Poitrine', 'Triceps'],
  },
  {
    pattern: 'poussee_horizontale_isolation',
    keywords: ['écarté', 'butterfly', 'pec deck', 'crossover'],
    exercises: [
      'Écartés Haltères', 'Butterfly', 'Pec Deck', 'Cable Crossover',
    ],
    instructions:
      "Isolation poitrine (écarté) : bras légèrement fléchis et fixes, ouvrez en grand arc jusqu'à sentir l'étirement de la poitrine, puis refermez en contractant sans que les coudes ne fassent le travail.",
    muscles: ['Poitrine'],
  },
  {
    pattern: 'poussee_verticale',
    keywords: ['militaire', 'develope machine', 'landmine press', 'pompes épaules'],
    exercises: [
      'Développé Militaire', 'Développé Machine', 'Développé Épaules Assis', 'Pompes Épaules', 'Landmine Press',
    ],
    instructions:
      "Mouvement de poussée verticale (épaules) : poussez la charge au-dessus de la tête en gardant le tronc gainé. Évitez de cambrer le bas du dos, contrôlez la descente.",
    muscles: ['Delts', 'Triceps'],
  },
  {
    pattern: 'poussee_verticale_isolation',
    keywords: ['élévation'],
    exercises: [
      'Élévations Latérales', 'Élévations Frontales',
    ],
    instructions:
      "Isolation épaules (élévation) : légère flexion des coudes maintenue tout du long, montez jusqu'à hauteur d'épaule sans tricher avec le dos, contrôlez la descente.",
    muscles: ['Delts'],
  },
  {
    pattern: 'tirage_horizontal',
    keywords: ['tirage horizontal', 'rowing', 'tirage élastique', 'tirage poulie bas', 'traction australienne', 'traction australe', 'renegade row'],
    exercises: [
      'Tirage Horizontal', 'Tirage Horizontal Barre', 'Rowing Haltères Buste Penché', 'Rowing Haltère Un Bras', 'Rowing Kettlebell', 'Rowing Landmine', 'Rowing Barre Hexagonale', 'Rowing Sac de Sable', 'Renegade Row', 'Tirage Élastique Horizontal', 'Traction Australienne', 'Rowing sous Table',
    ],
    instructions:
      "Mouvement de tirage horizontal (dos) : tirez en amenant les coudes vers l'arrière, serrez les omoplates en fin de mouvement, puis contrôlez le retour sans laisser tomber la charge.",
    muscles: ['Dos', 'Biceps'],
  },
  {
    // Face Pull / Y-T-W used to sit in 'tirage_horizontal', so the weekly
    // rotation could turn a heavy barbell row into a light face pull (or the
    // reverse). They train the rear delts and the rotator cuff, not the lats:
    // they get their own pattern.
    pattern: 'arriere_epaule',
    keywords: ['face pull', 'y-t-w', 'oiseau'],
    exercises: ['Face Pull', 'Y-T-W Raises (dos nageur)'],
    instructions:
      "Arrière d'épaule et coiffe des rotateurs : tirez vers le visage (ou montez les bras en Y, T puis W) en ouvrant les coudes et en rapprochant les omoplates, sans hausser les épaules. Charge légère, contraction d'une seconde en fin de mouvement.",
    muscles: ['Épaules', 'Trapèzes'],
  },
  {
    pattern: 'tirage_vertical',
    keywords: ['traction', 'lat pulldown', 'tirage nuque', 'tirage poulie haute', 'pull-down', 'deadhang', 'pull-up', 'élastique de traction'],
    exercises: [
      'Traction Pronation', 'Traction Supination', 'Traction Assistée Élastique', 'Lat Pulldown', 'Tirage Poulie Haute', 'Pull-up Ladder', 'Traction Pronation Lestée', 'Pull-down', 'Tirage Nuque Poulie', 'Muscle-up', 'Deadhang',
    ],
    instructions:
      "Mouvement de tirage vertical (dos/biceps) : initiez en abaissant les omoplates avant de plier les bras, montez la poitrine vers la barre plutôt que le menton, contrôlez la descente.",
    muscles: ['Dos', 'Biceps'],
  },
  {
    pattern: 'squat',
    keywords: ['squat', 'leg press', 'press cuisses', 'sandbag squat', 'landmine squat'],
    exercises: [
      'Squat', 'Squat Barre', 'Squat Avant', 'Squat Overhead', 'Box Squat', 'Zercher Squat', 'Squat Goblet', 'Squat Goblet Lent', 'Squat Machine', 'Hack Squat Machine', 'Leg Press', 'Squat Jump', 'Sandbag Squat', 'Landmine Squat', 'Squat Lesté (gilet)', 'Pistol Squat', 'Pistol Squat Assisté',
    ],
    instructions:
      "Mouvement de squat (jambes/fessiers) : descendez hanches en arrière et genoux alignés avec les pieds, dos neutre, jusqu'à cuisses parallèles au sol si la mobilité le permet. Poussez par les talons pour remonter.",
    muscles: ['Quadriceps', 'Glutes'],
  },
  {
    pattern: 'hinge',
    keywords: ['soulevé de terre', 'good morning', 'hip thrust', 'rdl', 'hip hinge', 'kettlebell swing', 'kettlebell clean', 'kettlebell snatch', 'trap bar', 'extension lombaire'],
    exercises: [
      'Soulevé de Terre', 'Soulevé de Terre Roumain', 'Soulevé de Terre Trap Bar', 'Good Morning', 'Hip Thrust', 'Ischio Hip Thrust', 'Single Leg RDL', 'Hip Hinge Kettlebell', 'Kettlebell Swing', 'Kettlebell Clean', 'Kettlebell Snatch', 'Extension Lombaire',
    ],
    instructions:
      "Mouvement de charnière de hanche (fessiers/ischios) : gardez le dos neutre, poussez les hanches vers l'arrière en gardant les tibias quasi verticaux, puis remontez en contractant fort les fessiers (pas en cambrant le dos).",
    muscles: ['Ischio-jambiers', 'Glutes'],
  },
  {
    pattern: 'fente',
    keywords: ['fente', 'step up', 'lunge'],
    exercises: [
      'Fentes', 'Fentes Marchées', 'Fentes Profondes', 'Fentes Sautées', 'Step Up', 'Step Up Haltères',
    ],
    instructions:
      "Mouvement unilatéral (fentes/step up) : descendez verticalement sur la jambe avant sans que le genou ne dépasse trop la pointe du pied, poussez par le talon avant pour remonter. Gardez le buste droit.",
    muscles: ['Quadriceps', 'Glutes'],
  },
  {
    pattern: 'biceps',
    keywords: ['curl', 'pupitre'],
    exercises: [
      'Curl Biceps', 'Curl Barre', 'Curl Concentré', 'Curl Marteau', 'Curl Poulie', 'Curl Pupitre',
    ],
    instructions:
      "Isolation biceps : gardez les coudes fixes le long du corps (ne les laissez pas partir vers l'avant), contractez fort en haut du mouvement, contrôlez la descente sans à-coup.",
    muscles: ['Biceps'],
  },
  {
    // Wrist Curl was previously lumped into the 'biceps' pattern above
    // (same name prefix "curl", but a completely different muscle group —
    // forearm, not biceps). That meant the exercise-swap picker could
    // offer a wrist curl as an "alternative" to a biceps curl, or vice
    // versa. Split into its own pattern, and added the extensor-side
    // counterpart (Wrist Curl Inversé) — before this, only the flexor side
    // had any dedicated exercise at all, and training only one side of the
    // forearm is a common contributor to elbow issues (tennis/golfer's
    // elbow) over time.
    pattern: 'avant_bras',
    keywords: ['wrist', 'poignet'],
    exercises: [
      'Wrist Curl', 'Wrist Curl Inversé',
    ],
    instructions:
      "Avant-bras (poignet) : amplitude au niveau du poignet uniquement, avant-bras posé/stabilisé sur le banc ou la cuisse, mouvement lent et contrôlé dans les deux sens.",
    muscles: ['Avant-bras'],
  },
  {
    pattern: 'triceps',
    keywords: ['triceps', 'kick-back'],
    exercises: [
      'Extension Triceps', 'Extension Triceps Haltère', 'Extension Triceps Poulie', 'Kick-back Triceps',
    ],
    instructions:
      "Isolation triceps : gardez le coude fixe et proche du corps, étendez complètement sans verrouiller brutalement l'articulation, contrôlez le retour.",
    muscles: ['Triceps'],
  },
  {
    pattern: 'mollets',
    keywords: ['mollet', 'calf'],
    exercises: [
      'Mollets Debout', 'Calf Raise Machine', 'Calf Raises Excentrique',
    ],
    instructions:
      "Mollets : montez sur la pointe des pieds en contractant fort en haut, puis redescendez lentement sous l'horizontale si votre appui le permet, pour un étirement complet.",
    muscles: ['Mollets'],
  },
  {
    pattern: 'jambes_isolation_ischio',
    keywords: ['leg curl', 'nordic'],
    exercises: [
      'Leg Curl', 'Leg Curl Assis', 'Nordic Hamstring', 'Leg Curl Glissé',
    ],
    instructions:
      "Isolation ischio-jambiers : mouvement contrôlé sur toute l'amplitude, évitez les à-coups, marquez une contraction brève en position de charge maximale avant de revenir lentement.",
    muscles: ['Ischio-jambiers'],
  },
  {
    pattern: 'jambes_isolation_quad',
    keywords: ['leg extension', 'extensions jambes'],
    exercises: [
      'Leg Extension',
    ],
    instructions:
      "Isolation quadriceps : mouvement contrôlé sur toute l'amplitude, évitez les à-coups, marquez une contraction brève en position de charge maximale avant de revenir lentement.",
    muscles: ['Quadriceps'],
  },
  {
    pattern: 'core',
    keywords: ['gainage', 'planche', 'russian twist', 'dead bug', 'bird-dog', 'hollow', 'v-up', 'dragon flag', 'l-sit', 'plank', 'superman', 'ghd', 'landmine rotation'],
    exercises: [
      'Gainage Planche', 'Gainage Latéral', 'Gainage Dynamique', 'Superman', 'Bird-Dog', 'Dead Bug', 'Russian Twist', 'Russian Twist Lesté', 'Russian Twist Médecine Ball', 'Hollow Body Hold', 'V-Up', 'Dragon Flag', 'L-Sit', 'Plank Up-Down', 'Plank Shoulder Tap', 'Ab Wheel Rollout', 'GHD Sit-up', 'Landmine Rotation', 'Rotation Assise (Buste)', 'Pilates Hundred', 'Pilates Roll Up', 'Élévation Jambe Lestée',
    ],
    instructions:
      "Gainage : gardez le bassin neutre (ni cambré ni arrondi), respirez normalement sans bloquer, contractez la sangle abdominale tout au long de l'exercice plutôt que de la relâcher entre les répétitions.",
    muscles: ['Core'],
  },
  {
    pattern: 'explosif',
    keywords: ['burpee', 'mountain climber', 'high knees', 'box jump', 'médecine ball slam', 'medicine ball slam', 'sandbag clean'],
    exercises: [
      'Burpees', 'Mountain Climber', 'High Knees', 'Box Jump', 'Medicine Ball Slam', 'Sandbag Clean',
    ],
    instructions:
      "Mouvement explosif/cardio : privilégiez la vitesse d'exécution à la charge, réceptionnez toujours en souplesse (genoux fléchis), ralentissez si la technique se dégrade en fin de série.",
    muscles: ['Cardio', 'Puissance'],
  },
  {
    pattern: 'trapezes',
    keywords: ['shrug'],
    exercises: [
      'Shrugs', 'Shrugs Haltères', 'Shrugs Trap Bar',
    ],
    instructions:
      "Haussements d'épaules (trapèzes) : montez les épaules verticalement vers les oreilles sans rouler, marquez une contraction d'une seconde en haut, redescendez lentement.",
    muscles: ['Trapèzes'],
  },
  {
    pattern: 'doigts_escalade',
    keywords: ['finger board', 'campus', 'system board'],
    exercises: [
      'Finger Board', 'Campus Board', 'System Board',
    ],
    instructions:
      "Travail des doigts : privilégiez une prise fermée mais sans forcer sur l'articulation, échauffez-vous progressivement, arrêtez immédiatement en cas de douleur tendineuse (pas seulement musculaire).",
    muscles: ['Doigts'],
  },
  {
    pattern: 'complexe_full_body',
    keywords: ['thruster'],
    exercises: [
      'Thruster',
    ],
    instructions:
      "Mouvement complexe (squat + poussée) : enchaînez un squat avant complet puis, dans le même élan, poussez la charge au-dessus de la tête en extension complète des jambes. Rythme continu, sans pause en haut du squat.",
    muscles: ['Full Body', 'Quadriceps', 'Épaules'],
  },
  {
    pattern: 'portage_charge',
    keywords: ['rucking', 'marche lestée'],
    exercises: [
      'Marche Lestée (Rucking)',
    ],
    instructions:
      "Portage de charge (rucking) : marchez à allure soutenue avec le gilet lesté, posture droite, foulée naturelle. Commencez par une durée modérée et augmentez-la progressivement avant d'augmenter la charge.",
    muscles: ['Cardio', 'Core', 'Jambes'],
  },
  {
    pattern: 'etirement',
    keywords: ['étirement', 'stretch'],
    exercises: [],
    instructions:
      "Étirement : maintenez la position sans à-coup jusqu'à sentir une tension légère (jamais de douleur), respirez profondément et relâchez progressivement.",
    muscles: ['Souplesse'],
  },
];

const PATTERN_BY_EXERCISE: Record<string, MovementPattern> = MOVEMENT_PATTERNS.reduce(
  (acc, mp) => {
    for (const name of mp.exercises) acc[name] = mp;
    return acc;
  },
  {} as Record<string, MovementPattern>,
);

function findPattern(exerciseName: string): MovementPattern | null {
  if (PATTERN_BY_EXERCISE[exerciseName]) return PATTERN_BY_EXERCISE[exerciseName];
  const lower = exerciseName.toLowerCase();
  for (const mp of MOVEMENT_PATTERNS) {
    if (mp.keywords.some(k => lower.includes(k))) return mp;
  }
  return null;
}

// Muscle groups for the cardio/sport/fonctionnel/mobilite library exercises,
// which aren't part of the strength movement-pattern catalogue above.
const LIBRARY_MUSCLES: Record<string, string[]> = {
  'Cycling': ['Cardio'],
  'Rowing': ['Cardio', 'Dos'],
  'Elliptique': ['Cardio'],
  'Stairmaster': ['Cardio', 'Jambes'],
  'Sprint Interval': ['Cardio'],
  'Speed Bag': ['Cardio', 'Épaules'],
  'Punching Bag Combo': ['Cardio', 'Full Body'],
  'Finger Board': ['Doigts'],
  'Campus Board': ['Doigts'],
  'Box Jump': ['Puissance', 'Quadriceps'],
  'Battle Rope Wave': ['Cardio', 'Épaules'],
  'Sledgehammer Swing': ['Full Body'],
  'Farmer Walk': ['Préhension', 'Avant-bras', 'Trapèzes'],
  'Étirements Ischio-Jambiers (sangle)': ['Souplesse'],
  'Étirements Assistés (bloc)': ['Souplesse'],
  'Mobilité Guidée (tapis de sol)': ['Mobilité'],
  'Corde à Sauter Intervalles': ['Cardio', 'Mollets'],
  'Jump Rope': ['Cardio', 'Mollets'],
  'Assault Bike Intervalles': ['Cardio', 'Full Body'],
  'Sandbag Carry': ['Préhension', 'Avant-bras', 'Core', 'Trapèzes'],
  'Bear Crawl': ['Core', 'Épaules', 'Full Body'],
  'Sandbag Clean': ['Full Body', 'Puissance'],
  // Deadhang shares the 'tirage_vertical' movement pattern with pull-ups /
  // lat pulldown for instruction/alternative purposes (it IS fundamentally
  // a pulling-pattern hang), but what actually limits how long someone can
  // hold it is grip/forearm endurance, not back or biceps fatigue — the
  // pattern's shared muscles ['Dos', 'Biceps'] were missing that entirely.
  // This override only affects muscle-group reporting, not which exercises
  // it can be swapped for.
  'Deadhang': ['Dos', 'Avant-bras'],
  'Échelle Agilité Ickey Shuffle': ['Agilité', 'Jambes'],
  'Sprint Navette (cônes)': ['Agilité', 'Cardio'],
  'Sled Push': ['Full Body', 'Puissance'],
  'Wall Ball Shot': ['Full Body', 'Cardio'],
  'Auto-massage Dos (balle)': ['Mobilité', 'Récupération'],
  'Auto-massage Pieds (balle)': ['Mobilité', 'Récupération'],
  'Tirage Élastique Nage': ['Dos', 'Épaules'],
  // Exercises that don't belong to any strength MOVEMENT_PATTERNS entry
  // (warm-up drills, mobility work, combat-sport drills, balance work) but
  // still need a muscle-group tag for display — see
  // EXERCISE_SPECIFIC_INSTRUCTIONS below for their instructions.
  'Cat-Cow': ['Mobilité'],
  'Cercles Épaules': ['Mobilité', 'Épaules'],
  'Pont Fessier (Glute Bridge)': ['Glutes', 'Ischio-jambiers'],
  'Chaise (Wall Sit)': ['Quadriceps', 'Glutes'],
  'Respiration Diaphragmatique': ['Récupération'],
  'Rotation Hanche Assise': ['Mobilité'],
  'Rotation Thoracique': ['Mobilité'],
  'Shadow Boxing': ['Cardio'],
  'Slalom Cônes': ['Agilité', 'Cardio'],
  'Warrior Flow': ['Mobilité'],
  'Y-T-W Raises (dos nageur)': ['Dos', 'Delts'],
  'Équilibre Unipodal': ['Core', 'Équilibre'],
  'Jab Cross': ['Cardio', 'Épaules'],
  'Jab Cross (Boxe Française)': ['Cardio', 'Épaules'],
  'Hook Uppercut': ['Cardio', 'Épaules', 'Core'],
  'Kick Drill (Muay Thaï)': ['Cardio', 'Jambes'],
  'Kick Drill (Boxe Française)': ['Cardio', 'Jambes'],
  'Kick Drill (Kickboxing)': ['Cardio', 'Jambes'],
  'Punching Bag Combo (Boxe Anglaise)': ['Cardio', 'Full Body'],
  'Punching Bag Combo (Muay Thaï)': ['Cardio', 'Full Body'],
  'Punching Bag Combo (Kickboxing)': ['Cardio', 'Full Body'],
  // Seated / accessible-mobility variants (mobilité réduite) and general
  // stretches — none of these belong to a MOVEMENT_PATTERNS entry, so
  // without a tag here they'd all show as "Général".
  'Curl Biceps Assis': ['Biceps'],
  'Extension Triceps Assis': ['Triceps'],
  'Gainage Assis': ['Core'],
  'Hip Flexor Stretch': ['Mobilité', 'Hanches'],
  'Rowing Assis Élastique': ['Dos'],
  'Traction Élastique Assise': ['Dos', 'Biceps'],
  'Élévations Latérales Assises': ['Épaules'],
  'Étirements Ischio-Jambiers (toucher orteils)': ['Mobilité', 'Ischio-jambiers'],
  'Étirements Poitrine': ['Mobilité', 'Poitrine'],
  'Étirements Poitrine (mains derrière dos)': ['Mobilité', 'Poitrine'],
  'Étirements Psoas': ['Mobilité', 'Hanches'],
  // Entrées ajoutées (audit déc. 2026) : ces exercices pouvaient apparaître
  // (remplacement manuel, substitution matériel) sans groupe musculaire.
  'Assault Bike Continu': ['Cardio', 'Full Body'],
  'Cercles de Chevilles': ['Mobilité', 'Chevilles'],
  'Chaturanga': ['Triceps', 'Poitrine', 'Core'],
  'Corde à Sauter': ['Cardio', 'Mollets'],
  'Defense Slip': ['Cardio', 'Core'],
  'Donkey Kicks Lestés': ['Glutes'],
  'Downward Dog': ['Mobilité', 'Ischio-jambiers', 'Épaules'],
  'Échelle Agilité In-Out': ['Agilité', 'Jambes'],
  'Jumping Jacks': ['Cardio'],
  'Kick Drill': ['Cardio', 'Jambes'],
  'Pas Chassés (Shuffle)': ['Agilité', 'Cardio'],
  'Pont Fessier Unilatéral': ['Glutes', 'Ischio-jambiers'],
  'Prowler Push': ['Full Body', 'Puissance'],
  'Running': ['Cardio', 'Jambes'],
  'Sled Pull': ['Full Body', 'Ischio-jambiers', 'Dos'],
  'Step Touch Cardio': ['Cardio'],
  'Tree Pose': ['Équilibre', 'Mobilité'],
  'Turkish Get Up': ['Full Body', 'Épaules', 'Core'],
  'Tyre Flip': ['Full Body', 'Puissance'],
  'Warrior I': ['Mobilité', 'Jambes'],
  'Warrior II': ['Mobilité', 'Jambes'],
  'Butterfly': ['Poitrine'],
  'Pec Deck': ['Poitrine'],
  'Cable Crossover': ['Poitrine'],
};

// ─────────────────────────────────────────────────────────────────────────────
// Exercise-specific instruction overrides — take priority over the
// pattern-level generic instructions above (see getGenericInstructions).
// Same InstructionsSource type as the library above: a plain string, or a
// function re-rendered from the exercise's current sets/reps/rest_seconds
// (+ a variantSeed for entries that also rotate between several
// pre-written phrasings — the combat "combo" drills below). Three
// situations land here:
//   1. Exercises that don't fit any MOVEMENT_PATTERNS entry at all (warm-up
//      drills, mobility work, balance work, combat-sport drills) — without
//      an entry here they get NO instructions whatsoever.
//   2. Exercises that DO match a pattern but whose technique differs enough
//      from the rest of that pattern's exercises that the shared generic
//      text is actually unclear or, in Deadhang's case, wrong (it isn't a
//      pulling movement, it's a static hang, but it used to inherit
//      tirage_vertical's "pull the chest to the bar" instructions).
//   3. Combat-sport "combo" drills (punching bag, kicks...) that used to
//      show the exact same fixed round count/duration and the exact same
//      combo description in every single session — these rotate between
//      several pre-written combos (still true to what that discipline
//      actually allows: Boxe Anglaise = poings only, Muay Thaï = poings +
//      coudes + genoux + clinch, Kickboxing/Boxe Française = poings +
//      pieds) and restate the round count/rest FROM the exercise's own
//      (possibly varied) sets/rest_seconds rather than a fixed number.
// ─────────────────────────────────────────────────────────────────────────────
const EXERCISE_SPECIFIC_INSTRUCTIONS: Record<string, InstructionsSource> = {
  // ── Previously had zero instructions ──────────────────────────────────
  'Cat-Cow':
    "Cat-Cow (mobilité colonne) : à quatre pattes, alternez dos rond (menton vers la poitrine, bassin basculé) en expirant et dos creux (tête et bassin remontent) en inspirant. Mouvement lent et continu, synchronisé avec la respiration.",
  'Cercles Épaules':
    "Cercles d'épaules : bras tendus le long du corps, effectuez de grands cercles amples vers l'avant sur la première moitié des répétitions, puis vers l'arrière sur l'autre moitié. Mouvement fluide et ample, sans à-coup.",
  'Pont Fessier (Glute Bridge)':
    "Pont Fessier : allongé sur le dos, genoux fléchis, pieds à plat au sol proches des fessiers. Poussez le bassin vers le plafond en contractant fort les fessiers, sans cambrer excessivement le bas du dos, puis redescendez sans reposer complètement les fessiers au sol entre les répétitions.",
  'Respiration Diaphragmatique':
    "Respiration diaphragmatique : allongé ou assis, une main sur le ventre. Inspirez lentement par le nez en gonflant le ventre (la main se soulève, la poitrine bouge peu), puis expirez longuement par la bouche. Rythme lent et régulier pendant toute la durée.",
  'Rotation Hanche Assise':
    "Rotation de hanche assise : assis, dos droit, genou fléchi à 90°. Faites tourner lentement la jambe vers l'extérieur puis vers l'intérieur en gardant le bassin stable et le buste immobile. Amplitude progressive, sans forcer.",
  'Rotation Thoracique':
    "Rotation thoracique : allongé sur le côté, genoux fléchis à 90°, bras tendus devant vous. Ouvrez le bras du dessus vers l'arrière en faisant pivoter le haut du dos (le bassin reste immobile au sol), suivez la main du regard, puis revenez lentement.",
  'Slalom Cônes':
    "Slalom entre cônes : disposez 4-6 cônes en ligne, espacés d'environ 1 mètre. Traversez-les en zigzag le plus vite possible en gardant les appuis courts et le buste stable, puis revenez au point de départ.",
  'Warrior Flow':
    "Warrior Flow : enchaînez lentement les postures de yoga du guerrier (fente basse → guerrier II → guerrier III si le niveau le permet), en tenant chaque position quelques respirations avant de passer à la suivante. Faites la séquence des deux côtés.",
  'Y-T-W Raises (dos nageur)':
    "Y-T-W Raises : buste penché en avant (ou allongé sur le ventre), levez les bras avec une charge légère en formant successivement un Y, un T puis un W avec le corps, en serrant les omoplates à chaque position. Mouvement lent et contrôlé, sans élan.",
  'Équilibre Unipodal':
    "Équilibre unipodal : tenez-vous en équilibre sur un pied, genou légèrement fléchi, tronc gainé, regard fixé devant vous. Si l'exercice devient facile, fermez les yeux ou ajoutez de légers mouvements de bras pour vous déséquilibrer volontairement.",

  // ── Corrects a wrong inherited instruction (Deadhang isn't a pull) ────
  'Deadhang': (sets, _reps, rest) =>
    `Deadhang : suspendez-vous à la barre bras tendus, prise à largeur d'épaules, épaules légèrement engagées vers le bas (pas totalement relâchées/affaissées). Ne balancez pas, respirez normalement et tenez la position jusqu'à la durée indiquée. C'est un exercice continu (pas de répétitions) : ${sets} rounds de suspension, ${fmtRest(rest)} de repos entre chaque.`,

  // ── Combat "combo" drills — pool of pre-written variants, rotated by
  // variantSeed (see varyContinuousExercise in programTemplates.ts), and
  // the round count/rest always read from the exercise's own current
  // sets/rest_seconds instead of a fixed number. ────────────────────────
  'Shadow Boxing': (sets, _reps, _rest, variantSeed) => {
    const pool = [
      "Enchaînez des combinaisons de coups de poing dans le vide (jab, cross, crochets) en vous déplaçant, comme face à un adversaire imaginaire.",
      "Simulez un échange : 3 coups puis esquive (déplacement latéral), en gardant la garde haute en permanence.",
      "Alternez phases offensives (combos rapides) et défensives (blocage, esquive) pour travailler le rythme d'un vrai round.",
    ];
    return `${pickFromPool(pool, variantSeed)} Gardez la garde haute et les appuis toujours mobiles, sur ${sets} round${sets > 1 ? 's' : ''}.`;
  },
  'Jab Cross': (sets, _reps, rest, variantSeed) => {
    const pool = [
      "Enchaînez jab (main avant) et cross (main arrière) en pivotant sur l'avant-pied, poings qui reviennent toujours protéger le menton entre chaque coup.",
      "Double jab puis cross : deux jabs rapides pour la distance, suivis d'un cross puissant en pivotant la hanche arrière.",
      "Jab-cross-jab : variez le rythme (lent-lent-rapide) pour travailler le timing plutôt que la seule puissance.",
      "Jab au corps puis cross à la tête : changez de niveau entre les deux coups pour apprendre à varier les cibles.",
    ];
    return `${pickFromPool(pool, variantSeed)} ${sets} round${sets > 1 ? 's' : ''}, ${fmtRest(rest)} de repos entre chaque.`;
  },
  'Jab Cross (Boxe Française)': (sets, _reps, rest, variantSeed) => {
    const pool = [
      "Enchaînez jab et cross en gardant les appuis légers façon escrime — la Savate valorise la précision et la vitesse plus que la puissance pure.",
      "Jab-cross en gardant la distance : reculez d'un demi-pas après chaque combo pour retrouver l'allonge, typique de l'esquive en Savate.",
      "Jab-jab-cross rapide, poids sur l'avant-pied pour rester prêt à enchaîner un coup de pied juste après.",
    ];
    return `${pickFromPool(pool, variantSeed)} ${sets} round${sets > 1 ? 's' : ''}, ${fmtRest(rest)} de repos entre chaque.`;
  },
  'Hook Uppercut': (sets, _reps, rest, variantSeed) => {
    const pool = [
      "Alternez crochets (rotation hanche/épaule, coude à hauteur du coup) et uppercuts (légère flexion des jambes puis extension verticale). Gardez le gainage actif pour transférer la puissance des jambes vers le poing.",
      "Crochet gauche, uppercut droit, crochet droit : enchaînement en boucle en gardant le gainage actif du début à la fin.",
      "Double crochet puis uppercut de rappel : insistez sur la rotation du buste plutôt que sur la seule force du bras.",
    ];
    return `${pickFromPool(pool, variantSeed)} ${sets} round${sets > 1 ? 's' : ''}, ${fmtRest(rest)} de repos entre chaque.`;
  },
  'Kick Drill (Muay Thaï)': (sets, _reps, rest, variantSeed) => {
    const pool = [
      "Low kicks/roundhouse à vide ou sur sac : pivot complet sur l'appui au sol, rotation de la hanche avant le tibia, retour rapide en garde.",
      "Alternez un low kick et un roundhouse haut, jambe qui revient toujours se replier immédiatement après l'impact.",
      "Trois low kicks puis un roundhouse : variez le rythme pour habituer la jambe d'appui à pivoter à différentes vitesses.",
    ];
    return `${pickFromPool(pool, variantSeed)} Alternez les deux jambes à chaque série, ${sets} séries au total, ${fmtRest(rest)} de repos entre chaque.`;
  },
  'Kick Drill (Boxe Française)': (sets, _reps, rest, variantSeed) => {
    const pool = [
      "Chassés/fouettés à vide, jambe qui revient plier immédiatement après l'impact pour rester en garde. Priorité à la précision de la cible et à la vitesse d'exécution, pas à la puissance.",
      "Chassé bas puis fouetté haut : alternez les deux techniques pour travailler l'amplitude de hanche sans perdre l'équilibre.",
      "Fouetté de rappel après chaque combo de poings, pour habituer la jambe à s'enchaîner sans temps mort.",
    ];
    return `${pickFromPool(pool, variantSeed)} Alternez les deux jambes à chaque série, ${sets} séries au total, ${fmtRest(rest)} de repos entre chaque.`;
  },
  'Kick Drill (Kickboxing)': (sets, _reps, rest, variantSeed) => {
    const pool = [
      "Roundhouse kicks à vide ou sur sac, rotation complète de la hanche et du pied d'appui avant l'impact, retour immédiat en garde.",
      "Low kick puis roundhouse haut, jambe d'appui qui pivote complètement à chaque coup pour générer la puissance depuis la hanche.",
      "Double roundhouse même jambe : deuxième coup enchaîné dès la reposée du pied, pour l'endurance de hanche.",
    ];
    return `${pickFromPool(pool, variantSeed)} Alternez les deux jambes à chaque série, ${sets} séries au total, ${fmtRest(rest)} de repos entre chaque.`;
  },
  'Punching Bag Combo (Boxe Anglaise)': (sets, _reps, rest, variantSeed) => {
    const pool = [
      "Enchaînements libres au sac (3-5 coups) en gardant les appuis mobiles et le menton protégé.",
      "Jab-jab-cross-crochet : combo de base, frappé fort et net, retour immédiat en garde après chaque série.",
      "Cross-crochet-uppercut : enchaînement en puissance croissante, en pivotant bien les hanches sur chaque coup.",
      "Variez la distance : reculez d'un pas puis explosez en avant pour enchaîner 3-4 coups, comme pour couper l'angle.",
    ];
    return `${pickFromPool(pool, variantSeed)} Simulez l'intensité d'un round réel sur ${sets} round${sets > 1 ? 's' : ''} : rythme variable, sprints de frappes puis relâchement actif. ${fmtRest(rest)} de repos entre chaque.`;
  },
  'Punching Bag Combo (Muay Thaï)': (sets, _reps, rest, variantSeed) => {
    const pool = [
      "Enchaînements poings-coudes-genoux au sac, en intégrant des entrées en clinch (contrôle de la nuque à deux mains) suivies de 2-3 genoux.",
      "Combo teep (coup de pied poussé) puis 2 genoux en clinch, en gardant le contact au sac pour contrôler la distance.",
      "Coude remontant puis genou croisé : enchaînement typique du corps-à-corps, hanches qui poussent dans chaque frappe.",
    ];
    return `${pickFromPool(pool, variantSeed)} ${sets} round${sets > 1 ? 's' : ''}, en variant l'intensité comme dans un vrai combat. ${fmtRest(rest)} de repos entre chaque.`;
  },
  'Punching Bag Combo (Kickboxing)': (sets, _reps, rest, variantSeed) => {
    const pool = [
      "Enchaînements poings + coups de pied au sac : variez combinaisons mains puis intégrez un coup de pied en fin d'enchaînement, appuis toujours mobiles.",
      "Combo bas-haut : low kick puis jab-cross à la tête, pour habituer les jambes et les mains à s'enchaîner sans temps mort.",
      "Roundhouse puis double jab de rappel pour rétablir la distance après le coup de pied.",
    ];
    return `${pickFromPool(pool, variantSeed)} ${sets} round${sets > 1 ? 's' : ''}, appuis toujours mobiles. ${fmtRest(rest)} de repos entre chaque.`;
  },

  // ── Technical/advanced exercises whose pattern-level generic text is too
  // vague to execute safely — each needs its own specific cue. ─────────
  'Pistol Squat':
    "Pistol Squat : en équilibre sur une jambe, l'autre tendue devant vous, descendez le plus bas possible en gardant le talon d'appui au sol et le buste droit, puis remontez en poussant par le talon. Exige mobilité de cheville et force unilatérale — commencez assisté si l'équilibre manque.",
  'Pistol Squat Assisté':
    "Pistol Squat Assisté : identique au pistol squat sur une jambe, mais en vous tenant à un appui fixe (poteau, TRX, sangle) pour garder l'équilibre et soulager une partie du poids pendant la descente et la remontée.",
  'Box Squat':
    "Box Squat : descendez comme un squat classique jusqu'à toucher légèrement une box ou un banc avec les fessiers, sans vous asseoir dessus ni relâcher la tension du tronc, puis repoussez immédiatement vers le haut.",
  'Zercher Squat':
    "Zercher Squat : la barre calée dans le pli des coudes, bras croisés devant la poitrine, descendez en squat en gardant le torse le plus vertical possible. Utilisez une charge nettement plus légère qu'un squat classique — le maintien de la barre est le facteur limitant.",
  'Squat Overhead':
    "Squat Overhead : barre tenue à bout de bras au-dessus de la tête (prise large), descendez en squat en gardant les bras verticaux et le tronc gainé tout du long. Exige une bonne mobilité d'épaules — commencez avec une charge très légère (barre seule).",
  'Kettlebell Swing':
    "Kettlebell Swing : jambes légèrement fléchies, propulsez le kettlebell vers l'avant en claquant les hanches (pas en tirant avec les bras ni en descendant en squat). Laissez-le remonter à hauteur de poitrine par l'élan des hanches, puis revenez en le laissant repasser entre les jambes.",
  'Rowing sous Table':
    "Rowing sous une table : allongé sur le dos sous une table solide qui ne bascule pas, saisissez le bord, corps gainé des talons aux épaules, et tirez la poitrine vers le plateau en serrant les omoplates. Genoux pliés pour faciliter, jambes tendues pour durcir. Vérifiez la stabilité de la table avant la première série.",
  'Leg Curl Glissé':
    "Leg curl glissé : allongé sur le dos, talons posés sur une serviette (sol lisse) ou des chaussettes, montez le bassin comme pour un pont fessier, puis faites glisser les talons loin de vous en gardant le bassin haut et ramenez-les en tirant avec l'arrière des cuisses. Si c'est trop dur, ne faites que l'aller lentement et revenez en reposant le bassin.",
  'Nordic Hamstring':
    "Nordic Hamstring : à genoux, chevilles bloquées (partenaire ou support fixe), laissez le buste basculer vers l'avant le plus lentement possible en résistant avec les ischio-jambiers, en rattrapant avec les mains au sol en fin de mouvement. Exercice exigeant — réduisez l'amplitude tant que la descente n'est pas totalement contrôlée.",
  'Single Leg RDL':
    "Single Leg RDL : en équilibre sur une jambe, buste et jambe libre basculent vers l'avant en même temps (comme une balance), dos neutre, jusqu'à sentir l'étirement de l'ischio-jambier, puis remontez en contractant le fessier de la jambe d'appui.",
  'Pull-up Ladder': (sets, reps) => {
    const top = parseNum(reps, 5);
    return `Pull-up Ladder (échelle de tractions) : faites 1 traction, courte pause, puis 2 tractions d'affilée, pause, puis 3, et ainsi de suite en montant d'une répétition à chaque palier jusqu'à ${top} (1-2-3...${top} tractions), sans jamais aller à l'échec sur un palier — arrêtez la progression si la forme se dégrade. Le nombre affiché (${reps}) est le dernier palier à atteindre, pas une série classique : le total de tractions cumulées sur l'échelle dépasse largement ce que vous feriez en une seule série continue. Répétez l'échelle complète ${sets} fois.`;
  },
  'Muscle-up':
    "Muscle-up : tirez explosivement comme dans une traction jusqu'à faire passer la poitrine au-dessus de la barre en pivotant les poignets (phase de transition), puis terminez par une poussée type dips pour tendre complètement les bras. Mouvement technique et explosif — ne le tentez qu'avec tractions strictes et dips déjà maîtrisés.",
  'Dragon Flag':
    "Dragon Flag : allongé sur un banc, mains agrippées derrière la tête pour vous stabiliser, décollez tout le corps du banc en le gardant parfaitement rigide (seules les épaules restent au contact), puis redescendez lentement sans jamais laisser le bas du dos s'affaisser. Mouvement avancé — réduisez l'amplitude (ne descendez pas jusqu'à l'horizontale) tant que le gainage n'est pas suffisant.",
  'L-Sit':
    "L-Sit : en appui bras tendus (parallettes, barres parallèles ou sol), levez les jambes tendues à l'horizontale pour former un « L » avec le corps, épaules basses loin des oreilles, dos droit. Pliez les genoux (tuck) pour réduire la difficulté si nécessaire.",
  'Ab Wheel Rollout':
    "Ab Wheel Rollout : à genoux, roulette en main, gainage serré, faites rouler la roue devant vous en gardant le dos plat (jamais cambré) jusqu'au point où vous pouvez encore contrôler le retour, puis revenez en contractant les abdominaux plutôt qu'en tirant avec les bras. Réduisez l'amplitude si le bas du dos se cambre.",
  'GHD Sit-up':
    "GHD Sit-up : bloqué au niveau des chevilles sur le banc GHD, descendez le buste en contrôle jusqu'à une extension complète du tronc, puis remontez en enroulant les abdominaux (pas en tirant sur les hanches). Amplitude progressive — ne descendez pas jusqu'à l'horizontale complète tant que le contrôle n'est pas acquis.",

  // ── Seated / accessible-mobility variants (programme "mobilité réduite")
  // — chaque exercice est fait assis, mais l'exécution diffère nettement
  // d'un exercice à l'autre. ──────────────────────────────────────────
  'Curl Biceps Assis':
    "Curl Biceps Assis : assis, dos droit contre le dossier, coudes fixes près du buste, fléchissez les avant-bras vers les épaules en contractant les biceps, puis redescendez en contrôle sans balancer le buste.",
  'Extension Triceps Assis':
    "Extension Triceps Assis : assis, dos droit, un haltère ou un élastique tenu à deux mains derrière la tête, coudes pointés vers le haut et fixes de chaque côté de la tête, tendez les avant-bras vers le plafond puis redescendez en contrôle sans écarter les coudes.",
  'Rotation Assise (Buste)':
    "Rotation assise (buste) : assis au bord d'une chaise, dos droit, pieds ancrés au sol, mains jointes devant la poitrine (ou tenant un léger poids). Faites pivoter le buste vers un côté en contractant les obliques, revenez au centre, puis pivotez vers l'autre côté. Mouvement contrôlé depuis le tronc, pas depuis les bras, bassin stable tout du long.",
  'Gainage Assis':
    "Gainage Assis : assis au bord de la chaise, mains posées sur les accoudoirs ou le siège, dos droit et abdominaux contractés, maintenez le tronc gainé sans vous affaisser pendant toute la durée. Pour plus d'intensité, décollez légèrement les pieds du sol.",
  'Rowing Assis Élastique':
    "Rowing Assis Élastique : assis, élastique fixé devant vous à hauteur de poitrine (ou calé sous les pieds), tirez les poignées vers l'abdomen en serrant les omoplates, coudes proches du corps, puis revenez en contrôle sans arrondir le dos.",
  'Traction Élastique Assise':
    "Traction Élastique Assise : assis, élastique fixé en hauteur devant vous, tirez les poignées vers le bas et vers les épaules comme un tirage vertical, coudes qui descendent le long du corps, puis remontez en contrôle.",
  'Élévations Latérales Assises':
    "Élévations Latérales Assises : assis, dos droit, un haltère ou un élastique dans chaque main le long du corps, levez les bras sur les côtés jusqu'à hauteur d'épaule (coudes légèrement fléchis), puis redescendez en contrôle sans élan.",

  // ── General stretches (cool-down blocks) — distinguished from each other
  // by what's actually being stretched and how, not just relabelled. ───
  'Hip Flexor Stretch':
    "Hip Flexor Stretch : en fente debout, sans poser le genou au sol, poussez légèrement le bassin vers l'avant en gardant le buste droit, jusqu'à sentir l'étirement à l'avant de la hanche arrière. Variante accessible de l'étirement du psoas quand descendre au sol n'est pas possible.",
  'Étirements Psoas':
    "Étirements Psoas : en fente basse, genou arrière posé au sol (un coussin dessous si besoin), poussez le bassin vers l'avant en gardant le buste droit, jusqu'à sentir l'étirement à l'avant de la hanche et de la cuisse arrière.",
  'Étirements Ischio-Jambiers (toucher orteils)':
    "Étirements Ischio-Jambiers (toucher orteils) : debout, jambes tendues ou légèrement fléchies, penchez le buste vers l'avant en laissant les bras descendre vers les orteils, dos et nuque relâchés, jusqu'à sentir l'étirement à l'arrière des cuisses. Ne forcez jamais dans la douleur.",
  'Étirements Poitrine':
    "Étirements Poitrine : avant-bras posé contre un mur ou un chambranle de porte, coude à hauteur d'épaule, tournez doucement le buste dans la direction opposée jusqu'à sentir l'étirement à l'avant de l'épaule et de la poitrine. Répétez de chaque côté.",
  'Étirements Poitrine (mains derrière dos)':
    "Étirements Poitrine (mains derrière dos) : debout, mains jointes derrière le dos, bras tendus, remontez légèrement les bras vers l'arrière et le haut en ouvrant la poitrine et en rapprochant les omoplates, sans cambrer excessivement le bas du dos.",

  // ── Individual instructions for every exercise that used to share one
  // generic pattern-level text with several others despite very different
  // execution (e.g. Gainage vs Gainage Latéral, or Dips vs Pompes
  // Déclinées vs Pompes Épaules) — see getGenericInstructions, which
  // checks this table before falling back to the shared pattern text.
  // ── poussee_horizontale ────────────────────────────────────────────────
  'Développé Couché':
    "Développé couché : allongé sur le banc, pieds ancrés au sol, faites descendre la barre en contrôle jusqu'à effleurer la poitrine (bas du sternum, pas le cou), coudes à environ 45° du buste, puis poussez en expirant sans décoller les fessiers du banc.",
  'Développé Couché Haltères':
    "Développé couché haltères : mêmes repères que le développé barre, mais chaque bras travaille indépendamment — ne laissez pas un côté compenser l'autre. L'amplitude peut être plus profonde qu'à la barre, sans forcer sur les épaules.",
  'Développé Couché Machine':
    "Développé couché machine : réglez le siège pour que les poignées soient à hauteur de poitrine, dos plaqué au dossier. La machine guide le trajet — concentrez-vous sur la contraction du pectoral en fin de poussée plutôt que sur l'équilibre.",
  'Développé Incliné':
    "Développé incliné (banc à 30-45°) : même exécution que le développé couché, mais la barre descend plus haut, vers le haut de la poitrine. Cible davantage le haut des pectoraux — n'inclinez pas le banc au-delà de 45° sous peine de trop solliciter les épaules.",
  'Développé Incliné Haltères':
    "Développé incliné haltères : banc à 30-45°, haltères qui descendent de chaque côté du haut de la poitrine, coudes légèrement en dessous des épaules en bas du mouvement. Contrôlez la descente, ne laissez pas les haltères \"tomber\".",
  'Développé Incliné Machine':
    "Développé incliné machine : siège réglé pour que la poignée parte au niveau du haut de la poitrine. Comme pour toute machine guidée, insistez sur la contraction en fin de mouvement plutôt que sur la stabilisation.",
  'Développé Poitrine Assis':
    "Développé poitrine assis (machine) : dos plaqué au dossier, poussez les poignées devant vous jusqu'à extension quasi complète des bras sans les verrouiller brutalement, puis revenez en contrôle jusqu'à sentir l'étirement du pectoral.",
  'Pompes':
    "Pompes : mains légèrement plus larges que les épaules, corps parfaitement aligné (ni bassin qui tombe, ni fesses en l'air), descendez jusqu'à ce que la poitrine frôle le sol puis repoussez en gardant le gainage actif.",
  'Pompes Diamant':
    "Pompes diamant : mains rapprochées sous le sternum, pouces et index qui se touchent pour former un losange. Sollicite fortement les triceps — gardez les coudes proches du corps plutôt qu'écartés.",
  'Pompes Inclinées':
    "Pompes inclinées : mains posées sur un support surélevé (banc, marche), corps aligné des pieds à la tête. Version plus accessible que la pompe au sol — idéale pour progresser vers celle-ci.",
  'Pompes Déclinées':
    "Pompes déclinées : pieds posés sur un support surélevé, mains au sol. Version plus difficile qui sollicite davantage le haut des pectoraux et les épaules — gainez fort le bas du dos pour ne pas cambrer.",
  'Pompes Serrées':
    "Pompes serrées : mains à largeur d'épaules ou légèrement plus resserrées (sans aller jusqu'au diamant), coudes qui frôlent les côtes en descendant. Sollicite triceps et pectoraux de façon plus équilibrée que la pompe classique.",
  'Pompes sur poings':
    "Pompes sur poings : appui sur les poings plutôt que les paumes, poignets neutres (alignés avec l'avant-bras). Réduit la tension sur le poignet — utile en cas de gêne en pompe classique — idéalement sur une surface souple.",
  'Dips':
    "Dips : sur barres parallèles, corps légèrement penché en avant, descendez jusqu'à ce que les bras forment un angle d'environ 90° au coude (moins bas si la mobilité d'épaule manque), puis repoussez en expirant.",
  'Pompes Lestées':
    "Pompes lestées : pompe classique avec une charge supplémentaire sur le dos (gilet lesté, disque tenu par un partenaire). Même exécution stricte que la pompe au poids du corps — ne sacrifiez pas l'amplitude pour la charge.",
  'Pompes Archer':
    "Pompes archer : bras très écartés, descendez en pliant un bras pendant que l'autre reste tendu sur le côté (comme un archer qui bande son arc), puis alternez. Mouvement avancé qui isole fortement un côté à la fois.",
  'Écartés Haltères':
    "Écartés haltères (allongé) : bras légèrement fléchis en permanence (ne pliez pas davantage pendant le mouvement), ouvrez les bras sur les côtés jusqu'à sentir l'étirement de la poitrine, puis refermez en gardant la même légère flexion du coude — c'est une ouverture, pas une poussée.",

  // ── poussee_verticale ────────────────────────────────────────────────
  'Développé Militaire':
    "Développé militaire (barre) : barre partant au niveau des clavicules, poussez à la verticale au-dessus de la tête en gainant fort le tronc pour ne pas cambrer excessivement le bas du dos, coudes presque tendus en haut sans les bloquer brutalement.",
  'Développé Machine':
    "Développé épaules machine : dos plaqué au dossier, poussez les poignées vers le haut jusqu'à extension quasi complète, sans hausser les épaules vers les oreilles en fin de mouvement.",
  'Développé Épaules Assis':
    "Développé épaules assis (haltères) : dos droit contre le dossier, haltères qui partent au niveau des oreilles, poussez vers le haut sans les faire se toucher au sommet, puis redescendez en contrôle jusqu'à cet angle de départ.",
  'Pompes Épaules':
    "Pompes épaules (pike push-up) : en position de V inversé (bassin haut, mains et pieds au sol), fléchissez les coudes pour amener le sommet du crâne vers le sol entre les mains, puis repoussez. Plus les hanches sont hautes, plus l'accent porte sur les épaules.",
  'Landmine Press':
    "Landmine press : barre calée dans un coin ou un support landmine, poussez l'extrémité libre en diagonale au-dessus de l'épaule, en gainant le tronc pour ne pas vous tordre pendant la poussée.",
  'Élévations Latérales':
    "Élévations latérales : haltères légers, bras légèrement fléchis, levez-les sur les côtés jusqu'à hauteur d'épaule (pas plus haut), coudes légèrement plus hauts que les poignets. Pas d'élan : si vous devez balancer le buste, la charge est trop lourde.",
  'Élévations Frontales':
    "Élévations frontales : haltères devant les cuisses, levez un bras (ou les deux) devant vous jusqu'à hauteur d'épaule, bras presque tendu, puis redescendez en contrôle. Évitez de vous pencher en arrière pour aider le mouvement.",

  // ── tirage_horizontal ────────────────────────────────────────────────
  'Tirage Horizontal':
    "Tirage horizontal (poulie/machine) : buste droit, tirez la poignée vers le bas du sternum en rapprochant les omoplates, coudes qui frôlent les côtes, puis revenez en contrôle sans arrondir le dos.",
  'Tirage Horizontal Barre':
    "Rowing barre penché : buste penché en avant (40-60°), dos plat, tirez la barre vers le bas de l'abdomen en serrant les omoplates, coudes proches du corps, puis redescendez en contrôle sans arrondir le dos.",
  'Rowing Haltère Un Bras':
    "Rowing haltère un bras : un genou et une main en appui sur un banc, dos plat et parallèle au sol, tirez l'haltère vers la hanche (pas vers l'épaule) en gardant le coude proche du corps, sans faire tourner le buste.",
  'Face Pull':
    "Face pull : poulie haute, tirez la corde vers le visage en écartant les mains de chaque côté de la tête, coudes hauts, en insistant sur la rotation externe des épaules en fin de mouvement — excellent pour la santé des épaules, une charge légère suffit.",
  'Tirage Élastique Horizontal':
    "Tirage élastique horizontal : élastique fixé à hauteur de poitrine, tirez les deux poignées vers vous en serrant les omoplates, coudes proches du corps, résistez au retour de l'élastique plutôt que de le laisser claquer.",
  'Traction Australienne':
    "Traction australienne (inverted row) : sous une barre basse ou des anneaux, corps gainé et incliné, tirez la poitrine vers la barre en serrant les omoplates. Jambes tendues pour plus de difficulté, ou fléchies pour plus de facilité.",

  // ── tirage_vertical ──────────────────────────────────────────────────
  'Traction Pronation':
    "Traction pronation (prise large, paumes vers l'avant) : suspendu à la barre, tirez le corps vers le haut jusqu'à ce que le menton dépasse la barre, en engageant surtout le dos plutôt que les bras, puis redescendez en contrôle jusqu'à extension complète.",
  'Traction Supination':
    "Traction supination (prise étroite, paumes vers vous) : sollicite davantage les biceps qu'en pronation. Tirez jusqu'à ce que le menton dépasse la barre, coudes qui redescendent le long du corps, puis étirez complètement les bras en bas.",
  'Traction Pronation Lestée':
    "Traction pronation lestée : même exécution que la traction classique, avec une charge additionnelle (ceinture de lest, gilet). N'ajoutez du poids que si vous maîtrisez déjà l'amplitude complète à poids de corps.",
  'Lat Pulldown':
    "Lat pulldown (tirage vertical poulie haute) : assis, cuisses bloquées, tirez la barre vers le haut de la poitrine en penchant légèrement le buste en arrière, coudes qui descendent le long du corps, puis remontez en étirant complètement.",
  'Tirage Nuque Poulie':
    "Tirage nuque à la poulie : tirez la barre derrière la nuque plutôt que devant la poitrine. Exige une bonne mobilité d'épaule — arrêtez le mouvement en cas de gêne, et préférez le tirage devant en cas de doute.",
  'Pull-down':
    "Pull-down (tirage vertical) : depuis une position debout ou assise, tirez la barre ou la poignée vers le bas en gardant le buste droit, coudes qui descendent près du corps, contraction du dos en fin de mouvement.",
  'Traction Assistée Élastique':
    "Traction assistée élastique : élastique fixé en haut de la barre, un genou ou un pied posé dedans pour réduire la charge à tirer. Gardez la même exécution stricte qu'une traction classique — l'élastique aide, il ne remplace pas la technique.",

  // ── squat ────────────────────────────────────────────────────────────
  'Chaise (Wall Sit)':
    "Chaise contre un mur : dos plaqué au mur, descendez en glissant jusqu'à un angle de genou confortable (entre 60 et 90 degrés selon la douleur), genoux au-dessus des chevilles, et tenez la position. Exercice sans mouvement du genou, souvent bien toléré quand le genou est douloureux. La gêne doit rester légère (pas plus de 3 sur 10) et ne pas augmenter le lendemain.",
  'Squat':
    "Squat (poids de corps) : pieds largeur d'épaules, descendez en poussant les hanches vers l'arrière et en pliant les genoux dans l'axe des pieds, jusqu'à ce que les cuisses soient parallèles au sol (ou plus bas si la mobilité le permet), puis remontez en poussant par les talons.",
  'Squat Barre':
    "Squat barre (back squat) : barre posée sur le haut du dos, pieds largeur d'épaules, descendez en gardant le torse le plus droit possible et les genoux dans l'axe des pieds, jusqu'à ce que les hanches passent sous les genoux, puis remontez en poussant le sol.",
  'Squat Avant':
    "Squat avant (front squat) : barre posée sur l'avant des épaules, coudes hauts pour la stabiliser, descendez en gardant le torse plus vertical qu'au squat arrière (la position de la barre l'impose). Sollicite davantage les quadriceps et le gainage.",
  'Squat Goblet':
    "Squat goblet : un haltère ou kettlebell tenu contre la poitrine à deux mains, descendez en squat en gardant les coudes à l'intérieur des genoux en bas de mouvement, torse droit. Excellent pour apprendre la technique du squat.",
  'Squat Goblet Lent':
    "Squat goblet lent : même exécution que le squat goblet, mais en ralentissant fortement la descente (3-5 secondes) pour renforcer le contrôle et la stabilité, avant de remonter à vitesse normale.",
  'Squat Machine':
    "Squat machine (guidée) : la trajectoire est fixée par la machine, ce qui sécurise le mouvement — concentrez-vous sur la descente jusqu'à ce que les cuisses soient parallèles au sol, genoux qui restent dans l'axe des pieds.",
  'Hack Squat Machine':
    "Hack squat machine : dos plaqué contre le dossier incliné, épaules sous les rouleaux, descendez en pliant les genoux jusqu'à un angle confortable sans décoller le dos du dossier, puis repoussez par les talons.",
  'Leg Press':
    "Presse à cuisses (leg press) : pieds à largeur d'épaules sur le plateau, descendez jusqu'à ce que les genoux forment un angle d'environ 90° (sans que le bas du dos décolle du siège), puis repoussez sans verrouiller les genoux en extension complète.",
  'Squat Jump':
    "Squat jump : descendez en squat puis explosez vers le haut en sautant, bras qui s'élancent pour aider l'impulsion, réceptionnez en souplesse directement en position basse du squat suivant.",
  'Sandbag Squat':
    "Sandbag squat : sac de sable tenu contre la poitrine (bear hug) ou sur les épaules, descendez en squat comme au squat goblet. La charge instable du sac sollicite davantage le gainage qu'une barre classique.",
  'Landmine Squat':
    "Landmine squat : barre calée dans un support landmine, tenez l'extrémité libre à deux mains contre la poitrine, descendez en squat torse droit. La trajectoire arquée de la barre guide naturellement la technique.",
  'Squat Lesté (gilet)':
    "Squat lesté (gilet) : squat au poids du corps avec un gilet lesté, même exécution stricte que le squat classique (poussée des hanches vers l'arrière, genoux dans l'axe des pieds) — n'ajoutez du lest que si l'amplitude complète reste maîtrisée.",

  // ── hinge ────────────────────────────────────────────────────────────
  'Soulevé de Terre':
    "Soulevé de terre : barre au sol contre les tibias, dos plat, poussez le sol avec les jambes tout en gardant la barre proche du corps jusqu'à l'extension complète des hanches, sans jamais arrondir le bas du dos.",
  'Soulevé de Terre Roumain':
    "Soulevé de terre roumain : jambes presque tendues (légère flexion des genoux fixe), poussez les hanches vers l'arrière en gardant la barre proche des jambes, dos plat, jusqu'à sentir l'étirement des ischio-jambiers, puis remontez en poussant les hanches vers l'avant.",
  'Good Morning':
    "Good morning : barre sur le haut du dos comme un squat, jambes presque tendues, penchez le buste vers l'avant en poussant les hanches vers l'arrière (même schéma qu'un soulevé de terre roumain sans la barre au sol), dos plat, jusqu'à un angle proche de l'horizontale.",
  'Hip Thrust':
    "Hip thrust : haut du dos appuyé sur un banc, barre posée sur les hanches (avec un rembourrage), poussez les hanches vers le plafond en contractant fort les fessiers jusqu'à l'alignement genoux-hanches-épaules, puis redescendez en contrôle.",
  'Ischio Hip Thrust':
    "Hip thrust ischio (pieds éloignés) : même mouvement que le hip thrust classique, mais pieds plus éloignés du bassin et jambes plus tendues en haut, ce qui déplace l'accent vers les ischio-jambiers plutôt que les fessiers.",
  'Hip Hinge Kettlebell':
    "Hip hinge au kettlebell : kettlebell tenu à deux mains devant les cuisses, poussez les hanches vers l'arrière en gardant le dos plat et les genoux à peine fléchis, jusqu'à sentir l'étirement des ischio-jambiers, puis revenez en poussant les hanches vers l'avant. Mouvement d'apprentissage avant le swing.",
  'Soulevé de Terre Trap Bar':
    "Soulevé de terre trap bar : debout à l'intérieur de la barre hexagonale, poignées sur les côtés, poussez le sol avec les jambes en gardant le dos plat — la prise neutre réduit la charge sur le bas du dos par rapport à une barre droite.",
  'Extension Lombaire':
    "Extension lombaire (banc à lombaires) : hanches calées sur le support, buste penché vers le sol, remontez en contractant le bas du dos et les fessiers jusqu'à l'alignement du corps, sans partir en hyperextension excessive en haut du mouvement.",

  // ── fente ────────────────────────────────────────────────────────────
  'Fentes':
    "Fentes : un pas en avant, descendez jusqu'à ce que le genou arrière frôle le sol et que le genou avant forme un angle d'environ 90° sans dépasser la pointe du pied, puis repoussez pour revenir en position debout.",
  'Fentes Marchées':
    "Fentes marchées : même descente que la fente classique, mais en enchaînant directement vers l'avant à chaque répétition plutôt que de revenir en arrière — pas long et contrôlé, genou avant qui ne dépasse pas la pointe du pied.",
  'Fentes Profondes':
    "Fentes profondes : même exécution que la fente classique, avec une amplitude plus grande (descente plus basse). Exige davantage de mobilité de hanche — réduisez l'amplitude si le genou arrière ou le bassin compensent.",
  'Fentes Sautées':
    "Fentes sautées : depuis la position basse d'une fente, sautez pour inverser la position des jambes en l'air, réceptionnez directement en fente de l'autre côté, genoux souples à la réception.",
  'Step Up':
    "Step up : pied posé entièrement sur un banc ou une box, poussez principalement par ce pied (pas par la jambe au sol) pour monter, jusqu'à l'extension complète de la hanche en haut, puis redescendez en contrôle.",
  'Step Up Haltères':
    "Step up haltères : même exécution que le step up, avec un haltère dans chaque main pour la charge. Gardez le buste droit, sans vous aider en poussant sur la jambe restée au sol.",

  // ── biceps ───────────────────────────────────────────────────────────
  'Curl Biceps':
    "Curl biceps (haltères) : coudes fixes le long du corps, fléchissez les avant-bras vers les épaules sans balancer le buste, contractez en haut, puis redescendez en contrôle jusqu'à extension complète.",
  'Curl Barre':
    "Curl barre : prise supination (paumes vers le haut), coudes fixes le long du corps, fléchissez la barre vers la poitrine sans les faire partir vers l'avant, puis redescendez en contrôle.",
  'Curl Concentré':
    "Curl concentré : assis, coude calé contre l'intérieur de la cuisse, fléchissez l'avant-bras vers l'épaule en isolant totalement le biceps (aucune aide du reste du corps), contraction marquée en haut.",
  'Curl Marteau':
    "Curl marteau : haltères tenus paumes face à face (prise neutre) du début à la fin, fléchissez les avant-bras vers les épaules. Sollicite le biceps et l'avant-bras différemment du curl classique.",
  'Curl Poulie':
    "Curl poulie (basse) : coudes fixes le long du corps, tirez la barre ou la corde vers les épaules en gardant la tension constante de la poulie, puis redescendez en résistant plutôt qu'en laissant le poids revenir seul.",
  'Curl Pupitre':
    "Curl pupitre (banc Scott) : bras posés sur le pupitre incliné, ce qui bloque toute triche par le buste — fléchissez jusqu'en haut sans décoller les bras du support, puis redescendez en contrôle jusqu'à extension complète.",

  // ── avant_bras ───────────────────────────────────────────────────────
  'Wrist Curl':
    "Wrist curl (flexion de poignet) : avant-bras posé sur une cuisse ou un banc, poignet dans le vide, laissez la barre ou l'haltère dérouler vers le bas puis remontez en fléchissant uniquement le poignet — l'avant-bras reste immobile.",
  'Wrist Curl Inversé':
    "Wrist curl inversé (extension de poignet) : même position que le wrist curl, mais paumes vers le sol — remontez le poignet vers le haut (extension) plutôt que vers le bas. Utilisez une charge plus légère que pour la flexion.",

  // ── triceps ──────────────────────────────────────────────────────────
  'Extension Triceps':
    "Extension triceps (barre ou haltère, au-dessus de la tête) : coudes fixes pointés vers le plafond, descendez la charge derrière la tête en pliant uniquement les coudes, puis retendez les bras sans les verrouiller brutalement.",
  'Extension Triceps Haltère':
    "Extension triceps haltère (un bras, au-dessus de la tête) : coude fixe pointé vers le plafond, descendez l'haltère derrière la tête puis retendez le bras. Faites un bras à la fois pour bien isoler chaque côté.",
  'Extension Triceps Poulie':
    "Extension triceps à la poulie haute (pushdown) : coudes fixes le long du corps, poussez la barre ou la corde vers le bas jusqu'à extension complète du bras, sans que les coudes ne s'écartent du corps.",
  'Kick-back Triceps':
    "Kick-back triceps : buste penché en avant, bras à l'horizontale coude fléchi, tendez l'avant-bras vers l'arrière jusqu'à extension complète du coude, en gardant le bras du dessus immobile tout du long.",

  // ── mollets ──────────────────────────────────────────────────────────
  'Mollets Debout':
    "Mollets debout (standing calf raise) : sur une plateforme ou une marche, laissez les talons descendre sous le niveau des orteils pour un étirement complet, puis montez le plus haut possible sur la pointe des pieds, pause en haut.",
  'Calf Raise Machine':
    "Mollets à la machine : épaules sous les rouleaux (ou pieds sur la plateforme selon la machine), même exécution que le mollet debout — amplitude complète, talons qui descendent bien sous les orteils avant de remonter.",
  'Calf Raises Excentrique':
    "Mollets en excentrique : montez normalement sur la pointe des pieds (à deux jambes si besoin d'aide), puis redescendez très lentement (3-5 secondes) sur une seule jambe en résistant tout du long — c'est la phase descendante qui compte le plus ici.",

  // ── jambes_isolation_ischio / jambes_isolation_quad ────────────────
  'Leg Curl':
    "Leg curl (allongé ou assis) : fléchissez les jambes en ramenant les talons vers les fessiers, contraction marquée en fin de mouvement, puis redescendez en contrôle sans laisser la charge retomber d'un coup.",
  'Leg Curl Assis':
    "Leg curl assis : dos calé contre le dossier, fléchissez les jambes en ramenant les talons vers l'arrière du siège, contraction en fin de mouvement, puis remontez en résistant à la charge.",
  'Leg Extension':
    "Leg extension : dos calé au dossier, tendez les jambes jusqu'à l'extension quasi complète des genoux (sans les verrouiller brutalement), pause courte en haut, puis redescendez en contrôle.",

  // ── core ─────────────────────────────────────────────────────────────
  'Gainage Planche':
    "Gainage planche : en appui sur les avant-bras et la pointe des pieds, corps parfaitement aligné de la tête aux talons (ni bassin qui tombe, ni fesses en l'air), respirez normalement en gardant les abdominaux contractés tout du long.",
  'Gainage Latéral':
    "Gainage latéral : en appui sur un avant-bras et le côté du pied, corps aligné en une ligne droite de la tête aux pieds, hanche qui ne s'affaisse pas vers le sol. Travaille principalement les obliques, contrairement à la planche classique qui cible le grand droit de l'abdomen.",
  'Gainage Dynamique':
    "Gainage dynamique : en position de planche, alternez des mouvements contrôlés (levée d'un bras, d'une jambe, ou légère rotation du buste) tout en gardant le bassin stable et aligné — le défi est de ne pas laisser les hanches bouger malgré le mouvement des membres.",
  'Superman':
    "Superman : allongé sur le ventre, levez simultanément bras et jambes tendus au-dessus du sol en contractant le bas du dos et les fessiers, tenez brièvement en haut, puis redescendez en contrôle sans à-coup.",
  'Bird-Dog':
    "Bird-Dog : à quatre pattes, tendez simultanément un bras et la jambe opposée à l'horizontale, bassin qui reste parfaitement stable (ne pas basculer), tenez puis revenez en contrôle avant de changer de côté.",
  'Dead Bug':
    "Dead Bug : allongé sur le dos, bras tendus vers le plafond et genoux fléchis à 90°, descendez lentement un bras et la jambe opposée vers le sol sans que le bas du dos ne décolle, puis revenez et changez de côté.",
  'Russian Twist':
    "Russian twist : assis, buste légèrement en arrière, pieds au sol ou surélevés pour plus de difficulté, faites pivoter le buste d'un côté à l'autre en touchant le sol de chaque côté avec les mains, bassin qui reste stable.",
  'Russian Twist Lesté':
    "Russian twist lesté : même exécution que le russian twist, avec une charge tenue à deux mains (disque, haltère) pour intensifier la rotation. Mouvement contrôlé, sans à-coup, pour protéger le bas du dos.",
  'Russian Twist Médecine Ball':
    "Russian twist médecine ball : même rotation du buste, ballon médicinal tenu à deux mains devant vous, touchez le sol de chaque côté avec le ballon en pivotant depuis le buste, pas seulement avec les bras.",
  'Hollow Body Hold':
    "Hollow body hold : allongé sur le dos, bas du dos plaqué au sol, levez légèrement les épaules et les jambes tendues pour former un creux (comme une banane), tenez la position en respirant normalement sans laisser le dos se cambrer.",
  'V-Up':
    "V-Up : allongé sur le dos, bras et jambes tendus, relevez simultanément le buste et les jambes pour toucher les pieds avec les mains en formant un V, puis redescendez en contrôle sans laisser le dos claquer au sol.",
  'Plank Up-Down':
    "Plank Up-Down : en planche, passez d'un appui sur les avant-bras à un appui bras tendus (comme le début d'une pompe) en montant un bras après l'autre, puis redescendez de la même façon, bassin qui reste stable sans balancer.",
  'Plank Shoulder Tap':
    "Plank Shoulder Tap : en planche bras tendus, touchez l'épaule opposée avec une main l'une après l'autre, en gardant le bassin le plus stable possible (pas de rotation ni de balancement).",
  'Landmine Rotation':
    "Landmine rotation : barre calée dans un support landmine, tenez l'extrémité libre à deux mains bras tendus, faites-la pivoter d'un côté à l'autre en pivotant depuis le tronc (hanches qui suivent légèrement), sans plier excessivement les coudes.",

  // ── explosif ─────────────────────────────────────────────────────────
  'Burpees':
    "Burpees : depuis debout, posez les mains au sol, sautez les pieds en arrière pour une position de planche, effectuez une pompe (optionnelle selon le niveau), ramenez les pieds vers les mains d'un bond, puis sautez verticalement bras tendus vers le haut.",
  'Mountain Climber':
    "Mountain climber : en position de planche bras tendus, ramenez alternativement un genou vers la poitrine puis l'autre, rythme rapide façon course sur place, bassin qui reste bas et stable sans remonter.",
  'High Knees':
    "High knees (montées de genoux) : sur place ou en avançant, montez alternativement les genoux le plus haut possible (idéalement à hauteur de hanche) à un rythme rapide, buste droit, appuis légers sur l'avant du pied.",
  'Medicine Ball Slam':
    "Medicine ball slam : ballon médicinal tenu à deux mains au-dessus de la tête, projetez-le violemment au sol devant vous en engageant tout le corps (pas seulement les bras), rattrapez-le au rebond ou ramassez-le pour enchaîner.",

  // ── trapezes ─────────────────────────────────────────────────────────
  'Shrugs':
    "Shrugs (barre) : bras tendus le long du corps tenant la barre, haussez les épaules le plus haut possible vers les oreilles sans les faire rouler, tenez une seconde en haut, puis redescendez en contrôle.",
  'Shrugs Haltères':
    "Shrugs haltères : même mouvement que le shrug à la barre — haussez les épaules verticalement vers les oreilles sans les faire rouler d'avant en arrière — un haltère dans chaque main le long du corps.",
  'Shrugs Trap Bar':
    "Shrugs trap bar : debout à l'intérieur de la barre hexagonale, haussez les épaules verticalement le plus haut possible ; la prise neutre de la trap bar permet souvent de charger plus lourd qu'à la barre droite.",

  // ── doigts_escalade ──────────────────────────────────────────────────
  'System Board':
    "System board : suspension sur des prises fixes et symétriques, similaire au hangboard mais pensé pour travailler des positions de doigts spécifiques de façon répétable. Bras tendus, épaules engagées, respectez des temps de repos complets entre séries — c'est un travail tendineux exigeant.",

  // ── Ajouts audit déc. 2026 ───────────────────────────────────────────
  'Assault Bike Continu':
    "Assault bike à allure régulière : bras et jambes poussent et tirent ensemble, respiration contrôlée. Vous devez pouvoir parler par phrases courtes pendant tout le bloc.",
  'Cercles de Chevilles':
    "Cercles de chevilles : assis ou en appui sur une jambe, dessinez de grands cercles lents avec la pointe du pied, dans un sens puis dans l'autre, sans bouger le genou.",
  'Chaturanga':
    "Chaturanga : depuis la planche, descendez lentement coudes serrés le long du corps jusqu'à ce que les bras forment un angle droit, corps gainé et aligné. Genoux au sol pour alléger si besoin.",
  'Corde à Sauter':
    "Corde à sauter en continu : petits sauts sur l'avant du pied, genoux souples, poignets qui font tourner la corde (pas les bras). Gardez un rythme que vous tenez sans vous arrêter.",
  'Defense Slip':
    "Esquive rotative (slip) : en garde, fléchissez légèrement les genoux et pivotez le buste pour sortir la tête de la ligne d'un direct imaginaire, à gauche puis à droite, en revenant aussitôt en garde.",
  'Donkey Kicks Lestés':
    "Donkey kicks : à quatre pattes, dos plat, poussez un talon vers le plafond genou plié à 90°, en serrant le fessier en haut. Le bas du dos ne doit pas se creuser.",
  'Downward Dog':
    "Chien tête en bas : mains et pieds au sol, poussez les hanches vers le haut et l'arrière pour former un V inversé. Talons vers le sol, dos long, respirez lentement.",
  'Échelle Agilité In-Out':
    "Échelle in-out : deux appuis dans la case, deux appuis à l'extérieur, en avançant d'une case à chaque cycle. Appuis rapides et légers sur l'avant du pied.",
  'Jumping Jacks':
    "Jumping jacks : sautez en écartant pieds et bras au-dessus de la tête, puis revenez pieds joints bras le long du corps. Réception souple sur l'avant du pied.",
  'Kick Drill':
    "Coups de pied en série : en garde, armez le genou, frappez en pivotant sur le pied d'appui, ramenez la jambe et reprenez la garde avant le coup suivant.",
  'Pas Chassés (Shuffle)':
    "Pas chassés latéraux : position basse, genoux fléchis, déplacez-vous de côté sans croiser les pieds ni les coller. Restez sur l'avant du pied et gardez le buste droit.",
  'Pont Fessier Unilatéral':
    "Pont fessier sur une jambe : allongé, un pied au sol, l'autre jambe tendue en l'air. Poussez dans le talon pour monter le bassin jusqu'à l'alignement épaule-hanche-genou, sans laisser le bassin pencher.",
  'Prowler Push':
    "Poussée de prowler : bras tendus sur les montants, corps incliné à 45°, poussez avec de petits pas rapides et puissants en gardant le dos neutre.",
  'Running':
    "Course à allure régulière : foulée courte, pied qui se pose sous le bassin, buste légèrement penché vers l'avant. Respiration aisée pour un footing, plus soutenue pour un fractionné.",
  'Sled Pull':
    "Traîneau tiré : face au traîneau, reculez à petits pas en tirant la sangle, hanches basses et dos droit. Les jambes font le travail, pas le bas du dos.",
  'Step Touch Cardio':
    "Step touch : pas de côté puis ramenez l'autre pied, en rythme, avec les bras qui accompagnent. Mouvement doux, sans impact, à garder en continu.",
  'Tree Pose':
    "Posture de l'arbre : en appui sur une jambe, posez l'autre pied sur l'intérieur du mollet ou de la cuisse (jamais sur le genou), mains jointes, regard fixe, respiration lente.",
  'Turkish Get Up':
    "Turkish get-up : allongé, kettlebell tenue bras tendu à la verticale, relevez-vous jusqu'à la position debout étape par étape (coude, main, pont de hanche, genou, debout) sans jamais quitter la charge des yeux, puis redescendez dans l'ordre inverse.",
  'Tyre Flip':
    "Retournement de pneu : accroupi, doigts sous le pneu, poitrine contre lui, poussez avec les jambes et les hanches, puis passez les mains en poussée pour le faire basculer. Dos neutre tout du long.",
  'Warrior I':
    "Guerrier I : grande fente, pied arrière à 45°, hanches tournées vers l'avant, bras tendus au-dessus de la tête. Genou avant au-dessus de la cheville, tenez en respirant calmement.",
  'Warrior II':
    "Guerrier II : jambes très écartées, pied avant vers l'avant et pied arrière perpendiculaire, genou avant fléchi au-dessus de la cheville, bras tendus à l'horizontale, regard sur la main avant.",
  // ── complexe_full_body ───────────────────────────────────────────────
  'Thruster':
    "Thruster : depuis un squat avant (barre ou haltères sur les épaules), remontez en poussant explosivement les charges au-dessus de la tête dans la continuité du mouvement des jambes — squat et développé militaire enchaînés en un seul geste fluide.",
};

// Single source of truth for "which muscle groups does this exercise target"
// — used by the program display (ProgramPage) instead of keeping a second,
// separate keyword dictionary there that can drift out of sync and mislabel
// exercises (e.g. a naive first-substring-match approach previously tagged
// "Leg Curl" as biceps because 'curl' matched before the more specific
// 'leg curl').
export function getMuscleGroups(exerciseName: string): string[] {
  if (LIBRARY_MUSCLES[exerciseName]) return LIBRARY_MUSCLES[exerciseName];
  return findPattern(exerciseName)?.muscles ?? ['Général'];
}

// Exposes which movement pattern an exercise belongs to (e.g. 'squat',
// 'tirage_horizontal'...), reusing the same lookup as getMuscleGroups above.
// Used by exercisePictograms.ts as a fallback: exercises not explicitly
// listed there still get a sensible animation via their pattern instead of
// showing nothing, and stay in sync automatically as patterns evolve.
export function getMovementPatternName(exerciseName: string): string | null {
  return findPattern(exerciseName)?.pattern ?? null;
}

// Generic technique instructions for any strength exercise, used as a
// fallback when an exercise doesn't already carry explicit instructions
// (e.g. the cardio/sport/fonctionnel/mobilite entries in EXERCISE_LIBRARY,
// which have their own specific ones).
// Resolves the technique instructions for any exercise, given its CURRENT
// sets/reps/rest_seconds — this is the single place that turns "just a
// name" into full prose, and it's what keeps that prose in sync when a
// program varies an exercise's duration/rounds from session to session
// (see varyContinuousExercise in programTemplates.ts): callers always pass
// the exercise's live values, never a remembered default, so the text
// never contradicts what's actually prescribed. `variantSeed` additionally
// picks a phrasing for entries that rotate between several pre-written
// variants (see EXERCISE_SPECIFIC_INSTRUCTIONS above); pass a different
// value per (program, week, session) to get real day-to-day variety, or
// omit it to always get the same (first) variant.
// Matches reps strings that express volume per side ("10 par jambe", "30s
// par côté", "8-10 par bras", "30s par pied"). Deliberately excludes "par
// prise" (Finger Board: different hand/finger GRIPS, not left/right sides)
// and "par sens"/"par lettre" (direction/letter, not a body side either) —
// only genuine left-right unilateral work should get the side-count note.
const UNILATERAL_REPS_RE = /par\s+(jambe|bras|côté)\b/i;
const UNILATERAL_PIED_RE = /par\s+pied\b/i;

// Exercises whose own instructions already spell out what happens on each
// side (e.g. Warrior Flow explicitly says to run the sequence "des deux
// côtés") — skip the generic addendum for these so the text doesn't repeat
// itself.
const SKIP_UNILATERAL_NOTE = new Set(['Warrior Flow']);

// A "10 par jambe" or "30s par côté" reps value only tells you the reps
// PER side — it says nothing about whether the sets number counts each
// side separately (so sets=3 means 3 per leg, 6 total) or whether one set
// already covers both sides back-to-back. Previously this was left for the
// user to guess, and guessing wrong either halves or doubles the intended
// volume. Fixing the convention here (one set = both sides, done
// back-to-back, THEN the rest) also keeps this consistent with how
// duration_minutes/session-length budgeting already treats `sets` as the
// total number of work bouts for the exercise — doubling it silently by
// interpreting "par jambe" as "per side" would blow past the time budget.
function appendUnilateralNote(instructions: string, reps: string, sets: number, exerciseName: string): string {
  if (SKIP_UNILATERAL_NOTE.has(exerciseName)) return instructions;
  if (/deux côtés|chaque côté|des deux jambes|des deux bras|chaque jambe|chaque bras/i.test(instructions)) {
    return instructions;
  }
  if (UNILATERAL_REPS_RE.test(reps)) {
    return `${instructions} Chaque série compte pour les deux côtés : faites d'abord ${reps} d'un côté, puis enchaînez immédiatement le même nombre de l'autre côté (sans repos entre les deux) — c'est cela qui constitue une série complète. Le repos indiqué se prend seulement une fois les deux côtés faits, et vous répéterez ce total ${sets} fois.`;
  }
  if (UNILATERAL_PIED_RE.test(reps)) {
    return `${instructions} Chaque série compte pour les deux pieds : tenez la durée indiquée sur un pied, puis enchaînez immédiatement la même durée sur l'autre pied (sans repos entre les deux) — c'est cela qui constitue une série complète, avant de prendre le repos indiqué.`;
  }
  return instructions;
}

export function getGenericInstructions(
  exerciseName: string,
  sets?: number,
  reps?: string,
  restSeconds?: number,
  variantSeed = 0,
): string | undefined {
  const s = sets ?? 3, r = reps ?? '', rs = restSeconds ?? 60;
  let base: string | undefined;
  if (EXERCISE_SPECIFIC_INSTRUCTIONS[exerciseName]) {
    base = resolveInstructions(EXERCISE_SPECIFIC_INSTRUCTIONS[exerciseName], s, r, rs, variantSeed);
  } else {
    const libraryEntry = EXERCISE_LIBRARY.find(e => e.name === exerciseName);
    base = libraryEntry
      ? resolveInstructions(libraryEntry.instructions, s, r, rs, variantSeed)
      : findPattern(exerciseName)?.instructions;
  }
  if (base === undefined) return undefined;
  return appendUnilateralNote(base, r, s, exerciseName);
}

// Last-resort substitution search: when the curated EXERCISE_ALTERNATIVES
// table (in programTemplates.ts) has no entry — or none of its candidates
// are equipment-compatible — this searches every other exercise sharing the
// same movement pattern for one the user can actually do with their
// selected equipment. This is what lets the generator draw from the WHOLE
// compatible pool rather than only the small hand-curated list.
export function findPatternBasedAlternative(
  exerciseName: string,
  userEquipment: string[],
  excludeNames: ReadonlySet<string> = new Set(),
): string | null {
  const pattern = findPattern(exerciseName);
  if (!pattern) return null;

  for (const candidate of pattern.exercises) {
    if (candidate === exerciseName) continue;
    if (excludeNames.has(candidate)) continue;
    if (hasRequiredEquipment(candidate, userEquipment)) return candidate;
  }
  return null;
}

// Same search as findPatternBasedAlternative but returns every compatible
// candidate (up to `max`) instead of stopping at the first one — used by
// the manual "swap this exercise" picker (getExerciseSwapOptions in
// programTemplates.ts) so the user gets real choices, not just one pick.
export function getPatternAlternatives(
  exerciseName: string,
  userEquipment: string[],
  excludeNames: ReadonlySet<string> = new Set(),
  max = 6,
): string[] {
  const pattern = findPattern(exerciseName);
  if (!pattern) return [];

  const results: string[] = [];
  for (const candidate of pattern.exercises) {
    if (candidate === exerciseName) continue;
    if (excludeNames.has(candidate)) continue;
    if (hasRequiredEquipment(candidate, userEquipment)) {
      results.push(candidate);
      if (results.length >= max) break;
    }
  }
  return results;
}

// Given the equipment ids a user actually selected and a map of equipment
// id -> category (from DEFAULT_EQUIPMENT), returns which of the 4 special
// categories are actually available to them.
export function getAvailableSpecialCategories(
  userEquipment: string[],
  equipmentCategoryById: Record<string, string>,
): ExerciseCategory[] {
  const categoryKeyToLibraryCategory: Record<string, ExerciseCategory> = {
    cardio: 'cardio',
    sport: 'sport',
    fonctionnel: 'fonctionnel',
    mobilite: 'mobilite',
  };

  const found = new Set<ExerciseCategory>();
  for (const eqId of userEquipment) {
    const cat = equipmentCategoryById[eqId];
    const mapped = categoryKeyToLibraryCategory[cat];
    if (mapped) found.add(mapped);
  }
  return [...found];
}