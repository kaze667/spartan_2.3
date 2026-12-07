// Besoins caloriques et répartition des macros selon le profil et l'objectif.

// Calcul nutritionnel basé sur profil réel
export function calculerNutrition(
  poids: number,
  taille: number,
  age: number,
  genre: string,
  activityLevel: string,
  objectif: string,
): { calories: number; proteines: number; glucides: number; lipides: number } {
  // Métabolisme de base : équation de Mifflin-St Jeor
  const bmrFemme = 10 * poids + 6.25 * taille - 5 * age - 161;
  const bmrHomme = 10 * poids + 6.25 * taille - 5 * age + 5;
  const bmr =
    genre === 'femme' ? bmrFemme
    : genre === 'homme' ? bmrHomme
    : (bmrFemme + bmrHomme) / 2; // 'autre' : moyenne des deux formules plutôt que de retomber silencieusement sur la formule homme

  const facteurs: Record<string, number> = {
    sedentaire: 1.2,
    leger: 1.375,
    modere: 1.55,
    actif: 1.725,
    tres_actif: 1.9,
  };
  const tdee = bmr * (facteurs[activityLevel] ?? 1.55);

  // Calorie adjustment proportional to the person's expenditure instead of a
  // flat -400/+300 (a flat 400 kcal is 25 % for a small sedentary woman and
  // 12 % for a tall active man). Bounds keep it in the usual safe ranges.
  let calories = tdee;
  if (objectif === 'perte_de_poids') calories -= Math.min(750, Math.max(300, tdee * 0.2));
  else if (objectif === 'recomposition_corporelle') calories -= Math.min(400, Math.max(150, tdee * 0.1));
  else if (objectif === 'prise_de_masse') calories += Math.min(400, Math.max(200, tdee * 0.1));

  // Garde-fou de sécurité : quelle que soit la combinaison poids/taille/âge
  // (le formulaire autorise 30-300kg, 100-250cm, 10-100 ans indépendamment,
  // ce qui permet des combinaisons extrêmes), on ne recommande jamais un
  // apport calorique en dessous d'un minimum de sécurité reconnu.
  const CALORIE_FLOOR = genre === 'femme' ? 1200 : 1500;
  calories = Math.max(CALORIE_FLOOR, Math.round(calories));

  // Protéines par objectif (g/kg), calculées sur un poids de référence :
  // au-delà d'un IMC de 25, sur le poids correspondant à un IMC de 25 plus
  // 25 % de l'excédent (poids "ajusté"). 2 g/kg du poids réel donnait 400 g
  // de protéines à une personne de 200 kg — ni utile ni réaliste.
  const PROT_PAR_KG: Record<string, number> = {
    perte_de_poids: 2.0, recomposition_corporelle: 2.0, prise_de_masse: 1.8,
    force: 1.8, endurance: 1.6, sante_generale: 1.4,
  };
  const tailleM = taille / 100;
  const poidsImc25 = 25 * tailleM * tailleM;
  const poidsReference = poids > poidsImc25 ? poidsImc25 + 0.25 * (poids - poidsImc25) : poids;
  const proteinesCiblesG = poidsReference * (PROT_PAR_KG[objectif] ?? 1.6);

  // Lipides : 25 % des calories, jamais moins de 0,6 g/kg de poids de
  // référence (hormones), dans la limite de 35 %.
  const lipides = Math.round(Math.min(calories * 0.35 / 9, Math.max((calories * 0.25) / 9, poidsReference * 0.6)));
  const GLUCIDES_PLANCHER_KCAL = 200; // ~50g de glucides minimum
  const proteinesMaxKcal = Math.max(0, calories - lipides * 9 - GLUCIDES_PLANCHER_KCAL);
  const proteines = Math.round(Math.min(proteinesCiblesG, proteinesMaxKcal / 4));
  const glucides = Math.max(50, Math.round((calories - proteines * 4 - lipides * 9) / 4));

  return { calories, proteines, glucides, lipides };
}
