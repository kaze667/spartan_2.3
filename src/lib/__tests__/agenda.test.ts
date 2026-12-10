import { describe, it, expect } from 'vitest';
import { genererIcs } from '../agenda';
import type { Semaine } from '../programTemplates';

const seance = (day: string, type: string) => ({ day, session_type: type, duration_minutes: 50, exercises: [{ name: 'Squat', sets: 4, reps: '6-8', rest_seconds: 120 }] });
const weeks: Semaine[] = [1, 2].map(n => ({ week_number: n, theme: 'Base', sessions: [seance('Lundi', 'Bas du corps A'), seance('Jeudi', 'Haut du corps A')] }));

describe('export agenda', () => {
  it('crée un événement par séance restante, à la bonne heure et de la bonne durée', () => {
    // Programme créé un lundi, 2 semaines : 4 séances au total.
    const { ics, nombre } = genererIcs({ weeks, durationWeeks: 2, createdAt: '2026-12-07T08:00:00', heure: '18:30', depuis: new Date(2026, 11, 7) });
    expect(nombre).toBe(4);
    expect(ics).toContain('DTSTART:20261207T183000');
    expect(ics).toContain('DTEND:20261207T192000');
    expect(ics).toContain('DTSTART:20261210T183000');
    expect(ics).toContain('SUMMARY:Spartan : Bas du corps A');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
  });

  it('ne repart pas dans le passé', () => {
    const { nombre } = genererIcs({ weeks, durationWeeks: 2, createdAt: '2026-12-07T08:00:00', heure: '07:00', depuis: new Date(2026, 11, 11) });
    expect(nombre).toBe(2);
  });

  it('échappe virgules et points-virgules', () => {
    const w: Semaine[] = [{ week_number: 1, theme: 'x', sessions: [seance('Lundi', 'Pecs, dos; bras')] }];
    const { ics } = genererIcs({ weeks: w, durationWeeks: 1, createdAt: '2026-12-07T08:00:00', heure: '18:00', depuis: new Date(2026, 11, 7) });
    expect(ics).toContain('Pecs\\, dos\\; bras');
  });
});
