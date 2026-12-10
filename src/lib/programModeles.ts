// Modèles de séances par discipline : les séances de départ que le
// générateur (programTemplates.ts) adapte ensuite au niveau, au matériel,
// à la durée et aux objectifs. Données pures, sans logique d'adaptation.

import type { Exercice, Seance } from './programTemplates';

// ── Templates par discipline ──────────────────────────────────────────────

// ── Musculation : séances A/B ──────────────────────────────────────────────
// Rebuilt after the Dec. 2026 audit. Every session now covers its muscles
// completely (the old Pull day had no biceps work, Push no triceps work,
// Legs no hip hinge), ONE core exercise per session instead of two, no
// behind-the-neck pulldown, and "B" variants so a muscle trained twice a
// week gets a different angle/rep range the second time instead of the
// exact same session copied.
export const ex = (name: string, sets: number, reps: string, rest_seconds: number): Exercice => ({ name, sets, reps, rest_seconds });

export const pushA = (): Seance => ({
  day: 'Lundi', session_type: 'Poussée A · pecs, épaules, triceps', duration_minutes: 60,
  exercises: [
    ex('Développé Couché', 4, '6-8', 150),
    ex('Développé Incliné Haltères', 3, '8-10', 120),
    ex('Développé Militaire Haltères', 3, '8-10', 90),
    ex('Élévations Latérales', 3, '12-15', 60),
    ex('Extension Triceps Poulie', 3, '10-12', 60),
    ex('Gainage Planche', 3, '45s', 45),
  ],
});
export const pullA = (): Seance => ({
  day: 'Mardi', session_type: 'Tirage A · dos, biceps', duration_minutes: 60,
  exercises: [
    ex('Traction Pronation', 4, '6-8', 120),
    ex('Tirage Horizontal Barre', 3, '8-10', 120),
    ex('Rowing Haltère Un Bras', 3, '10-12 par bras', 75),
    ex('Face Pull', 3, '12-15', 60),
    ex('Curl Barre', 3, '8-12', 60),
    ex('Curl Marteau', 2, '10-12', 60),
    ex('Gainage Latéral', 3, '30s par côté', 45),
  ],
});
export const legsA = (): Seance => ({
  day: 'Jeudi', session_type: 'Jambes A · quadriceps, ischios, fessiers', duration_minutes: 65,
  exercises: [
    ex('Squat Barre', 4, '6-8', 150),
    ex('Soulevé de Terre Roumain', 3, '8-10', 120),
    ex('Leg Press', 3, '10-12', 90),
    ex('Leg Curl Assis', 3, '10-12', 60),
    ex('Mollets Debout', 4, '12-15', 45),
    ex('Dead Bug', 3, '10 par côté', 45),
  ],
});
export const pushB = (): Seance => ({
  day: 'Vendredi', session_type: 'Poussée B · pecs, épaules, triceps', duration_minutes: 60,
  exercises: [
    ex('Développé Incliné', 4, '6-8', 150),
    ex('Développé Couché Haltères', 3, '8-12', 90),
    ex('Dips', 3, '8-12', 90),
    ex('Élévations Latérales', 4, '12-15', 45),
    ex('Écartés Haltères', 3, '12-15', 60),
    ex('Extension Triceps Haltère', 3, '10-12', 60),
    ex('Gainage Dynamique', 3, '30s', 45),
  ],
});
export const pullB = (): Seance => ({
  day: 'Samedi', session_type: 'Tirage B · dos, biceps', duration_minutes: 60,
  exercises: [
    ex('Lat Pulldown', 4, '8-10', 90),
    ex('Rowing Haltères Buste Penché', 4, '8-10', 90),
    ex('Traction Supination', 3, '6-10', 90),
    ex('Face Pull', 3, '15', 45),
    ex('Curl Pupitre', 3, '10-12', 60),
    ex('Shrugs Haltères', 3, '12-15', 60),
    ex('Russian Twist Lesté', 3, '15', 45),
  ],
});
export const legsB = (): Seance => ({
  day: 'Dimanche', session_type: 'Jambes B · quadriceps, ischios, fessiers', duration_minutes: 65,
  exercises: [
    ex('Soulevé de Terre', 3, '5', 180),
    ex('Hack Squat Machine', 3, '8-10', 120),
    ex('Fentes Marchées', 3, '10 par jambe', 90),
    ex('Hip Thrust', 3, '8-12', 90),
    ex('Leg Extension', 3, '12-15', 60),
    ex('Calf Raise Machine', 4, '10-15', 45),
    ex('Gainage Planche', 3, '45s', 45),
  ],
});
export const hautA = (): Seance => ({
  day: 'Lundi', session_type: 'Haut du corps A', duration_minutes: 60,
  exercises: [
    ex('Développé Couché', 4, '6-8', 150),
    ex('Tirage Horizontal Barre', 4, '6-8', 120),
    // Deuxième exercice de pectoraux : avec un seul développé par séance
    // haute, les pecs plafonnaient à 7-9 séries par semaine en Haut/Bas,
    // sous la cible de 10, pendant que les épaules dépassaient la leur.
    // L'épaule garde le développé militaire de la séance B et les
    // élévations latérales ici.
    ex('Développé Incliné', 3, '8-10', 90),
    ex('Lat Pulldown', 3, '8-10', 90),
    ex('Élévations Latérales', 3, '12-15', 60),
    ex('Curl Barre', 2, '10-12', 60),
    ex('Extension Triceps Poulie', 2, '10-12', 60),
    ex('Gainage Latéral', 3, '30s par côté', 45),
  ],
});
export const basA = (): Seance => ({
  day: 'Jeudi', session_type: 'Bas du corps A', duration_minutes: 60,
  exercises: [
    ex('Squat Barre', 4, '6-8', 150),
    ex('Soulevé de Terre Roumain', 3, '8-10', 120),
    ex('Fentes', 3, '10 par jambe', 75),
    ex('Leg Curl Assis', 3, '10-12', 60),
    ex('Mollets Debout', 4, '12-15', 45),
    ex('Dead Bug', 3, '10 par côté', 45),
  ],
});
export const hautB = (): Seance => ({
  day: 'Vendredi', session_type: 'Haut du corps B', duration_minutes: 60,
  exercises: [
    ex('Développé Incliné Haltères', 4, '8-10', 120),
    ex('Traction Pronation', 4, '6-10', 120),
    ex('Développé Militaire Haltères', 3, '10-12', 90),
    ex('Rowing Haltère Un Bras', 3, '10-12 par bras', 75),
    ex('Face Pull', 3, '15', 45),
    ex('Curl Marteau', 2, '12', 60),
    ex('Extension Triceps Haltère', 2, '12', 60),
    ex('Gainage Planche', 3, '45s', 45),
  ],
});
export const basB = (): Seance => ({
  day: 'Samedi', session_type: 'Bas du corps B', duration_minutes: 60,
  exercises: [
    ex('Soulevé de Terre', 3, '5', 180),
    ex('Leg Press', 3, '10-12', 90),
    ex('Hip Thrust', 3, '8-12', 90),
    ex('Step Up Haltères', 3, '10 par jambe', 75),
    ex('Leg Extension', 2, '12-15', 60),
    ex('Calf Raise Machine', 3, '12-15', 45),
    ex('Russian Twist', 3, '15', 45),
  ],
});
export const fullBodyA = (): Seance => ({
  day: 'Lundi', session_type: 'Full Body A', duration_minutes: 55,
  exercises: [
    ex('Squat Barre', 3, '6-8', 150),
    ex('Développé Couché', 3, '6-8', 120),
    ex('Tirage Horizontal Barre', 3, '8-10', 90),
    ex('Soulevé de Terre Roumain', 2, '8-10', 120),
    ex('Élévations Latérales', 2, '12-15', 60),
    ex('Curl Biceps', 2, '10-12', 60),
    ex('Gainage Planche', 3, '45s', 45),
  ],
});
export const fullBodyB = (): Seance => ({
  day: 'Mercredi', session_type: 'Full Body B', duration_minutes: 55,
  exercises: [
    ex('Soulevé de Terre', 3, '5', 180),
    ex('Développé Militaire', 3, '8-10', 90),
    ex('Traction Pronation', 3, '6-10', 120),
    ex('Fentes Marchées', 3, '10 par jambe', 75),
    ex('Dips', 2, '8-12', 90),
    ex('Face Pull', 2, '15', 45),
    ex('Gainage Latéral', 3, '30s par côté', 45),
  ],
});
export const fullBodyC = (): Seance => ({
  day: 'Vendredi', session_type: 'Full Body C', duration_minutes: 55,
  exercises: [
    ex('Leg Press', 3, '10-12', 90),
    ex('Développé Incliné Haltères', 3, '8-10', 90),
    ex('Lat Pulldown', 3, '10-12', 90),
    ex('Hip Thrust', 3, '10-12', 90),
    ex('Rowing Haltère Un Bras', 2, '10-12 par bras', 60),
    ex('Mollets Debout', 3, '12-15', 45),
    ex('Dead Bug', 3, '10 par côté', 45),
  ],
});

