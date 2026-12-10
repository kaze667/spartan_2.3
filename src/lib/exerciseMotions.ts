// ─────────────────────────────────────────────────────────────────────────────
// EXERCISE MOTIONS — one clip per visually distinct movement, authored as
// keyframed joint angles on the articulated rig (exerciseRig.ts). Conventions
// recap: side view facing right, 0° = right, 90° = down, -90° = up.
// ─────────────────────────────────────────────────────────────────────────────

import type { Clip, Pose, Pin, Keyframe, Ease } from './exerciseRig';
import { ik2, balancePose, BONES } from './exerciseRig';
import { getMovementPatternName } from './exerciseDatabase';

const FEET: Pin = { joint: 'ankleN', at: [48, 105] };
const LEGS_STRAIGHT: [number, number, number] = [90, 90, 0];

const stand = (over: Partial<Pose> = {}): Pose => ({ t: -90, aN: [92, 92], lN: LEGS_STRAIGHT, ...over });
const k = (pose: Pose, dur = 0.8, hold = 0, extra: Partial<Keyframe> = {}): Keyframe => ({ pose, dur, hold, ...extra });
const swing = (a: Pose, b: Pose, durA = 0.9, durB = 0.9, holdA = 0.15, holdB = 0.15): Keyframe[] => [k(a, durA, holdA), k(b, durB, holdB)];

