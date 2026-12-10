// ─────────────────────────────────────────────────────────────────────────────
// EQUIPMENT DATABASE
// Each equipment has tags that match exercise requirements
// ─────────────────────────────────────────────────────────────────────────────

export interface EquipmentItem {
  id: string;
  name: string;
  category: string;
  icon: string; // Lucide icon name
  tags: string[]; // Tags for exercise matching
  isDefault: boolean; // Part of default list
}

export const DEFAULT_EQUIPMENT: EquipmentItem[] = [
  // Poids de corps (aucun equipement) — placed first since most people start
  // here, and it's the equipment status that requires no shopping/gym
  // access to select.
  { id: 'poids_corps', name: 'Poids du corps', category: 'aucun', icon: 'User', tags: ['poids_corps', 'bodyweight', 'aucun', 'calisthenics'], isDefault: true },

  // Poids libres
  { id: 'halteres', name: 'Haltères', category: 'poids', icon: 'Dumbbell', tags: ['halteres', 'poids', 'libre'], isDefault: true },
  { id: 'barre', name: 'Barre de musculation', category: 'poids', icon: 'Dumbbell', tags: ['barre', 'poids', 'barbell'], isDefault: true },
  { id: 'barre_ez', name: 'Barre EZ', category: 'poids', icon: 'Dumbbell', tags: ['barre_ez', 'barre', 'poids'], isDefault: true },
  { id: 'disques', name: 'Disques/Plaques', category: 'poids', icon: 'Circle', tags: ['disques', 'poids', 'plates'], isDefault: true },
  { id: 'kettlebell', name: 'Kettlebell', category: 'poids', icon: 'Dumbbell', tags: ['kettlebell', 'kettle', 'poids'], isDefault: true },
  { id: 'medicine_ball', name: 'Medicine Ball', category: 'poids', icon: 'Circle', tags: ['medicine_ball', 'medball', 'poids'], isDefault: true },

  // Machines & Câbles
  { id: 'poulies', name: 'Poulies / Câbles', category: 'machines', icon: 'Settings', tags: ['poulies', 'cable', 'poulie', 'machines'], isDefault: true },
  { id: 'machines', name: 'Machines guidées', category: 'machines', icon: 'Box', tags: ['machines', 'machine', 'guide'], isDefault: true },
  { id: 'leg_press', name: 'Leg Press', category: 'machines', icon: 'Box', tags: ['leg_press', 'machines', 'jambes'], isDefault: true },
  { id: 'smith', name: 'Machine Smith', category: 'machines', icon: 'Box', tags: ['smith', 'machines', 'barre'], isDefault: true },
  { id: 'hack_squat', name: 'Hack Squat', category: 'machines', icon: 'Box', tags: ['hack_squat', 'machines', 'jambes'], isDefault: true },

  // Accessoires
  { id: 'elastiques', name: 'Élastiques / Bandes', category: 'accessoires', icon: 'Minus', tags: ['elastiques', 'elastique', 'bande', 'band'], isDefault: true },
  { id: 'anneaux', name: 'Anneaux de gymnastique', category: 'accessoires', icon: 'Circle', tags: ['anneaux', 'rings', 'gym'], isDefault: true },
  { id: 'barres_paralleles', name: 'Barres parallèles', category: 'accessoires', icon: 'MoveHorizontal', tags: ['barres_paralleles', 'dips', 'paralleles'], isDefault: true },
  { id: 'trx', name: 'TRX / Suspension', category: 'accessoires', icon: 'Move', tags: ['trx', 'suspension', 'elastiques'], isDefault: true },
  { id: 'swiss_ball', name: 'Swiss Ball', category: 'accessoires', icon: 'Circle', tags: ['swiss_ball', 'ball', 'stabilite'], isDefault: true },
  { id: 'bosu', name: 'BOSU', category: 'accessoires', icon: 'Circle', tags: ['bosu', 'stabilite', 'equilibre'], isDefault: true },
  { id: 'foam_roller', name: 'Foam Roller', category: 'accessoires', icon: 'Minus', tags: ['foam_roller', 'rouleau', 'recup'], isDefault: true },

  // Cardio
  { id: 'tapis', name: 'Tapis de course', category: 'cardio', icon: 'Activity', tags: ['tapis', 'cardio', 'running'], isDefault: true },
  { id: 'velo', name: 'Vélo stationnaire', category: 'cardio', icon: 'Bike', tags: ['velo', 'cardio', 'bike'], isDefault: true },
  { id: 'rameur', name: 'Rameur', category: 'cardio', icon: 'Waves', tags: ['rameur', 'cardio', 'row'], isDefault: true },
  { id: 'elliptique', name: 'Elliptique', category: 'cardio', icon: 'Activity', tags: ['elliptique', 'cardio'], isDefault: true },
  { id: 'stairmaster', name: 'Stairmaster', category: 'cardio', icon: 'ArrowUp', tags: ['stairmaster', 'escalier', 'cardio'], isDefault: true },
  { id: 'skierg', name: 'SkiErg', category: 'cardio', icon: 'Activity', tags: ['skierg', 'cardio', 'ski'], isDefault: true },

  // Mobilite & Etirements
  { id: 'tapis_sol', name: 'Tapis de sol/Yoga', category: 'mobilite', icon: 'Square', tags: ['tapis_sol', 'yoga', 'sol', 'mobilite'], isDefault: true },
  { id: 'bloc_yoga', name: 'Blocs Yoga', category: 'mobilite', icon: 'Box', tags: ['bloc_yoga', 'yoga', 'mobilite'], isDefault: true },
  { id: 'sangle_etirement', name: 'Sangle d\'étirement', category: 'mobilite', icon: 'Minus', tags: ['sangle', 'etirement', 'mobilite'], isDefault: true },

  // Musculation specifique
  { id: 'bench', name: 'Banc de musculation', category: 'structures', icon: 'Square', tags: ['bench', 'banc', 'assise'], isDefault: true },
  { id: 'rack', name: 'Rack/Cage à squat', category: 'structures', icon: 'Box', tags: ['rack', 'cage', 'squat'], isDefault: true },
  { id: 'dip_station', name: 'Station Dips', category: 'structures', icon: 'MoveHorizontal', tags: ['dip_station', 'dips'], isDefault: true },
  { id: 'pullup_bar', name: 'Barre de traction', category: 'structures', icon: 'MoveVertical', tags: ['pullup_bar', 'traction', 'pullup'], isDefault: true },

  // Crossfit & Fonctionnel
  { id: 'box_jump', name: 'Box/Plyo Box', category: 'fonctionnel', icon: 'Box', tags: ['box_jump', 'plyo', 'jump'], isDefault: true },
  { id: 'battle_ropes', name: 'Battle Ropes', category: 'fonctionnel', icon: 'Waves', tags: ['battle_ropes', 'ropes', 'fonctionnel'], isDefault: true },
  { id: 'sledgehammer', name: 'Marteau/Tyre', category: 'fonctionnel', icon: 'Hammer', tags: ['sledgehammer', 'tyre', 'marteau'], isDefault: true },
  { id: 'farmer_walk', name: 'Farmer Walk Handles', category: 'fonctionnel', icon: 'MoveHorizontal', tags: ['farmer_walk', 'farmer', 'strongman'], isDefault: true },

  // Sport specifique
  { id: 'speed_bag', name: 'Speed Bag (boxe)', category: 'sport', icon: 'Circle', tags: ['speed_bag', 'boxe', 'frappe'], isDefault: false },
  { id: 'punching_bag', name: 'Sac de frappe', category: 'sport', icon: 'Circle', tags: ['punching_bag', 'boxe', 'frappe'], isDefault: false },
  { id: 'escalade_prise', name: 'Prises d\'escalade', category: 'sport', icon: 'Hand', tags: ['escalade', 'prise', 'doigts'], isDefault: false },
  { id: 'hangboard', name: 'Hangboard', category: 'sport', icon: 'Square', tags: ['hangboard', 'escalade', 'doigts'], isDefault: false },

  // Poids libres — supplémentaire
  { id: 'gilet_leste', name: 'Gilet lesté', category: 'poids', icon: 'Dumbbell', tags: ['gilet_leste', 'weighted_vest', 'lest'], isDefault: false },
  { id: 'sac_sable', name: 'Sac de sable (Sandbag)', category: 'fonctionnel', icon: 'Circle', tags: ['sac_sable', 'sandbag', 'fonctionnel'], isDefault: false },
  { id: 'trap_bar', name: 'Barre hexagonale (Trap Bar)', category: 'poids', icon: 'Dumbbell', tags: ['trap_bar', 'hex_bar', 'barre'], isDefault: false },
  { id: 'landmine', name: 'Landmine', category: 'poids', icon: 'Dumbbell', tags: ['landmine', 'barre'], isDefault: false },

  // Accessoires — supplémentaire
  { id: 'roue_abdominale', name: 'Roue abdominale', category: 'accessoires', icon: 'Circle', tags: ['roue_abdominale', 'ab_wheel'], isDefault: false },
  { id: 'elastiques_traction', name: 'Élastique de traction assistée', category: 'accessoires', icon: 'Minus', tags: ['elastiques_traction', 'pullup_band', 'elastiques'], isDefault: false },
  { id: 'poids_chevilles', name: 'Poids chevilles/poignets', category: 'accessoires', icon: 'Circle', tags: ['poids_chevilles', 'ankle_weights'], isDefault: false },
  { id: 'step_platform', name: 'Step / Plateforme', category: 'accessoires', icon: 'Square', tags: ['step_platform', 'step'], isDefault: false },

  // Cardio — supplémentaire
  { id: 'corde_a_sauter', name: 'Corde à sauter', category: 'cardio', icon: 'Minus', tags: ['corde_a_sauter', 'jump_rope', 'cardio'], isDefault: false },
  { id: 'assault_bike', name: 'Assault Bike / Airbike', category: 'cardio', icon: 'Bike', tags: ['assault_bike', 'airbike', 'cardio'], isDefault: false },

  // Fonctionnel — supplémentaire
  { id: 'echelle_agilite', name: 'Échelle d\'agilité', category: 'fonctionnel', icon: 'MoveHorizontal', tags: ['echelle_agilite', 'agility_ladder'], isDefault: false },
  { id: 'cones_agilite', name: 'Cônes d\'agilité', category: 'fonctionnel', icon: 'Circle', tags: ['cones_agilite', 'agility_cones'], isDefault: false },
  { id: 'traineau', name: 'Traîneau de poussée (Sled)', category: 'fonctionnel', icon: 'Box', tags: ['traineau', 'sled', 'prowler'], isDefault: false },
  { id: 'wall_ball', name: 'Wall Ball', category: 'fonctionnel', icon: 'Circle', tags: ['wall_ball', 'medball'], isDefault: false },

  // Structures — supplémentaire
  { id: 'banc_lombaire', name: 'Banc lombaire (GHD)', category: 'structures', icon: 'Square', tags: ['banc_lombaire', 'ghd', 'hyperextension'], isDefault: false },
  { id: 'pupitre_biceps', name: 'Pupitre à biceps (Preacher)', category: 'structures', icon: 'Square', tags: ['pupitre_biceps', 'preacher'], isDefault: false },

  // Mobilité — supplémentaire
  { id: 'balle_massage', name: 'Balle de massage', category: 'mobilite', icon: 'Circle', tags: ['balle_massage', 'massage', 'mobilite'], isDefault: false },

  // Natation — spécifique
  { id: 'elastique_nage', name: 'Élastique de nage (résistance)', category: 'sport', icon: 'Minus', tags: ['elastique_nage', 'resistance_nage', 'natation'], isDefault: false },
];