// ── Musculation au poids du corps ───────────────────────────────────────
// Pour quelqu'un sans haltères ni machines. Trois séances complètes, pour
// que chaque muscle soit travaillé au moins deux fois par semaine dès deux
// séances. Le tirage dépend de ce qu'on a : barre de traction ou anneaux
// si possible, sinon une table solide (rowing sous table), jamais des pompes
// à la place d'un tirage.
export const sessionsPoidsDuCorps = (equipment: string[] = []): Seance[] => {
  const barre = equipment.includes('pullup_bar') || equipment.includes('anneaux');
  const basse = barre || equipment.includes('trx');
  const tirageA = basse ? ex('Traction Australienne', 3, '8-12', 90) : ex('Rowing sous Table', 3, '8-12', 90);
  const tirageB = barre ? ex('Traction Pronation', 3, '5-8', 120) : ex('Rowing sous Table', 3, '10-12', 90);
  const tirageC = barre ? ex('Traction Supination', 3, '6-10', 120) : ex('Rowing sous Table', 3, '8-12', 90);
  return [
    {
      day: 'Lundi', session_type: 'Full Body A', duration_minutes: 45,
      exercises: [
        ex('Squat', 3, '12-15', 75),
        ex('Pompes', 3, '10-15', 90),
        tirageA,
        ex('Pont Fessier (Glute Bridge)', 3, '12-15', 60),
        ex('Pompes Épaules', 2, '8-10', 75),
        ex('Gainage Planche', 3, '40s', 45),
      ],
    },
    {
      day: 'Mercredi', session_type: 'Full Body B', duration_minutes: 45,
      exercises: [
        ex('Fentes', 3, '10 par jambe', 75),
        tirageB,
        ex('Pompes Inclinées', 3, '12-15', 75),
        ex('Leg Curl Glissé', 3, '8-12', 75),
        ex('Y-T-W Raises (dos nageur)', 2, '8-12 par lettre', 45),
        ex('Mollets Debout', 3, '15-20', 45),
        ex('Dead Bug', 3, '10 par côté', 45),
      ],
    },
    {
      day: 'Vendredi', session_type: 'Full Body C', duration_minutes: 45,
      exercises: [
        ex('Fentes Marchées', 3, '10 par jambe', 75),
        ex('Pompes Diamant', 3, '8-12', 90),
        tirageC,
        ex('Pont Fessier Unilatéral', 3, '10-12 par jambe', 60),
        ex('Superman', 2, '12', 45),
        ex('Mollets Debout', 2, '15-20', 45),
        ex('Gainage Latéral', 3, '30s par côté', 45),
      ],
    },
  ];
};