export const CLIPS: Record<string, Clip> = {
  // ── Squats ────────────────────────────────────────────────────────────
  squat: {
    pin: FEET,
    keys: swing(
      stand({ aN: [70, 70], aF: [74, 74] }),
      { t: -56, aN: [-4, -4], aF: [0, 0], lN: [12, 112, 0] },
      0.9, 1.0, 0.2, 0.15,
    ),
  },
  squat_back: {
    pin: FEET,
    props: [{ kind: 'bar_back', at: 'shoulder', offset: [-6, -2] }],
    keys: swing(
      stand({ aN: [135, -62], aF: [138, -58] }),
      { t: -54, aN: [171, -26], aF: [174, -22], lN: [14, 112, 0] },
      1.0, 1.1, 0.2, 0.15,
    ),
  },
  squat_front: {
    pin: FEET,
    props: [{ kind: 'bar_front', at: 'wristN', offset: [3, 1] }],
    keys: swing(
      stand({ aN: [-12, -165], aF: [-9, -162] }),
      { t: -66, aN: [12, -141], aF: [15, -138], lN: [8, 115, 0] },
      1.0, 1.1, 0.2, 0.15,
    ),
  },
  squat_goblet: {
    pin: FEET,
    props: [{ kind: 'bell_chest', at: 'wristN', offset: [3, 1] }],
    keys: swing(
      stand({ aN: [78, -82], aF: [82, -78] }),
      { t: -60, aN: [100, -55], aF: [104, -51], lN: [10, 114, 0] },
      1.0, 1.1, 0.2, 0.15,
    ),
  },
  squat_overhead: {
    pin: FEET,
    props: [{ kind: 'plate', at: 'wristN' }],
    keys: swing(
      stand({ aN: [-96, -96], aF: [-93, -93] }),
      { t: -64, aN: [-104, -104], aF: [-101, -101], lN: [10, 114, 0] },
      1.0, 1.1, 0.2, 0.15,
    ),
  },
  squat_machine: {
    pin: FEET,
    statics: [{ kind: 'pad', from: [30, 30], to: [30, 70] }],
    keys: swing(
      stand({ aN: [100, -75], aF: [103, -72] }),
      { t: -70, aN: [120, -55], aF: [123, -52], lN: [8, 115, 0] },
      1.0, 1.1, 0.2, 0.15,
    ),
  },
  leg_press: {
    pin: { joint: 'hip', at: [44, 88] },
    ground: false,
    statics: [
      { kind: 'pad', from: [46, 92], to: [22, 68] },
      { kind: 'seat', at: [40, 94], w: 18 },
    ],
    props: [{ kind: 'footplate', at: 'ankleN', offset: [3, -1] }],
    keys: swing(
      { t: -135, h: -128, aN: [70, 40], lN: [-72, 10, -80], lF: [-68, 12, -78] },
      { t: -135, h: -128, aN: [70, 40], lN: [-38, -40, -130], lF: [-36, -38, -128] },
      1.0, 1.0, 0.15, 0.2,
    ),
  },
  squat_jump: {
    pin: FEET,
    keys: [
      k(stand({ aN: [80, 80] }), 0.6, 0.1),
      k({ t: -52, aN: [130, 120], aF: [134, 124], lN: [16, 112, 0] }, 0.55, 0.05),
      k(stand({ aN: [-95, -95], aF: [-92, -92], lN: [92, 94, 55], dy: -10 }), 0.3, 0.06, { ease: 'out' }),
      k({ t: -62, aN: [20, 20], aF: [24, 24], lN: [22, 108, 0] }, 0.35, 0.1, { ease: 'in' }),
    ],
  },
  pistol: {
    pin: FEET,
    keys: swing(
      stand({ aN: [70, 70], lF: [55, 70, -20] }),
      { t: -48, aN: [-6, -6], aF: [-2, -2], lN: [4, 118, 0], lF: [-6, -6, -60] },
      1.1, 1.2, 0.2, 0.2,
    ),
  },
  lunge: {
    pin: { joint: 'ankleN', at: [62, 105] },
    keys: swing(
      { t: -88, aN: [96, 96], lN: [75, 100, 0], lF: [112, 118, 62] },
      { t: -86, aN: [95, 95], lN: [2, 92, 0], lF: [100, 172, 28] },
      0.9, 1.0, 0.15, 0.2,
    ),
  },
  lunge_db: {
    pin: { joint: 'ankleN', at: [62, 105] },
    props: [{ kind: 'dumbbell', at: 'wristN', both: true }],
    keys: swing(
      { t: -88, aN: [92, 92], lN: [75, 100, 0], lF: [112, 118, 62] },
      { t: -86, aN: [92, 92], lN: [2, 92, 0], lF: [100, 172, 28] },
      0.9, 1.0, 0.15, 0.2,
    ),
  },
  lunge_jump: {
    pin: { joint: 'hip', at: [50, 86] },
    keys: [
      k({ t: -86, aN: [60, 80], aF: [130, 100], lN: [2, 92, 0], lF: [100, 172, 28] }, 0.45, 0.08),
      k({ t: -90, aN: [100, 80], aF: [100, 80], lN: [80, 95, 30], lF: [100, 95, 40] }, 0.3, 0.04, { pin: { joint: 'hip', at: [50, 64] }, ease: 'out' }),
      k({ t: -86, aN: [130, 100], aF: [60, 80], lN: [100, 172, 28], lF: [2, 92, 0] }, 0.3, 0.08, { ease: 'in' }),
      k({ t: -90, aN: [100, 80], aF: [100, 80], lN: [100, 95, 40], lF: [80, 95, 30] }, 0.45, 0.04, { pin: { joint: 'hip', at: [50, 64] }, ease: 'out' }),
    ],
  },
  step_up: {
    pin: { joint: 'ankleN', at: [62, 97] },
    statics: [{ kind: 'box', x: 52, w: 30, h: 12 }],
    keys: swing(
      { t: -80, aN: [110, 110], aF: [70, 70], lN: [18, 102, 0], lF: [115, 120, 40] },
      { t: -90, aN: [70, 70], aF: [110, 110], lN: LEGS_STRAIGHT, lF: [20, 100, 10] },
      0.9, 0.9, 0.15, 0.3,
    ),
  },

  // ── Hinge ─────────────────────────────────────────────────────────────
  deadlift: {
    pin: { joint: 'ankleN', at: [46, 105] },
    props: [{ kind: 'plate', at: 'wristN', offset: [0, 2] }],
    keys: swing(
      { t: -40, h: -30, aN: [94, 94], aF: [96, 96], lN: [48, 108, 0] },
      stand({ aN: [92, 92], aF: [94, 94] }),
      0.9, 1.0, 0.25, 0.3,
    ),
  },
  rdl: {
    pin: { joint: 'ankleN', at: [46, 105] },
    props: [{ kind: 'plate', at: 'wristN' }],
    keys: swing(
      stand({ aN: [92, 92], aF: [94, 94], lN: [86, 96, 0] }),
      // hips pushed back, arms vertical: the bar stays close to the legs
      { t: -30, h: -24, aN: [102, 102], aF: [104, 104], lN: [48, 98, 0] },
      1.0, 1.2, 0.2, 0.15,
    ),
  },
  rdl_db: {
    pin: { joint: 'ankleN', at: [46, 105] },
    props: [{ kind: 'dumbbell', at: 'wristN', both: true }],
    keys: swing(
      stand({ aN: [92, 92], aF: [94, 94], lN: [86, 96, 0] }),
      // hips pushed back, arms vertical: the bar stays close to the legs
      { t: -30, h: -24, aN: [102, 102], aF: [104, 104], lN: [48, 98, 0] },
      1.0, 1.2, 0.2, 0.15,
    ),
  },
  good_morning: {
    pin: { joint: 'ankleN', at: [46, 105] },
    props: [{ kind: 'bar_back', at: 'shoulder', offset: [-6, -2] }],
    keys: swing(
      stand({ aN: [135, -62], aF: [138, -58], lN: [86, 96, 0] }),
      { t: -14, aN: [211, 14], aF: [214, 18], lN: [64, 98, 0] },
      1.0, 1.2, 0.2, 0.15,
    ),
  },
  single_leg_rdl: {
    pin: FEET,
    props: [{ kind: 'dumbbell', at: 'wristN' }],
    keys: swing(
      stand({ aN: [92, 92], lN: [88, 94, 0], lF: [95, 100, 20] }),
      { t: -8, aN: [92, 92], aF: [96, 96], lN: [80, 98, 0], lF: [175, 175, 100] },
      1.1, 1.2, 0.2, 0.25,
    ),
  },
  kb_swing: {
    pin: FEET,
    props: [{ kind: 'kettlebell', at: 'wristN' }],
    keys: [
      k({ t: -28, aN: [120, 120], aF: [124, 124], lN: [52, 104, 0] }, 0.45, 0.05),
      k(stand({ aN: [2, 2], aF: [6, 6] }), 0.35, 0.12, { ease: 'out' }),
      k({ t: -40, aN: [95, 95], aF: [98, 98], lN: [55, 102, 0] }, 0.35, 0, { ease: 'in' }),
    ],
  },
  hip_thrust: {
    pin: { joint: 'ankleN', at: [74, 105] },
    statics: [{ kind: 'bench', from: [12, 88], to: [34, 88] }],
    props: [{ kind: 'plate', at: 'hip', offset: [0, -7] }],
    keys: swing(
      { t: 208, h: 214, aN: [28, 28], aF: [30, 30], lN: [-35, 95, 0] },
      { t: 180, h: 190, aN: [0, 0], aF: [2, 2], lN: [0, 90, 0] },
      0.9, 0.8, 0.15, 0.45,
    ),
  },
  glute_bridge: {
    pin: { joint: 'ankleN', at: [74, 105] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: 180, h: 180, aN: [8, 4], aF: [10, 6], lN: [-40, 75, 0] },
      { t: 151, h: 160, aN: [-10, 8], aF: [-8, 10], lN: [-10, 100, 0] },
      0.9, 0.8, 0.15, 0.45,
    ),
  },
  back_extension: {
    pin: { joint: 'hip', at: [50, 64] },
    ground: false,
    statics: [{ kind: 'pad', from: [54, 66], to: [62, 74] }, { kind: 'pad', from: [16, 106], to: [26, 98] }],
    keys: swing(
      { t: 100, h: 108, aN: [250, 370], aF: [252, 372], lN: [135, 135, 45] },
      { t: -45, h: -40, aN: [105, 225], aF: [107, 227], lN: [135, 135, 45] },
      1.0, 0.9, 0.15, 0.45,
    ),
  },

  // ── Pressing ──────────────────────────────────────────────────────────
  bench_press: {
    pin: { joint: 'hip', at: [62, 79] },
    statics: [{ kind: 'bench', from: [24, 80], to: [66, 80] }],
    props: [{ kind: 'plate', at: 'wristN' }],
    keys: swing(
      { t: 180, h: 182, aN: [-90, -90], aF: [-88, -88], lN: [40, 95, 0] },
      { t: 180, h: 182, aN: [-140, -50], aF: [-138, -48], lN: [40, 95, 0] },
      0.8, 1.1, 0.2, 0.15,
    ),
  },
  bench_press_db: {
    pin: { joint: 'hip', at: [62, 79] },
    statics: [{ kind: 'bench', from: [24, 80], to: [66, 80] }],
    props: [{ kind: 'dumbbell', at: 'wristN', both: true }],
    keys: swing(
      { t: 180, h: 182, aN: [-90, -90], aF: [-88, -88], lN: [40, 95, 0] },
      { t: 180, h: 182, aN: [-145, -60], aF: [-143, -58], lN: [40, 95, 0] },
      0.8, 1.1, 0.2, 0.15,
    ),
  },
  incline_press: {
    pin: { joint: 'hip', at: [58, 82] },
    statics: [{ kind: 'bench', from: [58, 84], to: [32, 60] }],
    props: [{ kind: 'plate', at: 'wristN' }],
    keys: swing(
      { t: -140, h: -130, aN: [-72, -72], aF: [-70, -70], lN: [5, 95, 0] },
      { t: -140, h: -130, aN: [-180, -60], aF: [-178, -58], lN: [5, 95, 0] },
      0.8, 1.1, 0.2, 0.15,
    ),
  },
  chest_fly: {
    pin: { joint: 'hip', at: [62, 79] },
    statics: [{ kind: 'bench', from: [24, 80], to: [66, 80] }],
    props: [{ kind: 'dumbbell', at: 'wristN', both: true }],
    keys: swing(
      { t: 180, h: 182, aN: [-90, -82], aF: [-88, -80], lN: [40, 95, 0] },
      { t: 180, h: 182, aN: [-170, -150], aF: [-10, -30], lN: [40, 95, 0] },
      0.9, 1.1, 0.2, 0.15,
    ),
  },
  pushup: {
    pin: { joint: 'wristN', at: [70, 108] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -23, h: -18, aN: [90, 90], aF: [91, 91], lN: [157, 157, 70] },
      { t: -10, h: -4, aN: [170, 80], aF: [171, 81], lN: [170, 170, 70] },
      0.8, 1.0, 0.15, 0.1,
    ),
  },
  pushup_knees: {
    pin: { joint: 'wristN', at: [70, 108] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -35, h: -30, aN: [90, 90], aF: [91, 91], lN: [149, 180, 200] },
      { t: -18, h: -12, aN: [170, 80], aF: [171, 81], lN: [163, 185, 205] },
      0.8, 1.0, 0.15, 0.1,
    ),
  },
  pushup_incline: {
    pin: { joint: 'wristN', at: [80, 86] },
    statics: [{ kind: 'box', x: 74, w: 18, h: 24 }],
    keys: swing(
      { t: -40, h: -34, aN: [90, 90], aF: [91, 91], lN: [140, 140, 70] },
      { t: -30, h: -24, aN: [160, 75], aF: [161, 76], lN: [150, 150, 70] },
      0.8, 1.0, 0.15, 0.1,
    ),
  },
  pushup_decline: {
    pin: { joint: 'wristN', at: [76, 108] },
    statics: [{ kind: 'box', x: 2, w: 18, h: 18 }],
    keys: swing(
      { t: -10, h: -4, aN: [90, 90], aF: [91, 91], lN: [170, 170, 70] },
      { t: 2, h: 8, aN: [170, 80], aF: [171, 81], lN: [182, 182, 70] },
      0.8, 1.0, 0.15, 0.1,
    ),
  },
  pike_pushup: {
    pin: { joint: 'wristN', at: [70, 108] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: 45, h: 55, aN: [45, 45], aF: [46, 46], lN: [105, 105, 80] },
      { t: 40, h: 75, aN: [135, 5], aF: [136, 6], lN: [132, 132, 90] },
      0.8, 1.0, 0.15, 0.1,
    ),
  },
  dip: {
    pin: { joint: 'wristN', at: [56, 62] },
    ground: false,
    statics: [{ kind: 'parallels', at: [56, 64] }],
    keys: swing(
      { t: -84, aN: [96, 90], aF: [98, 92], lN: [100, 140, 80], lF: [96, 136, 76] },
      { t: -70, aN: [178, 72], aF: [180, 74], lN: [100, 140, 80], lF: [96, 136, 76] },
      0.8, 1.0, 0.15, 0.1,
    ),
  },
  overhead_press: {
    pin: FEET,
    props: [{ kind: 'plate', at: 'wristN' }],
    keys: swing(
      stand({ aN: [70, -110], aF: [73, -107] }),
      stand({ t: -92, aN: [-90, -90], aF: [-88, -88] }),
      0.9, 0.8, 0.2, 0.25,
    ),
  },
  overhead_press_db: {
    pin: FEET,
    props: [{ kind: 'dumbbell', at: 'wristN', both: true }],
    keys: swing(
      stand({ aN: [60, -100], aF: [63, -97] }),
      stand({ t: -92, aN: [-92, -92], aF: [-89, -89] }),
      0.9, 0.8, 0.2, 0.25,
    ),
  },
  seated_press: {
    pin: { joint: 'hip', at: [44, 82] },
    ground: false,
    statics: [{ kind: 'seat', at: [44, 86], w: 18 }, { kind: 'pad', from: [38, 84], to: [38, 50] }],
    props: [{ kind: 'dumbbell', at: 'wristN', both: true }],
    keys: swing(
      { t: -92, aN: [60, -100], aF: [63, -97], lN: [0, 90, 0] },
      { t: -92, aN: [-92, -92], aF: [-89, -89], lN: [0, 90, 0] },
      0.9, 0.8, 0.2, 0.25,
    ),
  },
  landmine_press: {
    pin: FEET,
    props: [{ kind: 'disc_small', at: 'wristN' }],
    statics: [{ kind: 'band', at: [10, 108], to: 'wristN' }],
    keys: swing(
      stand({ t: -84, aN: [80, -120], lF: [105, 100, 10] }),
      stand({ t: -80, aN: [-40, -40], lF: [105, 100, 10] }),
      0.9, 0.8, 0.15, 0.2,
    ),
  },
  lateral_raise: {
    view: 'front',
    pin: FEET,
    props: [{ kind: 'dumbbell', at: 'wristN', both: true }],
    keys: swing(
      stand({ aN: [84, 86], lN: [88, 90, 0] }),
      stand({ aN: [-4, 2], lN: [88, 90, 0] }),
      0.9, 0.8, 0.15, 0.25,
    ),
  },
  front_raise: {
    pin: FEET,
    props: [{ kind: 'dumbbell', at: 'wristN', both: true }],
    keys: swing(
      stand({ aN: [88, 88], aF: [92, 92] }),
      stand({ aN: [-6, -6], aF: [88, 88] }),
      0.9, 0.8, 0.15, 0.25,
    ),
  },
  shrug: {
    view: 'front',
    pin: FEET,
    props: [{ kind: 'dumbbell', at: 'wristN', both: true }],
    keys: swing(
      stand({ aN: [88, 90], lN: [88, 90, 0] }),
      stand({ aN: [88, 90], lN: [88, 90, 0], sh: 4 }),
      0.6, 0.5, 0.1, 0.4,
    ),
  },

  // ── Pulling ───────────────────────────────────────────────────────────
  row_bent: {
    pin: { joint: 'ankleN', at: [46, 105] },
    props: [{ kind: 'plate', at: 'wristN' }],
    keys: swing(
      { t: -28, aN: [92, 92], aF: [94, 94], lN: [62, 100, 0] },
      { t: -30, aN: [168, 70], aF: [170, 72], lN: [62, 100, 0] },
      0.9, 0.7, 0.15, 0.3,
    ),
  },
  row_bent_db: {
    pin: { joint: 'ankleN', at: [46, 105] },
    props: [{ kind: 'dumbbell', at: 'wristN', both: true }],
    keys: swing(
      { t: -28, aN: [92, 92], aF: [94, 94], lN: [62, 100, 0] },
      { t: -30, aN: [168, 70], aF: [170, 72], lN: [62, 100, 0] },
      0.9, 0.7, 0.15, 0.3,
    ),
  },
  row_one_arm: {
    pin: { joint: 'ankleN', at: [34, 105] },
    statics: [{ kind: 'bench', from: [56, 84], to: [92, 84] }],
    props: [{ kind: 'dumbbell', at: 'wristN' }],
    keys: swing(
      { t: -8, aN: [92, 92], aF: [72, 92], lN: [70, 100, 0], lF: [30, 92, 0] },
      { t: -10, aN: [170, 74], aF: [72, 92], lN: [70, 100, 0], lF: [30, 92, 0] },
      0.9, 0.7, 0.15, 0.3,
    ),
  },
  seated_row: {
    pin: { joint: 'hip', at: [40, 94] },
    ground: false,
    statics: [{ kind: 'seat', at: [40, 98], w: 22 }, { kind: 'pulley', at: [94, 86], to: 'wristN' }, { kind: 'pad', from: [86, 108], to: [86, 92] }],
    keys: swing(
      { t: -78, aN: [0, 0], aF: [2, 2], lN: [-8, 40, -60] },
      { t: -96, aN: [150, 10], aF: [152, 12], lN: [-8, 40, -60] },
      0.9, 0.7, 0.15, 0.3,
    ),
  },
  face_pull: {
    pin: FEET,
    statics: [{ kind: 'pulley', at: [96, 34], to: 'wristN' }],
    keys: swing(
      stand({ t: -86, aN: [-12, -12], aF: [-9, -9], lN: [80, 96, 0], lF: [100, 92, 0] }),
      stand({ t: -92, aN: [-178, -10], aF: [-176, -8], lN: [80, 96, 0], lF: [100, 92, 0] }),
      0.8, 0.6, 0.1, 0.35,
    ),
  },
  inverted_row: {
    pin: { joint: 'ankleN', at: [14, 106] },
    statics: [{ kind: 'bar', at: [58, 54] }],
    keys: swing(
      { t: -30, h: -26, aN: [-125, -135], aF: [-123, -133], lN: [150, 150, 90] },
      { t: -52, h: -48, aN: [100, -70], aF: [102, -68], lN: [128, 128, 90] },
      0.8, 0.7, 0.1, 0.3,
    ),
  },
  pullup: {
    pin: { joint: 'wristN', at: [50, 24] },
    ground: false,
    statics: [{ kind: 'bar', at: [50, 24] }],
    keys: swing(
      { t: -88, aN: [-88, -88], aF: [-86, -86], lN: [96, 150, 80], lF: [92, 146, 76] },
      { t: -80, aN: [118, -66], aF: [120, -64], lN: [100, 155, 85], lF: [96, 151, 81] },
      0.9, 0.8, 0.15, 0.3,
    ),
  },
  pullup_weighted: {
    pin: { joint: 'wristN', at: [50, 24] },
    ground: false,
    statics: [{ kind: 'bar', at: [50, 24] }],
    props: [{ kind: 'kettlebell', at: 'hip', offset: [2, 6] }],
    keys: swing(
      { t: -88, aN: [-88, -88], aF: [-86, -86], lN: [96, 150, 80], lF: [92, 146, 76] },
      { t: -80, aN: [118, -66], aF: [120, -64], lN: [100, 155, 85], lF: [96, 151, 81] },
      0.9, 0.8, 0.15, 0.3,
    ),
  },
  pullup_band: {
    pin: { joint: 'wristN', at: [50, 24] },
    ground: false,
    statics: [{ kind: 'bar', at: [50, 24] }, { kind: 'band', at: [50, 24], to: 'kneeN' }],
    keys: swing(
      { t: -88, aN: [-88, -88], aF: [-86, -86], lN: [100, 165, 80], lF: [96, 161, 76] },
      { t: -80, aN: [118, -66], aF: [120, -64], lN: [100, 165, 80], lF: [96, 161, 76] },
      0.9, 0.8, 0.15, 0.3,
    ),
  },
  lat_pulldown: {
    view: 'front',
    pin: { joint: 'hip', at: [50, 82] },
    ground: false,
    statics: [{ kind: 'seat', at: [50, 88], w: 26 }, { kind: 'pulley', at: [50, 2], to: 'wristN' }, { kind: 'pulley', at: [50, 2], to: 'wristF' }],
    keys: swing(
      { t: -90, aN: [-60, -66], lN: [96, 90, 0] },
      { t: -90, aN: [30, -90], lN: [96, 90, 0] },
      0.9, 0.8, 0.15, 0.3,
    ),
  },
  straight_arm_pulldown: {
    pin: FEET,
    statics: [{ kind: 'pulley', at: [96, 10], to: 'wristN' }],
    keys: swing(
      stand({ t: -76, aN: [-40, -40], aF: [-38, -38], lN: [80, 96, 0] }),
      stand({ t: -78, aN: [80, 80], aF: [82, 82], lN: [80, 96, 0] }),
      0.8, 0.8, 0.15, 0.3,
    ),
  },
  deadhang: {
    pin: { joint: 'wristN', at: [50, 24] },
    ground: false,
    statics: [{ kind: 'bar', at: [50, 24] }],
    keys: swing(
      { t: -90, aN: [-90, -90], aF: [-88, -88], lN: [96, 100, 70] },
      { t: -86, aN: [-88, -88], aF: [-86, -86], lN: [94, 98, 68] },
      1.6, 1.6, 0.2, 0.2,
    ),
  },

  // ── Arms ──────────────────────────────────────────────────────────────
  curl: {
    pin: FEET,
    props: [{ kind: 'dumbbell', at: 'wristN', both: true }],
    keys: swing(
      stand({ aN: [92, 90], aF: [94, 92] }),
      stand({ aN: [96, -70], aF: [98, -68] }),
      0.9, 0.7, 0.15, 0.25,
    ),
  },
  curl_bar: {
    pin: FEET,
    props: [{ kind: 'disc_small', at: 'wristN' }],
    keys: swing(
      stand({ aN: [94, 90], aF: [96, 92] }),
      stand({ aN: [98, -66], aF: [100, -64] }),
      0.9, 0.7, 0.15, 0.25,
    ),
  },
  curl_preacher: {
    pin: { joint: 'hip', at: [42, 82] },
    ground: false,
    statics: [{ kind: 'pad', from: [50, 52], to: [70, 72] }, { kind: 'seat', at: [42, 86], w: 16 }],
    props: [{ kind: 'disc_small', at: 'wristN' }],
    keys: swing(
      { t: -78, aN: [42, 50], aF: [44, 52], lN: [0, 90, 0] },
      { t: -78, aN: [42, -100], aF: [44, -98], lN: [0, 90, 0] },
      0.9, 0.7, 0.15, 0.25,
    ),
  },
  curl_concentration: {
    pin: { joint: 'hip', at: [40, 84] },
    ground: false,
    statics: [{ kind: 'seat', at: [40, 88], w: 18 }],
    props: [{ kind: 'dumbbell', at: 'wristN' }],
    keys: swing(
      { t: -52, aN: [90, 92], aF: [60, 30], lN: [-4, 92, 0], lF: [10, 96, 0] },
      { t: -52, aN: [90, -40], aF: [60, 30], lN: [-4, 92, 0], lF: [10, 96, 0] },
      0.9, 0.7, 0.15, 0.25,
    ),
  },
  triceps_pushdown: {
    pin: FEET,
    statics: [{ kind: 'pulley', at: [64, 2], to: 'wristN' }],
    keys: swing(
      stand({ t: -84, aN: [96, -40], aF: [98, -38] }),
      stand({ t: -84, aN: [96, 92], aF: [98, 94] }),
      0.8, 0.7, 0.15, 0.3,
    ),
  },
  triceps_overhead: {
    pin: FEET,
    props: [{ kind: 'dumbbell', at: 'wristN' }],
    keys: swing(
      stand({ aN: [-78, 128], aF: [-76, 130] }),
      stand({ aN: [-84, -84], aF: [-82, -82] }),
      0.9, 0.8, 0.15, 0.3,
    ),
  },
  triceps_kickback: {
    pin: { joint: 'ankleN', at: [46, 105] },
    props: [{ kind: 'dumbbell', at: 'wristN' }],
    keys: swing(
      { t: -24, aN: [170, 90], aF: [94, 94], lN: [62, 100, 0] },
      { t: -24, aN: [170, 174], aF: [94, 94], lN: [62, 100, 0] },
      0.8, 0.7, 0.15, 0.35,
    ),
  },
  wrist_curl: {
    pin: { joint: 'hip', at: [38, 84] },
    ground: false,
    statics: [{ kind: 'seat', at: [38, 88], w: 18 }],
    props: [{ kind: 'dumbbell', at: 'wristN' }],
    keys: swing(
      { t: -70, aN: [60, 10], aF: [62, 12], lN: [0, 90, 0] },
      { t: -70, aN: [60, 4], aF: [62, 6], lN: [0, 90, 0], dy: 0 },
      0.6, 0.6, 0.1, 0.2,
    ),
  },

  // ── Legs isolation ────────────────────────────────────────────────────
  calf_raise: {
    pin: { joint: 'toeN', at: [55, 108] },
    keys: swing(
      stand({ lN: [90, 90, 6] }),
      stand({ lN: [90, 90, 78] }),
      0.7, 0.7, 0.2, 0.35,
    ),
  },
  leg_curl_seated: {
    pin: { joint: 'hip', at: [40, 80] },
    ground: false,
    statics: [{ kind: 'seat', at: [44, 84], w: 26 }, { kind: 'pad', from: [34, 82], to: [30, 52] }],
    keys: swing(
      { t: -96, aN: [70, 20], lN: [0, 10, -60] },
      { t: -96, aN: [70, 20], lN: [0, 120, 40] },
      0.9, 0.7, 0.15, 0.3,
    ),
  },
  leg_extension: {
    pin: { joint: 'hip', at: [40, 80] },
    ground: false,
    statics: [{ kind: 'seat', at: [44, 84], w: 26 }, { kind: 'pad', from: [34, 82], to: [30, 52] }],
    keys: swing(
      { t: -96, aN: [70, 20], lN: [0, 92, 10] },
      { t: -96, aN: [70, 20], lN: [-6, -6, -70] },
      0.9, 0.7, 0.15, 0.35,
    ),
  },
  leg_curl_lying: {
    pin: { joint: 'hip', at: [50, 80] },
    ground: false,
    statics: [{ kind: 'bench', from: [14, 84], to: [86, 84] }],
    keys: swing(
      { t: 180, h: 175, aN: [100, 10], lN: [0, 2, 90] },
      { t: 180, h: 175, aN: [100, 10], lN: [0, -100, -20] },
      0.9, 0.7, 0.15, 0.3,
    ),
  },
  nordic: {
    pin: { joint: 'kneeN', at: [30, 106] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -90, aN: [96, 96], aF: [98, 98], lN: [90, 180, 135] },
      { t: -22, h: -12, aN: [50, 50], aF: [52, 52], lN: [158, 180, 135] },
      0.9, 1.6, 0.2, 0.1,
    ),
  },

  // ── Core ──────────────────────────────────────────────────────────────
  plank: {
    pin: { joint: 'toeN', at: [16, 108] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -9, h: -6, aN: [96, 0], aF: [98, 2], lN: [172, 172, 70] },
      { t: -10, h: -7, aN: [97, 0], aF: [99, 2], lN: [171, 171, 70], dy: -0.8 },
      1.4, 1.4, 0.2, 0.2,
    ),
  },
  plank_dynamic: {
    pin: { joint: 'toeN', at: [16, 108] },
    statics: [{ kind: 'mat' }],
    keys: [
      k({ t: -9, h: -6, aN: [96, 0], aF: [98, 2], lN: [172, 172, 70] }, 0.5, 0.15),
      k({ t: -17, h: -14, aN: [80, 98], aF: [96, 0], lN: [167, 167, 70] }, 0.5, 0.1),
      k({ t: -17, h: -14, aN: [80, 98], aF: [82, 100], lN: [167, 167, 70] }, 0.4, 0.15),
      k({ t: -17, h: -14, aN: [96, 0], aF: [82, 100], lN: [167, 167, 70] }, 0.5, 0.1),
    ],
  },
  shoulder_tap: {
    pin: { joint: 'toeN', at: [16, 108] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -17, h: -14, aN: [84, 96], aF: [168, 20], lN: [167, 167, 70] },
      { t: -17, h: -14, aN: [168, 20], aF: [84, 96], lN: [167, 167, 70] },
      0.5, 0.5, 0.2, 0.2,
    ),
  },
  side_plank: {
    view: 'front',
    pin: { joint: 'ankleN', at: [14, 104] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -18, h: -16, aN: [102, 90], aF: [-110, -110], lN: [162, 162, 162] },
      { t: -21, h: -19, aN: [104, 90], aF: [-112, -112], lN: [159, 159, 159] },
      1.3, 1.3, 0.2, 0.2,
    ),
  },
  dead_bug: {
    pin: { joint: 'hip', at: [56, 103] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: 180, h: 180, aN: [-90, -90], aF: [-170, -170], lN: [-90, 0, -80], lF: [0, 0, -60] },
      { t: 180, h: 180, aN: [-170, -170], aF: [-90, -90], lN: [0, 0, -60], lF: [-90, 0, -80] },
      0.9, 0.9, 0.2, 0.2,
    ),
  },
  bird_dog: {
    pin: { joint: 'kneeN', at: [34, 106] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -18, h: -10, aN: [92, 92], aF: [94, 94], lN: [90, 180, 180], lF: [92, 182, 180] },
      { t: -18, h: -14, aN: [-8, -8], aF: [94, 94], lN: [90, 180, 180], lF: [178, 178, 180] },
      0.9, 0.9, 0.15, 0.5,
    ),
  },
  superman: {
    pin: { joint: 'hip', at: [50, 104] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: 0, h: 0, aN: [0, 0], aF: [2, 2], lN: [180, 180, 100] },
      { t: -14, h: -20, aN: [-18, -18], aF: [-16, -16], lN: [194, 194, 120] },
      0.9, 0.8, 0.15, 0.5,
    ),
  },
  russian_twist: {
    view: 'front',
    pin: { joint: 'hip', at: [50, 100] },
    statics: [{ kind: 'mat' }],
    props: [{ kind: 'medball', at: 'wristN', offset: [-4, 0] }],
    keys: swing(
      { t: -110, aN: [90, 160], aF: [60, 40], lN: [-40, 40, 20] },
      { t: -70, aN: [130, 140], aF: [90, 30], lN: [-40, 40, 20] },
      0.7, 0.7, 0.1, 0.1,
    ),
  },
  hollow_hold: {
    pin: { joint: 'hip', at: [50, 104] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: 192, h: 200, aN: [190, 190], aF: [188, 188], lN: [-12, -12, -10] },
      { t: 194, h: 202, aN: [192, 192], aF: [190, 190], lN: [-14, -14, -12] },
      1.2, 1.2, 0.2, 0.2,
    ),
  },
  v_up: {
    pin: { joint: 'hip', at: [50, 104] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: 180, h: 180, aN: [180, 180], aF: [182, 182], lN: [0, 0, -10] },
      { t: 232, h: 240, aN: [300, 300], aF: [302, 302], lN: [-52, -52, -60] },
      0.8, 0.6, 0.1, 0.25,
    ),
  },
  l_sit: {
    pin: { joint: 'wristN', at: [52, 92] },
    statics: [{ kind: 'parallels', at: [52, 94] }],
    keys: swing(
      { t: -90, aN: [90, 90], aF: [92, 92], lN: [0, 0, -30] },
      { t: -88, aN: [90, 90], aF: [92, 92], lN: [-3, -3, -32], dy: -0.8 },
      1.2, 1.2, 0.2, 0.2,
    ),
  },
  dragon_flag: {
    pin: { joint: 'shoulder', at: [22, 92] },
    statics: [{ kind: 'bench', from: [8, 98], to: [40, 98] }],
    keys: swing(
      { t: 105, h: 180, aN: [178, 115], aF: [180, 117], lN: [-75, -75, -30] },
      { t: 172, h: 180, aN: [178, 115], aF: [180, 117], lN: [-8, -8, 20] },
      0.9, 1.5, 0.15, 0.2,
    ),
  },
  ab_wheel: {
    pin: { joint: 'kneeN', at: [30, 106] },
    statics: [{ kind: 'mat' }],
    props: [{ kind: 'disc_small', at: 'wristN', offset: [0, 1] }],
    keys: swing(
      { t: -35, h: -28, aN: [88, 88], aF: [90, 90], lN: [70, 180, 180] },
      { t: -12, h: -6, aN: [33, 33], aF: [35, 35], lN: [150, 180, 180] },
      0.9, 1.2, 0.15, 0.1,
    ),
  },
  ghd_situp: {
    pin: { joint: 'hip', at: [50, 70] },
    ground: false,
    statics: [{ kind: 'pad', from: [44, 76], to: [62, 76] }, { kind: 'pad', from: [86, 66], to: [90, 80] }],
    keys: swing(
      { t: 195, h: 200, aN: [345, 225], aF: [347, 227], lN: [8, 20, -80] },
      { t: 280, h: 285, aN: [430, 310], aF: [432, 312], lN: [8, 20, -80] },
      0.8, 0.8, 0.1, 0.2,
    ),
  },
  equilibre: {
    pin: FEET,
    keys: swing(
      stand({ aN: [140, 140], aF: [40, 40], lF: [40, 120, 10] }),
      stand({ t: -88, aN: [145, 145], aF: [35, 35], lF: [38, 118, 10] }),
      1.5, 1.5, 0.2, 0.2,
    ),
  },

  // ── Conditioning / plyo ───────────────────────────────────────────────
  burpee: {
    pin: { joint: 'hip', at: [50, 67] },
    keys: [
      k(stand({ aN: [92, 92] }), 0.4, 0.05),
      k({ t: -40, aN: [92, 92], aF: [94, 94], lN: [-25, 115, 0] }, 0.35, 0.02, { pin: { joint: 'hip', at: [50, 97] } }),
      k({ t: -30, h: -24, aN: [92, 92], aF: [94, 94], lN: [70, 150, 80] }, 0.15, 0, { pin: { joint: 'hip', at: [47, 66] }, ease: 'linear' }),
      k({ t: -20, h: -16, aN: [92, 92], aF: [94, 94], lN: [160, 160, 70] }, 0.15, 0.15, { pin: { joint: 'hip', at: [44, 89] }, ease: 'out' }),
      k({ t: -30, h: -24, aN: [92, 92], aF: [94, 94], lN: [70, 150, 80] }, 0.15, 0, { pin: { joint: 'hip', at: [47, 66] }, ease: 'linear' }),
      k({ t: -40, aN: [92, 92], aF: [94, 94], lN: [-25, 115, 0] }, 0.15, 0.02, { pin: { joint: 'hip', at: [50, 97] }, ease: 'out' }),
      k(stand({ aN: [-95, -95], aF: [-92, -92], lN: [92, 94, 55] }), 0.3, 0.05, { ease: 'out', pin: { joint: 'hip', at: [50, 57] } }),
    ],
  },
  mountain_climber: {
    pin: { joint: 'wristN', at: [76, 108] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -10, h: -6, aN: [86, 92], aF: [88, 94], lN: [45, 170, 80], lF: [155, 155, 70] },
      { t: -10, h: -6, aN: [86, 92], aF: [88, 94], lN: [155, 155, 70], lF: [45, 170, 80] },
      0.3, 0.3, 0.05, 0.05,
    ),
  },
  jumping_jacks: {
    view: 'front',
    pin: { joint: 'hip', at: [50, 66] },
    keys: swing(
      stand({ aN: [84, 86], lN: [90, 90, 0] }),
      stand({ aN: [-62, -70], lN: [70, 70, 0], dy: -3 }),
      0.35, 0.35, 0.05, 0.05,
    ),
  },
  running: {
    pin: { joint: 'hip', at: [50, 66] },
    keys: swing(
      { t: -80, aN: [150, 60], aF: [60, -40], lN: [20, 110, 10], lF: [120, 170, 90], dy: -2 },
      { t: -80, aN: [60, -40], aF: [150, 60], lN: [120, 170, 90], lF: [20, 110, 10], dy: -2 },
      0.32, 0.32, 0.02, 0.02,
    ),
  },
  high_knees: {
    pin: { joint: 'hip', at: [50, 67] },
    keys: swing(
      { t: -90, aN: [140, 40], aF: [60, -60], lN: [-10, 95, 0], lF: [92, 92, 40] },
      { t: -90, aN: [60, -60], aF: [140, 40], lN: [92, 92, 40], lF: [-10, 95, 0] },
      0.25, 0.25, 0.02, 0.02,
    ),
  },
  box_jump: {
    pin: { joint: 'ankleN', at: [30, 105] },
    statics: [{ kind: 'box', x: 56, w: 30, h: 22 }],
    keys: [
      k(stand({ aN: [92, 92] }), 0.5, 0.15),
      k({ t: -50, aN: [140, 130], aF: [144, 134], lN: [18, 112, 0] }, 0.45, 0.05),
      k(stand({ aN: [-60, -60], aF: [-56, -56], lN: [60, 130, 30], dy: -20, dx: 14 }), 0.3, 0, { ease: 'out' }),
      k({ t: -60, aN: [10, 10], aF: [14, 14], lN: [16, 112, 0] }, 0.3, 0.25, { pin: { joint: 'ankleN', at: [66, 83] } }),
      k(stand(), 0.4, 0.3, { pin: { joint: 'ankleN', at: [66, 83] } }),
    ],
  },
  med_ball_slam: {
    pin: FEET,
    props: [{ kind: 'medball', at: 'wristN', offset: [0, -3] }],
    keys: [
      k(stand({ aN: [-96, -96], aF: [-94, -94] }), 0.45, 0.1, { ease: 'out' }),
      k({ t: -40, aN: [90, 90], aF: [92, 92], lN: [30, 110, 0] }, 0.25, 0.25, { ease: 'in' }),
    ],
  },
  wall_ball: {
    pin: FEET,
    props: [{ kind: 'medball', at: 'wristN', offset: [2, -4] }],
    keys: [
      k({ t: -60, aN: [70, -110], aF: [72, -108], lN: [14, 112, 0] }, 0.6, 0.05),
      k(stand({ aN: [-80, -80], aF: [-78, -78] }), 0.35, 0.15, { ease: 'out' }),
    ],
  },
  thruster: {
    pin: FEET,
    props: [{ kind: 'plate', at: 'wristN' }],
    keys: [
      k({ t: -66, aN: [12, -141], aF: [15, -138], lN: [8, 115, 0] }, 0.8, 0.05),
      k(stand({ aN: [-12, -165], aF: [-9, -162] }), 0.4, 0),
      k(stand({ aN: [-90, -90], aF: [-88, -88] }), 0.35, 0.2, { ease: 'out' }),
      k(stand({ aN: [-12, -165], aF: [-9, -162] }), 0.45, 0),
    ],
  },
  clean: {
    pin: FEET,
    props: [{ kind: 'sandbag', at: 'wristN', offset: [3, 0] }],
    keys: [
      k({ t: -35, aN: [92, 92], aF: [94, 94], lN: [26, 114, 0] }, 0.7, 0.15),
      k(stand({ aN: [92, 92], aF: [94, 94], lN: [92, 94, 40] }), 0.3, 0, { ease: 'out' }),
      k({ t: -82, aN: [60, -130], aF: [63, -127], lN: [40, 120, 0] }, 0.3, 0.1),
      k(stand({ aN: [60, -130], aF: [63, -127] }), 0.4, 0.3),
    ],
  },
  kb_clean: {
    pin: FEET,
    props: [{ kind: 'kettlebell', at: 'wristN' }],
    keys: [
      k({ t: -30, aN: [120, 120], lN: [52, 104, 0] }, 0.6, 0.05),
      k(stand({ aN: [70, -110] }), 0.45, 0.4, { ease: 'out' }),
    ],
  },
  carry: {
    pin: { joint: 'hip', at: [50, 66] },
    props: [{ kind: 'dumbbell', at: 'wristN', both: true }],
    keys: swing(
      { t: -90, aN: [92, 92], aF: [92, 92], lN: [70, 100, 0], lF: [110, 105, 20] },
      { t: -90, aN: [92, 92], aF: [92, 92], lN: [110, 105, 20], lF: [70, 100, 0] },
      0.5, 0.5, 0.02, 0.02,
    ),
  },
  bear_crawl: {
    pin: { joint: 'hip', at: [44, 78] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: 0, h: 10, aN: [70, 96], aF: [100, 90], lN: [70, 175, 90], lF: [110, 170, 90] },
      { t: 0, h: 10, aN: [100, 90], aF: [70, 96], lN: [110, 170, 90], lF: [70, 175, 90] },
      0.45, 0.45, 0.02, 0.02,
    ),
  },
  battle_rope: {
    pin: FEET,
    statics: [{ kind: 'rope', at: [98, 108], to: 'wristN' }],
    keys: swing(
      { t: -70, aN: [40, -10], aF: [44, 10], lN: [30, 112, 0] },
      { t: -70, aN: [60, 40], aF: [56, 20], lN: [30, 112, 0] },
      0.22, 0.22, 0, 0,
    ),
  },
  jump_rope: {
    pin: FEET,
    keys: swing(
      stand({ aN: [100, 30], aF: [104, 34], lN: [90, 90, 40], dy: -4 }),
      stand({ aN: [102, 10], aF: [106, 14], lN: [88, 94, 20] }),
      0.2, 0.2, 0.02, 0.02,
    ),
  },
  cycling: {
    pin: { joint: 'hip', at: [40, 62] },
    ground: false,
    statics: [{ kind: 'wheel', at: [56, 96], r: 10 }, { kind: 'seat', at: [38, 66], w: 12 }, { kind: 'pad', from: [72, 52], to: [80, 50] }],
    keys: [
      k({ t: -55, aN: [-2, 30], lN: [10, 100, 10], lF: [-30, 70, -10] }, 0.3, 0, { ease: 'linear' }),
      k({ t: -55, aN: [-2, 30], lN: [30, 120, 0], lF: [-10, 80, 0] }, 0.3, 0, { ease: 'linear' }),
      k({ t: -55, aN: [-2, 30], lN: [-30, 70, -10], lF: [10, 100, 10] }, 0.3, 0, { ease: 'linear' }),
      k({ t: -55, aN: [-2, 30], lN: [-10, 80, 0], lF: [30, 120, 0] }, 0.3, 0, { ease: 'linear' }),
    ],
  },
  rower: {
    pin: { joint: 'ankleN', at: [80, 100] },
    ground: false,
    statics: [{ kind: 'pad', from: [8, 108], to: [96, 108] }, { kind: 'pulley', at: [92, 92], to: 'wristN' }],
    keys: [
      k({ t: -60, aN: [10, 10], lN: [-60, 70, -70] }, 0.8, 0.05),
      k({ t: -100, aN: [150, 0], lN: [-5, 5, -80] }, 0.5, 0.15, { ease: 'out' }),
    ],
  },
  punch: {
    pin: FEET,
    statics: [{ kind: 'bag', at: [90, 50] }],
    keys: [
      k({ t: -84, aN: [120, -70], aF: [110, -90], lN: [80, 96, 0], lF: [105, 92, 10] }, 0.25, 0.1),
      k({ t: -84, aN: [-6, -4], aF: [110, -90], lN: [80, 96, 0], lF: [105, 92, 10] }, 0.15, 0.08, { ease: 'out' }),
      k({ t: -84, aN: [120, -70], aF: [110, -90], lN: [80, 96, 0], lF: [105, 92, 10] }, 0.2, 0.1),
      k({ t: -80, aN: [120, -70], aF: [-8, -6], lN: [80, 96, 0], lF: [105, 92, 30] }, 0.15, 0.08, { ease: 'out' }),
    ],
  },
  kick: {
    pin: { joint: 'ankleF', at: [34, 105] },
    statics: [{ kind: 'bag', at: [88, 54] }],
    keys: [
      k({ t: -88, aN: [120, -70], aF: [110, -90], lN: [80, 96, 0], lF: [100, 92, 0] }, 0.35, 0.15),
      k({ t: -110, h: -95, aN: [150, -40], aF: [110, -90], lN: [-20, -10, 0], lF: [96, 92, 0] }, 0.25, 0.1, { ease: 'out' }),
    ],
  },
  shuffle: {
    view: 'front',
    pin: { joint: 'hip', at: [50, 72] },
    keys: swing(
      stand({ t: -90, aN: [120, -60], lN: [70, 110, 0], dx: -8 }),
      stand({ t: -90, aN: [120, -60], lN: [80, 100, 0], dx: 8 }),
      0.3, 0.3, 0.05, 0.05,
    ),
  },
  sled_push: {
    pin: { joint: 'hip', at: [44, 70] },
    statics: [{ kind: 'sled', at: [86, 70] }],
    keys: swing(
      { t: -35, aN: [-10, -10], aF: [-8, -8], lN: [40, 100, 30], lF: [140, 120, 60] },
      { t: -35, aN: [-10, -10], aF: [-8, -8], lN: [140, 120, 60], lF: [40, 100, 30] },
      0.4, 0.4, 0.02, 0.02,
    ),
  },
  sledgehammer: {
    pin: FEET,
    statics: [{ kind: 'wheel', at: [84, 100], r: 9 }],
    props: [{ kind: 'sandbag', at: 'wristN', offset: [6, -6] }],
    keys: [
      k(stand({ aN: [-120, -110], aF: [-118, -108], lF: [100, 92, 10] }), 0.5, 0.05),
      k({ t: -40, aN: [40, 50], aF: [42, 52], lN: [40, 110, 0], lF: [100, 100, 10] }, 0.25, 0.25, { ease: 'in' }),
    ],
  },

  // ── Mobility / stretching ─────────────────────────────────────────────
  cat_cow: {
    pin: { joint: 'kneeN', at: [34, 106] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -13, h: 40, aN: [86, 90], aF: [88, 92], lN: [90, 180, 180] },
      { t: -23, h: -40, aN: [93, 90], aF: [95, 92], lN: [90, 180, 180] },
      1.2, 1.2, 0.3, 0.3,
    ),
  },
  thoracic_rotation: {
    pin: { joint: 'kneeN', at: [34, 106] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -18, h: -10, aN: [92, 92], aF: [94, 94], lN: [90, 180, 180] },
      { t: -24, h: -60, aN: [-95, -95], aF: [94, 94], lN: [90, 180, 180] },
      1.1, 1.1, 0.3, 0.4,
    ),
  },
  hamstring_stretch: {
    pin: { joint: 'hip', at: [36, 104] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -70, h: -55, aN: [10, 10], lN: [0, 0, -80] },
      { t: -30, h: -15, aN: [10, 2], lN: [0, 0, -80] },
      1.4, 1.4, 0.4, 0.6,
    ),
  },
  hip_flexor_stretch: {
    pin: { joint: 'ankleN', at: [66, 105] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -90, aN: [100, -60], lN: [10, 95, 0], lF: [105, 175, 180] },
      { t: -95, aN: [-80, -80], lN: [-8, 98, 0], lF: [112, 175, 180] },
      1.4, 1.4, 0.4, 0.6,
    ),
  },
  chest_stretch: {
    pin: FEET,
    keys: swing(
      stand({ aN: [100, 100], aF: [104, 104] }),
      stand({ t: -88, h: -96, aN: [140, 140], aF: [143, 143] }),
      1.3, 1.3, 0.3, 0.6,
    ),
  },
  warrior: {
    pin: { joint: 'ankleN', at: [66, 105] },
    keys: swing(
      { t: -90, aN: [-90, -90], aF: [-88, -88], lN: [40, 95, 0], lF: [125, 125, 20] },
      { t: -92, aN: [-95, -95], aF: [-93, -93], lN: [20, 92, 0], lF: [128, 128, 20] },
      1.4, 1.4, 0.3, 0.5,
    ),
  },
  downward_dog: {
    pin: { joint: 'toeN', at: [20, 108] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: 52, h: 62, aN: [52, 52], aF: [53, 53], lN: [128, 128, 80] },
      { t: 49, h: 59, aN: [49, 49], aF: [50, 50], lN: [125, 125, 50] },
      1.5, 1.5, 0.3, 0.3,
    ),
  },
  seated_rotation: {
    view: 'front',
    pin: { joint: 'hip', at: [50, 84] },
    ground: false,
    statics: [{ kind: 'seat', at: [50, 88], w: 26 }],
    keys: swing(
      { t: -100, aN: [130, -40], aF: [60, -60], lN: [0, 90, 0] },
      { t: -80, aN: [120, -60], aF: [50, -40], lN: [0, 90, 0] },
      0.9, 0.9, 0.3, 0.3,
    ),
  },
  shoulder_circles: {
    view: 'front',
    pin: FEET,
    keys: [
      k(stand({ aN: [0, 0], lN: [88, 90, 0] }), 0.4, 0, { ease: 'linear' }),
      k(stand({ aN: [-60, -60], lN: [88, 90, 0], sh: 2 }), 0.4, 0, { ease: 'linear' }),
      k(stand({ aN: [0, 0], lN: [88, 90, 0], sh: 0 }), 0.4, 0, { ease: 'linear' }),
      k(stand({ aN: [40, 40], lN: [88, 90, 0], sh: -1 }), 0.4, 0, { ease: 'linear' }),
    ],
  },
  ytw: {
    pin: { joint: 'hip', at: [46, 104] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -4, h: -10, aN: [-14, -14], aF: [-12, -12], lN: [180, 180, 100] },
      { t: -4, h: -10, aN: [-125, -30], aF: [-123, -28], lN: [180, 180, 100] },
      0.8, 0.8, 0.35, 0.35,
    ),
  },
  breathing: {
    pin: { joint: 'hip', at: [50, 96] },
    statics: [{ kind: 'mat' }],
    keys: swing(
      { t: -90, aN: [100, 0], lN: [20, 160, 0], lF: [20, 160, 0], sh: 0 },
      { t: -92, aN: [102, 2], lN: [20, 160, 0], lF: [20, 160, 0], sh: 1.5 },
      2, 2, 0.6, 0.6,
    ),
  },
  massage_ball: {
    pin: { joint: 'hip', at: [50, 100] },
    statics: [{ kind: 'mat' }],
    props: [{ kind: 'disc_small', at: 'shoulder', offset: [3, 5] }],
    keys: swing(
      { t: 196, h: 200, aN: [160, 150], aF: [162, 152], lN: [-40, 80, 0] },
      { t: 188, h: 196, aN: [156, 146], aF: [158, 148], lN: [-48, 84, 0] },
      1.0, 1.0, 0.1, 0.1,
    ),
  },
};


