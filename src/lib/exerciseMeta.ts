// ─────────────────────────────────────────────────────────────────────────────
// EXERCISE META — ce que le générateur doit savoir de chaque exercice pour
// raisonner comme un coach, et pas seulement comme un filtre de matériel :
//
//   role       : place dans la séance (mouvement principal, secondaire,
//                isolation, gainage, pliométrie, cardio, mobilité, technique,
//                préhension/portage). Sert à choisir les répétitions, le repos,
//                l'ordre et ce qu'on coupe en premier quand le temps manque.
//   family     : groupe d'exercices réellement interchangeables (même stimulus).
//                Plus fin que le "pattern" d'exerciseDatabase : un Squat Barre
//                ne doit jamais tourner vers un Squat Jump ou un Pistol Squat,
//                alors qu'ils partagent le pattern 'squat'.
//   difficulty : 1 = accessible à un débutant, 2 = demande une base,
//                3 = réservé aux pratiquants avancés.
//   tier       : niveau de charge (L lourde, C modérée, B poids du corps).
//                La rotation hebdomadaire reste dans le même niveau de charge.
//   primary / secondary : muscles comptés pour le volume hebdomadaire
//                (1 série pour un muscle principal, 0,5 pour un secondaire).
// ─────────────────────────────────────────────────────────────────────────────

export type ExerciseRole =
  | 'principal' | 'secondaire' | 'isolation' | 'core' | 'plio'
  | 'cardio' | 'mobilite' | 'technique' | 'prehension';

export type LoadTier = 'lourde' | 'moderee' | 'pdc' | 'na';

export type VolumeMuscle =
  | 'Pectoraux' | 'Dos' | 'Épaules' | 'Biceps' | 'Triceps' | 'Quadriceps'
  | 'Ischio-jambiers' | 'Fessiers' | 'Mollets' | 'Abdominaux' | 'Trapèzes' | 'Avant-bras';

export interface ExerciseMeta {
  role: ExerciseRole;
  family: string;
  difficulty: 1 | 2 | 3;
  tier: LoadTier;
  primary: VolumeMuscle[];
  secondary: VolumeMuscle[];
}

const ROLE: Record<string, ExerciseRole> = {
  P: 'principal', S: 'secondaire', I: 'isolation', C: 'core', X: 'plio',
  K: 'cardio', M: 'mobilite', T: 'technique', G: 'prehension',
};
const TIER: Record<string, LoadTier> = { L: 'lourde', C: 'moderee', B: 'pdc', '-': 'na' };
const MUSCLE: Record<string, VolumeMuscle> = {
  Pe: 'Pectoraux', Do: 'Dos', Ep: 'Épaules', Bi: 'Biceps', Tr: 'Triceps', Qu: 'Quadriceps',
  Is: 'Ischio-jambiers', Fe: 'Fessiers', Mo: 'Mollets', Ab: 'Abdominaux', Tz: 'Trapèzes', Av: 'Avant-bras',
};