// ─────────────────────────────────────────────────────────────────────────────
// EXERCISE EQUIPMENT REQUIREMENTS
//
// DATA MODEL (important):
// Each exercise name maps to a list of "option sets": string[][].
//   - Every equipment id INSIDE one option set (inner array) is REQUIRED
//     TOGETHER (AND). Example: ['barre', 'bench'] means the exercise needs
//     a barbell AND a bench at the same time (e.g. barbell bench press).
//   - The OUTER array lists mutually-exclusive ways of doing the exercise
//     (OR). The exercise is possible if AT LEAST ONE full option set is
//     satisfied. Example: Dips = [['barres_paralleles'], ['dip_station'],
//     ['bench']] means parallel bars OR a dip station OR a bench will do,
//     but you never need more than one of them at once.
//   - 'poids_corps' and 'aucun' are sentinel values meaning "no equipment
//     needed" (bodyweight). They are always considered satisfied and must
//     NEVER be mixed into the same option set as real equipment, otherwise
//     the "always satisfied" sentinel would make the whole set pass even
//     though the real equipment is missing (this was the root cause of the
//     original bug: e.g. ['barre', 'halteres', 'aucun'] used to pass the
//     filter for ANY user, regardless of what they actually own).
// ─────────────────────────────────────────────────────────────────────────────

