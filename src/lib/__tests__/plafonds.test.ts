import { describe, it, expect } from 'vitest';
import { appliquerPlafond, plafondPour, materielDe, type Plafond } from '../plafonds';
import type { Objectif } from '../progression';

const hausse: Objectif = { kg: 22.5, type: 'hausse', raison: '', palier: 2.5 };
const cap = (p: Partial<Plafond>): Plafond => ({ scope: 'exercice', key: 'Curl Biceps', max_kg: 20, reason: 'materiel', ...p });

describe('plafonds de charge', () => {
  it("le plafond d'un exercice prime sur celui du matériel", () => {
    const m = materielDe('Curl Biceps');
    expect(m).toBe('halteres');
    const caps = [cap({ scope: 'materiel', key: 'halteres', max_kg: 24 }), cap({ max_kg: 20 })];
    expect(plafondPour('Curl Biceps', caps)?.max_kg).toBe(20);
    expect(plafondPour('Développé Couché Haltères', caps)?.max_kg).toBe(24);
    expect(plafondPour('Squat', caps)).toBeNull();
  });

  it('sous le plafond : rien ne change', () => {
    expect(appliquerPlafond({ ...hausse, kg: 17.5 }, cap({}), [], 12)).toEqual({ ...hausse, kg: 17.5 });
  });

  it('au plafond : progression par les répétitions, puis le tempo', () => {
    const histo = (reps: number) => [{ date: '2026-12-08', weight: 20, completed: true, series: [{ kg: 20, reps }, { kg: 20, reps }] }];
    const a = appliquerPlafond(hausse, cap({}), histo(12), 12);
    expect(a.type).toBe('plafond');
    expect(a.kg).toBe(20);
    expect(a.raison).toContain('vise 13 répétitions');
    expect(appliquerPlafond(hausse, cap({}), histo(16), 12).raison).toContain('tempo lent');
  });

  it('gêne : on garde la charge sans pousser', () => {
    const g = appliquerPlafond(hausse, cap({ reason: 'douleur' }), [], 12);
    expect(g.kg).toBe(20);
    expect(g.raison).toContain('gêne');
  });
});
