import { describe, it, expect } from 'vitest';
import { nomExercice } from '../nomExercice';

describe("nom d'exercice affiché", () => {
  it('traduit les noms qui ont un équivalent français courant', () => {
    expect(nomExercice('Chaise (Wall Sit)')).toBe('Chaise au mur');
    expect(nomExercice('Leg Press')).toBe('Presse à cuisses');
  });
  it('garde les noms anglais utilisés en salle, en majuscule initiale seule', () => {
    expect(nomExercice('Hip Thrust')).toBe('Hip thrust');
    expect(nomExercice('Développé Couché Machine')).toBe('Développé couché machine');
    expect(nomExercice('Bird-Dog')).toBe('Bird-dog');
  });
  it('garde sigles, chiffres romains et noms propres', () => {
    expect(nomExercice('GHD Sit-up')).toBe('GHD sit-up');
    expect(nomExercice('Kick Drill (Muay Thaï)')).toBe('Kick drill (Muay Thaï)');
    expect(nomExercice('Punching Bag Combo (Boxe Anglaise)')).toBe('Enchaînements au sac (boxe anglaise)');
  });
  it('vide pour un nom absent', () => {
    expect(nomExercice(undefined)).toBe('');
  });
});
