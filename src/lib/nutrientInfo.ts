import { Flame, Beef, Wheat, Droplet, Sprout } from 'lucide-react';

export interface Nutrient {
  key: string;
  label: string;
  icon: typeof Flame;
  couleur: string;
  kcalParG: number | null;
  role: string;
  sources: string;
}

export const NUTRIMENTS: Nutrient[] = [
  {
    key: 'calories',
    label: 'Calories (kcal)',
    icon: Flame,
    couleur: '#4de8ff',
    kcalParG: null,
    role: "L'unité d'énergie que le corps tire de la nourriture. Manger moins de calories que ce que le corps dépense entraîne une perte de poids (déficit), manger plus entraîne une prise de poids (surplus) — c'est le facteur n°1 qui détermine si vous perdez, maintenez ou prenez du poids, avant même le détail des macronutriments.",
    sources: "Vient des 3 macronutriments ci-dessous : protéines et glucides apportent 4 kcal par gramme, lipides 9 kcal par gramme.",
  },
  {
    key: 'proteines',
    label: 'Protéines',
    icon: Beef,
    couleur: '#00c8ff',
    kcalParG: 4,
    role: "Servent à construire et réparer les tissus : muscles, peau, cheveux, mais aussi enzymes et hormones. C'est le macronutriment le plus important après une séance de sport pour permettre au muscle de récupérer et de se renforcer. Elles rassasient aussi plus longtemps que les glucides ou les lipides.",
    sources: 'Viande, poisson, œufs, produits laitiers, légumineuses (lentilles, pois chiches), tofu, protéines en poudre.',
  },
  {
    key: 'glucides',
    label: 'Glucides',
    icon: Wheat,
    couleur: '#c8a060',
    kcalParG: 4,
    role: "Le carburant préféré du corps, en particulier pour le cerveau et les muscles pendant l'effort intense. On distingue les glucides complexes (digestion lente, énergie stable) des glucides simples/sucres (digestion rapide, pic d'énergie court). Privilégier les complexes au quotidien, et réserver les simples autour de l'entraînement.",
    sources: 'Riz, pâtes, pain, avoine, pomme de terre et patate douce (complexes) ; fruits, miel, sucre (simples).',
  },
  {
    key: 'lipides',
    label: 'Lipides',
    icon: Droplet,
    couleur: '#e0a060',
    kcalParG: 9,
    role: "Souvent perçus à tort comme 'à éviter', ils sont pourtant indispensables : production des hormones (dont la testostérone), absorption des vitamines A, D, E et K, et protection des organes. Ce sont eux qui apportent le plus de calories au gramme (9 contre 4), d'où l'intérêt de les doser avec attention plutôt que de les supprimer.",
    sources: "Huile d'olive, avocat, oléagineux (amandes, noix), poissons gras (saumon, maquereau), beurre, œufs.",
  },
  {
    key: 'fibres',
    label: 'Fibres',
    icon: Sprout,
    couleur: '#7ee08c',
    kcalParG: null,
    role: "Une catégorie de glucides que le corps ne digère pas complètement. Elles ralentissent l'absorption des sucres (glycémie plus stable), améliorent la satiété et le transit intestinal. Ce plan ne les chiffre pas séparément des glucides, mais viser des sources riches en fibres à chaque repas est une bonne habitude.",
    sources: 'Légumes, fruits avec la peau, légumineuses, céréales complètes.',
  },
];

export function getNutrient(key: string): Nutrient | undefined {
  return NUTRIMENTS.find(n => n.key === key);
}