import { describe, it, expect } from 'vitest';
import {
  getFrenchDayName,
  getCurrentWeekNumber,
  findTodaysSession,
  suggestNextWeight,
  detectStagnation,
  type PerformanceLog,
} from '../workoutIntegration';
import type { Semaine } from '../programTemplates';

describe('getFrenchDayName', () => {
  it('mappe chaque jour de la semaine (Date.getDay() 0=dimanche..6=samedi) sur le bon nom français', () => {
    // 2026-07-12 is a Sunday; each subsequent date increments the day of week.
    const noms = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    noms.forEach((nom, i) => {
      const d = new Date(2026, 6, 12 + i); // month is 0-indexed: 6 = juillet
      expect(getFrenchDayName(d)).toBe(nom);
    });
  });
});

describe('getCurrentWeekNumber', () => {
  it('renvoie la semaine 1 le jour de la création du programme', () => {
    const created = '2026-07-01T00:00:00.000Z';
    const today = new Date('2026-07-01T12:00:00.000Z');
    expect(getCurrentWeekNumber(created, 8, today)).toBe(1);
  });

  it('avance à la semaine 2 après 7 jours', () => {
    const created = '2026-07-01T00:00:00.000Z';
    const today = new Date('2026-07-08T00:00:00.000Z');
    expect(getCurrentWeekNumber(created, 8, today)).toBe(2);
  });

  it("plafonne à la durée totale du programme si 'aujourd'hui' est postérieur à sa fin", () => {
    const created = '2026-01-01T00:00:00.000Z';
    const today = new Date('2026-12-01T00:00:00.000Z'); // largement après la fin
    expect(getCurrentWeekNumber(created, 8, today)).toBe(8);
  });

  it('ne descend jamais sous la semaine 1 (date de création dans le futur / horloge décalée)', () => {
    const created = '2026-08-01T00:00:00.000Z';
    const today = new Date('2026-07-01T00:00:00.000Z'); // avant la création
    expect(getCurrentWeekNumber(created, 8, today)).toBe(1);
  });
});

describe('findTodaysSession', () => {
  const weeks: Semaine[] = [
    {
      week_number: 1,
      theme: 'Introduction',
      sessions: [
        { day: 'Lundi', session_type: 'Full body', duration_minutes: 45, exercises: [] },
        { day: 'Jeudi', session_type: 'Haut du corps', duration_minutes: 45, exercises: [] },
      ],
    },
  ];

  it("renvoie null quand le programme n'a aucune semaine", () => {
    expect(findTodaysSession([], 8, '2026-07-01T00:00:00.000Z')).toBeNull();
  });

  it('renvoie null pour un jour de repos (pas de séance ce jour-là)', () => {
    // 2026-07-14 is a Tuesday — no session scheduled that day in the fixture.
    const mardi = new Date(2026, 6, 14);
    expect(findTodaysSession(weeks, 8, '2026-07-13T00:00:00.000Z', mardi)).toBeNull();
  });

  it('trouve la séance du jour quand une séance est programmée', () => {
    // 2026-07-13 is a Monday.
    const lundi = new Date(2026, 6, 13);
    const result = findTodaysSession(weeks, 8, '2026-07-13T00:00:00.000Z', lundi);
    expect(result).not.toBeNull();
    expect(result?.session.day).toBe('Lundi');
    expect(result?.weekNumber).toBe(1);
  });

  it("retombe sur la dernière semaine connue si la semaine calculée dépasse les données du programme", () => {
    const weeksIncomplete: Semaine[] = [weeks[0]]; // only week 1 defined
    // Far enough in the future that getCurrentWeekNumber would compute week 8+,
    // but only week 1 exists in program_data.
    const lundiLoin = new Date(2027, 0, 4); // a Monday
    const result = findTodaysSession(weeksIncomplete, 8, '2026-01-01T00:00:00.000Z', lundiLoin);
    expect(result?.session.day).toBe('Lundi');
  });
});

