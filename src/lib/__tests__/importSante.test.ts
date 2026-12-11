import { describe, it, expect } from 'vitest';
import { analyserEnvoi, nombre, heureLocale } from '../../../supabase/functions/import-sante/index';

describe('import santé', () => {
  it('nombres en texte français avec unité', () => {
    expect(nombre('62,5 bpm')).toBe(62.5);
    expect(nombre('9 450')).toBe(9450);
    expect(nombre(54)).toBe(54);
    expect(nombre('rien')).toBeNull();
  });

  it('un jour envoyé par le raccourci', () => {
    const [j] = analyserEnvoi({ coucher: '2026-12-10T23:41:00+04:00', lever: '2026-12-11T07:11:00+04:00', fc_repos: '54 bpm', vfc: '68,2', pas: '9 450', poids: '72,4' }, '2026-12-11');
    expect(j.day).toBe('2026-12-11');
    expect(j.sleep_hours).toBe(7.5);
    expect(j.resting_hr).toBe(54);
    expect(j.hrv_ms).toBe(68.2);
    expect(j.steps).toBe(9450);
    expect(j.weight_kg).toBe(72.4);
    expect(heureLocale(j.sleep_start)).toBe('23:41');
  });

  it('valeurs aberrantes écartées, envoi vide refusé', () => {
    const [j] = analyserEnvoi({ fc_repos: 400, poids: 72 }, '2026-12-11');
    expect(j.resting_hr).toBeNull();
    expect(j.day).toBe('2026-12-11');
    expect(analyserEnvoi({ fc_repos: 'n/a' }, '2026-12-11')).toEqual([]);
    expect(analyserEnvoi(null, '2026-12-11')).toEqual([]);
  });

  it('plusieurs jours', () => {
    const j = analyserEnvoi({ jours: [{ date: '2026-12-09', pas: 8000 }, { date: '2026-12-10', pas: 12000 }] }, '2026-12-11');
    expect(j.map(x => x.day)).toEqual(['2026-12-09', '2026-12-10']);
  });
});
