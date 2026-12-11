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

/** rise / fall: ballistic (gravity) — a jump decelerates on the way up and
 * accelerates on the way down, exactly like a thrown object. */
export type Ease = 'inOut' | 'out' | 'in' | 'linear' | 'rise' | 'fall';

export interface Keyframe {
  pose: Pose;
  /** seconds to reach this pose from the previous one */
  dur?: number;
  /** seconds held on this pose */
  hold?: number;
  ease?: Ease;
  /** overrides the clip pin for this key (interpolated) */
  pin?: Pin;
  /** what the transition INTO this key is: concentric (effort), eccentric
   * (controlled return), isometric hold, or plain movement */
  phase?: Phase;
  /** coaching cue shown during the transition into this key ("Pousse") */
  label?: string;
}

export type Phase = 'conc' | 'ecc' | 'iso' | 'move';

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
  /** the whole clip is a held position (plank, stretch): constant effort */
  isometric?: boolean;
  /** a face-on view helps here (knees over toes, bar level, symmetry) */
  front?: boolean;
  /** distance (rig units) the figure covers per loop: the ground scrolls
   * under the feet at that speed, the camera follows the athlete */
  travel?: number;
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

/** Without an explicit head angle, the head stays closer to vertical than
 * the trunk when leaning (eyes on the horizon), as people do. */
function stabilisedHead(t: number): number {
  if (t < -150 || t > -30) return t;
  return t + (-90 - t) * 0.4;
}