export const EXERCISE_EQUIPMENT_REQUIREMENTS: Record<string, string[][]> = {
  // ── Poids de corps (aucun équipement) ────────────────────────────────────
  'Pompes': [['poids_corps']],
  'Pompes Diamant': [['poids_corps']],
  'Pompes Inclinées': [['poids_corps'], ['bench']],
  'Pompes Déclinées': [['poids_corps'], ['bench']],
  'Pompes Serrées': [['poids_corps']],
  'Pompes Épaules': [['poids_corps']],
  'Pompes sur poings': [['poids_corps']],
  'Gainage Planche': [['poids_corps']],
  'Gainage Latéral': [['poids_corps']],
  'Gainage Dynamique': [['poids_corps']],
  'Superman': [['poids_corps']],
  'Bird-Dog': [['poids_corps']],
  'Dead Bug': [['poids_corps']],
  'Mountain Climber': [['poids_corps']],
  'Burpees': [['poids_corps']],
  'Squat Jump': [['poids_corps'], ['box_jump']],
  'Squat': [['poids_corps']],
  'Chaise (Wall Sit)': [['poids_corps']],
  'Pistol Squat': [['poids_corps']],
  'Pistol Squat Assisté': [['trx'], ['anneaux'], ['elastiques']],
  'Fentes': [['poids_corps'], ['halteres'], ['barre']],
  'Fentes Marchées': [['poids_corps'], ['halteres'], ['barre']],
  'Fentes Sautées': [['poids_corps']],
  'Fentes Profondes': [['poids_corps'], ['halteres']],
  'Plank Up-Down': [['poids_corps']],
  'Plank Shoulder Tap': [['poids_corps']],
  'Hollow Body Hold': [['poids_corps']],
  'V-Up': [['poids_corps']],
  'Russian Twist': [['poids_corps'], ['medicine_ball'], ['halteres']],
  'Cat-Cow': [['poids_corps']],
  'Rotation Thoracique': [['poids_corps']],
  'Rotation Hanche Assise': [['poids_corps']],
  'Hip Flexor Stretch': [['poids_corps']],
  'Étirements Ischio-Jambiers (sangle)': [['sangle_etirement']],
  'Étirements Ischio-Jambiers (toucher orteils)': [['poids_corps']],
  'Étirements Assistés (bloc)': [['bloc_yoga']],
  'Mobilité Guidée (tapis de sol)': [['tapis_sol']],
  'Étirements Psoas': [['poids_corps']],
  'Étirements Poitrine': [['poids_corps'], ['elastiques']],
  'Étirements Poitrine (mains derrière dos)': [['poids_corps']],
  'Cercles de Chevilles': [['poids_corps']],
  'Étirement Nuque (flexion latérale)': [['poids_corps']],
  'Warrior Flow': [['poids_corps']],
  'Respiration Diaphragmatique': [['poids_corps']],
  'Équilibre Unipodal': [['poids_corps']],
  'Downward Dog': [['poids_corps']],
  'Warrior I': [['poids_corps']],
  'Warrior II': [['poids_corps']],
  'Tree Pose': [['poids_corps']],
  'Chaturanga': [['poids_corps']],
  'Pilates Hundred': [['poids_corps']],
  'Pilates Roll Up': [['poids_corps']],
  'Sprint Interval': [['poids_corps'], ['tapis']],
  'Running': [['tapis'], ['poids_corps']],
  'High Knees': [['poids_corps']],
  // Cardio/fonctionnel à mains nues, ajoutés pour la même raison que Y-T-W
  // Raises côté dos : Corde à Sauter Intervalles, Wall Ball Shot, Assault
  // Bike, Battle Rope et Farmer Walk nécessitent TOUS un équipement dédié
  // (corde, medicine ball, assault bike, battle ropes, haltères/kettlebell/
  // trap bar) et n'avaient aucun véritable substitut à mains nues — un
  // utilisateur sans matériel perdait donc entièrement le bloc cardio/
  // fonctionnel de la séance, remplacé par des mouvements génériques qui ne
  // sollicitent ni le cardio ni le grip/portage de charge.
  'Jumping Jacks': [['poids_corps']],
  'Bear Crawl': [['poids_corps']],
  // Substitut de l'agilité en slalom (Slalom Cônes) sans cônes : mêmes
  // appuis courts et changements de direction latéraux, juste sans balisage.
  'Pas Chassés (Shuffle)': [['poids_corps']],
  'Shadow Boxing': [['poids_corps']],
  'Jab Cross': [['poids_corps'], ['punching_bag']],
  'Hook Uppercut': [['poids_corps'], ['punching_bag']],
  'Kick Drill': [['poids_corps'], ['punching_bag']],
  'Kick Drill (Muay Thaï)': [['poids_corps'], ['punching_bag']],
  'Jab Cross (Boxe Française)': [['poids_corps'], ['punching_bag']],
  'Kick Drill (Boxe Française)': [['poids_corps'], ['punching_bag']],
  'Kick Drill (Kickboxing)': [['poids_corps'], ['punching_bag']],
  'Defense Slip': [['poids_corps']],
  'Calf Raises Excentrique': [['poids_corps'], ['machines']],
  'Nordic Hamstring': [['poids_corps'], ['machines'], ['banc_lombaire']],
  'Leg Curl Glissé': [['poids_corps']],
  'Rowing sous Table': [['poids_corps']],
  // CORRECTION: nécessite réellement une roue abdominale, pas seulement le
  // poids de corps (sinon l'exercice était proposé sans que l'utilisateur
  // possède l'accessoire correspondant).
  'Ab Wheel Rollout': [['roue_abdominale']],
  // CORRECTION: la corde à sauter est un accessoire à part entière, pas un
  // exercice "aucun équipement".
  'Jump Rope': [['corde_a_sauter']],

  // ── Barre de traction / suspension ───────────────────────────────────────
  'Traction Pronation': [['pullup_bar'], ['anneaux']],
  'Traction Supination': [['pullup_bar'], ['anneaux']],
  'Traction Pronation Lestée': [['pullup_bar'], ['anneaux']],
  // Australian/inverted rows only need a bar (or equivalent) at roughly
  // waist height to pull against with feet on the floor, so a barbell
  // racked low in a squat rack is just as valid a setup as TRX/rings.
  'Traction Australienne': [['trx'], ['pullup_bar'], ['anneaux'], ['barres_paralleles'], ['dip_station'], ['barre', 'rack']],
  'Muscle-up': [['pullup_bar'], ['anneaux']],
  'Deadhang': [['pullup_bar'], ['anneaux'], ['hangboard']],
  'Pull-up Ladder': [['pullup_bar'], ['anneaux']],
  'L-Sit': [['anneaux'], ['barres_paralleles'], ['poids_corps']],
  'Dragon Flag': [['bench'], ['poids_corps']],

  // ── Dips / barres parallèles ──────────────────────────────────────────────
  'Dips': [['barres_paralleles'], ['dip_station'], ['bench'], ['anneaux']],

  // ── Barre de musculation (barbell) ───────────────────────────────────────
  'Squat Barre': [['barre', 'rack']],
  'Squat Avant': [['barre', 'rack']],
  'Squat Overhead': [['barre', 'rack']],
  'Box Squat': [['barre', 'rack', 'box_jump']],
  'Zercher Squat': [['barre']],
  'Good Morning': [['barre']],
  'Tirage Horizontal Barre': [['barre']],
  'Curl Barre': [['barre'], ['barre_ez']],
  'Shrugs': [['barre'], ['halteres'], ['poulies'], ['kettlebell']],
  'Shrugs Haltères': [['halteres']],
  'Soulevé de Terre': [['barre'], ['kettlebell'], ['halteres']],
  'Soulevé de Terre Roumain': [['barre'], ['halteres']],
  'Développé Couché': [['barre', 'bench']],
  // Floor press variant needs no bench — the floor itself stops the descent
  // a few inches earlier, which is the only real difference in execution.
  'Développé Couché Haltères': [['halteres', 'bench'], ['halteres']],
  'Développé Incliné': [['barre', 'bench']],
  'Développé Incliné Haltères': [['halteres', 'bench']],
  // Same "no equipment the user didn't select" issue the back-day fix
  // addressed: a barre-only requirement meant dumbbell-only users never got
  // a real loaded overhead press, only the bodyweight Pompes Épaules
  // fallback even though a standing/seated DB press needs nothing else.
  'Développé Militaire': [['barre']],
  'Développé Militaire Haltères': [['halteres']],
  // Floor fly: reduced range of motion vs. bench, but a legitimate,
  // commonly used no-bench substitute rather than a different exercise.
  'Écartés Haltères': [['halteres', 'bench']],
  'Hip Thrust': [['barre', 'bench'], ['halteres', 'bench'], ['machines']],
  'Ischio Hip Thrust': [['barre', 'bench'], ['machines']],
  // The hip-hinge/glute family (Hip Thrust, Soulevé de Terre, RDL...) had
  // NO bodyweight-only option at all — the exact same bug class as the
  // back-day fix: a user with zero equipment doing a leg/posterior-chain
  // session got no hip-hinge work whatsoever, backfilled instead with
  // generic Squat/Lunges that barely touch the hamstrings. Glute bridge is
  // the standard bodyweight substitute for the hip-hinge pattern.
  'Pont Fessier (Glute Bridge)': [['poids_corps']],
  'Pont Fessier Unilatéral': [['poids_corps']],
  'Wrist Curl': [['halteres'], ['barre']],
  'Wrist Curl Inversé': [['halteres'], ['barre']],

  // ── Haltères ──────────────────────────────────────────────────────────────
  'Élévations Latérales': [['halteres'], ['poulies'], ['elastiques']],
  'Élévations Frontales': [['halteres'], ['poulies'], ['elastiques']],
  'Curl Biceps': [['halteres'], ['barre'], ['barre_ez'], ['poulies']],
  'Curl Concentré': [['halteres']],
  'Curl Marteau': [['halteres'], ['poulies']],
  'Extension Triceps': [['halteres'], ['poulies'], ['barre_ez']],
  'Extension Triceps Haltère': [['halteres']],
  'Kick-back Triceps': [['halteres'], ['poulies']],
  // Bench-supported version is the "textbook" one arm/knee on the bench,
  // but the same row works free-standing too (staggered stance, hinge at
  // the hips, free hand on the thigh for support) — that's the version
  // most people without a bench actually do, so it shouldn't be filtered
  // out just because no bench is selected.
  'Rowing Haltère Un Bras': [['halteres', 'bench'], ['halteres']],
  // Two-arm bent-over row with a pair of dumbbells — same hinge position,
  // no bench needed either way. A second dumbbell-only back option besides
  // the single-arm version above.
  'Rowing Haltères Buste Penché': [['halteres']],
  // Plank-position alternating row: works the back (and core) with nothing
  // but a pair of dumbbells and floor space — no bench, no bar, no rack.
  'Renegade Row': [['halteres']],
  // Kettlebell was already a "poids" item nobody was using for back work.
  'Rowing Kettlebell': [['kettlebell']],
  // T-bar-style row off a barbell anchored in a landmine attachment.
  'Rowing Landmine': [['landmine', 'barre']],
  'Rowing Barre Hexagonale': [['trap_bar']],
  'Rowing Sac de Sable': [['sac_sable']],
  // The one truly bodyweight-only back exercise: every other pull/row
  // movement in this file needs a bar, pulley, band, rings, or dumbbells —
  // meaning a person with zero selected equipment previously had no way to
  // work their back at all (every 'Dos' exercise got filtered out and the
  // session backfilled with non-back bodyweight moves instead). Y-T-W
  // raises target the same rear-delt/rhomboid/mid-trap area as a face pull
  // or row using nothing but the floor and gravity.
  'Y-T-W Raises (dos nageur)': [['poids_corps']],
  'Single Leg RDL': [['halteres'], ['kettlebell'], ['barre']],
  'Step Up': [['bench'], ['box_jump'], ['step_platform']],
  'Step Up Haltères': [['halteres', 'bench'], ['halteres', 'box_jump'], ['halteres', 'step_platform']],
  'Farmer Walk': [['farmer_walk'], ['halteres'], ['kettlebell'], ['trap_bar']],

  // ── Poulies / câbles ─────────────────────────────────────────────────────
  'Face Pull': [['poulies'], ['elastiques'], ['trx']],
  'Tirage Poulie Haute': [['poulies']],
  'Tirage Nuque Poulie': [['poulies']],
  'Lat Pulldown': [['poulies'], ['machines']],
  'Cable Crossover': [['poulies']],
  'Curl Poulie': [['poulies']],
  'Extension Triceps Poulie': [['poulies']],
  'Pull-down': [['poulies'], ['machines']],
  'Tirage Horizontal': [['poulies'], ['elastiques'], ['barre']],
  'Tirage Élastique Horizontal': [['elastiques']],

  // ── Machines guidées ──────────────────────────────────────────────────────
  'Leg Press': [['leg_press'], ['machines']],
  'Leg Curl': [['machines'], ['leg_press']],
  'Leg Curl Assis': [['machines']],
  'Leg Extension': [['machines']],
  'Hack Squat Machine': [['hack_squat'], ['machines']],
  'Squat Machine': [['hack_squat'], ['machines']],
  'Calf Raise Machine': [['machines']],
  'Mollets Debout': [['poids_corps'], ['machines'], ['barre'], ['halteres']],
  'Pec Deck': [['machines']],
  'Butterfly': [['machines']],
  'Développé Couché Machine': [['machines'], ['smith']],
  'Développé Incliné Machine': [['machines']],
  'Développé Machine': [['machines']],

  // ── Cardio ────────────────────────────────────────────────────────────────
  'Cycling': [['velo']],
  'Rowing': [['rameur']],
  'Elliptique': [['elliptique']],
  'Stairmaster': [['stairmaster']],

  // ── Kettlebell ────────────────────────────────────────────────────────────
  'Kettlebell Swing': [['kettlebell']],
  'Goblet Squat Kettlebell': [['kettlebell']],
  'Squat Goblet': [['kettlebell'], ['halteres']],
  'Squat Goblet Lent': [['kettlebell'], ['halteres']],
  'Turkish Get Up': [['kettlebell']],
  'Kettlebell Snatch': [['kettlebell']],
  'Kettlebell Clean': [['kettlebell']],
  'Hip Hinge Kettlebell': [['kettlebell']],

  // ── Fonctionnel / CrossFit ────────────────────────────────────────────────
  'Box Jump': [['box_jump']],
  'Medicine Ball Slam': [['medicine_ball']],
  'Russian Twist Médecine Ball': [['medicine_ball']],
  'Russian Twist Lesté': [['medicine_ball'], ['halteres']],
  'Battle Rope Wave': [['battle_ropes']],
  // CORRECTION: le "sled push/pull" nécessite un vrai traîneau, pas une
  // machine guidée générique — c'était incorrectement satisfait par
  // n'importe quelle machine.
  'Sled Push': [['traineau']],
  'Sled Pull': [['traineau']],
  'Prowler Push': [['traineau']],
  'Tyre Flip': [['sledgehammer']],
  'Sledgehammer Swing': [['sledgehammer']],

  // ── Escalade ─────────────────────────────────────────────────────────────
  'Finger Board': [['hangboard']],
  'Campus Board': [['escalade_prise'], ['hangboard']],
  'System Board': [['escalade_prise']],

  // ── Boxe / arts martiaux ──────────────────────────────────────────────────
  'Speed Bag': [['speed_bag']],
  'Punching Bag Combo': [['punching_bag']],

  // ── Corde à sauter / Assault Bike ────────────────────────────────────────
  'Corde à Sauter': [['corde_a_sauter']],
  'Corde à Sauter Intervalles': [['corde_a_sauter']],
  'Assault Bike Intervalles': [['assault_bike']],
  'Assault Bike Continu': [['assault_bike']],

  // ── Gilet lesté ───────────────────────────────────────────────────────────
  'Pompes Lestées': [['gilet_leste']],
  'Pompes Archer': [['poids_corps']],
  'Marche Lestée (Rucking)': [['gilet_leste']],
  'Squat Lesté (gilet)': [['gilet_leste']],

  // ── Sac de sable (Sandbag) ────────────────────────────────────────────────
  'Sandbag Clean': [['sac_sable']],
  'Sandbag Carry': [['sac_sable']],
  'Sandbag Squat': [['sac_sable']],

  // ── Trap Bar / Landmine ───────────────────────────────────────────────────
  'Soulevé de Terre Trap Bar': [['trap_bar']],
  'Shrugs Trap Bar': [['trap_bar']],
  'Landmine Press': [['landmine']],
  'Landmine Rotation': [['landmine']],
  'Landmine Squat': [['landmine']],

  // ── Élastique de traction assistée ───────────────────────────────────────
  'Traction Assistée Élastique': [['elastiques_traction', 'pullup_bar']],

  // ── Poids chevilles/poignets ─────────────────────────────────────────────
  'Élévation Jambe Lestée': [['poids_chevilles']],
  'Donkey Kicks Lestés': [['poids_chevilles']],

  // ── Agilité (échelle / cônes) ────────────────────────────────────────────
  'Échelle Agilité Ickey Shuffle': [['echelle_agilite']],
  'Échelle Agilité In-Out': [['echelle_agilite']],
  'Sprint Navette (cônes)': [['cones_agilite']],
  'Slalom Cônes': [['cones_agilite']],

  // ── Step / Plateforme ─────────────────────────────────────────────────────
  'Step Touch Cardio': [['step_platform']],

  // ── Traîneau (Sled) ───────────────────────────────────────────────────────
  // (voir Sled Push / Sled Pull / Prowler Push plus haut)

  // ── Banc lombaire (GHD) ───────────────────────────────────────────────────
  'Extension Lombaire': [['banc_lombaire']],
  'GHD Sit-up': [['banc_lombaire']],

  // ── Pupitre à biceps (Preacher) ──────────────────────────────────────────
  'Curl Pupitre': [['pupitre_biceps', 'barre_ez'], ['pupitre_biceps', 'halteres']],

  // ── Balle de massage ──────────────────────────────────────────────────────
  'Auto-massage Dos (balle)': [['balle_massage']],
  'Auto-massage Pieds (balle)': [['balle_massage']],

  // ── Wall Ball ─────────────────────────────────────────────────────────────
  'Wall Ball Shot': [['wall_ball']],

  // ── Complexe fonctionnel (CrossFit) ──────────────────────────────────────
  'Thruster': [['barre', 'rack'], ['halteres']],

  // ── Natation (à sec) ──────────────────────────────────────────────────────
  'Tirage Élastique Nage': [['elastique_nage']],

  // ── Exercices assis / haut du corps (mobilité réduite, fauteuil roulant) ──
  // Deliberately equipment-flexible (bodyweight/dumbbell/band/cable options)
  // so an adapted session can still be built regardless of what's available.
  'Développé Épaules Assis': [['halteres'], ['elastiques']],
  'Développé Poitrine Assis': [['machines']],
  'Rowing Assis Élastique': [['elastiques'], ['poulies']],
  'Curl Biceps Assis': [['halteres'], ['elastiques']],
  'Extension Triceps Assis': [['halteres'], ['elastiques']],
  'Élévations Latérales Assises': [['halteres'], ['elastiques']],
  'Traction Élastique Assise': [['elastiques']],
  'Cercles Épaules': [['poids_corps']],
  'Gainage Assis': [['poids_corps']],
  'Rotation Assise (Buste)': [['poids_corps']],
};

