import { describe, it, expect } from 'vitest';
import { consigneEnPoints } from './consignePoints';

describe('consigneEnPoints', () => {
  it('retire le nom répété et découpe en 3 points au plus', () => {
    const p = consigneEnPoints("Développé couché : allongé sur le banc, pieds ancrés au sol, fais descendre la barre en contrôle jusqu'à effleurer la poitrine (bas du sternum, pas le cou), coudes à environ 45° du buste, puis pousse en expirant sans décoller les fessiers du banc.");
    expect(p.length).toBeLessThanOrEqual(3);
    expect(p.length).toBeGreaterThanOrEqual(2);
    expect(p[0].startsWith('Allongé')).toBe(true);
    expect(p.join(' ')).not.toMatch(/Développé couché/);
    expect(p.join(' ')).toContain('(bas du sternum, pas le cou)');
    expect(p[p.length - 1].startsWith('Pousse')).toBe(true);
  });
  it('garde une consigne courte telle quelle', () => {
    expect(consigneEnPoints('Gainage : garde le dos droit.')).toEqual(['Garde le dos droit']);
  });
});