/** Forward kinematics from the hip at the origin. */
export function solve(p: Pose, view: 'side' | 'front' = 'side'): Skeleton {
  const hip: Vec = [0, 0];
  const shoulderBase = step(hip, p.t, BONES.torso);
  const shoulder = step(shoulderBase, p.t, p.sh ?? 0);
  const h = p.h ?? stabilisedHead(p.t);
  const neck = step(shoulderBase, h, BONES.neck);
  const head = step(neck, h, BONES.headR);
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
    h: lerp(a.h ?? stabilisedHead(a.t), b.h ?? stabilisedHead(b.t), t),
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
    case 'rise': return 1 - (1 - t) * (1 - t);
    case 'fall': return t * t;
    // minimum-jerk profile: the smoothest start and stop a human arm or leg makes
    default: return t * t * t * (10 - 15 * t + 6 * t * t);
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

// ── Timeline: effort and coaching cue at any time ─────────────────────────

export interface PhaseInfo {
  /** 0..1, how hard the target muscles work (drives the muscle glow) */
  effort: number;
  /** cue to display, or '' */
  label: string;
  /** seconds of the current transition, for "Descends · 2 s" */
  seconds: number;
}

const EFFORT: Record<Phase, number> = { conc: 1, ecc: 0.55, iso: 0.8, move: 0.6 };

export function phaseAt(clip: Clip, time: number): PhaseInfo {
  const total = clipDuration(clip);
  let t = ((time % total) + total) % total;
  const n = clip.keys.length;
  if (clip.isometric) return { effort: EFFORT.iso, label: clip.keys[0].label ?? '', seconds: 0 };
  for (let i = 0; i < n; i++) {
    const k = clip.keys[i];
    const dur = k.dur ?? 0.8;
    if (t < dur) {
      return { effort: EFFORT[k.phase ?? 'move'], label: k.label ?? '', seconds: dur };
    }
    t -= dur;
    const hold = k.hold ?? 0;
    if (t < hold) {
      // Holding a position: muscles stay loaded, the cue announces what comes next.
      const next = clip.keys[(i + 1) % n];
      const e = k.phase === 'conc' ? 0.75 : k.phase === 'ecc' ? 0.65 : EFFORT[k.phase ?? 'move'];
      return { effort: e, label: next.label ?? '', seconds: next.dur ?? 0.8 };
    }
    t -= hold;
  }
  return { effort: 0.6, label: '', seconds: 0 };
}

export function sampleEffort(clip: Clip, frames = 48): number[] {
  const total = clipDuration(clip);
  const out: number[] = [];
  for (let i = 0; i <= frames; i++) out.push(phaseAt(clip, (i / frames) * total).effort);
  return out;
}

// ── Front view, projected from the side view ──────────────────────────────
// Side clips describe motion in the sagittal plane: x = forward, y = up.
// Seen from the front, each joint keeps its height and sits at a fixed
// lateral offset (limbs move in parallel planes), so any side clip can be
// shown face-on without authoring it twice. `depth` (the forward x) is
// returned per joint so the renderer can draw the nearest parts last.

const LATERAL: Record<keyof Skeleton, number> = {
  hip: 0, shoulder: 0, neck: 0, head: 0,
  shoulderN: 8.5, shoulderF: -8.5, hipN: 5, hipF: -5,
  elbowN: 10, wristN: 10.5, elbowF: -10, wristF: -10.5,
  kneeN: 5.5, ankleN: 5.5, toeN: 6, kneeF: -5.5, ankleF: -5.5, toeF: -6,
};

export function projectFront(s: Skeleton, cx: number): { sk: Skeleton; depth: Record<keyof Skeleton, number> } {
  const sk = {} as Skeleton;
  const depth = {} as Record<keyof Skeleton, number>;
  for (const k of Object.keys(s) as (keyof Skeleton)[]) {
    sk[k] = [cx + LATERAL[k], s[k][1]];
    depth[k] = s[k][0];
  }
  return { sk, depth };
}

// ── Top view, for exercises done lying or on all fours ───────────────────
// Seen face-on, a lying body collapses into a blob. From above, x stays
// along the body and the lateral offset becomes the screen height. A small
// share of the real height is kept (slightly oblique camera) so that a bar
// pushed up or hips lifted still show some movement.

const OBLIQUE = 0.45;

export function projectTop(s: Skeleton, cy: number, yRef: number): Skeleton {
  const sk = {} as Skeleton;
  for (const k of Object.keys(s) as (keyof Skeleton)[]) {
    sk[k] = [s[k][0], cy + LATERAL[k] * 1.1 + (s[k][1] - yRef) * OBLIQUE];
  }
  return sk;
}

// ── Side view, projected from a clip authored face-on ────────────────────
// Lateral raises, shrugs, pulldowns are written facing the camera. Seen from
// the side, joints keep their height; the sideways reach turns into a small
// forward offset so the arms do not vanish behind the body.

export function projectSide(s: Skeleton, cx: number): Skeleton {
  const sk = {} as Skeleton;
  for (const k of Object.keys(s) as (keyof Skeleton)[]) {
    const lat = Math.abs(s[k][0] - cx);
    const avant = k === 'toeN' || k === 'toeF' ? 5 : 0;
    sk[k] = [cx + avant + Math.max(0, lat - Math.abs(LATERAL[k])) * 0.35, s[k][1]];
  }
  return sk;
}

/** Angle of the torso from vertical, in degrees, at its most upright moment. */
export function torsoMostUpright(frames: Skeleton[]): number {
  let min = 90;
  for (const f of frames) {
    const dx = f.shoulder[0] - f.hip[0], dy = f.shoulder[1] - f.hip[1];
    // Épaules sous les hanches (tête en bas, chien tête en bas) : pas debout.
    if (dy >= 0) continue;
    min = Math.min(min, Math.abs((Math.atan2(Math.abs(dx), Math.abs(dy)) * 180) / Math.PI));
  }
  return min;
}

/** Second camera offered for every movement: face-on for clips written in
 * profile with the athlete upright at some point, top view for those done
 * lying or on all fours, profile for clips written face-on. */
export function secondView(clip: Clip): 'front' | 'top' | 'profil' {
  if ((clip.view ?? 'side') === 'front') return 'profil';
  const angle = torsoMostUpright(sampleFrames(clip, 24));
  // Sans sol (presse à cuisses, extension lombaire), un buste à 45° se lit
  // mal de face : on passe plus tôt à la vue de dessus.
  return angle <= (clip.ground === false ? 40 : 50) ? 'front' : 'top';
}

/** Kept for older callers: every clip now has a second view. */
export function canShowFront(clip: Clip): boolean {
  return secondView(clip) === 'front';
}

// ── Inverse kinematics and balance ────────────────────────────────────────

/** Two-bone IK: angles [proximal, distal] so that the chain from `root`
 * reaches `target`. bend = +1 puts the middle joint forward (knee),
 * −1 backward (elbow on all fours). */
export function ik2(root: Vec, target: Vec, l1: number, l2: number, bend: 1 | -1): [number, number] {
  const dx = target[0] - root[0], dy = target[1] - root[1];
  const d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
  const phi = Math.atan2(dy, dx);
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)));
  const a1 = phi - bend * Math.acos(cosA);
  const mid: Vec = [root[0] + Math.cos(a1) * l1, root[1] + Math.sin(a1) * l1];
  const a2 = Math.atan2(target[1] - mid[1], target[0] - mid[0]);
  return [(a1 * 180) / Math.PI, (a2 * 180) / Math.PI];
}

