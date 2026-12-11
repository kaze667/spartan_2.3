import { describe, it, expect } from 'vitest';

describe('série cassée', () => {
  it("pas de message de série après 2 ou 3 jours sans séance", async () => {
    const { contextFromStreak } = await import('../encouragement');
    expect(contextFromStreak({ current_streak: 5, longest_streak: 8, last_workout_date: '2026-12-08' }, '2026-12-10')).toBe('general');
    expect(contextFromStreak({ current_streak: 5, longest_streak: 8, last_workout_date: '2026-12-09' }, '2026-12-10')).toBe('streak_actif');
  });
});
