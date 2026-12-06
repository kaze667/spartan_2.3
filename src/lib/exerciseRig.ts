// ─────────────────────────────────────────────────────────────────────────────
// EXERCISE RIG — articulated figure for the exercise animations (Dec. 2026).
//
// The previous pictograms morphed straight lines between two poses: limbs
// had no elbow/knee (one segment per limb), changed LENGTH during the
// movement, feet slid on the floor, and every motion was a plain A↔B
// pendulum. This rig is a real skeleton:
//   • fixed bone lengths, poses given as segment ANGLES (forward kinematics),
//     so limbs stay rigid and joints move on natural arcs;
//   • a "pin" keeps a chosen joint fixed (feet on the floor during a squat,
//     hands on the bar during a pull-up, hips on the bench...);
//   • several keyframes per clip with holds and easing (a burpee is 6 poses,
//     not 2);
//   • near limbs drawn solid, far limbs dimmed for depth, plus equipment
//     (bar plates, dumbbells, kettlebell, bench, pull-up bar, cable...).
// Frames are sampled once and played with SMIL (no JS per frame).
//
// Conventions: side view, figure faces RIGHT, canvas 100 × 120, ground at
// y = 110. Angles in degrees, screen space: 0 = right, 90 = down, -90 = up,
// 180 = left. "N" = near side (towards the viewer), "F" = far side.
// A 'front' view draws the figure facing the viewer: the near limbs are the
// figure's left side (screen right) and the far limbs are mirrored.
// ─────────────────────────────────────────────────────────────────────────────

export type Vec = [number, number];

export const BONES = {
  torso: 29,
  neck: 4,
  headR: 7,
  upperArm: 15,
  foreArm: 14,
  thigh: 20,
  shin: 19,
  foot: 7,
};

export const GROUND_Y = 110;

export interface Pose {
  /** hip → shoulder */
  t: number;
  /** neck → head (defaults to t) */
  h?: number;
  /** near arm [upper, fore] */
  aN: [number, number];
  /** far arm [upper, fore] (defaults to near arm + a few degrees) */
  aF?: [number, number];
  /** near leg [thigh, shin, foot] */
  lN: [number, number, number];
  /** far leg (defaults to near leg) */
  lF?: [number, number, number];
  /** shoulder elevation along the torso (shrugs), in units */
  sh?: number;
  /** extra translation applied after pinning (jumps, travelling) */
  dx?: number;
  dy?: number;
}

export type JointName =
  | 'hip' | 'shoulder' | 'head' | 'shoulderN' | 'shoulderF' | 'hipN' | 'hipF'
  | 'elbowN' | 'wristN' | 'elbowF' | 'wristF'
  | 'kneeN' | 'ankleN' | 'toeN' | 'kneeF' | 'ankleF' | 'toeF';

export interface Pin {
  joint: JointName;
  at: Vec;
}

export type Ease = 'inOut' | 'out' | 'in' | 'linear';

export interface Keyframe {
  pose: Pose;
  /** seconds to reach this pose from the previous one */
  dur?: number;
  /** seconds held on this pose */
  hold?: number;
  ease?: Ease;
  /** overrides the clip pin for this key (interpolated) */
  pin?: Pin;
}

export type PropKind =
  | 'plate' | 'dumbbell' | 'kettlebell' | 'medball' | 'sandbag' | 'bell_chest'
  | 'bar_back' | 'bar_front' | 'disc_small' | 'footplate';

export interface AttachedProp {
  kind: PropKind;
  /** joint it follows (for dumbbells: both wrists are drawn when `both`) */
  at: JointName;
  offset?: Vec;
  both?: boolean;
}

export type StaticProp =
  | { kind: 'bar'; at: Vec }                       // pull-up bar (end view)
  | { kind: 'bench'; from: Vec; to: Vec }          // flat/incline bench pad
  | { kind: 'box'; x: number; w: number; h: number }
  | { kind: 'parallels'; at: Vec }                 // dip bars (end view)
  | { kind: 'pulley'; at: Vec; to: JointName }     // cable from a fixed point to a joint
  | { kind: 'band'; at: Vec; to: JointName }
  | { kind: 'rope'; at: Vec; to: JointName }       // battle rope
  | { kind: 'seat'; at: Vec; w: number }
  | { kind: 'pad'; from: Vec; to: Vec }            // machine pad / backrest
  | { kind: 'wheel'; at: Vec; r: number }
  | { kind: 'bag'; at: Vec }                       // punching bag
  | { kind: 'sled'; at: Vec }
  | { kind: 'ladder' }
  | { kind: 'mat' };