// Get equipment needed for an exercise: returns a list of alternative
// "option sets" (see comment above EXERCISE_EQUIPMENT_REQUIREMENTS).
const EQUIPMENT_LOOKUP_CACHE = new Map<string, string[][]>();

export function getEquipmentForExercise(exerciseName: string): string[][] {
  const cached = EQUIPMENT_LOOKUP_CACHE.get(exerciseName);
  if (cached) return cached;
  const result = resolveEquipmentForExercise(exerciseName);
  EQUIPMENT_LOOKUP_CACHE.set(exerciseName, result);
  return result;
}

function resolveEquipmentForExercise(exerciseName: string): string[][] {
  const normalizedName = exerciseName.trim();

  // 1) Exact match — always preferred, this is the reliable path.
  if (EXERCISE_EQUIPMENT_REQUIREMENTS[normalizedName]) {
    return EXERCISE_EQUIPMENT_REQUIREMENTS[normalizedName];
  }

  // 2) Fuzzy fallback for exercise names not yet in the dictionary
  // (e.g. a name with an extra qualifier). We pick the LONGEST matching
  // key rather than the first one found, so the most specific entry wins
  // instead of an unrelated, more generic entry matched earlier in the
  // object's iteration order.
  const lowerName = normalizedName.toLowerCase();
  let bestMatch: { key: string; equipment: string[][] } | null = null;

  for (const [key, equipment] of Object.entries(EXERCISE_EQUIPMENT_REQUIREMENTS)) {
    const lowerKey = key.toLowerCase();
    if (lowerName.includes(lowerKey) || lowerKey.includes(lowerName)) {
      if (!bestMatch || lowerKey.length > bestMatch.key.length) {
        bestMatch = { key, equipment };
      }
    }
  }

  if (bestMatch) {
    return bestMatch.equipment;
  }

  // 3) Safe default: if we truly don't know the exercise, never assume it
  // needs equipment the user didn't select — treat it as bodyweight.
  return [['poids_corps']];
}

