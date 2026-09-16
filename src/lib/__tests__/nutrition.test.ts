import { describe, it, expect } from 'vitest';
import { calculerNutrition } from '../programTemplates';

// ─────────────────────────────────────────────────────────────────────────────
// Regression coverage for a real bug: certain combinations of weight/height/
// age/goal that are individually valid per the form's own input ranges
// (30-300kg, 100-250cm, 10-100 years) used to produce negative calories or
// negative carbs — e.g. a light, elderly, sedentary profile on a
// "perte_de_poids" objective could compute to -83 kcal/day.
// ─────────────────────────────────────────────────────────────────────────────

const POIDS = [30, 50, 75, 100, 150, 200, 250, 300];
const TAILLE = [100, 130, 160, 190, 220, 250];
const AGE = [10, 25, 45, 65, 85, 100];
const GENRES = ['homme', 'femme', 'autre'];
const ACTIVITES = ['sedentaire', 'leger', 'modere', 'actif', 'tres_actif'];
const OBJECTIFS = ['perte_de_poids', 'prise_de_masse', 'recomposition_corporelle', 'endurance', 'force', 'sante_generale'];

describe('calculerNutrition — jamais de résultat négatif ou absurde', () => {
  it('ne produit jamais de calories, protéines, glucides ou lipides négatifs, quelle que soit la combinaison de profil valide', () => {
    const violations: string[] = [];
    for (const poids of POIDS) {
      for (const taille of TAILLE) {
        for (const age of AGE) {
          for (const genre of GENRES) {
            for (const activite of ACTIVITES) {
              for (const objectif of OBJECTIFS) {
                const r = calculerNutrition(poids, taille, age, genre, activite, objectif);
                if (r.calories <= 0 || r.proteines < 0 || r.glucides < 0 || r.lipides < 0) {
                  violations.push(
                    `poids=${poids} taille=${taille} age=${age} genre=${genre} activite=${activite} objectif=${objectif} -> ${JSON.stringify(r)}`
                  );
                }
              }
            }
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('respecte un plancher calorique de sécurité (jamais en dessous de 1200 kcal femme / 1500 kcal homme)', () => {
    const rFemme = calculerNutrition(30, 100, 100, 'femme', 'sedentaire', 'perte_de_poids');
    const rHomme = calculerNutrition(30, 100, 100, 'homme', 'sedentaire', 'perte_de_poids');
    expect(rFemme.calories).toBeGreaterThanOrEqual(1200);
    expect(rHomme.calories).toBeGreaterThanOrEqual(1500);
  });

  it('garantit toujours un minimum de glucides (~50g) même pour un profil très corpulent en déficit', () => {
    const r = calculerNutrition(300, 100, 100, 'femme', 'sedentaire', 'perte_de_poids');
    expect(r.glucides).toBeGreaterThanOrEqual(50);
  });

  it("traite le genre 'autre' distinctement (moyenne homme/femme), pas comme un alias silencieux de 'homme'", () => {
    const rAutre = calculerNutrition(70, 175, 30, 'autre', 'modere', 'sante_generale');
    const rHomme = calculerNutrition(70, 175, 30, 'homme', 'modere', 'sante_generale');
    const rFemme = calculerNutrition(70, 175, 30, 'femme', 'modere', 'sante_generale');
    expect(rAutre.calories).not.toBe(rHomme.calories);
    expect(rAutre.calories).toBeGreaterThan(Math.min(rHomme.calories, rFemme.calories));
    expect(rAutre.calories).toBeLessThan(Math.max(rHomme.calories, rFemme.calories));
  });
});