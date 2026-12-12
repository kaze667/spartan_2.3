import { describe, it, expect } from 'vitest';
import { versionSansMateriel } from './sansMateriel';
import { hasRequiredEquipment } from './equipment';

const ex = (name: string, reps = '8-10') => ({ name, sets: 4, reps, rest_seconds: 90 });

describe('version sans matériel', () => {
  it('remplace tout ce qui demande du matériel, sans doublon, et garde le poids du corps', () => {
    const r = versionSansMateriel([ex('Développé Couché'), ex('Rowing Barre'), ex('Squat Barre'), ex('Pompes', '10-15'), ex('Curl Biceps')]);
    for (const e of r.exercises) expect(hasRequiredEquipment(e.name, ['poids_corps']), e.name).toBe(true);
    expect(new Set(r.exercises.map(e => e.name)).size).toBe(r.exercises.length);
    expect(r.exercises.some(e => e.name === 'Pompes')).toBe(true);
    expect(r.remplaces.length + r.retires.length).toBe(4);
    expect(r.exercises.every(e => e.sets >= 4 && e.sets <= 5)).toBe(true);
  });
});