// Compact table: "role family difficulty tier primaires secondaires"
// (muscles séparés par des virgules, '.' = aucun).
const RAW: Record<string, string> = {
  // ── Poussée horizontale ────────────────────────────────────────────────
  'Développé Couché': 'P dc_plat 1 L Pe Tr,Ep',
  'Développé Couché Haltères': 'P dc_plat 1 L Pe Tr,Ep',
  'Développé Couché Machine': 'P dc_plat 1 L Pe Tr,Ep',
  'Développé Incliné': 'S dc_incline 1 L Pe Ep,Tr',
  'Développé Incliné Haltères': 'S dc_incline 1 L Pe Ep,Tr',
  'Développé Incliné Machine': 'S dc_incline 1 L Pe Ep,Tr',
  'Développé Poitrine Assis': 'S dc_assis 1 C Pe Tr,Ep',
  'Pompes': 'S pompes 1 B Pe Tr,Ep,Ab',
  'Pompes Inclinées': 'S pompes 1 B Pe Tr,Ep',
  'Pompes Déclinées': 'S pompes 2 B Pe Ep,Tr',
  'Pompes Lestées': 'S pompes 2 B Pe Tr,Ep',
  'Pompes Archer': 'S pompes 3 B Pe Tr,Ep',
  'Pompes sur poings': 'S pompes 1 B Pe Tr,Ep',
  'Pompes Serrées': 'S pompes_triceps 1 B Tr Pe',
  'Pompes Diamant': 'S pompes_triceps 2 B Tr Pe',
  'Dips': 'S dips 2 B Pe,Tr Ep',
  'Chaturanga': 'T yoga 2 B . Tr,Pe',
  'Écartés Haltères': 'I ecarte 1 C Pe .',
  'Butterfly': 'I ecarte 1 C Pe .',
  'Pec Deck': 'I ecarte 1 C Pe .',
  'Cable Crossover': 'I ecarte 1 C Pe .',
  // ── Poussée verticale / épaules ───────────────────────────────────────
  'Développé Militaire': 'P presse_verticale 1 L Ep Tr',
  'Développé Militaire Haltères': 'P presse_verticale 1 L Ep Tr',
  'Développé Machine': 'P presse_verticale 1 L Ep Tr',
  'Développé Épaules Assis': 'S presse_verticale_assise 1 C Ep Tr',
  'Landmine Press': 'S presse_verticale 1 C Ep Tr,Pe',
  'Pompes Épaules': 'S presse_verticale_pdc 2 B Ep Tr',
  'Élévations Latérales': 'I elevation_laterale 1 C Ep .',
  'Élévations Latérales Assises': 'I elevation_laterale_assise 1 C Ep .',
  'Élévations Frontales': 'I elevation_frontale 1 C Ep .',
  'Face Pull': 'I arriere_epaule 1 C Ep Tz,Do',
  'Y-T-W Raises (dos nageur)': 'I arriere_epaule 1 B Ep Tz,Do',
  'Cercles Épaules': 'M mobilite_epaule 1 - . .',
  // ── Tirage horizontal ─────────────────────────────────────────────────
  'Tirage Horizontal Barre': 'P rowing 1 L Do Bi,Ep',
  'Rowing Haltères Buste Penché': 'P rowing 1 L Do Bi,Ep',
  'Rowing Barre Hexagonale': 'P rowing 2 L Do Bi,Ep',
  'Rowing Landmine': 'P rowing 1 L Do Bi,Ep',
  'Tirage Horizontal': 'S rowing_poulie 1 C Do Bi,Ep',
  'Rowing Haltère Un Bras': 'S rowing_unilateral 1 C Do Bi,Ep',
  'Rowing Kettlebell': 'S rowing_unilateral 1 C Do Bi,Ep',
  'Rowing Sac de Sable': 'S rowing_unilateral 1 C Do Bi,Ep',
  'Renegade Row': 'S rowing_unilateral 2 C Do Ab,Bi',
  'Tirage Élastique Horizontal': 'S rowing_poulie 1 C Do Bi,Ep',
  'Traction Australienne': 'S rowing_pdc 1 B Do Bi,Ep',
  'Rowing sous Table': 'S rowing_pdc 1 B Do Bi,Ep',
  'Rowing Assis Élastique': 'S rowing_assis 1 C Do Bi',
  'Tirage Élastique Nage': 'S tirage_nage 1 C Do Tr,Ep',
  'Rowing': 'K cardio_continu 1 - . Do,Qu',
  // ── Tirage vertical ───────────────────────────────────────────────────
  'Traction Pronation': 'P traction 2 B Do Bi,Av',
  'Traction Supination': 'P traction 2 B Do,Bi Av',
  'Traction Pronation Lestée': 'P traction 3 L Do Bi,Av',
  'Pull-up Ladder': 'P traction 2 B Do Bi,Av',
  'Traction Assistée Élastique': 'P traction 1 B Do Bi',
  'Lat Pulldown': 'P tirage_vertical_poulie 1 C Do Bi',
  'Pull-down': 'I pulldown_bras_tendus 1 C Do .',
  'Tirage Poulie Haute': 'P tirage_vertical_poulie 1 C Do Bi',
  'Tirage Nuque Poulie': 'P tirage_vertical_poulie 2 C Do Bi',
  'Traction Élastique Assise': 'S tirage_assis 1 C Do Bi',
  'Muscle-up': 'T skill_barre 3 B Do,Tr Bi,Pe',
  'Deadhang': 'G suspension 1 B Av Do',
  // ── Squat ─────────────────────────────────────────────────────────────
  'Squat Barre': 'P squat 1 L Qu Fe,Ab',
  'Squat Avant': 'P squat 2 L Qu Fe,Ab',
  'Box Squat': 'P squat 1 L Qu Fe',
  'Zercher Squat': 'P squat 3 L Qu Fe,Ab',
  'Squat Overhead': 'T squat_overhead 3 C Qu Ep,Ab',
  'Hack Squat Machine': 'P squat_machine 1 L Qu Fe',
  'Leg Press': 'S squat_machine 1 L Qu Fe',
  'Squat Machine': 'S squat_machine 1 L Qu Fe',
  'Landmine Squat': 'S squat_charge 1 C Qu Fe',
  'Sandbag Squat': 'S squat_charge 1 C Qu Fe,Ab',
  'Squat Goblet': 'S squat_charge 1 C Qu Fe,Ab',
  'Squat Goblet Lent': 'S squat_charge 1 C Qu Fe',
  'Goblet Squat Kettlebell': 'S squat_charge 1 C Qu Fe,Ab',
  'Squat Lesté (gilet)': 'S squat_pdc 1 C Qu Fe',
  'Squat': 'S squat_pdc 1 B Qu Fe',
  'Chaise (Wall Sit)': 'I squat_iso 1 B Qu Fe',
  'Pistol Squat Assisté': 'S squat_unilateral 2 B Qu Fe',
  'Pistol Squat': 'S squat_unilateral 3 B Qu Fe',
  'Thruster': 'P complexe 2 C Qu,Ep Fe,Tr',
  // ── Charnière de hanche ───────────────────────────────────────────────
  'Soulevé de Terre': 'P souleve 1 L Is,Fe Do,Tz,Av',
  'Soulevé de Terre Trap Bar': 'P souleve 1 L Fe,Qu Is,Do,Tz',
  'Soulevé de Terre Roumain': 'P rdl 1 L Is,Fe Do',
  'Good Morning': 'S rdl 3 C Is,Fe Do',
  'Single Leg RDL': 'S rdl_unilateral 2 C Is,Fe Ab',
  'Hip Hinge Kettlebell': 'S rdl 1 C Is,Fe .',
  'Kettlebell Swing': 'X swing 2 C Fe,Is Ab',
  'Kettlebell Clean': 'X swing 2 C Fe,Is Ep',
  'Kettlebell Snatch': 'X swing 3 C Fe,Ep Is',
  'Hip Thrust': 'S pont 1 L Fe Is',
  'Ischio Hip Thrust': 'S pont 1 C Is,Fe .',
  'Pont Fessier (Glute Bridge)': 'I pont_pdc 1 B Fe Is',
  'Pont Fessier Unilatéral': 'I pont_pdc 1 B Fe Is',
  'Donkey Kicks Lestés': 'I fessier_iso 1 C Fe .',
  'Extension Lombaire': 'I lombaires 1 C Do Fe,Is',
  'Superman': 'C lombaires_pdc 1 B . Do,Fe',
  'Bird-Dog': 'C lombaires_pdc 1 B Ab Do',
  // ── Unilatéral jambes ─────────────────────────────────────────────────
  'Fentes': 'S fente 1 C Qu,Fe Is',
  'Fentes Marchées': 'S fente 1 C Qu,Fe Is',
  'Fentes Profondes': 'S fente 2 C Fe,Qu Is',
  'Step Up': 'S fente 1 C Qu,Fe .',
  'Step Up Haltères': 'S fente 1 C Qu,Fe .',
  // ── Pliométrie ────────────────────────────────────────────────────────
  'Squat Jump': 'X plio_jambes 1 B Qu Fe,Mo',
  'Fentes Sautées': 'X plio_jambes 2 B Qu,Fe Mo',
  'Box Jump': 'X plio_jambes 2 B Qu,Fe Mo',
  'Medicine Ball Slam': 'X lancer 1 C . Ab,Do,Ep',
  'Wall Ball Shot': 'X lancer 1 C . Qu,Ep',
  // ── Isolation jambes ──────────────────────────────────────────────────
  'Leg Curl': 'I ischio_iso 1 C Is .',
  'Leg Curl Assis': 'I ischio_iso 1 C Is .',
  'Nordic Hamstring': 'I ischio_iso 3 B Is .',
  'Leg Curl Glissé': 'I ischio_iso 1 B Is Fe',
  'Leg Extension': 'I quad_iso 1 C Qu .',
  'Mollets Debout': 'I mollets 1 C Mo .',
  'Calf Raise Machine': 'I mollets 1 C Mo .',
  'Calf Raises Excentrique': 'I mollets 1 B Mo .',
  // ── Bras / trapèzes / avant-bras ──────────────────────────────────────
  'Curl Biceps': 'I biceps 1 C Bi Av',
  'Curl Barre': 'I biceps 1 C Bi Av',
  'Curl Concentré': 'I biceps 1 C Bi .',
  'Curl Marteau': 'I biceps 1 C Bi Av',
  'Curl Poulie': 'I biceps 1 C Bi .',
  'Curl Pupitre': 'I biceps 1 C Bi .',
  'Curl Biceps Assis': 'I biceps_assis 1 C Bi .',
  'Extension Triceps': 'I triceps 1 C Tr .',
  'Extension Triceps Haltère': 'I triceps 1 C Tr .',
  'Extension Triceps Poulie': 'I triceps 1 C Tr .',
  'Kick-back Triceps': 'I triceps 1 C Tr .',
  'Extension Triceps Assis': 'I triceps_assis 1 C Tr .',
  'Shrugs': 'I trapezes 1 C Tz .',
  'Shrugs Haltères': 'I trapezes 1 C Tz .',
  'Shrugs Trap Bar': 'I trapezes 1 C Tz .',
  'Wrist Curl': 'I flexion_poignet 1 C Av .',
  'Wrist Curl Inversé': 'I extension_poignet 1 C Av .',
  // ── Gainage ───────────────────────────────────────────────────────────
  'Gainage Planche': 'C gainage 1 B Ab .',
  'Hollow Body Hold': 'C gainage 2 B Ab .',
  'Gainage Assis': 'C gainage_assis 1 B Ab .',
  'Gainage Latéral': 'C gainage_lateral 1 B Ab .',
  'Gainage Dynamique': 'C anti_extension 1 B Ab Ep',
  'Plank Up-Down': 'C anti_extension 2 B Ab Tr,Ep',
  'Plank Shoulder Tap': 'C anti_extension 1 B Ab Ep',
  'Dead Bug': 'C anti_extension 1 B Ab .',
  'Ab Wheel Rollout': 'C anti_extension 2 B Ab Do',
  'Pilates Hundred': 'C flexion_abdo 1 B Ab .',
  'Pilates Roll Up': 'C flexion_abdo 2 B Ab .',
  'V-Up': 'C flexion_abdo 2 B Ab .',
  'GHD Sit-up': 'C flexion_abdo 2 B Ab .',
  'Dragon Flag': 'C flexion_abdo 3 B Ab .',
  'L-Sit': 'C flexion_abdo 3 B Ab Tr',
  'Élévation Jambe Lestée': 'C flexion_abdo 2 C Ab .',
  'Russian Twist': 'C rotation 1 B Ab .',
  'Russian Twist Lesté': 'C rotation 1 C Ab .',
  'Russian Twist Médecine Ball': 'C rotation 1 C Ab .',
  'Landmine Rotation': 'C rotation 2 C Ab Ep',
  'Rotation Assise (Buste)': 'C rotation_assise 1 B Ab .',
  'Équilibre Unipodal': 'C equilibre 1 B . Ab,Mo',
  // ── Préhension / portage ──────────────────────────────────────────────
  'Farmer Walk': 'G portage 1 C Av,Tz Ab',
  'Sandbag Carry': 'G portage 1 C Av,Tz Ab',
  'Marche Lestée (Rucking)': 'K cardio_continu 1 - . Ab',
  'Bear Crawl': 'K quadrupedie 1 B . Ab,Ep',
  'Sled Push': 'X traineau 1 L . Qu,Fe',
  'Prowler Push': 'X traineau 1 L . Qu,Fe',
  'Sled Pull': 'X traineau 1 L . Is,Do',
  'Sandbag Clean': 'X arrache 2 C . Fe,Do,Tz',
  'Tyre Flip': 'X arrache 2 L . Fe,Do',
  'Sledgehammer Swing': 'K cardio_hiit 1 C . Ab,Ep',
  'Turkish Get Up': 'T complexe_kb 2 C . Ep,Ab',
  'Finger Board': 'G doigts 2 B Av .',
  'System Board': 'G doigts 2 B Av .',
  'Campus Board': 'G doigts 3 B Av Do',
  // ── Cardio / conditionnement ──────────────────────────────────────────
  'Burpees': 'K cardio_hiit 1 B . Pe,Qu',
  'Mountain Climber': 'K cardio_hiit 1 B . Ab',
  'High Knees': 'K cardio_hiit 1 B . .',
  'Jumping Jacks': 'K cardio_hiit 1 B . .',
  'Step Touch Cardio': 'K cardio_hiit 1 B . .',
  'Battle Rope Wave': 'K cardio_hiit 1 C . Ep',
  'Assault Bike Intervalles': 'K cardio_intervalles 1 - . .',
  'Corde à Sauter Intervalles': 'K cardio_intervalles 1 - . Mo',
  'Jump Rope': 'K cardio_intervalles 1 - . Mo',
  'Sprint Interval': 'K cardio_intervalles 2 - . Is',
  'Corde à Sauter': 'K cardio_continu 1 - . Mo',
  'Cycling': 'K cardio_continu 1 - . .',
  'Elliptique': 'K cardio_continu 1 - . .',
  'Stairmaster': 'K cardio_continu 1 - . .',
  'Running': 'K cardio_continu 1 - . .',
  'Assault Bike Continu': 'K cardio_continu 1 - . .',
  'Échelle Agilité Ickey Shuffle': 'T agilite 1 - . .',
  'Échelle Agilité In-Out': 'T agilite 1 - . .',
  'Sprint Navette (cônes)': 'T agilite 2 - . .',
  'Slalom Cônes': 'T agilite 1 - . .',
  'Pas Chassés (Shuffle)': 'T agilite 1 - . .',
  // ── Combat ────────────────────────────────────────────────────────────
  'Shadow Boxing': 'T combat 1 - . .',
  'Jab Cross': 'T combat 1 - . .',
  'Jab Cross (Boxe Française)': 'T combat 1 - . .',
  'Hook Uppercut': 'T combat 1 - . .',
  'Defense Slip': 'T combat 1 - . .',
  'Speed Bag': 'T combat 1 - . .',
  'Kick Drill': 'T combat 1 - . .',
  'Kick Drill (Muay Thaï)': 'T combat 1 - . .',
  'Kick Drill (Boxe Française)': 'T combat 1 - . .',
  'Kick Drill (Kickboxing)': 'T combat 1 - . .',
  'Punching Bag Combo': 'T combat 1 - . .',
  'Punching Bag Combo (Boxe Anglaise)': 'T combat 1 - . .',
  'Punching Bag Combo (Muay Thaï)': 'T combat 1 - . .',
  'Punching Bag Combo (Kickboxing)': 'T combat 1 - . .',
  // ── Mobilité ──────────────────────────────────────────────────────────
  'Cat-Cow': 'M mobilite 1 - . .',
  'Rotation Thoracique': 'M mobilite 1 - . .',
  'Rotation Hanche Assise': 'M mobilite 1 - . .',
  'Cercles de Chevilles': 'M mobilite 1 - . .',
  'Hip Flexor Stretch': 'M etirement 1 - . .',
  'Étirements Psoas': 'M etirement 1 - . .',
  'Étirements Poitrine': 'M etirement 1 - . .',
  'Étirements Poitrine (mains derrière dos)': 'M etirement 1 - . .',
  'Étirements Ischio-Jambiers (toucher orteils)': 'M etirement 1 - . .',
  'Étirements Ischio-Jambiers (sangle)': 'M etirement 1 - . .',
  'Étirements Assistés (bloc)': 'M etirement 1 - . .',
  'Étirement Nuque (flexion latérale)': 'M etirement 1 - . .',
  'Mobilité Guidée (tapis de sol)': 'M mobilite 1 - . .',
  'Auto-massage Dos (balle)': 'M recuperation 1 - . .',
  'Auto-massage Pieds (balle)': 'M recuperation 1 - . .',
  'Respiration Diaphragmatique': 'M recuperation 1 - . .',
  'Warrior Flow': 'M yoga 1 - . .',
  'Warrior I': 'M yoga 1 - . .',
  'Warrior II': 'M yoga 1 - . .',
  'Downward Dog': 'M yoga 1 - . .',
  'Tree Pose': 'M yoga 1 - . .',
};

