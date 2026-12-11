import { describe, it, expect } from 'vitest';
import { CLIPS } from './exerciseMotions';
import { secondView, sampleFrames } from './exerciseRig';
import { viewFrames, computeFit } from './exerciseScene';

describe('seconde vue des animations', () => {
  it('chaque mouvement a une seconde vue calculable', () => {
    for (const [nom, clip] of Object.entries(CLIPS)) {
      const vue = secondView(clip);
      const { frames } = viewFrames(sampleFrames(clip, 12), vue);
      for (const f of frames) for (const p of Object.values(f)) expect(Number.isFinite(p[0]) && Number.isFinite(p[1]), nom).toBe(true);
      const fit = computeFit(clip, sampleFrames(clip, 12), vue);
      expect(fit.s, nom).toBeGreaterThan(0);
    }
  });
  it('debout de face, allongé de dessus, écrit de face vu de profil', () => {
    expect(secondView(CLIPS.squat)).toBe('front');
    expect(secondView(CLIPS.bench_press)).toBe('top');
    expect(secondView(CLIPS.pushup)).toBe('top');
    expect(secondView(CLIPS.lateral_raise)).toBe('profil');
  });
});
