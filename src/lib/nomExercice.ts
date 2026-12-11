// Nom d'exercice affiché. Le nom enregistré (programme, historique des
// séances) reste l'identifiant et ne change jamais : seul l'affichage passe
// ici. On traduit seulement les noms qui ont un équivalent français courant
// en salle ; ceux qu'on dit en anglais en France (hip thrust, leg press,
// face pull, kettlebell swing...) restent en anglais. Le reste passe en
// majuscule initiale seule : « Développé couché machine ».

const FRANCAIS: Record<string, string> = {
  'Chaise (Wall Sit)': 'Chaise au mur',
  'Pont Fessier (Glute Bridge)': 'Pont fessier',
  'Jump Rope': 'Corde à sauter',
  'Farmer Walk': 'Marche du fermier',
  'Calf Raise Machine': 'Mollets à la machine',
  'Calf Raises Excentrique': 'Mollets en excentrique',
  'Leg Press': 'Presse à cuisses',
  'High Knees': 'Montées de genoux',
  'Downward Dog': 'Chien tête en bas',
  'Cat-Cow': 'Chat-vache',
  'Hip Flexor Stretch': 'Étirement des fléchisseurs de hanche',
  'Single Leg RDL': 'Soulevé de terre roumain sur une jambe',
  'Tree Pose': "Posture de l'arbre",
  'Warrior I': 'Guerrier I',
  'Warrior II': 'Guerrier II',
  'Warrior Flow': 'Enchaînement des guerriers',
  'Running': 'Course à pied',
  'Cycling': 'Vélo',
  'Sprint Interval': 'Sprints fractionnés',
  'Bear Crawl': "Marche de l'ours",
  'Sled Push': 'Poussée de traîneau',
  'Sled Pull': 'Tirage de traîneau',
  'Prowler Push': 'Poussée de prowler',
  'Tyre Flip': 'Retournement de pneu',
  'Sledgehammer Swing': 'Frappe à la masse',
  'Sandbag Carry': 'Portage du sac de sable',
  'Sandbag Clean': 'Épaulé au sac de sable',
  'Sandbag Squat': 'Squat au sac de sable',
  'Medicine Ball Slam': 'Lancer de médecine-ball au sol',
  'Box Jump': 'Saut sur box',
  'Squat Jump': 'Squat sauté',
  'Plank Shoulder Tap': "Planche avec touche d'épaule",
  'Plank Up-Down': 'Planche montée-descente',
  'Ab Wheel Rollout': 'Roue abdominale',
  'Pull-up Ladder': 'Tractions en échelle',
  'Lat Pulldown': 'Tirage vertical',
  'Cable Crossover': 'Écarté à la poulie vis-à-vis',
  'Wrist Curl': 'Curl poignets',
  'Wrist Curl Inversé': 'Curl poignets inversé',
  'Shrugs': "Haussements d'épaules",
  'Shrugs Haltères': "Haussements d'épaules aux haltères",
  'Shrugs Trap Bar': "Haussements d'épaules à la trap bar",
  'Step Up': 'Montée sur banc',
  'Step Up Haltères': 'Montée sur banc aux haltères',
  'Squat Overhead': 'Squat bras tendus au-dessus de la tête',
  'Hip Hinge Kettlebell': 'Charnière de hanche au kettlebell',
  'Turkish Get Up': 'Turkish get-up',
  'Deadhang': 'Suspension à la barre',
  'Stairmaster': "Simulateur d'escalier",
  'Speed Bag': 'Poire de vitesse',
  'Y-T-W Raises (dos nageur)': 'Élévations Y-T-W',
  'Defense Slip': 'Esquives rotatives',
};

const PREFIXES: [string, string][] = [
  ['Punching Bag Combo', 'Enchaînements au sac'],
];

// Mots qui gardent leur majuscule : sigles, chiffres romains, noms propres.
const GARDER = /^([A-Z]{2,}|I{1,3}|V|Y-T-W|Muay|Thaï|EMOM|AMRAP|TRX)$/;

function majusculeInitiale(nom: string): string {
  const mots = nom.split(' ');
  return mots.map((m, i) => {
    if (i === 0 || GARDER.test(m)) return m.replace(/-([A-Z])(?=[a-z])/g, (_, l: string) => '-' + l.toLowerCase());
    const p = m.startsWith('(') ? 1 : 0;
    const coeur = m.slice(p);
    if (GARDER.test(coeur.replace(/\)$/, ''))) return m;
    return m.slice(0, p) + coeur.charAt(0).toLowerCase() + coeur.slice(1).replace(/-([A-Z])(?=[a-z])/g, (_, l: string) => '-' + l.toLowerCase());
  }).join(' ');
}

export function nomExercice(nom: string | null | undefined): string {
  if (!nom) return '';
  const direct = FRANCAIS[nom];
  if (direct) return direct;
  for (const [debut, fr] of PREFIXES) {
    if (nom.startsWith(debut)) return majusculeInitiale(fr + nom.slice(debut.length));
  }
  return majusculeInitiale(nom);
}