// ── Physics pass ────────────────────────────────────────────────────────────
// Applied once at load on top of the authored clips:
//   • a bar is held with both hands: the far hand follows the near one;
//   • standing lifts are balanced: the trunk leans until the centre of mass
//     (body + load) is over the feet, as it must be in reality;
//   • jumps follow a ballistic curve (decelerate up, accelerate down);
//   • gaits are generated procedurally: the stance foot stays planted on a
//     ground that scrolls under it, the swing foot follows a lifted arc,
//     the hips bob, the arms swing in opposition.

const LOAD_MASS: Partial<Record<string, number>> = {
  plate: 0.6, bar_back: 0.7, bar_front: 0.55, disc_small: 0.25, dumbbell: 0.15, kettlebell: 0.2,
  bell_chest: 0.25, medball: 0.08, sandbag: 0.3,
};
const TWO_HANDED = new Set(['plate', 'bar_front', 'bar_back', 'disc_small', 'bell_chest', 'medball', 'sandbag']);

for (const clip of Object.values(CLIPS)) {
  const props = clip.props ?? [];
  if (props.some(p => TWO_HANDED.has(p.kind) && (p.at === 'wristN' || p.kind === 'bar_back'))) {
    clip.keys = clip.keys.map(key => ({ ...key, pose: { ...key.pose, aF: [key.pose.aN[0], key.pose.aN[1]] } }));
  }
  const standing = clip.ground !== false && (clip.view ?? 'side') === 'side' && clip.pin.joint === 'ankleN' && clip.pin.at[1] >= 104;
  if (!standing) continue;
  const load = props.find(p => LOAD_MASS[p.kind]);
  const loadSpec = load ? { at: load.at as 'wristN', mass: (LOAD_MASS[load.kind] ?? 0) * (load.both ? 2 : 1), dx: load.offset?.[0] } : undefined;
  clip.keys = clip.keys.map(key => {
    const pose = key.pose;
    const lF = pose.lF ?? pose.lN;
    const feetTogether = Math.abs(lF[0] - pose.lN[0]) < 12 && Math.abs(lF[1] - pose.lN[1]) < 12 && !key.pin;
    if (!feetTogether || (pose.dy ?? 0) < 0) return key;
    return { ...key, pose: balancePose(pose, loadSpec) };
  });
}

