import { describe, it, expect } from 'vitest';
import { seanceManquee, seanceEffective, choixRattrapage, fusionnerSeances, type ProgrammeCalendrier } from './seancesManquees';

// Programme commencé le lundi 7 décembre 2026 : lundi, mercredi, vendredi.
const ex = (name: string) => ({ name, sets: 4, reps: '8-10', rest_seconds: 90 });
const p: ProgrammeCalendrier = {
  created_at: '2026-12-07T08:00:00', duration_weeks: 4,
  weeks: [1, 2, 3, 4].map(n => ({ week_number: n, theme: 'Base', sessions: [
    { day: 'Lundi', session_type: 'Haut A', duration_minutes: 60, exercises: [ex('Développé Couché'), ex('Rowing Barre')] },
    { day: 'Mercredi', session_type: 'Bas', duration_minutes: 60, exercises: [ex('Squat'), ex('Soulevé de Terre Roumain'), ex('Mollets Debout')] },
    { day: 'Vendredi', session_type: 'Haut B', duration_minutes: 60, exercises: [ex('Développé Militaire'), ex('Tractions')] },
  ] })),
};
const jeudi = new Date('2026-12-10T12:00:00');

describe('séances ratées', () => {
  it('repère la séance de mercredi non faite', () => {
    const m = seanceManquee(p, '2026-12-10', new Set(['2026-12-07']), []);
    expect(m?.date).toBe('2026-12-09');
    expect(m?.session.session_type).toBe('Bas');
  });
  it('rien si elle a été faite, déjà traitée ou rattrapée un jour libre', () => {
    expect(seanceManquee(p, '2026-12-10', new Set(['2026-12-09']), [])).toBeNull();
    expect(seanceManquee(p, '2026-12-10', new Set(), [{ source_date: '2026-12-09', week_number: 1, session_day: 'Mercredi', mode: 'abandonner', target_date: null }])).toBeNull();
    expect(seanceManquee(p, '2026-12-11', new Set(['2026-12-10']), [])).toBeNull();
  });
  it('un jour de repos propose de la faire aujourd\'hui, un jour de séance de la fusionner ou de la faire demain', () => {
    expect(choixRattrapage(p, '2026-12-10', []).map(c => c.mode)).toEqual(['decaler', 'abandonner']);
    const vendredi = choixRattrapage(p, '2026-12-11', []);
    expect(vendredi.map(c => c.mode)).toEqual(['fusionner', 'decaler', 'abandonner']);
    expect(vendredi[1].target_date).toBe('2026-12-12');
  });
  it('la séance décalée devient celle du jour', () => {
    const s = seanceEffective(p, jeudi, [{ source_date: '2026-12-09', week_number: 1, session_day: 'Mercredi', mode: 'decaler', target_date: '2026-12-10' }]);
    expect(s?.session.session_type).toBe('Bas');
    expect(s?.session.day).toBe('Jeudi');
    expect(s?.rattrapage?.mode).toBe('decaler');
  });
  it('la fusion ajoute au plus trois exercices à deux séries, sur des muscles absents', () => {
    const f = fusionnerSeances(p.weeks[0].sessions[2], p.weeks[0].sessions[1]);
    const ajoutes = f.exercises.slice(2);
    expect(ajoutes.length).toBeGreaterThan(0);
    expect(ajoutes.length).toBeLessThanOrEqual(3);
    expect(ajoutes.every(e => e.sets === 2)).toBe(true);
    expect(f.session_type).toContain('rattrapage');
  });
});
