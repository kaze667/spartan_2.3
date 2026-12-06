import { describe, it, expect } from 'vitest';
import { CLIPS } from '../exerciseMotions';
import { sampleFrames, phaseAt, clipDuration, comX } from '../exerciseRig';

describe('animations des exercices', () => {
  it('aucune image ne contient de valeur invalide et chaque boucle se referme', () => {
    for (const [name, clip] of Object.entries(CLIPS)) {
      const fr = sampleFrames(clip, 24);
      for (const f of fr) for (const v of Object.values(f)) expect(Number.isFinite(v[0]) && Number.isFinite(v[1]), name).toBe(true);
      const a = fr[0], b = fr[fr.length - 1];
      expect(Math.abs(a.hip[0] - b.hip[0]) + Math.abs(a.hip[1] - b.hip[1]), name).toBeLessThan(0.01);
    }
  });

  it('les mouvements de force descendent lentement et poussent vite, avec le bon message', () => {
    const squat = CLIPS.squat;
    expect(squat.keys.find(k => k.phase === 'ecc')!.dur).toBeGreaterThan(squat.keys.find(k => k.phase === 'conc')!.dur!);
    const T = clipDuration(squat);
    const labels = new Set<string>();
    for (let i = 0; i < 40; i++) labels.add(phaseAt(squat, (i / 40) * T).label);
    expect(labels).toEqual(new Set(['Pousse', 'Descends']));
  });

  it("en squat chargé, le centre de gravité reste au-dessus des pieds", () => {
    for (const name of ['squat_back', 'squat_front', 'squat_goblet', 'deadlift', 'rdl']) {
      const clip = CLIPS[name];
      const load = clip.props?.[0];
      for (const f of sampleFrames(clip, 20)) {
        const c = comX(f, load ? { at: load.at as 'wristN', mass: 0.6, dx: load.offset?.[0] } : undefined);
        expect(c - f.ankleN[0], name).toBeGreaterThan(-4);
        expect(c - f.ankleN[0], name).toBeLessThan(10);
      }
    }
  });

  it('en course, le pied d’appui reste posé et recule à la vitesse du sol', () => {
    const run = CLIPS.running;
    expect(run.travel).toBeGreaterThan(0);
    const fr = sampleFrames(run, 64);
    const T = clipDuration(run);
    const v = run.travel! / T;
    const speeds: number[] = [];
    for (let i = 1; i < fr.length; i++) {
      for (const side of ['N', 'F'] as const) {
        const a0 = fr[i - 1][`ankle${side}`], a1 = fr[i][`ankle${side}`];
        if (a0[1] > 104.5 && a1[1] > 104.5) speeds.push((a1[0] - a0[0]) / (T / 64));
      }
    }
    speeds.sort((a, b) => a - b);
    const median = speeds[Math.floor(speeds.length / 2)];
    // le pied posé recule exactement à la vitesse du sol qui défile
    expect(Math.abs(median + v)).toBeLessThan(v * 0.05);
    const checked = speeds.length;
    expect(checked).toBeGreaterThan(5);
  });
});