function setEase(name: string, eases: (Ease | undefined)[]) {
  const clip = CLIPS[name];
  if (!clip) return;
  clip.keys = clip.keys.map((key, i) => (eases[i] ? { ...key, ease: eases[i] } : key));
}
setEase('squat_jump', [undefined, undefined, 'rise', 'fall']);
setEase('box_jump', [undefined, undefined, 'rise', 'fall']);
setEase('lunge_jump', [undefined, 'rise', 'fall', 'rise']);
setEase('burpee', ['fall', undefined, undefined, undefined, undefined, undefined, 'rise']);
setEase('jump_rope', ['rise', 'fall']);

interface GaitSpec {
  T: number; duty: number; stride: number; lift: number; bob: number; bobUp: boolean;
  torso: number; hipY: number; footX?: number; travel: boolean; n?: number;
  arms: (p: number) => { aN: [number, number]; aF: [number, number] };
  swingPath?: (s: number) => [number, number];
}

const minJerk = (t: number) => t * t * t * (10 - 15 * t + 6 * t * t);

function gait(base: Clip, g: GaitSpec): Clip {
  const n = g.n ?? 16;
  const keys: Keyframe[] = [];
  const foot = (q: number): { x: number; y: number; flat: boolean; s: number } => {
    if (q < g.duty) {
      const s = q / g.duty;
      return { x: g.stride / 2 - g.stride * s, y: 0, flat: true, s };
    }
    const s = (q - g.duty) / (1 - g.duty);
    if (g.swingPath) { const [x, y] = g.swingPath(s); return { x, y, flat: false, s }; }
    return { x: -g.stride / 2 + g.stride * minJerk(s), y: -g.lift * Math.sin(Math.PI * s), flat: false, s };
  };
  for (let i = 0; i < n; i++) {
    const p = i / n;
    const bob = g.bob * Math.cos(4 * Math.PI * (p - g.duty / 2)) * (g.bobUp ? -1 : 1);
    const hip: [number, number] = [50, g.hipY + bob];
    const leg = (ph: number): [number, number, number] => {
      const f = foot((p + ph) % 1);
      const ankle: [number, number] = [hip[0] + (g.footX ?? 0) + f.x, 105 + f.y];
      const [th, sh] = ik2(hip, ankle, BONES.thigh, BONES.shin, 1);
      const toe = f.flat ? 0 : 25 + 35 * Math.sin(Math.PI * f.s);
      return [th, sh, toe];
    };
    const { aN, aF } = g.arms(p);
    keys.push({
      pose: { t: g.torso, aN, aF, lN: leg(0), lF: leg(0.5) },
      dur: g.T / n, hold: 0, ease: 'linear', pin: { joint: 'hip', at: hip },
    });
  }
  return { ...base, keys, pin: keys[0].pin!, travel: g.travel ? g.stride / g.duty : undefined };
}