// Check if the user has the required equipment for an exercise.
//
// Strict rule (this is the actual fix for the equipment-filtering bug):
// for each candidate option set, EVERY piece of equipment in that set must
// be present in the user's selected equipment (logical AND). The exercise
// is usable as soon as ONE full option set is satisfied (logical OR between
// option sets). 'poids_corps' and 'aucun' are sentinels for "no equipment
// needed" and are always considered satisfied.
export function hasRequiredEquipment(exerciseName: string, userEquipment: string[]): boolean {
  const optionSets = getEquipmentForExercise(exerciseName);

  return optionSets.some(optionSet =>
    optionSet.every(eq => eq === 'poids_corps' || eq === 'aucun' || userEquipment.includes(eq))
  );
}

// Filter exercises based on available equipment
export function filterExercisesByEquipment(exercises: string[], userEquipment: string[]): string[] {
  return exercises.filter(ex => hasRequiredEquipment(ex, userEquipment));
}

// Estimate exercise duration in minutes (more accurate)
export function estimateExerciseDuration(sets: number, reps: string, restSeconds: number): number {
  // Parse reps: handle formats like "8-10", "10", "30s", "45s par côté"
  let repsNum = 8;
  const repsMatch = reps.match(/(\d+)/);
  if (repsMatch) {
    repsNum = parseInt(repsMatch[1]);
  }

  const isIsometric = reps.includes('s') && !reps.includes('par');
  const isPerSide = reps.includes('par côté') || reps.includes('par jambe');

  let workTimePerSet: number;
  if (isIsometric) {
    workTimePerSet = repsNum;
  } else if (isPerSide) {
    workTimePerSet = repsNum * 2 * 3;
  } else {
    workTimePerSet = Math.max(20, repsNum * 4);
  }

  const setupTime = 10;
  const totalWork = sets * (workTimePerSet + setupTime);
  const totalRest = (sets - 1) * restSeconds;

  return Math.ceil((totalWork + totalRest) / 60);
}
// Full catalogue of known strength-exercise names — the keys of
// EXERCISE_EQUIPMENT_REQUIREMENTS already ARE that catalogue, this just
// exposes them sorted for UI use (search/autocomplete when picking an
// exercise to exclude in Settings, for example).
export const ALL_KNOWN_EXERCISE_NAMES: string[] = Object.keys(EXERCISE_EQUIPMENT_REQUIREMENTS).sort((a, b) => a.localeCompare(b, 'fr'));