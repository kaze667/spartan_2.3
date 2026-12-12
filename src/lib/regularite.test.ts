import { describe, it, expect } from 'vitest';
import { grilleRegularite, statsRegularite } from './regularite';

describe('calendrier de régularité', () => {
  it('commence un lundi, finit la semaine en cours, marque les jours faits', () => {
    const g = grilleRegularite(['2026-12-07', '2026-12-10', '2026-11-30'], '2026-12-10', 4);
    expect(g).toHaveLength(4);
    expect(g[0][0].date).toBe('2026-11-16');
    expect(g[3][0]).toMatchObject({ date: '2026-12-07', fait: true });
    expect(g[3][3]).toMatchObject({ date: '2026-12-10', fait: true, futur: false });
    expect(g[3][4].futur).toBe(true);
  });
  it('compte les semaines actives et les suites', () => {
    const g = grilleRegularite(['2026-11-17', '2026-11-30', '2026-12-01'], '2026-12-10', 4);
    // semaines : 16/11 oui, 23/11 non, 30/11 oui, 7/12 pas encore
    expect(statsRegularite(g)).toEqual({ jours: 3, semainesActives: 2, meilleureSuite: 1, suiteEnCours: 1 });
  });
});