const swingArms = (amp: number, bend: number, rest = 90) => (p: number) => {
  const a = rest + amp * Math.sin(2 * Math.PI * p);
  const b = rest - amp * Math.sin(2 * Math.PI * p);
  return { aN: [a, a - bend] as [number, number], aF: [b, b - bend] as [number, number] };
};

CLIPS.running = gait(CLIPS.running, {
  T: 0.72, duty: 0.38, stride: 28, lift: 15, bob: 1.4, bobUp: false, torso: -82, hipY: 70, travel: true,
  arms: swingArms(-42, 85),
  swingPath: s => [-15 + 30 * minJerk(s), -15 * Math.sin(Math.PI * Math.min(1, s * 1.15))],
});
CLIPS.carry = gait(CLIPS.carry, {
  T: 1.15, duty: 0.62, stride: 17, lift: 4, bob: 0.8, bobUp: true, torso: -90, hipY: 68.5, travel: true,
  arms: p => ({ aN: [92 + 2 * Math.sin(2 * Math.PI * p), 92] as [number, number], aF: [92 - 2 * Math.sin(2 * Math.PI * p), 92] as [number, number] }),
});
CLIPS.sled_push = gait(CLIPS.sled_push, {
  T: 0.95, duty: 0.62, stride: 24, lift: 6, bob: 0.7, bobUp: true, torso: -38, hipY: 76, footX: -11, travel: true,
  arms: () => ({ aN: [-12, -12], aF: [-10, -10] }),
});
CLIPS.high_knees = gait(CLIPS.high_knees, {
  T: 0.56, duty: 0.42, stride: 0, lift: 0, bob: 1.0, bobUp: false, torso: -88, hipY: 68, travel: false,
  arms: swingArms(-40, 85),
  swingPath: s => [5 * Math.sin(Math.PI * s), -27 * Math.sin(Math.PI * s)],
});

