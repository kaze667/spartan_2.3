import { describe, it, expect } from 'vitest';
import { dateLocale, ajouterJours } from '../dates';

describe('dates locales', () => {
  it('jour suivant / précédent, y compris aux changements de mois et d\'année', () => {
    expect(ajouterJours('2026-12-10', 1)).toBe('2026-12-11');
    expect(ajouterJours('2026-12-10', -1)).toBe('2026-12-09');
    expect(ajouterJours('2026-12-31', 1)).toBe('2027-01-01');
    expect(ajouterJours('2027-03-01', -1)).toBe('2027-02-28');
  });
  it('minuit et une heure du matin restent le jour même', () => {
    expect(dateLocale(new Date(2026, 11, 10, 0, 0))).toBe('2026-12-10');
    expect(dateLocale(new Date(2026, 11, 10, 1, 30))).toBe('2026-12-10');
  });
});