export interface Clip {
  view?: 'side' | 'front';
  keys: Keyframe[];
  pin: Pin;
  props?: AttachedProp[];
  statics?: StaticProp[];
  ground?: boolean;
  /** attaches a prop to a joint relative position for statics like pulley */
}

export interface Skeleton {
  hip: Vec; shoulder: Vec; neck: Vec; head: Vec;
  shoulderN: Vec; shoulderF: Vec; hipN: Vec; hipF: Vec;
  elbowN: Vec; wristN: Vec; elbowF: Vec; wristF: Vec;
  kneeN: Vec; ankleN: Vec; toeN: Vec; kneeF: Vec; ankleF: Vec; toeF: Vec;
}

const rad = (d: number) => (d * Math.PI) / 180;
const step = (p: Vec, angle: number, len: number): Vec => [p[0] + Math.cos(rad(angle)) * len, p[1] + Math.sin(rad(angle)) * len];

function farArm(p: Pose): [number, number] {
  return p.aF ?? [p.aN[0] + 4, p.aN[1] + 4];
}
function farLeg(p: Pose): [number, number, number] {
  return p.lF ?? [p.lN[0], p.lN[1], p.lN[2]];
}

/** Forward kinematics from the hip at the origin. */
export function solve(p: Pose, view: 'side' | 'front' = 'side'): Skeleton {
  const hip: Vec = [0, 0];
  const shoulderBase = step(hip, p.t, BONES.torso);
  const shoulder = step(shoulderBase, p.t, p.sh ?? 0);
  const neck = step(shoulderBase, p.h ?? p.t, BONES.neck);
  const head = step(neck, p.h ?? p.t, BONES.headR);
  const [uF, fF] = farArm(p);
  const [thF, shF, ftF] = farLeg(p);

  if (view === 'front') {
    // Front view: shoulders and hips get a width; far limbs are mirrored.
    const sW = 8, hW = 5;
    const perp = p.t + 90; // to the figure's left (screen right) when upright
    const shoulderN = step(shoulder, perp, sW), shoulderF = step(shoulder, perp + 180, sW);
    const hpN = step(hip, perp, hW), hpF = step(hip, perp + 180, hW);
    const mirror = (a: number) => 180 - a;
    const elbowN = step(shoulderN, p.aN[0], BONES.upperArm);
    const wristN = step(elbowN, p.aN[1], BONES.foreArm);
    const elbowF = step(shoulderF, mirror(uF), BONES.upperArm);
    const wristF = step(elbowF, mirror(fF), BONES.foreArm);
    const kneeN = step(hpN, p.lN[0], BONES.thigh);
    const ankleN = step(kneeN, p.lN[1], BONES.shin);
    const toeN = step(ankleN, p.lN[2], BONES.foot * 0.6);
    const kneeF = step(hpF, mirror(thF), BONES.thigh);
    const ankleF = step(kneeF, mirror(shF), BONES.shin);
    const toeF = step(ankleF, mirror(ftF), BONES.foot * 0.6);
    return { hip, shoulder, neck, head, shoulderN, shoulderF, hipN: hpN, hipF: hpF, elbowN, wristN, elbowF, wristF, kneeN, ankleN, toeN, kneeF, ankleF, toeF };
  }

  const elbowN = step(shoulder, p.aN[0], BONES.upperArm);
  const wristN = step(elbowN, p.aN[1], BONES.foreArm);
  const elbowF = step(shoulder, uF, BONES.upperArm);
  const wristF = step(elbowF, fF, BONES.foreArm);
  const kneeN = step(hip, p.lN[0], BONES.thigh);
  const ankleN = step(kneeN, p.lN[1], BONES.shin);
  const toeN = step(ankleN, p.lN[2], BONES.foot);
  const kneeF = step(hip, thF, BONES.thigh);
  const ankleF = step(kneeF, shF, BONES.shin);
  const toeF = step(ankleF, ftF, BONES.foot);
  return { hip, shoulder, neck, head, shoulderN: shoulder, shoulderF: shoulder, hipN: hip, hipF: hip, elbowN, wristN, elbowF, wristF, kneeN, ankleN, toeN, kneeF, ankleF, toeF };
}