// Bear crawl: diagonal pairs (near hand with far foot), hands under shoulders.
{
  const n = 16, T = 1.0, duty = 0.72, stride = 10, lift = 5;
  const keys: Keyframe[] = [];
  const step = (q: number) => q < duty ? { x: stride / 2 - stride * (q / duty), y: 0 } : { x: -stride / 2 + stride * minJerk((q - duty) / (1 - duty)), y: -lift * Math.sin(Math.PI * (q - duty) / (1 - duty)) };
  for (let i = 0; i < n; i++) {
    const p = i / n;
    const hip: [number, number] = [36, 76 + 0.5 * Math.cos(4 * Math.PI * p)];
    const sh: [number, number] = [hip[0] + BONES.torso * Math.cos(0.14), hip[1] + BONES.torso * Math.sin(0.14)];
    const hand = (ph: number) => { const f = step((p + ph) % 1); return ik2(sh, [sh[0] + 2 + f.x, 107 + f.y], BONES.upperArm, BONES.foreArm, -1); };
    const legA = (ph: number): [number, number, number] => { const f = step((p + ph) % 1); const [a, b] = ik2(hip, [hip[0] + 4 + f.x, 105 + f.y], BONES.thigh, BONES.shin, 1); return [a, b, 20]; };
    keys.push({ pose: { t: 8, h: 0, aN: hand(0), aF: hand(0.5), lN: legA(0.5), lF: legA(0) }, dur: T / n, hold: 0, ease: 'linear', pin: { joint: 'hip', at: hip } });
  }
  CLIPS.bear_crawl = { ...CLIPS.bear_crawl, keys, pin: keys[0].pin!, travel: stride / duty };
}

