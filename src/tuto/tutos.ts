import type { View } from '../components/Sidebar';

// Contenu des tutoriels. Chaque tuto explique une fonctionnalité et vit sur
// une page de l'appli. Les étapes marquées « visite » forment, mises bout à
// bout, la visite guidée lancée à la toute première connexion : un passage
// rapide sur chaque fonctionnalité.
//
// cible : où pointer. Soit un sélecteur CSS, soit « titre:Texte » pour
// surligner le bloc dont le titre est ce texte. Une liste donne plusieurs
// essais (menu du bas sur téléphone, menu latéral sur ordinateur) : le
// premier élément visible gagne. Sans cible, la bulle s'affiche au centre.

export interface EtapeTuto {
  cible?: string | string[];
  titre: string;
  texte: string;
  visite?: boolean;
}

export interface Tuto {
  id: string;
  titre: string;
  resume: string;
  vue: View;
  etapes: EtapeTuto[];
}

const MENU = ['nav[aria-label="Navigation rapide"]', 'nav[aria-label="Navigation principale"]'];
const AIDE = ['[data-tuto="aide"]'];

export const TUTOS: Tuto[] = [
  {
    id: 'navigation',
    titre: 'Se déplacer dans l\'appli',
    resume: 'Le menu, la barre du bas et le bouton d\'aide.',
    vue: 'dashboard',
    etapes: [
      { titre: 'Bienvenue dans Spartan', texte: 'Cette visite fait le tour de l\'appli en deux minutes. Tu peux la passer quand tu veux avec « Passer », et chaque partie reste disponible plus tard.', visite: true },
      { cible: MENU, titre: 'Le menu', texte: 'Sur téléphone, la barre du bas mène à l\'accueil, au programme, à la séance et aux progrès. « Plus » ouvre toutes les autres pages. Sur ordinateur, tout est dans le menu de gauche.', visite: true },
      { cible: AIDE, titre: 'Le bouton d\'aide', texte: 'Ce bouton ouvre les tutoriels. Ceux de la page où tu te trouves sont proposés en premier.' },
    ],
  },
  {
    id: 'accueil',
    titre: 'L\'accueil',
    resume: 'Ta forme du jour, la séance à faire et ta semaine.',
    vue: 'dashboard',
    etapes: [
      { cible: 'section[aria-label="Bilan du matin"]', titre: 'Ta forme ce matin', texte: 'Note ton heure de coucher, de lever, ton énergie et tes courbatures. L\'appli en tire un score sur 100 qui adapte la séance du jour.', visite: true },
      { cible: 'section[aria-label="Séance du jour"]', titre: 'La séance du jour', texte: 'La séance prévue aujourd\'hui, sa durée, son nombre de séries et l\'effort à viser. Ton score de forme est rappelé en haut de la carte.', visite: true },
      { cible: ['[data-tuto="arene"]', 'section[aria-label="Séance du jour"]'], titre: 'Entrer dans l\'arène', texte: 'Ce bouton lance la séance guidée : chaque série avec sa charge, puis le minuteur de repos.' },
      { cible: ['[data-tuto="allegee"]', 'section[aria-label="Séance du jour"]'], titre: 'La version allégée', texte: 'Un jour sans énergie, lance une version plus courte et plus légère de la même séance plutôt que de sauter l\'entraînement.' },
      { cible: ['[data-tuto="hotel"]', 'section[aria-label="Séance du jour"]'], titre: 'Pas de salle ?', texte: 'À l\'hôtel ou en voyage, la version sans matériel remplace chaque exercice par un équivalent au poids du corps.' },
      { cible: 'section[aria-labelledby="t-manquee"]', titre: 'Une séance ratée', texte: 'Si une séance prévue n\'a pas été faite, l\'accueil propose de la faire aujourd\'hui ou demain, de l\'ajouter à la séance du jour, ou de la laisser tomber.' },
      { cible: 'section[aria-labelledby="t-surveiller"]', titre: 'À surveiller', texte: 'Les exercices qui stagnent, une gêne qui revient, un muscle en retard : l\'appli te prévient ici et propose quoi faire.' },
      { cible: 'section[aria-labelledby="t-semaine"]', titre: 'Ta semaine', texte: 'Tes séances faites sur prévues, ta série de jours, tes records et un conseil pour la suite. Ouvre « Séries prévues par muscle » pour voir le volume de la semaine.' },
      { cible: 'section[aria-labelledby="t-progres"]', titre: 'Tes progrès', texte: 'Les exercices qui ont le plus progressé depuis le début du programme, avec leur courbe. À la fin de chaque séance, tes records du jour s\'affichent aussi.' },
      { cible: 'section[aria-labelledby="t-objectifs"]', titre: 'Tes objectifs', texte: 'Fixe une charge à atteindre et une date. L\'appli estime quand tu y seras au rythme des 8 dernières semaines, et te dit si tu es en avance ou en retard.' },
      { cible: 'section[aria-labelledby="t-fin-cycle"]', titre: 'La fin du cycle', texte: 'Une semaine avant la fin de ton cycle, l\'accueil propose de préparer le suivant, avec tes réglages déjà remplis.' },
      { cible: 'section[aria-label="Nutrition du jour"]', titre: 'Nutrition du jour', texte: 'Où tu en es dans tes calories et tes protéines aujourd\'hui.' },
      { cible: 'section[aria-label="Cycle en cours"]', titre: 'Le cycle', texte: 'Ton programme avance par phases. Cette frise montre la phase en cours et les suivantes.' },
    ],
  },
  {
    id: 'seance',
    titre: 'La séance guidée',
    resume: 'Suivre une séance série par série, avec charges et repos.',
    vue: 'guided',
    etapes: [
      { cible: 'main h1', titre: 'La séance guidée', texte: 'Avant de commencer, dis comment tu as dormi, tes courbatures et ton énergie : la séance s\'adapte. Tu peux aussi choisir la version allégée ou un échauffement guidé.', visite: true },
      { titre: 'Pendant une série', texte: 'L\'animation montre le mouvement, de face ou de profil. Sous le nom de l\'exercice, deux ou trois points rappellent la bonne technique. La charge proposée tient compte de tes dernières séances et de ta forme.' },
      { titre: 'Après une série', texte: 'Indique les répétitions faites et ton ressenti. La charge de la série suivante s\'ajuste toute seule, puis le minuteur de repos démarre.' },
      { titre: 'Enchaîner autrement', texte: 'Avant de commencer, choisis l\'enchaînement : normal, supersets (deux exercices d\'assistance sans repos entre eux) ou circuit (un tour de tous les exercices, puis le repos). Utile quand le temps manque.' },
      { titre: 'Le téléphone posé loin', texte: 'Pendant une série, les bips de tempo marquent la descente et la remontée (3-0-1 : 3 secondes pour descendre, 1 pour remonter). Pendant le repos, une voix annonce les 10 dernières secondes puis l\'exercice suivant. Le mégaphone en haut coupe la voix.' },
      { titre: 'Remplacer un exercice', texte: 'Machine prise ou douleur ? Le bouton à côté du nom de l\'exercice propose des remplaçants adaptés à ton matériel, pour cette séance ou pour tout le programme.' },
      { titre: 'Une charge que tu ne peux pas dépasser', texte: 'Sous la charge, « Je ne peux pas monter plus » fixe un plafond (matériel limité, douleur). L\'appli te fera alors progresser en répétitions ou en tempo plutôt qu\'en kilos.' },
      { titre: 'Quitter et reprendre', texte: 'Si tu quittes en cours de route, la séance est gardée pour la journée. En rouvrant l\'appli, tu reprends là où tu t\'étais arrêté.' },
    ],
  },
  {
    id: 'programme',
    titre: 'Ton programme',
    resume: 'Les semaines du cycle et l\'ordre des séances.',
    vue: 'program',
    etapes: [
      { cible: 'main h1', titre: 'Ton programme', texte: 'Toutes les séances de ton cycle, semaine par semaine, avec les séries, répétitions et l\'effort visé.', visite: true },
      { cible: 'section[aria-label="Semaines du cycle"]', titre: 'Changer de semaine', texte: 'Choisis une semaine pour voir ses séances. Chaque semaine appartient à une phase du cycle.' },
      { titre: 'Échanger deux séances', texte: 'Sélectionne deux séances pour les échanger si ton emploi du temps change cette semaine.' },
    ],
  },
  {
    id: 'createur',
    titre: 'Créer ou générer un programme',
    resume: 'Laisser l\'appli construire un programme ou faire le tien.',
    vue: 'builder',
    etapes: [
      { cible: ['[role="tablist"]', 'main h1'], titre: 'Deux façons de faire', texte: 'Génère un programme d\'après ton objectif, ton matériel et tes contraintes, ou construis le tien séance par séance.', visite: true },
    ],
  },
  {
    id: 'entrainements',
    titre: 'Entraînement libre',
    resume: 'Noter une séance hors programme.',
    vue: 'workout',
    etapes: [
      { cible: 'main h1', titre: 'Entraînement libre', texte: 'Pour noter une séance qui n\'est pas dans ton programme : exercice, charge, répétitions et ressenti.', visite: true },
      { cible: 'titre:Minuterie de repos', titre: 'La minuterie', texte: 'Choisis une durée de repos et lance-la entre deux séries.' },
    ],
  },
  {
    id: 'mobilite',
    titre: 'Mobilité',
    resume: 'Ta routine d\'étirements et son rappel.',
    vue: 'mobility',
    etapes: [
      { cible: ['titre:Routine quotidienne de mobilité / étirements', 'main h1'], titre: 'Ta routine de mobilité', texte: 'Une courte routine d\'étirements pour récupérer et bouger mieux. Active-la, choisis sa durée et l\'heure du rappel.', visite: true },
    ],
  },
  {
    id: 'recuperation',
    titre: 'Récupération et sommeil',
    resume: 'Ton score de forme, ton besoin de sommeil et tes nuits.',
    vue: 'recovery',
    etapes: [
      { cible: '[aria-labelledby="t-score"]', titre: 'Ton score du jour', texte: 'Le détail de ton score de forme : sommeil, énergie, courbatures, performances récentes et, si tu en as une, les données de ta montre.', visite: true },
      { cible: '[aria-labelledby="t-besoin"]', titre: 'Ton besoin de sommeil', texte: 'Règle le nombre d\'heures qu\'il te faut. La dette de sommeil se calcule à partir de ce chiffre.' },
      { cible: '[aria-labelledby="t-nuits"]', titre: 'Tes nuits', texte: 'Tes quatre dernières semaines de sommeil, de l\'heure du coucher à celle du lever.' },
      { cible: '[aria-labelledby="t-charge"]', titre: 'Charge d\'entraînement', texte: 'Le volume de ta semaine comparé aux précédentes, pour repérer une hausse trop brutale.' },
      { cible: '[aria-labelledby="t-lien"]', titre: 'Sommeil et performances', texte: 'Ce que tes nuits changent à tes charges, calculé sur tes propres séances.' },
    ],
  },
  {
    id: 'nutrition',
    titre: 'Nutrition',
    resume: 'Ton plan de calories, tes macros, le journal et les recettes.',
    vue: 'nutrition',
    etapes: [
      { cible: 'main h1', titre: 'Ton plan nutritionnel', texte: 'L\'appli calcule tes calories et tes macronutriments d\'après ton profil et ton objectif.', visite: true },
      { cible: 'titre:Répartition des macronutriments', titre: 'Les macronutriments', texte: 'Combien de protéines, de glucides et de lipides viser chaque jour. Les jours d\'entraînement peuvent avoir plus de glucides.' },
      { cible: 'titre:Journal alimentaire', titre: 'Le journal alimentaire', texte: 'Note tes repas pour suivre ce que tu manges vraiment par rapport au plan.' },
      { titre: 'Planning et liste de courses', texte: 'Dans les recettes, l\'onglet Planning prépare tes repas sur plusieurs jours et en tire la liste de courses, rangée par rayon. Elle reste enregistrée sur ton téléphone : coche au fur et à mesure dans le magasin, ou envoie-la par message.' },
    ],
  },
  {
    id: 'progres',
    titre: 'Progression et poids',
    resume: 'Tes pesées et l\'historique de tes exercices.',
    vue: 'progress',
    etapes: [
      { cible: 'titre:Ta régularité', titre: 'Ta régularité', texte: 'Les 16 dernières semaines, un carré par jour : en couleur les jours où tu t\'es entraîné.' },
      { cible: ['titre:Nouvelle entrée de poids', 'main h1'], titre: 'Ta progression', texte: 'Note ton poids régulièrement et retrouve l\'historique de tous tes exercices.', visite: true },
    ],
  },
  {
    id: 'graphiques',
    titre: 'Graphiques',
    resume: 'Courbes de poids, de charges, de calories et de sommeil.',
    vue: 'charts',
    etapes: [
      { cible: 'main h1', titre: 'Les graphiques', texte: 'Ton poids, ta progression exercice par exercice, tes charges maximales, tes calories, ton volume par muscle et ton sommeil en courbes.', visite: true },
      { cible: 'titre:Progression par exercice', titre: 'Un exercice précis', texte: 'Choisis un exercice dans la liste pour voir l\'évolution de tes charges.' },
    ],
  },
  {
    id: 'mesures',
    titre: 'Mesures corporelles',
    resume: 'Tes tours de bras, de taille, et tes points faibles.',
    vue: 'measurements',
    etapes: [
      { cible: ['titre:Nouvelle prise de mesures', 'main h1'], titre: 'Tes mensurations', texte: 'Note tes mesures toutes les quelques semaines. L\'accueil te rappelle quand c\'est le moment.', visite: true },
      { cible: 'titre:Points faibles', titre: 'Tes points faibles', texte: 'Indique les muscles à rattraper : le générateur leur donnera un peu plus de volume.' },
    ],
  },
  {
    id: 'succes',
    titre: 'Succès',
    resume: 'Les badges gagnés en t\'entraînant.',
    vue: 'achievements',
    etapes: [
      { cible: 'main h1', titre: 'Tes succès', texte: 'Des badges se débloquent avec la régularité, les records et les étapes franchies.', visite: true },
    ],
  },
  {
    id: 'profil',
    titre: 'Ton profil',
    resume: 'Objectif, niveau, jours d\'entraînement, santé.',
    vue: 'profile',
    etapes: [
      { cible: 'main h1', titre: 'Ton profil', texte: 'Ton objectif, ton niveau, tes jours d\'entraînement et tes blessures éventuelles. Le programme et la nutrition s\'en servent.', visite: true },
    ],
  },
  {
    id: 'export',
    titre: 'Export',
    resume: 'Ton programme en PDF, tes données en tableur.',
    vue: 'export',
    etapes: [
      { cible: 'main h1', titre: 'Exporter', texte: 'Ton programme en PDF, un bilan de 4 semaines pour ton coach ou ton kiné, tes séances dans ton agenda et toutes tes données en tableur.', visite: true },
      { cible: 'titre:Bilan pour ton coach ou ton kiné', titre: 'Le bilan pour ton coach', texte: 'Un PDF de tes 4 dernières semaines à montrer à un coach ou à un kiné : charges, sommeil, gênes et volume par muscle.' },
      { cible: 'titre:Mes données en tableur', titre: 'Tes données', texte: 'Un fichier à ouvrir dans Excel ou Google Sheets, avec tout ce que tu as enregistré.' },
    ],
  },
  {
    id: 'parametres',
    titre: 'Paramètres',
    resume: 'Rappels, exercices à éviter, montre, charges plafonnées.',
    vue: 'settings',
    etapes: [
      { cible: 'main h1', titre: 'Les paramètres', texte: 'Tes rappels, les exercices à éviter, la connexion de ta montre et tes charges plafonnées.', visite: true },
      { cible: 'titre:Taille du texte', titre: 'La taille du texte', texte: 'Agrandis tout l\'écran si tu le lis de loin pendant une série.' },
      { cible: 'titre:Rappels', titre: 'Les rappels', texte: 'Reçois un rappel pour ta séance, ta mobilité ou ta pesée, même appli fermée.' },
      { cible: 'input[aria-label="Chercher un exercice à éviter"]', titre: 'Exercices à éviter', texte: 'Un exercice que tu ne peux ou ne veux pas faire ne sera plus proposé.' },
      { cible: 'titre:Montres et applis santé', titre: 'Ta montre', texte: 'Envoie ton sommeil, ton pouls au repos et tes pas depuis l\'app Santé de l\'iPhone grâce à un raccourci. Le score de forme devient plus précis.' },
      { cible: 'titre:Charges plafonnées', titre: 'Charges plafonnées', texte: 'Les plafonds que tu as fixés pendant tes séances. Tu peux les retirer ici.' },
    ],
  },
  {
    id: 'fin',
    titre: 'Retrouver l\'aide',
    resume: 'Où revoir ces explications.',
    vue: 'dashboard',
    etapes: [
      { cible: AIDE, titre: 'C\'est parti', texte: 'Tu as fait le tour. Ce bouton rouvre n\'importe quelle partie de cette visite quand tu en as besoin.', visite: true },
    ],
  },
];

export interface EtapeVisite extends EtapeTuto { vue: View }

export function etapesDe(tuto: Tuto): EtapeVisite[] {
  return tuto.etapes.map(e => ({ ...e, vue: tuto.vue }));
}

// La visite de première connexion : l'étape « visite » de chaque tuto,
// dans l'ordre du tableau.
export function etapesVisite(): EtapeVisite[] {
  return TUTOS.flatMap(t => t.etapes.filter(e => e.visite).map(e => ({ ...e, vue: t.vue })));
}

export function tutosDeLaVue(vue: View): Tuto[] {
  return TUTOS.filter(t => t.vue === vue && t.id !== 'fin');
}
