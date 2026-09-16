import { describe, it, expect } from 'vitest';
import { hasRequiredEquipment } from '../equipment';
import { getMuscleGroups } from '../exerciseDatabase';

describe('hasRequiredEquipment — sémantique stricte ET (pas OR bugué)', () => {
  it("exige TOUT l'équipement d'un ensemble donné, pas un seul élément suffisant", () => {
    // "Rowing Landmine" requires both a landmine attachment AND a barbell —
    // having only one of the two must not pass. (Développé Couché Haltères
    // used to be the example here, but it legitimately gained a no-bench
    // floor-press option since — see equipment.ts — so it no longer
    // demonstrates strict AND-within-a-set on its own.)
    expect(hasRequiredEquipment('Rowing Landmine', ['landmine'])).toBe(false);
    expect(hasRequiredEquipment('Rowing Landmine', ['barre'])).toBe(false);
    expect(hasRequiredEquipment('Rowing Landmine', ['landmine', 'barre'])).toBe(true);
  });

  it("n'autorise jamais un exercice à passer juste parce que 'poids_corps' apparaît ailleurs dans une liste d'équivalences non liée", () => {
    // Regression test for the original root-cause bug: exercises whose
    // option set mixed a real-equipment requirement with the 'poids_corps'
    // sentinel used to always pass the filter regardless of what the user
    // actually selected.
    expect(hasRequiredEquipment('Squat Barre', [])).toBe(false);
    expect(hasRequiredEquipment('Squat Barre', ['halteres'])).toBe(false);
    expect(hasRequiredEquipment('Squat Barre', ['barre', 'rack'])).toBe(true);
  });

  it('reconnaît les exercices poids du corps comme toujours disponibles', () => {
    expect(hasRequiredEquipment('Pompes', [])).toBe(true);
    expect(hasRequiredEquipment('Squat', [])).toBe(true);
  });
});

describe('getMuscleGroups — pas de mauvais étiquetage par correspondance de mot-clé trop générique', () => {
  it("n'étiquette jamais 'Leg Curl' (ischio-jambiers) comme biceps", () => {
    expect(getMuscleGroups('Leg Curl')).not.toContain('Biceps');
    expect(getMuscleGroups('Leg Curl Assis')).not.toContain('Biceps');
    expect(getMuscleGroups('Leg Curl')).toContain('Ischio-jambiers');
  });

  it("étiquette 'Développé Militaire' comme épaules, pas comme poitrine générique", () => {
    const muscles = getMuscleGroups('Développé Militaire');
    expect(muscles).toContain('Delts');
  });
});