function parse(line: string): ExerciseMeta {
  const [r, family, d, t, prim, sec] = line.split(' ');
  const muscles = (s: string) => (s === '.' ? [] : s.split(',').map(code => MUSCLE[code]).filter(Boolean));
  return {
    role: ROLE[r],
    family,
    difficulty: Number(d) as 1 | 2 | 3,
    tier: TIER[t],
    primary: muscles(prim),
    secondary: muscles(sec ?? '.'),
  };
}

export const EXERCISE_META: Record<string, ExerciseMeta> = Object.fromEntries(
  Object.entries(RAW).map(([name, line]) => [name, parse(line)]),
);

// Fallback for names absent from the table (custom exercises typed by the
// user, future additions): a neutral 'secondaire' with no family, so it is
// never rotated or counted in muscle volume, only kept as-is.
const UNKNOWN: ExerciseMeta = { role: 'secondaire', family: '', difficulty: 1, tier: 'na', primary: [], secondary: [] };

export function getExerciseMeta(name: string): ExerciseMeta {
  return EXERCISE_META[name] ?? UNKNOWN;
}

export const MAX_DIFFICULTY_BY_LEVEL: Record<'debutant' | 'intermediaire' | 'avance', 1 | 2 | 3> = {
  debutant: 1,
  intermediaire: 2,
  avance: 3,
};