// Cycling: the feet follow the pedals around the crank (IK on a circle).
{
  const n = 12, T = 0.9, crank: [number, number] = [54, 92], r = 5.5, hip: [number, number] = [40, 62];
  const keys: Keyframe[] = [];
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n;
    const pedal = (off: number): [number, number, number] => {
      const q: [number, number] = [crank[0] + r * Math.cos(a + off), crank[1] + r * Math.sin(a + off)];
      const [th, sh] = ik2(hip, q, BONES.thigh, BONES.shin, 1);
      return [th, sh, 8 + 10 * Math.sin(a + off)];
    };
    keys.push({ pose: { t: -55, aN: [-2, 30], aF: [0, 32], lN: pedal(0), lF: pedal(Math.PI) }, dur: T / n, hold: 0, ease: 'linear', pin: { joint: 'hip', at: hip } });
  }
  CLIPS.cycling = {
    ...CLIPS.cycling, keys, pin: keys[0].pin!,
    statics: [...(CLIPS.cycling.statics ?? []), { kind: 'wheel', at: crank, r }],
  };
}

// ── Tempo and coaching cues ─────────────────────────────────────────────────
// Strength movements are retimed to a realistic tempo: a controlled 2 s
// lowering, a 1 s drive, a short pause at each end. `conc` is the key the
// concentric (effort) phase moves INTO; [concCue, eccCue] are the words shown
// in the guided workout, in step with the figure.
type Tempo = { conc: 0 | 1; cues: [string, string]; ecc?: number; con?: number; holdTop?: number; holdBottom?: number };

const PUSH: [string, string] = ['Pousse', 'Descends'];
const TEMPO: Record<string, Tempo> = {
  squat: { conc: 0, cues: PUSH }, squat_back: { conc: 0, cues: PUSH }, squat_front: { conc: 0, cues: PUSH },
  squat_goblet: { conc: 0, cues: PUSH }, squat_overhead: { conc: 0, cues: PUSH }, squat_machine: { conc: 0, cues: PUSH },
  leg_press: { conc: 1, cues: PUSH }, pistol: { conc: 0, cues: PUSH, ecc: 2.4, con: 1.3 },
  lunge: { conc: 0, cues: PUSH }, lunge_db: { conc: 0, cues: PUSH }, step_up: { conc: 1, cues: ['Monte', 'Redescends'] },
  deadlift: { conc: 1, cues: ['Tire', 'Repose'], con: 1.3, holdBottom: 0.6 },
  rdl: { conc: 0, cues: ['Remonte', 'Hanches en arrière'] }, rdl_db: { conc: 0, cues: ['Remonte', 'Hanches en arrière'] },
  single_leg_rdl: { conc: 0, cues: ['Remonte', 'Hanche en arrière'] }, good_morning: { conc: 0, cues: ['Remonte', 'Hanches en arrière'] },
  hip_thrust: { conc: 1, cues: ['Hanches en haut', 'Redescends'], holdTop: 0.8 }, glute_bridge: { conc: 1, cues: ['Hanches en haut', 'Redescends'], holdTop: 0.8 },
  back_extension: { conc: 1, cues: ['Remonte', 'Descends'] },
  bench_press: { conc: 0, cues: PUSH }, bench_press_db: { conc: 0, cues: PUSH }, incline_press: { conc: 0, cues: PUSH },
  chest_fly: { conc: 0, cues: ['Rapproche', 'Ouvre'] },
  pushup: { conc: 0, cues: PUSH }, pushup_knees: { conc: 0, cues: PUSH }, pushup_incline: { conc: 0, cues: PUSH },
  pushup_decline: { conc: 0, cues: PUSH }, pike_pushup: { conc: 0, cues: PUSH }, dip: { conc: 0, cues: PUSH },
  overhead_press: { conc: 1, cues: ['Pousse', 'Redescends'] }, overhead_press_db: { conc: 1, cues: ['Pousse', 'Redescends'] },
  seated_press: { conc: 1, cues: ['Pousse', 'Redescends'] }, landmine_press: { conc: 1, cues: ['Pousse', 'Redescends'] },
  lateral_raise: { conc: 1, cues: ['Monte', 'Redescends'] }, front_raise: { conc: 1, cues: ['Monte', 'Redescends'] },
  shrug: { conc: 1, cues: ['Hausse', 'Relâche'], holdTop: 0.8 },
  row_bent: { conc: 1, cues: ['Tire', 'Tends les bras'] }, row_bent_db: { conc: 1, cues: ['Tire', 'Tends les bras'] },
  row_one_arm: { conc: 1, cues: ['Tire', 'Tends le bras'] }, seated_row: { conc: 1, cues: ['Tire', 'Reviens'] },
  face_pull: { conc: 1, cues: ['Tire', 'Reviens'] }, inverted_row: { conc: 1, cues: ['Tire', 'Redescends'] },
  pullup: { conc: 1, cues: ['Tire', 'Redescends'], con: 1.2 }, pullup_weighted: { conc: 1, cues: ['Tire', 'Redescends'], con: 1.3 },
  pullup_band: { conc: 1, cues: ['Tire', 'Redescends'], con: 1.2 }, lat_pulldown: { conc: 1, cues: ['Tire', 'Remonte'] },
  straight_arm_pulldown: { conc: 1, cues: ['Abaisse', 'Remonte'] },
  curl: { conc: 1, cues: ['Monte', 'Redescends'] }, curl_bar: { conc: 1, cues: ['Monte', 'Redescends'] },
  curl_preacher: { conc: 1, cues: ['Monte', 'Redescends'] }, curl_concentration: { conc: 1, cues: ['Monte', 'Redescends'] },
  triceps_pushdown: { conc: 1, cues: ['Pousse', 'Remonte'] }, triceps_overhead: { conc: 1, cues: ['Tends', 'Plie'] },
  triceps_kickback: { conc: 1, cues: ['Tends', 'Plie'] }, wrist_curl: { conc: 1, cues: ['Enroule', 'Relâche'], ecc: 1.6, con: 0.9 },
  calf_raise: { conc: 1, cues: ['Monte', 'Redescends'], holdTop: 0.8 },
  leg_curl_seated: { conc: 1, cues: ['Plie', 'Tends'] }, leg_extension: { conc: 1, cues: ['Tends', 'Plie'] },
  leg_curl_lying: { conc: 1, cues: ['Plie', 'Tends'] },
  nordic: { conc: 0, cues: ['Remonte', 'Freine la descente'], ecc: 3, con: 1.4 },
  ab_wheel: { conc: 0, cues: ['Reviens', 'Déroule'], ecc: 2, con: 1.4 }, v_up: { conc: 1, cues: ['Ferme', 'Allonge'] },
  ghd_situp: { conc: 1, cues: ['Remonte', 'Descends'] }, dragon_flag: { conc: 0, cues: ['Monte', 'Descends lentement'], ecc: 2.6, con: 1.3 },
  rower: { conc: 1, cues: ['Tire', 'Reviens'], ecc: 1.3, con: 0.9, holdTop: 0.1, holdBottom: 0.1 },
};

// Held positions: the figure only breathes, the muscles stay lit.
const HOLD_CUE: Record<string, string> = {
  plank: 'Tiens, gainé', side_plank: 'Tiens, gainé', hollow_hold: 'Tiens, dos plaqué', l_sit: 'Tiens',
  deadhang: 'Tiens, épaules actives', equilibre: 'Tiens l\'équilibre', superman: 'Tiens',
  hamstring_stretch: 'Respire, relâche', hip_flexor_stretch: 'Respire, relâche', chest_stretch: 'Respire, relâche',
  warrior: 'Respire', downward_dog: 'Respire, talons au sol', breathing: 'Inspire… expire',
};

const FRONT_VIEW = ['squat', 'squat_back', 'squat_front', 'squat_goblet', 'squat_overhead', 'squat_jump', 'pistol', 'lunge', 'lunge_db',
  'step_up', 'deadlift', 'rdl', 'rdl_db', 'good_morning', 'overhead_press', 'overhead_press_db', 'front_raise', 'curl', 'curl_bar',
  'triceps_overhead', 'calf_raise', 'thruster', 'carry', 'wall_ball', 'kb_swing'];
for (const name of FRONT_VIEW) if (CLIPS[name]) CLIPS[name].front = true;

for (const [name, t] of Object.entries(TEMPO)) {
  const clip = CLIPS[name];
  if (!clip || clip.keys.length !== 2) continue;
  const ecc = t.ecc ?? 2, con = t.con ?? 1;
  clip.keys = clip.keys.map((key, i) => {
    const isConc = i === t.conc;
    return {
      ...key,
      dur: isConc ? con : ecc,
      hold: isConc ? (t.holdTop ?? 0.45) : (t.holdBottom ?? 0.3),
      ease: isConc ? 'inOut' : 'inOut',
      phase: isConc ? 'conc' : 'ecc',
      label: isConc ? t.cues[0] : t.cues[1],
    };
  });
}
for (const [name, cue] of Object.entries(HOLD_CUE)) {
  const clip = CLIPS[name];
  if (!clip) continue;
  clip.isometric = true;
  clip.keys = clip.keys.map(key => ({ ...key, phase: 'iso', label: cue }));
}