describe('suggestNextWeight', () => {
  it("ne suggère rien s'il n'y a aucun historique pour cet exercice", () => {
    expect(suggestNextWeight(null, null)).toEqual({ suggestedKg: null, rationale: '' });
  });

  it('propose de maintenir le poids si le dernier ressenti était proche de l\'échec (RPE >= 9)', () => {
    const result = suggestNextWeight(80, 9);
    expect(result.suggestedKg).toBe(80);
    expect(result.rationale).toContain('80 kg');
  });

  it('propose +2.5kg pour une progression classique quand le ressenti est modéré', () => {
    const result = suggestNextWeight(80, 7);
    expect(result.suggestedKg).toBe(82.5);
  });

  it("propose +2.5kg quand aucun RPE n'a été renseigné la dernière fois", () => {
    const result = suggestNextWeight(80, null);
    expect(result.suggestedKg).toBe(82.5);
    expect(result.rationale).not.toContain('ressenti');
  });

  it('conserve une précision de 0.5kg sur la suggestion', () => {
    const result = suggestNextWeight(77.3, 6);
    expect(result.suggestedKg).toBe(80); // 77.3 + 2.5 = 79.8, arrondi au 0.5kg le plus proche
  });
});

describe('detectStagnation', () => {
  it("ne signale rien avec moins de 3 séances enregistrées", () => {
    const logs: PerformanceLog[] = [
      { training_date: '2026-07-01', weight_kg: 80 },
      { training_date: '2026-07-08', weight_kg: 80 },
    ];
    expect(detectStagnation(logs)).toBe(false);
  });

  it('signale une stagnation quand les 3 dernières séances sont plates', () => {
    const logs: PerformanceLog[] = [
      { training_date: '2026-07-01', weight_kg: 80 },
      { training_date: '2026-07-08', weight_kg: 80 },
      { training_date: '2026-07-15', weight_kg: 80 },
    ];
    expect(detectStagnation(logs)).toBe(true);
  });

  it('signale une stagnation quand le poids décline sur les 3 dernières séances', () => {
    const logs: PerformanceLog[] = [
      { training_date: '2026-07-01', weight_kg: 85 },
      { training_date: '2026-07-08', weight_kg: 82 },
      { training_date: '2026-07-15', weight_kg: 80 },
    ];
    expect(detectStagnation(logs)).toBe(true);
  });

  it("ne signale rien si une progression apparaît n'importe où dans les 3 dernières séances", () => {
    const logs: PerformanceLog[] = [
      { training_date: '2026-07-01', weight_kg: 80 },
      { training_date: '2026-07-08', weight_kg: 82.5 },
      { training_date: '2026-07-15', weight_kg: 80 },
    ];
    expect(detectStagnation(logs)).toBe(false);
  });

  it('ignore les entrées sans poids renseigné et trie par date avant de comparer', () => {
    const logs: PerformanceLog[] = [
      { training_date: '2026-07-15', weight_kg: 80 },
      { training_date: '2026-07-01', weight_kg: 80 },
      { training_date: '2026-07-10', weight_kg: null }, // no weight logged that day
      { training_date: '2026-07-08', weight_kg: 80 },
    ];
    expect(detectStagnation(logs)).toBe(true);
  });
});
describe('dateDepartPourSemaine', () => {
  it("aujourd'hui tombe dans la semaine choisie, au premier jour", async () => {
    const { dateDepartPourSemaine, getCurrentWeekNumber } = await import('../workoutIntegration');
    const auj = new Date(2026, 11, 11, 15, 30);
    for (const s of [1, 3, 8]) {
      const debut = dateDepartPourSemaine(s, auj);
      expect(getCurrentWeekNumber(debut.toISOString(), 8, auj)).toBe(s);
      expect(getCurrentWeekNumber(debut.toISOString(), 8, new Date(2026, 11, 17, 23, 0))).toBe(s);
      expect(getCurrentWeekNumber(debut.toISOString(), 8, new Date(2026, 11, 18, 0, 30))).toBe(Math.min(8, s + 1));
    }
  });
});