/** Exercises of the same family and the same load tier: the only ones the
 * weekly rotation may swap between (same stimulus, same kind of loading). */
const FAMILY_INDEX = new Map<string, string[]>();
for (const [name, meta] of Object.entries(EXERCISE_META)) {
  if (!meta.family) continue;
  const list = FAMILY_INDEX.get(meta.family) ?? [];
  list.push(name);
  FAMILY_INDEX.set(meta.family, list);
}

export function getFamilyMembers(name: string): string[] {
  const meta = EXERCISE_META[name];
  if (!meta || !meta.family) return [];
  return (FAMILY_INDEX.get(meta.family) ?? []).filter(n => n !== name);
}

/**
 * Regressions used when an exercise is too hard for the chosen level, tried
 * in order (first equipment-compatible one wins). Kept explicit because the
 * right regression often lives in another family (no pull-up yet → assisted
 * pull-up, pulldown, then inverted row).
 */
export const LEVEL_REGRESSIONS: Record<string, string[]> = {
  'Traction Pronation': ['Traction Assistée Élastique', 'Lat Pulldown', 'Tirage Poulie Haute', 'Traction Australienne'],
  'Traction Supination': ['Traction Assistée Élastique', 'Lat Pulldown', 'Tirage Poulie Haute', 'Traction Australienne'],
  'Pull-up Ladder': ['Traction Assistée Élastique', 'Lat Pulldown', 'Traction Australienne'],
  'Traction Pronation Lestée': ['Traction Pronation', 'Traction Assistée Élastique', 'Lat Pulldown', 'Traction Australienne'],
  'Tirage Nuque Poulie': ['Lat Pulldown', 'Tirage Poulie Haute', 'Traction Australienne'],
  'Muscle-up': ['Traction Pronation', 'Traction Assistée Élastique', 'Lat Pulldown'],
  'Dips': ['Pompes Serrées', 'Développé Couché Haltères', 'Pompes'],
  'Pompes Diamant': ['Pompes Serrées', 'Pompes'],
  'Pompes Déclinées': ['Pompes', 'Pompes Inclinées'],
  'Pompes Archer': ['Pompes Déclinées', 'Pompes'],
  'Pompes Lestées': ['Pompes', 'Pompes Inclinées'],
  'Pompes Épaules': ['Développé Militaire Haltères', 'Landmine Press', 'Pompes'],
  'Pistol Squat': ['Pistol Squat Assisté', 'Step Up', 'Fentes'],
  'Pistol Squat Assisté': ['Squat Goblet', 'Step Up', 'Fentes', 'Squat'],
  'Squat Avant': ['Squat Barre', 'Squat Goblet'],
  'Zercher Squat': ['Squat Barre', 'Squat Goblet'],
  'Squat Overhead': ['Squat Goblet', 'Squat'],
  'Good Morning': ['Soulevé de Terre Roumain', 'Hip Hinge Kettlebell', 'Pont Fessier (Glute Bridge)'],
  'Single Leg RDL': ['Soulevé de Terre Roumain', 'Hip Hinge Kettlebell', 'Pont Fessier Unilatéral'],
  'Nordic Hamstring': ['Leg Curl Assis', 'Leg Curl', 'Ischio Hip Thrust', 'Leg Curl Glissé', 'Pont Fessier Unilatéral'],
  'Fentes Profondes': ['Fentes', 'Step Up'],
  'Fentes Sautées': ['Squat Jump', 'Fentes'],
  'Box Jump': ['Squat Jump'],
  'Kettlebell Swing': ['Hip Hinge Kettlebell', 'Pont Fessier (Glute Bridge)'],
  'Kettlebell Snatch': ['Kettlebell Swing', 'Hip Hinge Kettlebell'],
  'Kettlebell Clean': ['Kettlebell Swing', 'Hip Hinge Kettlebell'],
  'Rowing Barre Hexagonale': ['Tirage Horizontal Barre', 'Rowing Haltère Un Bras'],
  'Renegade Row': ['Rowing Haltère Un Bras', 'Rowing Kettlebell'],
  'Hollow Body Hold': ['Dead Bug', 'Gainage Planche'],
  'Dragon Flag': ['Hollow Body Hold', 'Dead Bug'],
  'L-Sit': ['Hollow Body Hold', 'Dead Bug'],
  'V-Up': ['Dead Bug', 'Pilates Hundred'],
  'GHD Sit-up': ['Dead Bug', 'Pilates Hundred'],
  'Pilates Roll Up': ['Dead Bug', 'Pilates Hundred'],
  'Ab Wheel Rollout': ['Gainage Dynamique', 'Dead Bug'],
  'Plank Up-Down': ['Plank Shoulder Tap', 'Gainage Planche'],
  'Landmine Rotation': ['Russian Twist Lesté', 'Russian Twist'],
  'Élévation Jambe Lestée': ['Dead Bug'],
  'Thruster': ['Squat Goblet', 'Développé Militaire Haltères'],
  'Sandbag Clean': ['Kettlebell Swing', 'Squat Goblet'],
  'Tyre Flip': ['Kettlebell Swing', 'Squat Goblet'],
  'Campus Board': ['Finger Board', 'Deadhang'],
  'Finger Board': ['Deadhang'],
  'System Board': ['Deadhang'],
  'Sprint Interval': ['High Knees', 'Mountain Climber'],
  'Sprint Navette (cônes)': ['Pas Chassés (Shuffle)', 'High Knees'],
  'Turkish Get Up': ['Gainage Latéral', 'Dead Bug'],
  'Chaturanga': ['Pompes Inclinées'],
};

/** Natural prescription for core/carry exercises, used when the weekly
 * rotation swaps one for another with a different format (a dead bug in
 * "10 par côté" must not turn into a "10 par côté" plank). */
export const DEFAULT_CORE_REPS: Record<string, string> = {
  'Gainage Planche': '45s', 'Hollow Body Hold': '20-30s', 'Gainage Latéral': '30s par côté',
  'Gainage Dynamique': '30s', 'Plank Up-Down': '10', 'Plank Shoulder Tap': '16', 'Dead Bug': '10 par côté',
  'Ab Wheel Rollout': '8-10', 'Pilates Hundred': '60s', 'Pilates Roll Up': '8-10', 'V-Up': '10-12',
  'GHD Sit-up': '10-12', 'Dragon Flag': '5-6', 'L-Sit': '15-20s', 'Élévation Jambe Lestée': '10-12',
  'Russian Twist': '15', 'Russian Twist Lesté': '15', 'Russian Twist Médecine Ball': '15',
  'Landmine Rotation': '10 par côté', 'Superman': '12-15', 'Bird-Dog': '10 par côté',
};