// Exact exercise name → clip (explicit, so a name never silently gets the
// wrong animation as the catalogue grows).
const EXACT: Record<string, string> = {
  // squat
  'Squat': 'squat', 'Chaise (Wall Sit)': 'squat', 'Squat Lesté (gilet)': 'squat', 'Squat Barre': 'squat_back', 'Box Squat': 'squat_back',
  'Zercher Squat': 'squat_goblet', 'Squat Avant': 'squat_front', 'Squat Overhead': 'squat_overhead',
  'Squat Goblet': 'squat_goblet', 'Squat Goblet Lent': 'squat_goblet', 'Goblet Squat Kettlebell': 'squat_goblet',
  'Sandbag Squat': 'squat_goblet', 'Landmine Squat': 'squat_goblet', 'Squat Machine': 'squat_machine',
  'Hack Squat Machine': 'squat_machine', 'Leg Press': 'leg_press', 'Squat Jump': 'squat_jump',
  'Pistol Squat': 'pistol', 'Pistol Squat Assisté': 'pistol', 'Thruster': 'thruster',
  // lunges
  'Fentes': 'lunge', 'Fentes Profondes': 'lunge', 'Fentes Marchées': 'lunge_db', 'Fentes Sautées': 'lunge_jump',
  'Step Up': 'step_up', 'Step Up Haltères': 'step_up',
  // hinge
  'Soulevé de Terre': 'deadlift', 'Soulevé de Terre Trap Bar': 'deadlift', 'Soulevé de Terre Roumain': 'rdl',
  'Hip Hinge Kettlebell': 'rdl_db', 'Good Morning': 'good_morning', 'Single Leg RDL': 'single_leg_rdl',
  'Kettlebell Swing': 'kb_swing', 'Kettlebell Snatch': 'kb_swing', 'Kettlebell Clean': 'kb_clean',
  'Hip Thrust': 'hip_thrust', 'Ischio Hip Thrust': 'hip_thrust', 'Pont Fessier (Glute Bridge)': 'glute_bridge',
  'Pont Fessier Unilatéral': 'glute_bridge', 'Donkey Kicks Lestés': 'bird_dog', 'Extension Lombaire': 'back_extension',
  // press
  'Développé Couché': 'bench_press', 'Développé Couché Machine': 'bench_press', 'Développé Couché Haltères': 'bench_press_db',
  'Développé Incliné': 'incline_press', 'Développé Incliné Haltères': 'incline_press', 'Développé Incliné Machine': 'incline_press',
  'Développé Poitrine Assis': 'seated_row', 'Écartés Haltères': 'chest_fly', 'Butterfly': 'chest_fly', 'Pec Deck': 'chest_fly', 'Cable Crossover': 'chest_fly',
  'Pompes': 'pushup', 'Pompes Diamant': 'pushup', 'Pompes Serrées': 'pushup', 'Pompes sur poings': 'pushup', 'Pompes Lestées': 'pushup',
  'Pompes Archer': 'pushup', 'Chaturanga': 'pushup', 'Pompes Inclinées': 'pushup_incline', 'Pompes Déclinées': 'pushup_decline',
  'Pompes Épaules': 'pike_pushup', 'Dips': 'dip',
  'Développé Militaire': 'overhead_press', 'Développé Machine': 'seated_press', 'Développé Militaire Haltères': 'overhead_press_db',
  'Développé Épaules Assis': 'seated_press', 'Landmine Press': 'landmine_press',
  'Élévations Latérales': 'lateral_raise', 'Élévations Latérales Assises': 'lateral_raise', 'Élévations Frontales': 'front_raise',
  'Shrugs': 'shrug', 'Shrugs Haltères': 'shrug', 'Shrugs Trap Bar': 'shrug',
  // pull
  'Tirage Horizontal Barre': 'row_bent', 'Rowing Barre Hexagonale': 'row_bent', 'Rowing Landmine': 'row_bent',
  'Rowing Haltères Buste Penché': 'row_bent_db', 'Rowing Haltère Un Bras': 'row_one_arm', 'Rowing Kettlebell': 'row_one_arm',
  'Rowing Sac de Sable': 'row_bent', 'Renegade Row': 'plank_dynamic', 'Tirage Horizontal': 'seated_row',
  'Tirage Élastique Horizontal': 'seated_row', 'Rowing Assis Élastique': 'seated_row', 'Tirage Élastique Nage': 'straight_arm_pulldown',
  'Face Pull': 'face_pull', 'Y-T-W Raises (dos nageur)': 'ytw', 'Traction Australienne': 'inverted_row', 'Rowing sous Table': 'inverted_row',
  'Traction Pronation': 'pullup', 'Traction Supination': 'pullup', 'Pull-up Ladder': 'pullup', 'Traction Pronation Lestée': 'pullup_weighted',
  'Traction Assistée Élastique': 'pullup_band', 'Lat Pulldown': 'lat_pulldown', 'Tirage Poulie Haute': 'lat_pulldown', 'Tirage Nuque Poulie': 'lat_pulldown',
  'Traction Élastique Assise': 'lat_pulldown', 'Pull-down': 'straight_arm_pulldown', 'Muscle-up': 'pullup', 'Deadhang': 'deadhang',
  // arms
  'Curl Biceps': 'curl', 'Curl Marteau': 'curl', 'Curl Biceps Assis': 'curl_concentration', 'Curl Barre': 'curl_bar', 'Curl Poulie': 'curl_bar',
  'Curl Pupitre': 'curl_preacher', 'Curl Concentré': 'curl_concentration',
  'Extension Triceps': 'triceps_pushdown', 'Extension Triceps Poulie': 'triceps_pushdown', 'Extension Triceps Haltère': 'triceps_overhead',
  'Extension Triceps Assis': 'triceps_overhead', 'Kick-back Triceps': 'triceps_kickback',
  'Wrist Curl': 'wrist_curl', 'Wrist Curl Inversé': 'wrist_curl',
  // legs isolation
  'Mollets Debout': 'calf_raise', 'Calf Raise Machine': 'calf_raise', 'Calf Raises Excentrique': 'calf_raise',
  'Leg Curl': 'leg_curl_lying', 'Leg Curl Assis': 'leg_curl_seated', 'Leg Extension': 'leg_extension', 'Nordic Hamstring': 'nordic', 'Leg Curl Glissé': 'glute_bridge',
  // core
  'Gainage Planche': 'plank', 'Gainage Assis': 'breathing', 'Hollow Body Hold': 'hollow_hold', 'Gainage Latéral': 'side_plank',
  'Gainage Dynamique': 'plank_dynamic', 'Plank Up-Down': 'plank_dynamic', 'Plank Shoulder Tap': 'shoulder_tap',
  'Dead Bug': 'dead_bug', 'Bird-Dog': 'bird_dog', 'Superman': 'superman', 'Ab Wheel Rollout': 'ab_wheel',
  'Pilates Hundred': 'hollow_hold', 'Pilates Roll Up': 'v_up', 'V-Up': 'v_up', 'GHD Sit-up': 'ghd_situp',
  'Dragon Flag': 'dragon_flag', 'L-Sit': 'l_sit', 'Élévation Jambe Lestée': 'v_up',
  'Russian Twist': 'russian_twist', 'Russian Twist Lesté': 'russian_twist', 'Russian Twist Médecine Ball': 'russian_twist',
  'Landmine Rotation': 'russian_twist', 'Rotation Assise (Buste)': 'seated_rotation', 'Équilibre Unipodal': 'equilibre',
  // carries / functional
  'Farmer Walk': 'carry', 'Sandbag Carry': 'carry', 'Marche Lestée (Rucking)': 'carry', 'Bear Crawl': 'bear_crawl',
  'Sled Push': 'sled_push', 'Prowler Push': 'sled_push', 'Sled Pull': 'sled_push', 'Sandbag Clean': 'clean',
  'Tyre Flip': 'deadlift', 'Sledgehammer Swing': 'sledgehammer', 'Turkish Get Up': 'side_plank',
  'Finger Board': 'deadhang', 'System Board': 'deadhang', 'Campus Board': 'pullup',
  // conditioning
  'Burpees': 'burpee', 'Mountain Climber': 'mountain_climber', 'High Knees': 'high_knees', 'Jumping Jacks': 'jumping_jacks',
  'Step Touch Cardio': 'shuffle', 'Battle Rope Wave': 'battle_rope', 'Box Jump': 'box_jump',
  'Medicine Ball Slam': 'med_ball_slam', 'Wall Ball Shot': 'wall_ball',
  'Assault Bike Intervalles': 'cycling', 'Assault Bike Continu': 'cycling', 'Cycling': 'cycling',
  'Corde à Sauter Intervalles': 'jump_rope', 'Corde à Sauter': 'jump_rope', 'Jump Rope': 'jump_rope',
  'Sprint Interval': 'running', 'Running': 'running', 'Elliptique': 'running', 'Stairmaster': 'step_up', 'Rowing': 'rower',
  'Échelle Agilité Ickey Shuffle': 'shuffle', 'Échelle Agilité In-Out': 'shuffle', 'Sprint Navette (cônes)': 'running',
  'Slalom Cônes': 'shuffle', 'Pas Chassés (Shuffle)': 'shuffle',
  // combat
  'Shadow Boxing': 'punch', 'Jab Cross': 'punch', 'Jab Cross (Boxe Française)': 'punch', 'Hook Uppercut': 'punch',
  'Defense Slip': 'punch', 'Speed Bag': 'punch', 'Punching Bag Combo': 'punch', 'Punching Bag Combo (Boxe Anglaise)': 'punch',
  'Punching Bag Combo (Muay Thaï)': 'kick', 'Punching Bag Combo (Kickboxing)': 'kick',
  'Kick Drill': 'kick', 'Kick Drill (Muay Thaï)': 'kick', 'Kick Drill (Boxe Française)': 'kick', 'Kick Drill (Kickboxing)': 'kick',
  // mobility
  'Cat-Cow': 'cat_cow', 'Rotation Thoracique': 'thoracic_rotation', 'Rotation Hanche Assise': 'seated_rotation',
  'Cercles de Chevilles': 'equilibre', 'Cercles Épaules': 'shoulder_circles',
  'Hip Flexor Stretch': 'hip_flexor_stretch', 'Étirements Psoas': 'hip_flexor_stretch',
  'Étirements Poitrine': 'chest_stretch', 'Étirements Poitrine (mains derrière dos)': 'chest_stretch',
  'Étirements Ischio-Jambiers (toucher orteils)': 'hamstring_stretch', 'Étirements Ischio-Jambiers (sangle)': 'hamstring_stretch',
  'Étirements Assistés (bloc)': 'hamstring_stretch', 'Étirement Nuque (flexion latérale)': 'chest_stretch',
  'Mobilité Guidée (tapis de sol)': 'cat_cow', 'Auto-massage Dos (balle)': 'massage_ball', 'Auto-massage Pieds (balle)': 'calf_raise',
  'Respiration Diaphragmatique': 'breathing', 'Warrior Flow': 'warrior', 'Warrior I': 'warrior', 'Warrior II': 'warrior',
  'Downward Dog': 'downward_dog', 'Tree Pose': 'equilibre',
};

const PATTERN_FALLBACK: Record<string, string> = {
  poussee_horizontale: 'pushup', poussee_horizontale_isolation: 'chest_fly', poussee_verticale: 'overhead_press',
  poussee_verticale_isolation: 'lateral_raise', arriere_epaule: 'face_pull', tirage_horizontal: 'row_bent',
  tirage_vertical: 'pullup', squat: 'squat', hinge: 'rdl', fente: 'lunge', biceps: 'curl', avant_bras: 'wrist_curl',
  triceps: 'triceps_pushdown', mollets: 'calf_raise', jambes_isolation_ischio: 'leg_curl_seated',
  jambes_isolation_quad: 'leg_extension', core: 'plank', explosif: 'burpee', trapezes: 'shrug',
  doigts_escalade: 'deadhang', complexe_full_body: 'thruster', portage_charge: 'carry', etirement: 'chest_stretch',
};

export function getExerciseClip(exerciseName: string): Clip | null {
  const key = EXACT[exerciseName]
    ?? PATTERN_FALLBACK[getMovementPatternName(exerciseName) ?? '']
    ?? null;
  return key ? CLIPS[key] ?? null : null;
}

export const EXACT_CLIP_NAMES = EXACT;