// Segment masses (fraction of body mass, Dempster) and their centre along the bone.
const MASS: [keyof Skeleton, keyof Skeleton, number, number][] = [
  ['hip', 'shoulder', 0.497, 0.5], ['neck', 'head', 0.081, 0.6],
  ['shoulderN', 'elbowN', 0.028, 0.44], ['elbowN', 'wristN', 0.022, 0.5],
  ['shoulderF', 'elbowF', 0.028, 0.44], ['elbowF', 'wristF', 0.022, 0.5],
  ['hipN', 'kneeN', 0.1, 0.43], ['kneeN', 'ankleN', 0.0465, 0.43], ['ankleN', 'toeN', 0.0145, 0.5],
  ['hipF', 'kneeF', 0.1, 0.43], ['kneeF', 'ankleF', 0.0465, 0.43], ['ankleF', 'toeF', 0.0145, 0.5],
];

/** Horizontal centre of mass of body + carried load (load given as a joint
 * and a mass relative to the body). */
export function comX(s: Skeleton, load?: { at: keyof Skeleton; mass: number; dx?: number }): number {
  let m = 0, x = 0;
  for (const [a, b, w, f] of MASS) { x += w * (s[a][0] + (s[b][0] - s[a][0]) * f); m += w; }
  if (load) { x += load.mass * (s[load.at][0] + (load.dx ?? 0)); m += load.mass; }
  return x / m;
}

/** Leans the trunk (and nothing else) until the centre of mass sits over the
 * feet: a loaded squat or a deadlift is only possible that way. Returns the
 * pose unchanged when it is already balanced. */
export function balancePose(pose: Pose, load?: { at: keyof Skeleton; mass: number; dx?: number }): Pose {
  const s0 = solve(pose);
  const ankle = s0.ankleN[0];
  const lo = ankle - 1.5, hi = ankle + 6, target = ankle + 2.5;
  const c0 = comX(s0, load);
  if (c0 >= lo && c0 <= hi) return pose;
  const f = (t: number) => comX(solve({ ...pose, t, h: pose.h === undefined ? undefined : pose.h + (t - pose.t) * 0.6 }), load) - target;
  let a = pose.t - 25, b = pose.t + 25;
  if (f(a) * f(b) > 0) return pose;
  for (let i = 0; i < 28; i++) {
    const mid = (a + b) / 2;
    if (f(a) * f(mid) <= 0) b = mid; else a = mid;
  }
  const t = (a + b) / 2;
  return { ...pose, t, h: pose.h === undefined ? undefined : pose.h + (t - pose.t) * 0.6 };
}