// Kept for backward compatibility with code/tests that import the old names.
export const sessionsPPL = (): Seance[] => [pushA(), pullA(), legsA()];
export const sessionsFullBody = (): Seance[] => [fullBodyA(), fullBodyB(), fullBodyC()];
export const sessionsHautBas = (): Seance[] => [hautA(), basA()];

// Seated / upper-body session template used when mobilite_reduite is
// detected — built from scratch with genuinely seated-compatible exercises,
// rather than relying on the regular templates surviving after standing
// exercises get filtered out of them. Still a general-purpose baseline, not
// a substitute for a program built with an APA (activité physique adaptée)
// professional — see the disclaimer shown next to the health-notes field.
export const sessionsAdaptees = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Haut du corps — Poussée', duration_minutes: 45,
    exercises: [
      { name: 'Développé Épaules Assis', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Développé Poitrine Assis', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Élévations Latérales Assises', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Extension Triceps Assis', sets: 3, reps: '10-15', rest_seconds: 60 },
      { name: 'Gainage Assis', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Rotation Assise (Buste)', sets: 3, reps: '10 par côté', rest_seconds: 30 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Haut du corps — Tirage', duration_minutes: 45,
    exercises: [
      { name: 'Rowing Assis Élastique', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Traction Élastique Assise', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Curl Biceps Assis', sets: 3, reps: '10-15', rest_seconds: 60 },
      { name: 'Rotation Thoracique', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Gainage Assis', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Wrist Curl', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Rotation Assise (Buste)', sets: 3, reps: '10 par côté', rest_seconds: 30 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Cardio & Mobilité', duration_minutes: 40,
    exercises: [
      { name: 'Shadow Boxing', sets: 4, reps: '30-45s', rest_seconds: 45 },
      { name: 'Cercles Épaules', sets: 2, reps: '15 par sens', rest_seconds: 30 },
      { name: 'Rotation Hanche Assise', sets: 3, reps: '10 par côté', rest_seconds: 30 },
      { name: 'Étirements Poitrine', sets: 2, reps: '30s', rest_seconds: 20 },
      { name: 'Gainage Assis', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Rotation Assise (Buste)', sets: 2, reps: '10 par côté', rest_seconds: 30 },
    ],
  },
];


// Sessions athlétisme (sport collectif: football, basket, rugby, etc.)
export const sessionsAthlSportCollectif = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force & Explosivité', duration_minutes: 60,
    exercises: [
      { name: 'Squat Barre', sets: 4, reps: '5-6', rest_seconds: 120 },
      { name: 'Soulevé de Terre Roumain', sets: 3, reps: '6-8', rest_seconds: 120 },
      { name: 'Fentes Sautées', sets: 3, reps: '8 par jambe', rest_seconds: 90 },
      { name: 'Box Jump', sets: 4, reps: '6', rest_seconds: 90 },
      { name: 'Farmer Walk', sets: 3, reps: '30-40 pas', rest_seconds: 90 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Haut du Corps & Core', duration_minutes: 55,
    exercises: [
      { name: 'Développé Couché', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Tirage Horizontal Barre', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Développé Militaire', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Farmer Walk', sets: 3, reps: '30-40 pas', rest_seconds: 90 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Vitesse & Puissance', duration_minutes: 55,
    exercises: [
      { name: 'Squat Jump', sets: 4, reps: '8', rest_seconds: 90 },
      { name: 'Fentes Marchées', sets: 3, reps: '10 par jambe', rest_seconds: 90 },
      { name: 'Step Up Haltères', sets: 3, reps: '10 par jambe', rest_seconds: 75 },
      { name: 'Traction Pronation', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Sprint Interval', sets: 6, reps: '20s effort', rest_seconds: 40 },
      { name: 'Plank Up-Down', sets: 3, reps: '10', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
];

// Sessions running / endurance
export const sessionsRunning = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Renforcement Jambes', duration_minutes: 50,
    exercises: [
      { name: 'Squat Goblet', sets: 3, reps: '12-15', rest_seconds: 75 },
      { name: 'Fentes Marchées', sets: 3, reps: '12 par jambe', rest_seconds: 75 },
      { name: 'Step Up', sets: 3, reps: '12 par jambe', rest_seconds: 60 },
      { name: 'Ischio Hip Thrust', sets: 3, reps: '12-15', rest_seconds: 75 },
      { name: 'Mollets Debout', sets: 4, reps: '20', rest_seconds: 45 },
      { name: 'Gainage Dynamique', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    // Used to be 5 core exercises and nothing else. A runner's arm swing and
    // posture need some upper-body strength too: a push, a pull, then core.
    day: 'Mercredi', session_type: 'Haut du corps & Gainage', duration_minutes: 40,
    exercises: [
      { name: 'Pompes', sets: 3, reps: '10-15', rest_seconds: 60 },
      { name: 'Traction Australienne', sets: 3, reps: '8-12', rest_seconds: 60 },
      { name: 'Gainage Planche', sets: 3, reps: '45-60s', rest_seconds: 45 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '8 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Mobilité & Prévention', duration_minutes: 45,
    exercises: [
      { name: 'Hip Thrust', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Nordic Hamstring', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Single Leg RDL', sets: 3, reps: '10 par jambe', rest_seconds: 60 },
      { name: 'Calf Raises Excentrique', sets: 3, reps: '15', rest_seconds: 60 },
      { name: 'Gainage Dynamique', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
];

// Sessions arts martiaux / boxe
export const sessionsArtsMartiaux = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force Fonctionnelle', duration_minutes: 55,
    exercises: [
      { name: 'Développé Couché', sets: 4, reps: '5-6', rest_seconds: 120 },
      { name: 'Tirage Horizontal Barre', sets: 4, reps: '5-6', rest_seconds: 120 },
      { name: 'Développé Militaire', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Traction Pronation', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Gainage Planche', sets: 4, reps: '45s', rest_seconds: 45 },
      { name: 'Landmine Rotation', sets: 3, reps: '10 par côté', rest_seconds: 60 },
      { name: 'Wrist Curl', sets: 3, reps: '15', rest_seconds: 30 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Explosivité & Conditionnement', duration_minutes: 55,
    exercises: [
      { name: 'Squat Jump', sets: 5, reps: '5', rest_seconds: 90 },
      { name: 'Medicine Ball Slam', sets: 4, reps: '10', rest_seconds: 75 },
      { name: 'Box Jump', sets: 4, reps: '5', rest_seconds: 90 },
      { name: 'Burpees', sets: 3, reps: '10', rest_seconds: 60 },
      { name: 'Russian Twist Lesté', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Plank Up-Down', sets: 3, reps: '10', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Endurance & Gainage', duration_minutes: 50,
    exercises: [
      { name: 'Burpees', sets: 4, reps: '10', rest_seconds: 45 },
      { name: 'Mountain Climber', sets: 4, reps: '20', rest_seconds: 30 },
      { name: 'Squat Jump', sets: 4, reps: '12', rest_seconds: 45 },
      { name: 'Plank Up-Down', sets: 3, reps: '10', rest_seconds: 45 },
      { name: 'High Knees', sets: 4, reps: '20s', rest_seconds: 30 },
      { name: 'Face Pull', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Hip Thrust', sets: 3, reps: '12', rest_seconds: 75 },
      { name: 'Wrist Curl Inversé', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 30 },
      { name: 'Étirements Ischio-Jambiers (toucher orteils)', sets: 2, reps: '30s', rest_seconds: 15 },
      { name: 'Étirements Psoas', sets: 2, reps: '30s par côté', rest_seconds: 15 },
      { name: 'Étirements Poitrine (mains derrière dos)', sets: 2, reps: '30s', rest_seconds: 15 },
    ],
  },
];

// ── Boxe anglaise ("les poings") ────────────────────────────────────────────
// Poings uniquement : puissance de frappe (rotation du buste + épaules/bras),
// jeu de jambes latéral, endurance par rounds. Pas de travail spécifique
// jambes/genoux — contrairement au Muay Thaï ou au kickboxing.
export const sessionsBoxeAnglaise = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Puissance de Frappe & Haut du Corps', duration_minutes: 55,
    exercises: [
      { name: 'Développé Couché', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Rowing Haltère Un Bras', sets: 3, reps: '8-10 par bras', rest_seconds: 75 },
      { name: 'Développé Militaire', sets: 3, reps: '8-10', rest_seconds: 90 },
      {
        name: 'Medicine Ball Slam', sets: 4, reps: '10', rest_seconds: 60,
        instructions: "Frappez le sol de toutes vos forces avec la médecine ball, bras tendus au-dessus de la tête puis contraction abdominale explosive vers le bas — recrute la même chaîne que la frappe (hanches → tronc → épaules).",
        instructionsLocked: true,
      },
      { name: 'Landmine Rotation', sets: 3, reps: '10 par côté', rest_seconds: 60 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Vitesse de Bras & Jeu de Jambes', duration_minutes: 50,
    exercises: [
      {
        name: 'Jab Cross', sets: 6, reps: '2 min (round)', rest_seconds: 60,
      },
      {
        name: 'Hook Uppercut', sets: 5, reps: '90s (round)', rest_seconds: 60,
      },
      { name: 'Squat Jump', sets: 4, reps: '8', rest_seconds: 60 },
      {
        name: 'Corde à Sauter Intervalles', sets: 5, reps: '1 min', rest_seconds: 30,
        instructions: "Corde à sauter à rythme soutenu façon échauffement de boxeur : appuis légers sur l'avant du pied, poignets qui tournent, regard droit devant.",
        instructionsLocked: true,
      },
      { name: 'Russian Twist', sets: 3, reps: '20', rest_seconds: 45 },
      { name: 'Gainage Planche', sets: 3, reps: '30-45s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Endurance Rounds & Gainage', duration_minutes: 50,
    exercises: [
      { name: 'Burpees', sets: 5, reps: '10', rest_seconds: 45 },
      { name: 'Mountain Climber', sets: 4, reps: '30s', rest_seconds: 30 },
      { name: 'Battle Rope Wave', sets: 6, reps: '30s', rest_seconds: 45 },
      {
        name: 'Punching Bag Combo (Boxe Anglaise)', sets: 5, reps: '2 min (round)', rest_seconds: 60,
      },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Wrist Curl', sets: 3, reps: '15', rest_seconds: 30 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
];

// ── Boxe thaïlandaise (Muay Thaï) ───────────────────────────────────────────
// "L'art des 8 membres" : poings, coudes, genoux, tibias. Nécessite des
// jambes puissantes (genoux/low kicks), une bonne mobilité de hanche, et de
// la force de préhension/dos pour le clinch — absent de la boxe anglaise.
export const sessionsBoxeThai = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force Jambes & Puissance de Genou', duration_minutes: 55,
    exercises: [
      { name: 'Squat Barre', sets: 4, reps: '6-8', rest_seconds: 120 },
      { name: 'Hip Thrust', sets: 4, reps: '8-10', rest_seconds: 90 },
      {
        name: 'Fentes Sautées', sets: 3, reps: '8 par jambe', rest_seconds: 75,
        instructions: "Fentes sautées explosives, alternez la jambe avant à chaque saut. Recrute la même puissance de jambe que le genou sauté (knee strike) en Muay Thaï. Chaque série compte pour les deux côtés : les 8 répétitions par jambe se font en alternant à chaque saut (8 sur chaque jambe, soit 16 sauts au total), avant de prendre le repos indiqué.",
        instructionsLocked: true,
      },
      {
        name: 'Medicine Ball Slam', sets: 4, reps: '10', rest_seconds: 60,
        instructions: "Frappe explosive au sol, bras tendus au-dessus de la tête puis contraction abdominale — même chaîne de puissance que le coup de genou en clinch.",
        instructionsLocked: true,
      },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '8 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Rotation & Puissance de Coup de Pied', duration_minutes: 50,
    exercises: [
      { name: 'Landmine Rotation', sets: 4, reps: '10 par côté', rest_seconds: 60 },
      { name: 'Russian Twist Lesté', sets: 3, reps: '15', rest_seconds: 45 },
      {
        name: 'Kick Drill (Muay Thaï)', sets: 5, reps: '10 par jambe', rest_seconds: 60,
      },
      { name: 'Fentes Marchées', sets: 3, reps: '10 par jambe', rest_seconds: 75 },
      {
        name: 'Équilibre Unipodal', sets: 3, reps: '30s par pied', rest_seconds: 30,
        instructions: "Restez en équilibre sur un pied, genou légèrement fléchi, tronc gainé — reproduit la stabilité nécessaire pour tenir la garde après un coup de pied haut. Chaque série compte pour les deux pieds : tenez 30 secondes sur un pied, puis enchaînez immédiatement 30 secondes sur l'autre, avant de prendre le repos indiqué.",
        instructionsLocked: true,
      },
      { name: 'Mollets Debout', sets: 4, reps: '20', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Clinch & Endurance Combat', duration_minutes: 50,
    exercises: [
      { name: 'Farmer Walk', sets: 4, reps: '40-50 pas', rest_seconds: 90 },
      { name: 'Traction Pronation', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Kettlebell Swing', sets: 4, reps: '15', rest_seconds: 60 },
      {
        name: 'Punching Bag Combo (Muay Thaï)', sets: 5, reps: '2 min (round)', rest_seconds: 60,
      },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Plank Up-Down', sets: 3, reps: '10', rest_seconds: 45 },
    ],
  },
];

// ── Boxe française (Savate) ─────────────────────────────────────────────────
// Poings ET pieds chaussés (chausson), mais ni genoux ni coudes ni clinch —
// technique et précision priment sur la puissance brute. Beaucoup plus de
// mobilité/souplesse de hanche que les autres boxes (coups de pied hauts).
export const sessionsBoxeFrancaise = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Mobilité & Force Jambes', duration_minutes: 50,
    exercises: [
      { name: 'Squat Goblet', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Fentes Profondes', sets: 3, reps: '10 par jambe', rest_seconds: 60 },
      {
        name: 'Rotation Hanche Assise', sets: 3, reps: '10 par côté', rest_seconds: 30,
        instructions: "Assis, genou fléchi à 90°, faites tourner la hanche vers l'extérieur puis l'intérieur en gardant le buste stable — mobilité indispensable pour armer un fouetté ou un chassé haut sans se blesser. Chaque série compte pour les deux côtés : faites les 10 répétitions d'une jambe, puis enchaînez les 10 de l'autre, avant de prendre le repos indiqué.",
        instructionsLocked: true,
      },
      { name: 'Étirements Ischio-Jambiers (toucher orteils)', sets: 2, reps: '30s', rest_seconds: 15 },
      { name: 'Étirements Psoas', sets: 2, reps: '30s par côté', rest_seconds: 15 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Vitesse & Précision', duration_minutes: 50,
    exercises: [
      {
        name: 'Jab Cross (Boxe Française)', sets: 5, reps: '2 min (round)', rest_seconds: 60,
      },
      { name: 'Squat Jump', sets: 4, reps: '8', rest_seconds: 60 },
      {
        name: 'Kick Drill (Boxe Française)', sets: 5, reps: '10 par jambe', rest_seconds: 60,
      },
      {
        name: 'Slalom Cônes', sets: 3, reps: '30s', rest_seconds: 45,
        instructions: "Déplacements latéraux rapides entre les cônes, appuis courts et légers — reproduit le jeu de jambes d'esquive typique de la Savate.",
        instructionsLocked: true,
      },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Gainage & Endurance', duration_minutes: 45,
    exercises: [
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Mountain Climber', sets: 4, reps: '20', rest_seconds: 30 },
      { name: 'Corde à Sauter Intervalles', sets: 5, reps: '1 min', rest_seconds: 30 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Étirements Poitrine (mains derrière dos)', sets: 2, reps: '30s', rest_seconds: 15 },
    ],
  },
];

// ── Kickboxing ───────────────────────────────────────────────────────────────
// Poings + coups de pied (au-dessus de la ceinture le plus souvent) mais pas
// de coudes/genoux/clinch — un vrai mélange boxe anglaise + coups de pied,
// avec une puissance de rotation (hanches) à travailler autant que les bras.
export const sessionsKickboxing = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force Complète Haut/Bas du Corps', duration_minutes: 55,
    exercises: [
      { name: 'Squat Barre', sets: 4, reps: '6-8', rest_seconds: 120 },
      { name: 'Développé Couché', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Tirage Horizontal Barre', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Hip Thrust', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Rotation & Puissance de Frappe', duration_minutes: 50,
    exercises: [
      { name: 'Landmine Rotation', sets: 4, reps: '10 par côté', rest_seconds: 60 },
      { name: 'Fentes Sautées', sets: 3, reps: '8 par jambe', rest_seconds: 75 },
      {
        name: 'Kick Drill (Kickboxing)', sets: 5, reps: '10 par jambe', rest_seconds: 60,
      },
      {
        name: 'Medicine Ball Slam', sets: 4, reps: '10', rest_seconds: 60,
        instructions: "Frappe explosive au sol, bras tendus au-dessus de la tête puis contraction abdominale — développe la même puissance de rotation que les coups de poing et de pied.",
        instructionsLocked: true,
      },
      { name: 'Mollets Debout', sets: 3, reps: '20', rest_seconds: 45 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Cardio Rounds & Gainage', duration_minutes: 50,
    exercises: [
      {
        name: 'Punching Bag Combo (Kickboxing)', sets: 6, reps: '2 min (round)', rest_seconds: 60,
      },
      { name: 'Burpees', sets: 4, reps: '10', rest_seconds: 45 },
      { name: 'High Knees', sets: 4, reps: '20s', rest_seconds: 30 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Corde à Sauter Intervalles', sets: 5, reps: '1 min', rest_seconds: 30 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
];
export const sessionsEscalade = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force Traction & Doigts', duration_minutes: 55,
    exercises: [
      { name: 'Traction Pronation Lestée', sets: 4, reps: '4-6', rest_seconds: 120 },
      { name: 'Traction Supination', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Deadhang', sets: 5, reps: '15s', rest_seconds: 90 },
      { name: 'Tirage Horizontal', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Curl Concentré', sets: 3, reps: '10-12', rest_seconds: 60 },
      { name: 'Wrist Curl Inversé', sets: 3, reps: '15', rest_seconds: 30 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Gainage & Mobilité', duration_minutes: 45,
    exercises: [
      { name: 'Gainage Planche', sets: 4, reps: '45-60s', rest_seconds: 45 },
      { name: 'L-Sit', sets: 3, reps: '10-20s', rest_seconds: 60 },
      { name: 'Dragon Flag', sets: 3, reps: '6-8', rest_seconds: 75 },
      { name: 'Rotation Thoracique', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Dips', sets: 3, reps: '8-10', rest_seconds: 75 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Épaules & Stabilité', duration_minutes: 50,
    exercises: [
      { name: 'Face Pull', sets: 4, reps: '15', rest_seconds: 60 },
      { name: 'Élévations Latérales', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Shrugs Haltères', sets: 3, reps: '15', rest_seconds: 60 },
      { name: 'Wrist Curl', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Finger Board', sets: 4, reps: '5s par prise', rest_seconds: 60 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
];

// Sessions yoga / pilates
// Genuine calisthenics programming (Push / Pull / Legs & Core), built around
// bar/rings/parallettes work rather than free weights. The anchor exercise
// (first of each session) deliberately stays on the most broadly-achievable
// progression in each pattern (Pompes, Traction Pronation, Pistol Squat
// Assisté) rather than an elite skill like Muscle-up or a strict Pistol
// Squat — the generator doesn't yet vary WHICH exercise a beginner vs.
// advanced person gets (adjustForFitnessLevel only tunes sets/reps/rest),
// so prescribing an elite-only movement as the default for everyone would
// be unrealistic for most people starting out. Harder skill variants
// (Muscle-up, Pompes Archer, a strict Pistol Squat) are still in the
// exercise database and reachable through the manual "swap exercise"
// picker for anyone who wants to push toward them.
export const sessionsCalisthenie = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Poussée (Push)', duration_minutes: 60,
    exercises: [
      { name: 'Pompes', sets: 4, reps: '10-15', rest_seconds: 90 },
      { name: 'Dips', sets: 4, reps: '8-12', rest_seconds: 90 },
      { name: 'Pompes Épaules', sets: 3, reps: '8-10', rest_seconds: 75 },
      { name: 'Pompes Diamant', sets: 3, reps: '10-12', rest_seconds: 60 },
      { name: 'Wrist Curl Inversé', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Tirage (Pull)', duration_minutes: 60,
    exercises: [
      { name: 'Traction Pronation', sets: 4, reps: '6-10', rest_seconds: 90 },
      { name: 'Traction Supination', sets: 3, reps: '8-10', rest_seconds: 90 },
      { name: 'Traction Australienne', sets: 3, reps: '10-12', rest_seconds: 60 },
      { name: 'Deadhang', sets: 3, reps: '30s', rest_seconds: 60 },
      { name: 'Wrist Curl', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Jambes & Gainage', duration_minutes: 55,
    exercises: [
      { name: 'Pistol Squat Assisté', sets: 4, reps: '6-8 par jambe', rest_seconds: 90 },
      { name: 'Fentes', sets: 3, reps: '10 par jambe', rest_seconds: 75 },
      { name: 'Nordic Hamstring', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Mollets Debout', sets: 3, reps: '15-20', rest_seconds: 45 },
      { name: 'L-Sit', sets: 3, reps: '15-20s', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
];

export const sessionsYogaPilates = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Gainage Profond & Core', duration_minutes: 45,
    exercises: [
      { name: 'Gainage Planche', sets: 4, reps: '45-60s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 60 },
      { name: 'Hip Hinge Kettlebell', sets: 3, reps: '12', rest_seconds: 60 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Mobilité & Force', duration_minutes: 50,
    exercises: [
      { name: 'Squat Goblet Lent', sets: 3, reps: '10-12', rest_seconds: 60 },
      { name: 'Fentes Profondes', sets: 3, reps: '10 par jambe', rest_seconds: 60 },
      { name: 'Tirage Élastique Horizontal', sets: 3, reps: '15', rest_seconds: 60 },
      { name: 'Cat-Cow', sets: 3, reps: '10', rest_seconds: 30 },
      { name: 'Rotation Hanche Assise', sets: 3, reps: '10 par côté', rest_seconds: 30 },
      { name: 'Wrist Curl', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Gainage Dynamique', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Équilibre & Souplesse', duration_minutes: 45,
    exercises: [
      { name: 'Équilibre Unipodal', sets: 3, reps: '30s par pied', rest_seconds: 30 },
      { name: 'Hip Flexor Stretch', sets: 3, reps: '30s par côté', rest_seconds: 20 },
      { name: 'Warrior Flow', sets: 1, reps: '5 min', rest_seconds: 0 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Respiration Diaphragmatique', sets: 1, reps: '5 min', rest_seconds: 0 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
];

// Sessions CrossFit / Functional — jusqu'ici cette discipline retombait sur
// le split musculation générique (PPL/Full Body), ce qui ne reflète pas du
// tout l'entraînement CrossFit réel (mouvements variés à haute intensité,
// complexes haltérophilie, conditionnement). Ce template dédié combine
// force barre, complexes fonctionnels et metcon cardio.
export const sessionsCrossfit = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force & Complexe', duration_minutes: 55,
    exercises: [
      { name: 'Squat Barre', sets: 5, reps: '5', rest_seconds: 120 },
      { name: 'Soulevé de Terre', sets: 4, reps: '5', rest_seconds: 120 },
      { name: 'Thruster', sets: 4, reps: '8', rest_seconds: 90 },
      { name: 'Traction Pronation', sets: 3, reps: '6-8', rest_seconds: 90 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Farmer Walk', sets: 3, reps: '30-40 pas', rest_seconds: 90 },
      { name: 'Russian Twist Lesté', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Metcon & Cardio', duration_minutes: 45,
    exercises: [
      { name: 'Box Jump', sets: 5, reps: '8', rest_seconds: 60 },
      { name: 'Kettlebell Swing', sets: 5, reps: '15', rest_seconds: 45 },
      { name: 'Wall Ball Shot', sets: 5, reps: '15', rest_seconds: 60 },
      { name: 'Burpees', sets: 4, reps: '12', rest_seconds: 45 },
      { name: 'Assault Bike Intervalles', sets: 8, reps: '20s', rest_seconds: 40 },
      { name: 'GHD Sit-up', sets: 3, reps: '12', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Force Fonctionnelle & Endurance', duration_minutes: 55,
    exercises: [
      { name: 'Sandbag Clean', sets: 5, reps: '6', rest_seconds: 90 },
      { name: 'Sled Push', sets: 5, reps: '20m', rest_seconds: 90 },
      { name: 'Farmer Walk', sets: 4, reps: '40-50 pas', rest_seconds: 90 },
      { name: 'Développé Militaire', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Russian Twist Lesté', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
    ],
  },
];

// Sessions Cyclisme — jusqu'ici mélangé avec la course à pied, alors que
// les besoins diffèrent : le vélo est un effort concentrique, assis, sans
// impact (contrairement à la course), donc la force brute des quadriceps
// et la stabilité du gainage en position aéro comptent davantage que le
// travail excentrique/proprioceptif type Nordic Hamstring de la course.
export const sessionsCyclisme = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Force Jambes & Puissance', duration_minutes: 55,
    exercises: [
      { name: 'Squat Barre', sets: 4, reps: '6-8', rest_seconds: 120 },
      { name: 'Leg Press', sets: 4, reps: '10-12', rest_seconds: 90 },
      { name: 'Fentes Marchées', sets: 3, reps: '10 par jambe', rest_seconds: 75 },
      { name: 'Mollets Debout', sets: 4, reps: '15-20', rest_seconds: 45 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Gainage & Position Aéro', duration_minutes: 40,
    exercises: [
      { name: 'Gainage Planche', sets: 4, reps: '45-60s', rest_seconds: 45 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Superman', sets: 3, reps: '12-15', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Rotation Thoracique', sets: 3, reps: '10 par côté', rest_seconds: 30 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Puissance & Cadence', duration_minutes: 50,
    exercises: [
      { name: 'Squat Jump', sets: 4, reps: '8', rest_seconds: 90 },
      { name: 'Step Up', sets: 3, reps: '12 par jambe', rest_seconds: 60 },
      { name: 'Kettlebell Swing', sets: 4, reps: '15', rest_seconds: 60 },
      { name: 'Fentes Sautées', sets: 3, reps: '8 par jambe', rest_seconds: 75 },
      { name: 'Mollets Debout', sets: 3, reps: '20', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
    ],
  },
];

// Sessions Golf — mouvement de rotation explosive à un seul plan, très
// différent des autres disciplines déjà couvertes. Profite de l'équipement
// landmine (rotation contrôlée) et du travail de gainage anti-rotation.
export const sessionsGolf = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Puissance de Rotation', duration_minutes: 50,
    exercises: [
      { name: 'Landmine Rotation', sets: 4, reps: '10 par côté', rest_seconds: 75 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Medicine Ball Slam', sets: 4, reps: '10', rest_seconds: 60 },
      { name: 'Squat Goblet', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Wrist Curl', sets: 3, reps: '15', rest_seconds: 30 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Gainage & Stabilité', duration_minutes: 40,
    exercises: [
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '8 par côté', rest_seconds: 45 },
      { name: 'Rotation Thoracique', sets: 3, reps: '10 par côté', rest_seconds: 30 },
      { name: 'Équilibre Unipodal', sets: 3, reps: '30s par pied', rest_seconds: 30 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Mobilité & Prévention', duration_minutes: 40,
    exercises: [
      { name: 'Rotation Hanche Assise', sets: 3, reps: '10 par côté', rest_seconds: 30 },
      { name: 'Étirements Poitrine', sets: 2, reps: '30s', rest_seconds: 15 },
      { name: 'Cat-Cow', sets: 3, reps: '10', rest_seconds: 30 },
      { name: 'Hip Flexor Stretch', sets: 2, reps: '30s par côté', rest_seconds: 15 },
      { name: 'Landmine Press', sets: 3, reps: '10', rest_seconds: 60 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
];
// split musculation générique. Le renforcement "à sec" d'un nageur cible
// surtout la santé/stabilité des épaules (très sollicitées et exposées aux
// tendinites), la puissance de tirage (mime la phase de traction en nage)
// et le gainage (position de coque/streamline). Utilise l'équipement déjà
// largement disponible (poulies, élastiques, TRX, haltères) plus
// l'élastique de nage dédié si sélectionné.
export const sessionsNatation = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Épaules & Prévention', duration_minutes: 45,
    exercises: [
      { name: 'Face Pull', sets: 4, reps: '15', rest_seconds: 60 },
      { name: 'Élévations Latérales', sets: 3, reps: '12-15', rest_seconds: 60 },
      { name: 'Rotation Thoracique', sets: 3, reps: '10 par côté', rest_seconds: 30 },
      { name: 'Étirements Poitrine', sets: 2, reps: '30s', rest_seconds: 15 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Puissance de Tirage', duration_minutes: 50,
    exercises: [
      { name: 'Traction Pronation', sets: 4, reps: '6-8', rest_seconds: 90 },
      { name: 'Tirage Horizontal Barre', sets: 4, reps: '8-10', rest_seconds: 90 },
      { name: 'Lat Pulldown', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Kettlebell Swing', sets: 3, reps: '15', rest_seconds: 60 },
      { name: 'Tirage Élastique Nage', sets: 3, reps: '20', rest_seconds: 45 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Wrist Curl', sets: 2, reps: '15', rest_seconds: 30 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
  {
    // Legs added: push-offs from the wall and the kick need them, and the
    // old session was core-only.
    day: 'Vendredi', session_type: 'Jambes, Gainage & Streamline', duration_minutes: 45,
    exercises: [
      { name: 'Squat Goblet', sets: 3, reps: '10-12', rest_seconds: 75 },
      { name: 'Squat Jump', sets: 3, reps: '6', rest_seconds: 75 },
      { name: 'Gainage Planche', sets: 3, reps: '45-60s', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
      { name: 'Dead Bug', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Bird-Dog', sets: 3, reps: '10 par côté', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
];

// Aviron — jusqu'ici rattaché au template natation, qui n'avait AUCUN
// travail de jambes alors que la poussée des jambes fait l'essentiel du coup
// d'aviron. Chaîne postérieure, tirage et gainage, dans cet ordre.
export const sessionsAviron = (): Seance[] => [
  {
    day: 'Lundi', session_type: 'Jambes & Chaîne postérieure', duration_minutes: 55,
    exercises: [
      { name: 'Squat Barre', sets: 4, reps: '6-8', rest_seconds: 150 },
      { name: 'Soulevé de Terre Roumain', sets: 3, reps: '8-10', rest_seconds: 120 },
      { name: 'Hip Thrust', sets: 3, reps: '8-12', rest_seconds: 90 },
      { name: 'Fentes Marchées', sets: 3, reps: '10 par jambe', rest_seconds: 75 },
      { name: 'Gainage Planche', sets: 3, reps: '45s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Mercredi', session_type: 'Tirage & Dos', duration_minutes: 55,
    exercises: [
      { name: 'Tirage Horizontal Barre', sets: 4, reps: '6-8', rest_seconds: 120 },
      { name: 'Traction Pronation', sets: 3, reps: '6-10', rest_seconds: 120 },
      { name: 'Rowing Haltère Un Bras', sets: 3, reps: '10-12 par bras', rest_seconds: 75 },
      { name: 'Face Pull', sets: 3, reps: '15', rest_seconds: 45 },
      { name: 'Hollow Body Hold', sets: 3, reps: '20-30s', rest_seconds: 45 },
    ],
  },
  {
    day: 'Vendredi', session_type: 'Puissance & Endurance musculaire', duration_minutes: 50,
    exercises: [
      { name: 'Kettlebell Swing', sets: 4, reps: '15', rest_seconds: 60 },
      { name: 'Step Up Haltères', sets: 3, reps: '12 par jambe', rest_seconds: 60 },
      { name: 'Rowing Kettlebell', sets: 3, reps: '12 par bras', rest_seconds: 60 },
      { name: 'Gainage Latéral', sets: 3, reps: '30s par côté', rest_seconds: 45 },
      { name: 'Russian Twist', sets: 3, reps: '15', rest_seconds: 45 },
    ],
  },
];