function translate(s: Skeleton, d: Vec): Skeleton {
  const out = {} as Skeleton;
  for (const k of Object.keys(s) as (keyof Skeleton)[]) out[k] = [s[k][0] + d[0], s[k][1] + d[1]];
  return out;
}

function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }
function lerpTuple<T extends number[]>(a: T, b: T, t: number): T {
  return a.map((v, i) => lerp(v, b[i], t)) as T;
}

function lerpPose(a: Pose, b: Pose, t: number): Pose {
  return {
    t: lerp(a.t, b.t, t),
    h: lerp(a.h ?? a.t, b.h ?? b.t, t),
    aN: lerpTuple(a.aN, b.aN, t),
    aF: lerpTuple(farArm(a), farArm(b), t),
    lN: lerpTuple(a.lN, b.lN, t),
    lF: lerpTuple(farLeg(a), farLeg(b), t),
    sh: lerp(a.sh ?? 0, b.sh ?? 0, t),
    dx: lerp(a.dx ?? 0, b.dx ?? 0, t),
    dy: lerp(a.dy ?? 0, b.dy ?? 0, t),
  };
}

function ease(kind: Ease, t: number): number {
  switch (kind) {
    case 'linear': return t;
    case 'in': return t * t * t;
    case 'out': return 1 - Math.pow(1 - t, 3);
    default: return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }
}

export function clipDuration(clip: Clip): number {
  return clip.keys.reduce((s, k) => s + (k.dur ?? 0.8) + (k.hold ?? 0), 0);
}

/** Pose + pin at time `time` (seconds, looping). Key 0 is reached from the
 * last key, so every clip loops seamlessly. */
function sample(clip: Clip, time: number): { pose: Pose; pin: Pin } {
  const total = clipDuration(clip);
  let t = ((time % total) + total) % total;
  const n = clip.keys.length;
  for (let i = 0; i < n; i++) {
    const k = clip.keys[i];
    const prev = clip.keys[(i - 1 + n) % n];
    const dur = k.dur ?? 0.8;
    const pinPrev = prev.pin ?? clip.pin;
    const pinCur = k.pin ?? clip.pin;
    if (t < dur) {
      const e = ease(k.ease ?? 'inOut', dur > 0 ? t / dur : 1);
      return {
        pose: lerpPose(prev.pose, k.pose, e),
        pin: { joint: pinCur.joint, at: [lerp(pinPrev.at[0], pinCur.at[0], e), lerp(pinPrev.at[1], pinCur.at[1], e)] },
      };
    }
    t -= dur;
    const hold = k.hold ?? 0;
    if (t < hold) return { pose: k.pose, pin: pinCur };
    t -= hold;
  }
  return { pose: clip.keys[0].pose, pin: clip.keys[0].pin ?? clip.pin };
}

function placed(pose: Pose, pin: Pin, view: 'side' | 'front'): Skeleton {
  const s = solve(pose, view);
  const j = s[pin.joint];
  return translate(s, [pin.at[0] - j[0] + (pose.dx ?? 0), pin.at[1] - j[1] + (pose.dy ?? 0)]);
}

/** Samples the clip into evenly spaced frames (last frame = first frame). */
export function sampleFrames(clip: Clip, frames = 48): Skeleton[] {
  const total = clipDuration(clip);
  const view = clip.view ?? 'side';
  const out: Skeleton[] = [];
  for (let i = 0; i <= frames; i++) {
    const { pose, pin } = sample(clip, (i / frames) * total);
    out.push(placed(pose, pin, view));
  }
  return out;
}

/** The single most representative frame (used for reduced motion). */
export function representativeFrame(clip: Clip): Skeleton {
  const view = clip.view ?? 'side';
  const idx = Math.min(1, clip.keys.length - 1);
  const k = clip.keys[idx];
  return placed(k.pose, k.pin ?? clip.pin, view);
}
