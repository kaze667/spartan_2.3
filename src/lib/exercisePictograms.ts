import type { PictogramShape } from '../components/ExercisePictogram';
import { getMovementPatternName } from './exerciseDatabase';

// ─────────────────────────────────────────────────────────────────────────────
// Pose library — one entry per visually distinct movement. Each shape is a
// tiny stick figure (head + straight-line limbs) morphing between two poses.
// Coordinates live on a 0–100 × 0–120 canvas, side view, facing right.
//
// This is a first batch covering the compound/most-used movements in the
// program (~30 shapes). Exercises without a bespoke entry below fall back to
// the closest relative via their movement pattern (see PATTERN_FALLBACK at
// the bottom) rather than showing nothing — so every exercise always gets
// *some* reasonable animation, even before it gets its own dedicated one.
// ─────────────────────────────────────────────────────────────────────────────

const SHAPES: Record<string, PictogramShape> = {
  // ── Squat / hinge / posterior chain ────────────────────────────────────
  squat: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 48, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 58 }, { x: 50, y: 80 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 46, y: 58 }], poseB: [{ x: 50, y: 58 }, { x: 75, y: 45 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 83 }], poseB: [{ x: 50, y: 80 }, { x: 72, y: 86 }] },
      { kind: 'line', poseA: [{ x: 50, y: 83 }, { x: 50, y: 105 }], poseB: [{ x: 72, y: 86 }, { x: 62, y: 105 }] },
    ],
    handAnchor: { poseA: { x: 46, y: 58 }, poseB: { x: 75, y: 45 } },
  },
  squat_barbell_back: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 48, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 58 }, { x: 50, y: 80 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 58, y: 30 }], poseB: [{ x: 50, y: 58 }, { x: 62, y: 56 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 83 }], poseB: [{ x: 50, y: 80 }, { x: 72, y: 86 }] },
      { kind: 'line', poseA: [{ x: 50, y: 83 }, { x: 50, y: 105 }], poseB: [{ x: 72, y: 86 }, { x: 62, y: 105 }] },
      { kind: 'line', poseA: [{ x: 35, y: 30 }, { x: 65, y: 30 }], poseB: [{ x: 38, y: 56 }, { x: 62, y: 56 }], role: 'prop', width: 7 },
    ],
  },
  squat_barbell_front: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 48, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 58 }, { x: 50, y: 80 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 65, y: 28 }], poseB: [{ x: 50, y: 58 }, { x: 80, y: 54 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 83 }], poseB: [{ x: 50, y: 80 }, { x: 72, y: 86 }] },
      { kind: 'line', poseA: [{ x: 50, y: 83 }, { x: 50, y: 105 }], poseB: [{ x: 72, y: 86 }, { x: 62, y: 105 }] },
      { kind: 'line', poseA: [{ x: 55, y: 28 }, { x: 78, y: 28 }], poseB: [{ x: 70, y: 54 }, { x: 93, y: 54 }], role: 'prop', width: 7 },
    ],
  },
  squat_overhead: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 48, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 58 }, { x: 50, y: 80 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 5 }], poseB: [{ x: 50, y: 58 }, { x: 50, y: 25 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 83 }], poseB: [{ x: 50, y: 80 }, { x: 72, y: 86 }] },
      { kind: 'line', poseA: [{ x: 50, y: 83 }, { x: 50, y: 105 }], poseB: [{ x: 72, y: 86 }, { x: 62, y: 105 }] },
      { kind: 'line', poseA: [{ x: 35, y: 5 }, { x: 65, y: 5 }], poseB: [{ x: 35, y: 25 }, { x: 65, y: 25 }], role: 'prop', width: 7 },
    ],
  },
  squat_box: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 48, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 58 }, { x: 50, y: 80 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 46, y: 58 }], poseB: [{ x: 50, y: 58 }, { x: 75, y: 45 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 83 }], poseB: [{ x: 50, y: 80 }, { x: 72, y: 86 }] },
      { kind: 'line', poseA: [{ x: 50, y: 83 }, { x: 50, y: 105 }], poseB: [{ x: 72, y: 86 }, { x: 62, y: 105 }] },
      { kind: 'line', poseA: [{ x: 40, y: 90 }, { x: 85, y: 90 }], poseB: [{ x: 40, y: 90 }, { x: 85, y: 90 }], role: 'prop', width: 9 },
      { kind: 'line', poseA: [{ x: 40, y: 90 }, { x: 40, y: 105 }], poseB: [{ x: 40, y: 90 }, { x: 40, y: 105 }], role: 'prop' },
      { kind: 'line', poseA: [{ x: 85, y: 90 }, { x: 85, y: 105 }], poseB: [{ x: 85, y: 90 }, { x: 85, y: 105 }], role: 'prop' },
    ],
  },
  squat_zercher: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 48, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 58 }, { x: 50, y: 80 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 54, y: 50 }], poseB: [{ x: 50, y: 58 }, { x: 58, y: 72 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 83 }], poseB: [{ x: 50, y: 80 }, { x: 72, y: 86 }] },
      { kind: 'line', poseA: [{ x: 50, y: 83 }, { x: 50, y: 105 }], poseB: [{ x: 72, y: 86 }, { x: 62, y: 105 }] },
      { kind: 'line', poseA: [{ x: 46, y: 50 }, { x: 62, y: 50 }], poseB: [{ x: 50, y: 72 }, { x: 66, y: 72 }], role: 'prop', width: 6 },
    ],
  },
  squat_front_load: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 48, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 58 }, { x: 50, y: 80 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 54, y: 50 }], poseB: [{ x: 50, y: 58 }, { x: 56, y: 68 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 83 }], poseB: [{ x: 50, y: 80 }, { x: 72, y: 86 }] },
      { kind: 'line', poseA: [{ x: 50, y: 83 }, { x: 50, y: 105 }], poseB: [{ x: 72, y: 86 }, { x: 62, y: 105 }] },
    ],
    handAnchor: { poseA: { x: 54, y: 50 }, poseB: { x: 56, y: 68 } },
  },
  squat_machine: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 48, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 58 }, { x: 50, y: 80 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 48, y: 40 }], poseB: [{ x: 50, y: 58 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 83 }], poseB: [{ x: 50, y: 80 }, { x: 72, y: 86 }] },
      { kind: 'line', poseA: [{ x: 50, y: 83 }, { x: 50, y: 105 }], poseB: [{ x: 72, y: 86 }, { x: 62, y: 105 }] },
      { kind: 'line', poseA: [{ x: 20, y: 15 }, { x: 20, y: 105 }], poseB: [{ x: 20, y: 15 }, { x: 20, y: 105 }], role: 'prop', width: 4 },
      { kind: 'line', poseA: [{ x: 80, y: 15 }, { x: 80, y: 105 }], poseB: [{ x: 80, y: 15 }, { x: 80, y: 105 }], role: 'prop', width: 4 },
    ],
  },
  squat_hack: {
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 30, y: 30, r: 9 }, poseB: { x: 25, y: 55, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 40 }, { x: 45, y: 68 }], poseB: [{ x: 32, y: 62 }, { x: 45, y: 80 }] },
      { kind: 'line', poseA: [{ x: 35, y: 40 }, { x: 20, y: 55 }], poseB: [{ x: 32, y: 62 }, { x: 18, y: 72 }] },
      { kind: 'line', poseA: [{ x: 45, y: 68 }, { x: 75, y: 60 }], poseB: [{ x: 45, y: 80 }, { x: 85, y: 78 }] },
      { kind: 'line', poseA: [{ x: 15, y: 20 }, { x: 40, y: 90 }], poseB: [{ x: 15, y: 20 }, { x: 40, y: 90 }], role: 'prop', width: 8 },
    ],
  },
  leg_press: {
    segments: [
      { kind: 'circle', poseA: { x: 15, y: 55, r: 9 }, poseB: { x: 15, y: 55, r: 9 } },
      { kind: 'line', poseA: [{ x: 27, y: 60 }, { x: 55, y: 68 }], poseB: [{ x: 27, y: 60 }, { x: 55, y: 68 }] },
      { kind: 'line', poseA: [{ x: 27, y: 60 }, { x: 20, y: 90 }], poseB: [{ x: 27, y: 60 }, { x: 20, y: 90 }] },
      { kind: 'line', poseA: [{ x: 55, y: 68 }, { x: 62, y: 92 }], poseB: [{ x: 55, y: 68 }, { x: 85, y: 78 }] },
      { kind: 'line', poseA: [{ x: 62, y: 92 }, { x: 62, y: 100 }], poseB: [{ x: 85, y: 78 }, { x: 88, y: 82 }], width: 10 },
      { kind: 'line', poseA: [{ x: 55, y: 100 }, { x: 70, y: 100 }], poseB: [{ x: 78, y: 80 }, { x: 95, y: 80 }], role: 'prop', width: 9 },
    ],
  },
  squat_jump: {
    ground: true,
    durationSeconds: 1.3,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 48, r: 9 }, poseB: { x: 50, y: 12, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 58 }, { x: 50, y: 80 }], poseB: [{ x: 50, y: 22 }, { x: 50, y: 48 }] },
      { kind: 'line', poseA: [{ x: 50, y: 58 }, { x: 75, y: 45 }], poseB: [{ x: 50, y: 22 }, { x: 50, y: 2 }] },
      { kind: 'line', poseA: [{ x: 50, y: 80 }, { x: 72, y: 86 }], poseB: [{ x: 50, y: 48 }, { x: 50, y: 70 }] },
      { kind: 'line', poseA: [{ x: 72, y: 86 }, { x: 62, y: 105 }], poseB: [{ x: 50, y: 70 }, { x: 50, y: 90 }] },
    ],
  },
  thruster: {
    ground: true,
    durationSeconds: 1.6,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 48, r: 9 }, poseB: { x: 50, y: 12, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 58 }, { x: 50, y: 80 }], poseB: [{ x: 50, y: 22 }, { x: 50, y: 50 }] },
      { kind: 'line', poseA: [{ x: 50, y: 58 }, { x: 62, y: 56 }], poseB: [{ x: 50, y: 22 }, { x: 50, y: 0 }] },
      { kind: 'line', poseA: [{ x: 50, y: 80 }, { x: 72, y: 86 }], poseB: [{ x: 50, y: 50 }, { x: 50, y: 78 }] },
      { kind: 'line', poseA: [{ x: 72, y: 86 }, { x: 62, y: 105 }], poseB: [{ x: 50, y: 78 }, { x: 50, y: 105 }] },
    ],
    handAnchor: { poseA: { x: 62, y: 56 }, poseB: { x: 50, y: 0 } },
  },
  squat_unilateral: {
    ground: true,
    durationSeconds: 2.1,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 52, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 64 }, { x: 50, y: 87 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 70, y: 40 }], poseB: [{ x: 50, y: 64 }, { x: 88, y: 52 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 87 }, { x: 50, y: 105 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 80, y: 95 }], poseB: [{ x: 50, y: 87 }, { x: 98, y: 80 }] },
    ],
  },
  hinge: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 78, y: 33, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 60 }], poseB: [{ x: 78, y: 43 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 78, y: 43 }, { x: 74, y: 88 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
    ],
    handAnchor: { poseA: { x: 50, y: 62 }, poseB: { x: 74, y: 88 } },
  },
  good_morning: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 78, y: 33, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 60 }], poseB: [{ x: 78, y: 43 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 58, y: 30 }], poseB: [{ x: 78, y: 43 }, { x: 90, y: 42 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
      { kind: 'line', poseA: [{ x: 35, y: 30 }, { x: 65, y: 30 }], poseB: [{ x: 65, y: 42 }, { x: 95, y: 42 }], role: 'prop', width: 7 },
    ],
  },
  kettlebell_swing: {
    ground: true,
    durationSeconds: 1.0,
    segments: [
      { kind: 'circle', poseA: { x: 55, y: 30, r: 9 }, poseB: { x: 78, y: 33, r: 9 } },
      { kind: 'line', poseA: [{ x: 55, y: 40 }, { x: 50, y: 62 }], poseB: [{ x: 78, y: 43 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 55, y: 40 }, { x: 50, y: 15 }], poseB: [{ x: 78, y: 43 }, { x: 78, y: 78 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
    ],
    handAnchor: { poseA: { x: 50, y: 15 }, poseB: { x: 78, y: 78 } },
  },
  back_extension: {
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 85, r: 9 }, poseB: { x: 20, y: 60, r: 9 } },
      { kind: 'line', poseA: [{ x: 33, y: 85 }, { x: 60, y: 78 }], poseB: [{ x: 33, y: 62 }, { x: 60, y: 78 }] },
      { kind: 'line', poseA: [{ x: 33, y: 85 }, { x: 15, y: 78 }], poseB: [{ x: 33, y: 62 }, { x: 15, y: 55 }] },
      { kind: 'line', poseA: [{ x: 60, y: 78 }, { x: 90, y: 80 }], poseB: [{ x: 60, y: 78 }, { x: 90, y: 80 }] },
      { kind: 'line', poseA: [{ x: 55, y: 72 }, { x: 55, y: 88 }], poseB: [{ x: 55, y: 72 }, { x: 55, y: 88 }], role: 'prop', width: 9 },
    ],
  },
  hip_thrust: {
    segments: [
      { kind: 'circle', poseA: { x: 15, y: 65, r: 9 }, poseB: { x: 15, y: 65, r: 9 } },
      { kind: 'line', poseA: [{ x: 25, y: 68 }, { x: 55, y: 90 }], poseB: [{ x: 25, y: 68 }, { x: 57, y: 68 }] },
      { kind: 'line', poseA: [{ x: 25, y: 68 }, { x: 20, y: 78 }], poseB: [{ x: 25, y: 68 }, { x: 20, y: 78 }] },
      { kind: 'line', poseA: [{ x: 55, y: 90 }, { x: 72, y: 88 }], poseB: [{ x: 57, y: 68 }, { x: 72, y: 80 }] },
      { kind: 'line', poseA: [{ x: 72, y: 88 }, { x: 78, y: 105 }], poseB: [{ x: 72, y: 80 }, { x: 78, y: 105 }] },
      { kind: 'line', poseA: [{ x: 10, y: 65 }, { x: 10, y: 100 }], poseB: [{ x: 10, y: 65 }, { x: 10, y: 100 }], role: 'prop', width: 9 },
    ],
  },
  hinge_unilateral: {
    ground: true,
    durationSeconds: 2.1,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 82, y: 42, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 60 }], poseB: [{ x: 82, y: 48 }, { x: 50, y: 58 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 82, y: 48 }, { x: 84, y: 82 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 58 }, { x: 50, y: 105 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 60, y: 100 }], poseB: [{ x: 50, y: 58 }, { x: 15, y: 38 }] },
    ],
  },
  glute_bridge: {
    ground: true,
    durationSeconds: 1.7,
    segments: [
      { kind: 'circle', poseA: { x: 18, y: 88, r: 9 }, poseB: { x: 18, y: 88, r: 9 } },
      { kind: 'line', poseA: [{ x: 28, y: 88 }, { x: 55, y: 90 }], poseB: [{ x: 28, y: 88 }, { x: 57, y: 68 }] },
      { kind: 'line', poseA: [{ x: 28, y: 88 }, { x: 22, y: 98 }], poseB: [{ x: 28, y: 88 }, { x: 22, y: 98 }] },
      { kind: 'line', poseA: [{ x: 55, y: 90 }, { x: 72, y: 88 }], poseB: [{ x: 57, y: 68 }, { x: 72, y: 80 }] },
      { kind: 'line', poseA: [{ x: 72, y: 88 }, { x: 78, y: 105 }], poseB: [{ x: 72, y: 80 }, { x: 78, y: 105 }] },
    ],
  },

  // ── Chest press family (bench prop = static rear line) ─────────────────
  bench_press_flat: {
    durationSeconds: 2.0,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 78, r: 9 }, poseB: { x: 20, y: 78, r: 9 } },
      { kind: 'line', poseA: [{ x: 33, y: 78 }, { x: 63, y: 78 }], poseB: [{ x: 33, y: 78 }, { x: 63, y: 78 }] },
      { kind: 'line', poseA: [{ x: 33, y: 78 }, { x: 33, y: 42 }], poseB: [{ x: 33, y: 78 }, { x: 48, y: 74 }] },
      { kind: 'line', poseA: [{ x: 63, y: 78 }, { x: 82, y: 90 }], poseB: [{ x: 63, y: 78 }, { x: 82, y: 90 }] },
      { kind: 'line', poseA: [{ x: 15, y: 90 }, { x: 90, y: 90 }], poseB: [{ x: 15, y: 90 }, { x: 90, y: 90 }], role: 'prop', width: 10 },
      { kind: 'line', poseA: [{ x: 20, y: 90 }, { x: 20, y: 108 }], poseB: [{ x: 20, y: 90 }, { x: 20, y: 108 }], role: 'prop' },
      { kind: 'line', poseA: [{ x: 85, y: 90 }, { x: 85, y: 108 }], poseB: [{ x: 85, y: 90 }, { x: 85, y: 108 }], role: 'prop' },
    ],
    handAnchor: { poseA: { x: 33, y: 42 }, poseB: { x: 48, y: 74 } },
  },
  bench_press_incline: {
    durationSeconds: 2.0,
    segments: [
      { kind: 'circle', poseA: { x: 15, y: 65, r: 9 }, poseB: { x: 15, y: 65, r: 9 } },
      { kind: 'line', poseA: [{ x: 28, y: 73 }, { x: 58, y: 92 }], poseB: [{ x: 28, y: 73 }, { x: 58, y: 92 }] },
      { kind: 'line', poseA: [{ x: 28, y: 73 }, { x: 28, y: 40 }], poseB: [{ x: 28, y: 73 }, { x: 43, y: 65 }] },
      { kind: 'line', poseA: [{ x: 58, y: 92 }, { x: 80, y: 98 }], poseB: [{ x: 58, y: 92 }, { x: 80, y: 98 }] },
      { kind: 'line', poseA: [{ x: 22, y: 55 }, { x: 62, y: 98 }], poseB: [{ x: 22, y: 55 }, { x: 62, y: 98 }], role: 'prop', width: 10 },
      { kind: 'line', poseA: [{ x: 20, y: 50 }, { x: 20, y: 108 }], poseB: [{ x: 20, y: 50 }, { x: 20, y: 108 }], role: 'prop' },
    ],
    handAnchor: { poseA: { x: 28, y: 40 }, poseB: { x: 43, y: 65 } },
  },
  pushup: {
    ground: true,
    durationSeconds: 1.8,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 64, r: 9 }, poseB: { x: 20, y: 86, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 65, y: 70 }], poseB: [{ x: 35, y: 86 }, { x: 65, y: 84 }] },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 38, y: 100 }], poseB: [{ x: 35, y: 86 }, { x: 38, y: 100 }] },
      { kind: 'line', poseA: [{ x: 65, y: 70 }, { x: 92, y: 80 }], poseB: [{ x: 65, y: 84 }, { x: 92, y: 80 }] },
    ],
  },
  pushup_diamond: {
    ground: true,
    durationSeconds: 1.8,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 64, r: 9 }, poseB: { x: 20, y: 86, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 65, y: 70 }], poseB: [{ x: 35, y: 86 }, { x: 65, y: 84 }] },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 42, y: 100 }], poseB: [{ x: 35, y: 86 }, { x: 42, y: 100 }] },
      { kind: 'line', poseA: [{ x: 65, y: 70 }, { x: 92, y: 80 }], poseB: [{ x: 65, y: 84 }, { x: 92, y: 80 }] },
      { kind: 'circle', poseA: { x: 42, y: 100, r: 3 }, poseB: { x: 42, y: 100, r: 3 }, role: 'prop' },
    ],
  },
  pushup_close: {
    ground: true,
    durationSeconds: 1.8,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 64, r: 9 }, poseB: { x: 20, y: 86, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 65, y: 70 }], poseB: [{ x: 35, y: 86 }, { x: 65, y: 84 }] },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 40, y: 100 }], poseB: [{ x: 35, y: 86 }, { x: 40, y: 100 }] },
      { kind: 'line', poseA: [{ x: 65, y: 70 }, { x: 92, y: 80 }], poseB: [{ x: 65, y: 84 }, { x: 92, y: 80 }] },
    ],
  },
  pushup_incline: {
    segments: [
      { kind: 'circle', poseA: { x: 26, y: 58, r: 9 }, poseB: { x: 26, y: 76, r: 9 } },
      { kind: 'line', poseA: [{ x: 38, y: 58 }, { x: 70, y: 72 }], poseB: [{ x: 38, y: 76 }, { x: 70, y: 78 }] },
      { kind: 'line', poseA: [{ x: 38, y: 58 }, { x: 40, y: 88 }], poseB: [{ x: 38, y: 76 }, { x: 40, y: 88 }] },
      { kind: 'line', poseA: [{ x: 70, y: 72 }, { x: 95, y: 100 }], poseB: [{ x: 70, y: 78 }, { x: 95, y: 100 }] },
      { kind: 'line', poseA: [{ x: 28, y: 88 }, { x: 55, y: 88 }], poseB: [{ x: 28, y: 88 }, { x: 55, y: 88 }], role: 'prop', width: 8 },
      { kind: 'line', poseA: [{ x: 30, y: 88 }, { x: 30, y: 105 }], poseB: [{ x: 30, y: 88 }, { x: 30, y: 105 }], role: 'prop' },
      { kind: 'line', poseA: [{ x: 52, y: 88 }, { x: 52, y: 105 }], poseB: [{ x: 52, y: 88 }, { x: 52, y: 105 }], role: 'prop' },
    ],
  },
  pushup_decline: {
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 68, r: 9 }, poseB: { x: 20, y: 84, r: 9 } },
      { kind: 'line', poseA: [{ x: 33, y: 68 }, { x: 66, y: 60 }], poseB: [{ x: 33, y: 84 }, { x: 66, y: 78 }] },
      { kind: 'line', poseA: [{ x: 33, y: 68 }, { x: 35, y: 98 }], poseB: [{ x: 33, y: 84 }, { x: 35, y: 98 }] },
      { kind: 'line', poseA: [{ x: 66, y: 60 }, { x: 90, y: 55 }], poseB: [{ x: 66, y: 78 }, { x: 90, y: 72 }] },
      { kind: 'line', poseA: [{ x: 80, y: 50 }, { x: 100, y: 50 }], poseB: [{ x: 80, y: 50 }, { x: 100, y: 50 }], role: 'prop', width: 8 },
      { kind: 'line', poseA: [{ x: 84, y: 50 }, { x: 84, y: 68 }], poseB: [{ x: 84, y: 50 }, { x: 84, y: 68 }], role: 'prop' },
      { kind: 'line', poseA: [{ x: 97, y: 50 }, { x: 97, y: 68 }], poseB: [{ x: 97, y: 50 }, { x: 97, y: 68 }], role: 'prop' },
    ],
  },
  pushup_fist: {
    ground: true,
    durationSeconds: 1.8,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 64, r: 9 }, poseB: { x: 20, y: 86, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 65, y: 70 }], poseB: [{ x: 35, y: 86 }, { x: 65, y: 84 }] },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 38, y: 96 }], poseB: [{ x: 35, y: 86 }, { x: 38, y: 96 }] },
      { kind: 'line', poseA: [{ x: 65, y: 70 }, { x: 92, y: 80 }], poseB: [{ x: 65, y: 84 }, { x: 92, y: 80 }] },
      { kind: 'circle', poseA: { x: 38, y: 98, r: 4 }, poseB: { x: 38, y: 98, r: 4 } },
    ],
  },
  pushup_weighted: {
    ground: true,
    durationSeconds: 1.8,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 64, r: 9 }, poseB: { x: 20, y: 86, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 65, y: 70 }], poseB: [{ x: 35, y: 86 }, { x: 65, y: 84 }] },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 38, y: 100 }], poseB: [{ x: 35, y: 86 }, { x: 38, y: 100 }] },
      { kind: 'line', poseA: [{ x: 65, y: 70 }, { x: 92, y: 80 }], poseB: [{ x: 65, y: 84 }, { x: 92, y: 80 }] },
      { kind: 'circle', poseA: { x: 48, y: 62, r: 6 }, poseB: { x: 48, y: 79, r: 6 }, role: 'prop' },
    ],
  },
  pushup_archer: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 64, r: 9 }, poseB: { x: 20, y: 86, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 65, y: 70 }], poseB: [{ x: 35, y: 86 }, { x: 65, y: 84 }] },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 40, y: 100 }], poseB: [{ x: 35, y: 86 }, { x: 40, y: 100 }] },
      { kind: 'line', poseA: [{ x: 35, y: 64 }, { x: 20, y: 100 }], poseB: [{ x: 35, y: 86 }, { x: 20, y: 78 }] },
      { kind: 'line', poseA: [{ x: 65, y: 70 }, { x: 92, y: 80 }], poseB: [{ x: 65, y: 84 }, { x: 92, y: 80 }] },
    ],
  },
  pike_pushup: {
    ground: true,
    durationSeconds: 1.8,
    segments: [
      { kind: 'circle', poseA: { x: 30, y: 62, r: 9 }, poseB: { x: 28, y: 85, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 65 }, { x: 55, y: 50 }], poseB: [{ x: 32, y: 87 }, { x: 55, y: 52 }] },
      { kind: 'line', poseA: [{ x: 35, y: 65 }, { x: 30, y: 90 }], poseB: [{ x: 32, y: 87 }, { x: 30, y: 90 }] },
      { kind: 'line', poseA: [{ x: 55, y: 50 }, { x: 88, y: 85 }], poseB: [{ x: 55, y: 52 }, { x: 88, y: 85 }] },
    ],
  },
  dip: {
    durationSeconds: 1.8,
    segments: [
      { kind: 'circle', poseA: { x: 46, y: 20, r: 9 }, poseB: { x: 52, y: 50, r: 9 } },
      { kind: 'line', poseA: [{ x: 48, y: 32 }, { x: 52, y: 58 }], poseB: [{ x: 54, y: 62 }, { x: 58, y: 88 }] },
      { kind: 'line', poseA: [{ x: 48, y: 32 }, { x: 50, y: 55 }], poseB: [{ x: 54, y: 62 }, { x: 50, y: 55 }] },
      { kind: 'line', poseA: [{ x: 52, y: 58 }, { x: 65, y: 75 }], poseB: [{ x: 58, y: 88 }, { x: 72, y: 102 }] },
      { kind: 'line', poseA: [{ x: 50, y: 55 }, { x: 36, y: 55 }], poseB: [{ x: 50, y: 55 }, { x: 36, y: 55 }], role: 'prop', width: 9 },
      { kind: 'line', poseA: [{ x: 50, y: 55 }, { x: 64, y: 55 }], poseB: [{ x: 50, y: 55 }, { x: 64, y: 55 }], role: 'prop', width: 9 },
      { kind: 'line', poseA: [{ x: 50, y: 55 }, { x: 50, y: 108 }], poseB: [{ x: 50, y: 55 }, { x: 50, y: 108 }], role: 'prop' },
    ],
  },
  chest_fly: {
    durationSeconds: 1.8,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 78, r: 9 }, poseB: { x: 20, y: 78, r: 9 } },
      { kind: 'line', poseA: [{ x: 33, y: 78 }, { x: 63, y: 78 }], poseB: [{ x: 33, y: 78 }, { x: 63, y: 78 }] },
      { kind: 'line', poseA: [{ x: 33, y: 78 }, { x: 16, y: 58 }], poseB: [{ x: 33, y: 78 }, { x: 46, y: 48 }] },
      { kind: 'line', poseA: [{ x: 63, y: 78 }, { x: 82, y: 90 }], poseB: [{ x: 63, y: 78 }, { x: 82, y: 90 }] },
      { kind: 'line', poseA: [{ x: 15, y: 90 }, { x: 90, y: 90 }], poseB: [{ x: 15, y: 90 }, { x: 90, y: 90 }], role: 'prop', width: 10 },
      { kind: 'line', poseA: [{ x: 20, y: 90 }, { x: 20, y: 108 }], poseB: [{ x: 20, y: 90 }, { x: 20, y: 108 }], role: 'prop' },
      { kind: 'line', poseA: [{ x: 85, y: 90 }, { x: 85, y: 108 }], poseB: [{ x: 85, y: 90 }, { x: 85, y: 108 }], role: 'prop' },
    ],
    handAnchor: { poseA: { x: 16, y: 58 }, poseB: { x: 46, y: 48 } },
  },

  // ── Shoulders ───────────────────────────────────────────────────────────
  overhead_press: {
    ground: true,
    durationSeconds: 1.8,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 20, r: 9 }, poseB: { x: 50, y: 20, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 34 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 34 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 34 }, { x: 60, y: 48 }], poseB: [{ x: 50, y: 34 }, { x: 52, y: 6 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
    ],
    handAnchor: { poseA: { x: 60, y: 48 }, poseB: { x: 52, y: 6 } },
  },
  landmine_press: {
    ground: true,
    durationSeconds: 1.7,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 20, r: 9 }, poseB: { x: 50, y: 20, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 34 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 34 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 34 }, { x: 58, y: 42 }], poseB: [{ x: 50, y: 34 }, { x: 80, y: 12 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
      { kind: 'line', poseA: [{ x: 58, y: 42 }, { x: 92, y: 108 }], poseB: [{ x: 80, y: 12 }, { x: 92, y: 108 }], role: 'prop', width: 6 },
    ],
  },
  lateral_raise: {
    ground: true,
    durationSeconds: 1.7,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 18, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 46, y: 58 }], poseB: [{ x: 50, y: 32 }, { x: 22, y: 30 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 54, y: 58 }], poseB: [{ x: 50, y: 32 }, { x: 78, y: 30 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
    ],
  },
  raise_front: {
    ground: true,
    durationSeconds: 1.7,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 18, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 56, y: 58 }], poseB: [{ x: 50, y: 32 }, { x: 82, y: 32 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
    ],
  },
  shrug: {
    ground: true,
    durationSeconds: 1.3,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 14, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 65 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 65 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 65 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 65 }, { x: 50, y: 105 }] },
      { kind: 'circle', poseA: { x: 50, y: 30, r: 3.5 }, poseB: { x: 50, y: 22, r: 8 } },
    ],
    handAnchor: { poseA: { x: 50, y: 62 }, poseB: { x: 50, y: 62 } },
  },

  // ── Back / rowing / pulling (pull-up bar prop = static top line) ───────
  row_bilateral: {
    ground: true,
    durationSeconds: 1.7,
    segments: [
      { kind: 'circle', poseA: { x: 78, y: 32, r: 9 }, poseB: { x: 78, y: 32, r: 9 } },
      { kind: 'line', poseA: [{ x: 78, y: 42 }, { x: 50, y: 60 }], poseB: [{ x: 78, y: 42 }, { x: 50, y: 60 }] },
      { kind: 'line', poseA: [{ x: 78, y: 42 }, { x: 92, y: 74 }], poseB: [{ x: 78, y: 42 }, { x: 60, y: 50 }] },
      { kind: 'line', poseA: [{ x: 78, y: 42 }, { x: 86, y: 78 }], poseB: [{ x: 78, y: 42 }, { x: 56, y: 46 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 60 }, { x: 50, y: 105 }] },
    ],
    handAnchor: { poseA: { x: 92, y: 74 }, poseB: { x: 60, y: 50 } },
  },
  seated_row: {
    segments: [
      { kind: 'circle', poseA: { x: 60, y: 35, r: 9 }, poseB: { x: 60, y: 35, r: 9 } },
      { kind: 'line', poseA: [{ x: 58, y: 42 }, { x: 50, y: 62 }], poseB: [{ x: 58, y: 42 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 58, y: 42 }, { x: 85, y: 55 }], poseB: [{ x: 58, y: 42 }, { x: 62, y: 48 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 85, y: 68 }], poseB: [{ x: 50, y: 62 }, { x: 85, y: 68 }] },
      { kind: 'line', poseA: [{ x: 80, y: 65 }, { x: 95, y: 65 }], poseB: [{ x: 80, y: 65 }, { x: 95, y: 65 }], role: 'prop', width: 8 },
    ],
    handAnchor: { poseA: { x: 85, y: 55 }, poseB: { x: 62, y: 48 } },
  },
  face_pull: {
    ground: true,
    durationSeconds: 1.6,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 20, r: 9 }, poseB: { x: 50, y: 20, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 75, y: 35 }], poseB: [{ x: 50, y: 32 }, { x: 32, y: 26 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
    ],
  },
  row_unilateral: {
    ground: true,
    durationSeconds: 1.7,
    segments: [
      { kind: 'circle', poseA: { x: 78, y: 32, r: 9 }, poseB: { x: 78, y: 32, r: 9 } },
      { kind: 'line', poseA: [{ x: 78, y: 42 }, { x: 50, y: 60 }], poseB: [{ x: 78, y: 42 }, { x: 50, y: 60 }] },
      { kind: 'line', poseA: [{ x: 78, y: 42 }, { x: 90, y: 72 }], poseB: [{ x: 78, y: 42 }, { x: 58, y: 48 }] },
      { kind: 'line', poseA: [{ x: 78, y: 42 }, { x: 68, y: 76 }], poseB: [{ x: 78, y: 42 }, { x: 68, y: 76 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 60 }, { x: 50, y: 105 }] },
    ],
    handAnchor: { poseA: { x: 90, y: 72 }, poseB: { x: 58, y: 48 } },
  },
  inverted_row: {
    durationSeconds: 1.8,
    segments: [
      { kind: 'circle', poseA: { x: 72, y: 58, r: 9 }, poseB: { x: 66, y: 42, r: 9 } },
      { kind: 'line', poseA: [{ x: 60, y: 63 }, { x: 30, y: 78 }], poseB: [{ x: 56, y: 47 }, { x: 30, y: 78 }] },
      { kind: 'line', poseA: [{ x: 60, y: 63 }, { x: 66, y: 35 }], poseB: [{ x: 56, y: 47 }, { x: 66, y: 35 }] },
      { kind: 'line', poseA: [{ x: 30, y: 78 }, { x: 8, y: 92 }], poseB: [{ x: 30, y: 78 }, { x: 8, y: 92 }] },
      { kind: 'line', poseA: [{ x: 50, y: 30 }, { x: 82, y: 30 }], poseB: [{ x: 50, y: 30 }, { x: 82, y: 30 }], role: 'prop', width: 7 },
    ],
  },
  pullup: {
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 32, r: 9 }, poseB: { x: 50, y: 15, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 42 }, { x: 50, y: 72 }], poseB: [{ x: 50, y: 25 }, { x: 50, y: 55 }] },
      { kind: 'line', poseA: [{ x: 50, y: 42 }, { x: 50, y: 10 }], poseB: [{ x: 50, y: 25 }, { x: 50, y: 10 }] },
      { kind: 'line', poseA: [{ x: 50, y: 72 }, { x: 58, y: 92 }], poseB: [{ x: 50, y: 55 }, { x: 58, y: 90 }] },
      { kind: 'line', poseA: [{ x: 25, y: 8 }, { x: 75, y: 8 }], poseB: [{ x: 25, y: 8 }, { x: 75, y: 8 }], role: 'prop', width: 7 },
    ],
  },
  pullup_weighted: {
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 32, r: 9 }, poseB: { x: 50, y: 15, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 42 }, { x: 50, y: 72 }], poseB: [{ x: 50, y: 25 }, { x: 50, y: 55 }] },
      { kind: 'line', poseA: [{ x: 50, y: 42 }, { x: 50, y: 10 }], poseB: [{ x: 50, y: 25 }, { x: 50, y: 10 }] },
      { kind: 'line', poseA: [{ x: 50, y: 72 }, { x: 58, y: 92 }], poseB: [{ x: 50, y: 55 }, { x: 58, y: 90 }] },
      { kind: 'line', poseA: [{ x: 25, y: 8 }, { x: 75, y: 8 }], poseB: [{ x: 25, y: 8 }, { x: 75, y: 8 }], role: 'prop', width: 7 },
      { kind: 'circle', poseA: { x: 55, y: 82, r: 5 }, poseB: { x: 58, y: 78, r: 5 }, role: 'prop' },
    ],
  },
  pullup_assisted: {
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 32, r: 9 }, poseB: { x: 50, y: 15, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 42 }, { x: 50, y: 72 }], poseB: [{ x: 50, y: 25 }, { x: 50, y: 55 }] },
      { kind: 'line', poseA: [{ x: 50, y: 42 }, { x: 50, y: 10 }], poseB: [{ x: 50, y: 25 }, { x: 50, y: 10 }] },
      { kind: 'line', poseA: [{ x: 50, y: 72 }, { x: 55, y: 90 }], poseB: [{ x: 50, y: 55 }, { x: 55, y: 88 }] },
      { kind: 'line', poseA: [{ x: 25, y: 8 }, { x: 75, y: 8 }], poseB: [{ x: 25, y: 8 }, { x: 75, y: 8 }], role: 'prop', width: 7 },
      { kind: 'line', poseA: [{ x: 55, y: 90 }, { x: 55, y: 100 }], poseB: [{ x: 55, y: 88 }, { x: 55, y: 96 }], role: 'prop', width: 5 },
    ],
  },
  lat_pulldown: {
    segments: [
      { kind: 'circle', poseA: { x: 55, y: 25, r: 9 }, poseB: { x: 55, y: 25, r: 9 } },
      { kind: 'line', poseA: [{ x: 53, y: 32 }, { x: 50, y: 60 }], poseB: [{ x: 53, y: 32 }, { x: 50, y: 60 }] },
      { kind: 'line', poseA: [{ x: 53, y: 32 }, { x: 53, y: 10 }], poseB: [{ x: 53, y: 32 }, { x: 58, y: 38 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 70, y: 65 }], poseB: [{ x: 50, y: 60 }, { x: 70, y: 65 }] },
      { kind: 'line', poseA: [{ x: 35, y: 8 }, { x: 75, y: 8 }], poseB: [{ x: 35, y: 8 }, { x: 75, y: 8 }], role: 'prop', width: 7 },
    ],
    handAnchor: { poseA: { x: 53, y: 10 }, poseB: { x: 58, y: 38 } },
  },
  muscle_up: {
    durationSeconds: 2.0,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 32, r: 9 }, poseB: { x: 50, y: 2, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 42 }, { x: 50, y: 72 }], poseB: [{ x: 50, y: 12 }, { x: 50, y: 22 }] },
      { kind: 'line', poseA: [{ x: 50, y: 42 }, { x: 50, y: 10 }], poseB: [{ x: 50, y: 12 }, { x: 50, y: 8 }] },
      { kind: 'line', poseA: [{ x: 50, y: 72 }, { x: 58, y: 92 }], poseB: [{ x: 50, y: 22 }, { x: 60, y: 40 }] },
      { kind: 'line', poseA: [{ x: 25, y: 8 }, { x: 75, y: 8 }], poseB: [{ x: 25, y: 8 }, { x: 75, y: 8 }], role: 'prop', width: 7 },
    ],
  },
  deadhang: {
    durationSeconds: 2.3,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 30, r: 9 }, poseB: { x: 52, y: 32, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 40 }, { x: 50, y: 80 }], poseB: [{ x: 52, y: 40 }, { x: 48, y: 80 }] },
      { kind: 'line', poseA: [{ x: 50, y: 40 }, { x: 50, y: 10 }], poseB: [{ x: 52, y: 40 }, { x: 50, y: 10 }] },
      { kind: 'line', poseA: [{ x: 50, y: 80 }, { x: 52, y: 105 }], poseB: [{ x: 48, y: 80 }, { x: 48, y: 105 }] },
      { kind: 'line', poseA: [{ x: 25, y: 8 }, { x: 75, y: 8 }], poseB: [{ x: 25, y: 8 }, { x: 75, y: 8 }], role: 'prop', width: 7 },
    ],
  },
  swimmer_raise: {
    ground: true,
    durationSeconds: 1.8,
    segments: [
      { kind: 'circle', poseA: { x: 15, y: 82, r: 9 }, poseB: { x: 15, y: 82, r: 9 } },
      { kind: 'line', poseA: [{ x: 28, y: 82 }, { x: 60, y: 85 }], poseB: [{ x: 28, y: 82 }, { x: 60, y: 85 }] },
      { kind: 'line', poseA: [{ x: 28, y: 82 }, { x: 12, y: 88 }], poseB: [{ x: 28, y: 82 }, { x: 12, y: 58 }] },
      { kind: 'line', poseA: [{ x: 60, y: 85 }, { x: 88, y: 88 }], poseB: [{ x: 60, y: 85 }, { x: 88, y: 88 }] },
    ],
  },

  // ── Lower-body accessory ────────────────────────────────────────────────
  lunge_walking: {
    ground: true,
    durationSeconds: 1.1,
    segments: [
      { kind: 'circle', poseA: { x: 40, y: 20, r: 9 }, poseB: { x: 60, y: 32, r: 9 } },
      { kind: 'line', poseA: [{ x: 40, y: 34 }, { x: 40, y: 62 }], poseB: [{ x: 60, y: 46 }, { x: 62, y: 72 }] },
      { kind: 'line', poseA: [{ x: 40, y: 34 }, { x: 36, y: 60 }], poseB: [{ x: 60, y: 46 }, { x: 56, y: 68 }] },
      { kind: 'line', poseA: [{ x: 40, y: 62 }, { x: 40, y: 85 }], poseB: [{ x: 62, y: 72 }, { x: 84, y: 90 }] },
      { kind: 'line', poseA: [{ x: 40, y: 85 }, { x: 40, y: 105 }], poseB: [{ x: 84, y: 90 }, { x: 80, y: 105 }] },
      { kind: 'line', poseA: [{ x: 40, y: 62 }, { x: 60, y: 100 }], poseB: [{ x: 62, y: 72 }, { x: 30, y: 105 }] },
    ],
  },
  lunge_deep: {
    ground: true,
    durationSeconds: 2.0,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 38, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 60 }], poseB: [{ x: 50, y: 52 }, { x: 52, y: 80 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 46, y: 58 }], poseB: [{ x: 50, y: 52 }, { x: 46, y: 74 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 83 }], poseB: [{ x: 52, y: 80 }, { x: 76, y: 92 }] },
      { kind: 'line', poseA: [{ x: 50, y: 83 }, { x: 50, y: 105 }], poseB: [{ x: 76, y: 92 }, { x: 72, y: 105 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 83 }], poseB: [{ x: 52, y: 80 }, { x: 28, y: 102 }] },
      { kind: 'line', poseA: [{ x: 50, y: 83 }, { x: 50, y: 105 }], poseB: [{ x: 28, y: 102 }, { x: 15, y: 108 }] },
    ],
  },
  lunge_jump: {
    ground: true,
    durationSeconds: 1.1,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 30, r: 9 }, poseB: { x: 50, y: 10, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 44 }, { x: 52, y: 70 }], poseB: [{ x: 50, y: 22 }, { x: 50, y: 48 }] },
      { kind: 'line', poseA: [{ x: 50, y: 44 }, { x: 46, y: 66 }], poseB: [{ x: 50, y: 22 }, { x: 42, y: 38 }] },
      { kind: 'line', poseA: [{ x: 52, y: 70 }, { x: 74, y: 88 }], poseB: [{ x: 50, y: 48 }, { x: 65, y: 72 }] },
      { kind: 'line', poseA: [{ x: 74, y: 88 }, { x: 70, y: 105 }], poseB: [{ x: 65, y: 72 }, { x: 78, y: 92 }] },
      { kind: 'line', poseA: [{ x: 52, y: 70 }, { x: 32, y: 93 }], poseB: [{ x: 50, y: 48 }, { x: 35, y: 68 }] },
      { kind: 'line', poseA: [{ x: 32, y: 93 }, { x: 15, y: 106 }], poseB: [{ x: 35, y: 68 }, { x: 25, y: 90 }] },
    ],
  },
  lunge: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 32, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 60 }], poseB: [{ x: 50, y: 46 }, { x: 52, y: 72 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 46, y: 58 }], poseB: [{ x: 50, y: 46 }, { x: 46, y: 68 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 83 }], poseB: [{ x: 52, y: 72 }, { x: 74, y: 90 }] },
      { kind: 'line', poseA: [{ x: 50, y: 83 }, { x: 50, y: 105 }], poseB: [{ x: 74, y: 90 }, { x: 70, y: 105 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 83 }], poseB: [{ x: 52, y: 72 }, { x: 32, y: 95 }] },
      { kind: 'line', poseA: [{ x: 50, y: 83 }, { x: 50, y: 105 }], poseB: [{ x: 32, y: 95 }, { x: 18, y: 106 }] },
    ],
  },
  step_up: {
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 40, y: 40, r: 9 }, poseB: { x: 68, y: 20, r: 9 } },
      { kind: 'line', poseA: [{ x: 40, y: 50 }, { x: 42, y: 78 }], poseB: [{ x: 68, y: 30 }, { x: 68, y: 58 }] },
      { kind: 'line', poseA: [{ x: 40, y: 50 }, { x: 46, y: 72 }], poseB: [{ x: 68, y: 30 }, { x: 72, y: 55 }] },
      { kind: 'line', poseA: [{ x: 42, y: 78 }, { x: 68, y: 65 }], poseB: [{ x: 68, y: 58 }, { x: 68, y: 65 }] },
      { kind: 'line', poseA: [{ x: 42, y: 78 }, { x: 40, y: 108 }], poseB: [{ x: 68, y: 58 }, { x: 88, y: 100 }] },
      { kind: 'line', poseA: [{ x: 60, y: 65 }, { x: 100, y: 65 }], poseB: [{ x: 60, y: 65 }, { x: 100, y: 65 }], role: 'prop', width: 8 },
    ],
  },
  calf_raise: {
    durationSeconds: 1.2,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 13, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 27 }, { x: 50, y: 57 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 46, y: 58 }], poseB: [{ x: 50, y: 27 }, { x: 46, y: 53 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 104 }], poseB: [{ x: 50, y: 57 }, { x: 50, y: 96 }] },
      { kind: 'line', poseA: [{ x: 40, y: 104 }, { x: 60, y: 104 }], poseB: [{ x: 40, y: 104 }, { x: 60, y: 104 }], role: 'prop', width: 8 },
    ],
  },
  leg_curl_seated: {
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 20, r: 9 }, poseB: { x: 50, y: 20, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 34 }, { x: 50, y: 64 }], poseB: [{ x: 50, y: 34 }, { x: 50, y: 64 }] },
      { kind: 'line', poseA: [{ x: 50, y: 34 }, { x: 55, y: 68 }], poseB: [{ x: 50, y: 34 }, { x: 55, y: 68 }] },
      { kind: 'line', poseA: [{ x: 50, y: 64 }, { x: 70, y: 66 }], poseB: [{ x: 50, y: 64 }, { x: 70, y: 66 }] },
      { kind: 'line', poseA: [{ x: 70, y: 66 }, { x: 90, y: 55 }], poseB: [{ x: 70, y: 66 }, { x: 72, y: 96 }] },
      { kind: 'line', poseA: [{ x: 40, y: 60 }, { x: 40, y: 90 }], poseB: [{ x: 40, y: 60 }, { x: 40, y: 90 }], role: 'prop', width: 9 },
    ],
  },
  leg_curl: {
    durationSeconds: 1.7,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 78, r: 9 }, poseB: { x: 20, y: 78, r: 9 } },
      { kind: 'line', poseA: [{ x: 33, y: 78 }, { x: 63, y: 78 }], poseB: [{ x: 33, y: 78 }, { x: 63, y: 78 }] },
      { kind: 'line', poseA: [{ x: 33, y: 78 }, { x: 33, y: 92 }], poseB: [{ x: 33, y: 78 }, { x: 33, y: 92 }] },
      { kind: 'line', poseA: [{ x: 63, y: 78 }, { x: 84, y: 82 }], poseB: [{ x: 63, y: 78 }, { x: 84, y: 82 }] },
      { kind: 'line', poseA: [{ x: 84, y: 82 }, { x: 94, y: 100 }], poseB: [{ x: 84, y: 82 }, { x: 68, y: 58 }] },
      { kind: 'line', poseA: [{ x: 15, y: 90 }, { x: 90, y: 90 }], poseB: [{ x: 15, y: 90 }, { x: 90, y: 90 }], role: 'prop', width: 10 },
    ],
  },
  leg_extension: {
    durationSeconds: 1.7,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 20, r: 9 }, poseB: { x: 50, y: 20, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 34 }, { x: 50, y: 64 }], poseB: [{ x: 50, y: 34 }, { x: 50, y: 64 }] },
      { kind: 'line', poseA: [{ x: 50, y: 34 }, { x: 55, y: 68 }], poseB: [{ x: 50, y: 34 }, { x: 55, y: 68 }] },
      { kind: 'line', poseA: [{ x: 50, y: 64 }, { x: 70, y: 66 }], poseB: [{ x: 50, y: 64 }, { x: 70, y: 66 }] },
      { kind: 'line', poseA: [{ x: 70, y: 66 }, { x: 72, y: 96 }], poseB: [{ x: 70, y: 66 }, { x: 92, y: 52 }] },
      { kind: 'line', poseA: [{ x: 40, y: 60 }, { x: 40, y: 90 }], poseB: [{ x: 40, y: 60 }, { x: 40, y: 90 }], role: 'prop', width: 9 },
    ],
  },
  nordic_hamstring: {
    ground: true,
    durationSeconds: 2.2,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 45, r: 9 }, poseB: { x: 85, y: 60, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 52 }, { x: 50, y: 78 }], poseB: [{ x: 80, y: 63 }, { x: 50, y: 78 }] },
      { kind: 'line', poseA: [{ x: 50, y: 52 }, { x: 46, y: 65 }], poseB: [{ x: 80, y: 63 }, { x: 90, y: 82 }] },
      { kind: 'line', poseA: [{ x: 50, y: 78 }, { x: 50, y: 100 }], poseB: [{ x: 50, y: 78 }, { x: 50, y: 100 }] },
      { kind: 'line', poseA: [{ x: 40, y: 100 }, { x: 60, y: 100 }], poseB: [{ x: 40, y: 100 }, { x: 60, y: 100 }], role: 'prop', width: 8 },
    ],
  },

  // ── Arms ────────────────────────────────────────────────────────────────
  curl: {
    ground: true,
    durationSeconds: 1.6,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 18, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 54, y: 60 }], poseB: [{ x: 50, y: 32 }, { x: 68, y: 40 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
    ],
    handAnchor: { poseA: { x: 54, y: 60 }, poseB: { x: 68, y: 40 } },
  },
  curl_concentrated: {
    segments: [
      { kind: 'circle', poseA: { x: 55, y: 40, r: 9 }, poseB: { x: 55, y: 40, r: 9 } },
      { kind: 'line', poseA: [{ x: 53, y: 48 }, { x: 50, y: 68 }], poseB: [{ x: 53, y: 48 }, { x: 50, y: 68 }] },
      { kind: 'line', poseA: [{ x: 50, y: 68 }, { x: 72, y: 72 }], poseB: [{ x: 50, y: 68 }, { x: 72, y: 72 }] },
      { kind: 'line', poseA: [{ x: 58, y: 70 }, { x: 78, y: 90 }], poseB: [{ x: 58, y: 70 }, { x: 68, y: 52 }] },
    ],
    handAnchor: { poseA: { x: 78, y: 90 }, poseB: { x: 68, y: 52 } },
  },
  curl_preacher: {
    segments: [
      { kind: 'circle', poseA: { x: 22, y: 42, r: 9 }, poseB: { x: 22, y: 42, r: 9 } },
      { kind: 'line', poseA: [{ x: 30, y: 48 }, { x: 55, y: 62 }], poseB: [{ x: 30, y: 48 }, { x: 55, y: 62 }] },
      { kind: 'line', poseA: [{ x: 55, y: 62 }, { x: 60, y: 105 }], poseB: [{ x: 55, y: 62 }, { x: 60, y: 105 }] },
      { kind: 'line', poseA: [{ x: 45, y: 58 }, { x: 78, y: 66 }], poseB: [{ x: 45, y: 58 }, { x: 62, y: 42 }] },
      { kind: 'line', poseA: [{ x: 30, y: 58 }, { x: 62, y: 72 }], poseB: [{ x: 30, y: 58 }, { x: 62, y: 72 }], role: 'prop', width: 10 },
    ],
    handAnchor: { poseA: { x: 78, y: 66 }, poseB: { x: 62, y: 42 } },
  },
  triceps_extension: {
    ground: true,
    durationSeconds: 1.6,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 18, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 48, y: 12 }], poseB: [{ x: 50, y: 32 }, { x: 68, y: 38 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
    ],
    handAnchor: { poseA: { x: 48, y: 12 }, poseB: { x: 68, y: 38 } },
  },
  triceps_kickback: {
    ground: true,
    durationSeconds: 1.6,
    segments: [
      { kind: 'circle', poseA: { x: 75, y: 35, r: 9 }, poseB: { x: 75, y: 35, r: 9 } },
      { kind: 'line', poseA: [{ x: 75, y: 45 }, { x: 50, y: 60 }], poseB: [{ x: 75, y: 45 }, { x: 50, y: 60 }] },
      { kind: 'line', poseA: [{ x: 75, y: 45 }, { x: 68, y: 62 }], poseB: [{ x: 75, y: 45 }, { x: 92, y: 55 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 60 }, { x: 50, y: 105 }] },
    ],
    handAnchor: { poseA: { x: 68, y: 62 }, poseB: { x: 92, y: 55 } },
  },

  // ── Core / gainage family ──────────────────────────────────────────────
  plank: {
    ground: true,
    durationSeconds: 2.0,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 80, r: 9 }, poseB: { x: 20, y: 80, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 80 }, { x: 65, y: 80 }], poseB: [{ x: 35, y: 80 }, { x: 65, y: 82 }] },
      { kind: 'line', poseA: [{ x: 35, y: 80 }, { x: 35, y: 100 }], poseB: [{ x: 35, y: 80 }, { x: 35, y: 100 }] },
      { kind: 'line', poseA: [{ x: 65, y: 80 }, { x: 90, y: 85 }], poseB: [{ x: 65, y: 82 }, { x: 90, y: 85 }] },
    ],
  },
  side_plank: {
    ground: true,
    durationSeconds: 2.0,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 85, r: 9 }, poseB: { x: 20, y: 75, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 85 }, { x: 65, y: 87 }], poseB: [{ x: 35, y: 75 }, { x: 65, y: 77 }] },
      { kind: 'line', poseA: [{ x: 35, y: 85 }, { x: 35, y: 100 }], poseB: [{ x: 35, y: 75 }, { x: 35, y: 95 }] },
      { kind: 'line', poseA: [{ x: 35, y: 85 }, { x: 22, y: 58 }], poseB: [{ x: 35, y: 75 }, { x: 18, y: 45 }] },
      { kind: 'line', poseA: [{ x: 65, y: 87 }, { x: 90, y: 90 }], poseB: [{ x: 65, y: 77 }, { x: 90, y: 90 }] },
    ],
  },
  plank_dynamic: {
    ground: true,
    durationSeconds: 1.4,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 82, r: 9 }, poseB: { x: 20, y: 75, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 82 }, { x: 65, y: 82 }], poseB: [{ x: 35, y: 75 }, { x: 65, y: 78 }] },
      { kind: 'line', poseA: [{ x: 35, y: 82 }, { x: 35, y: 95 }], poseB: [{ x: 35, y: 75 }, { x: 35, y: 95 }] },
      { kind: 'line', poseA: [{ x: 65, y: 82 }, { x: 90, y: 85 }], poseB: [{ x: 65, y: 78 }, { x: 90, y: 85 }] },
    ],
  },
  superman: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 88, r: 9 }, poseB: { x: 20, y: 78, r: 9 } },
      { kind: 'line', poseA: [{ x: 30, y: 88 }, { x: 60, y: 88 }], poseB: [{ x: 30, y: 80 }, { x: 60, y: 85 }] },
      { kind: 'line', poseA: [{ x: 30, y: 88 }, { x: 10, y: 88 }], poseB: [{ x: 30, y: 80 }, { x: 8, y: 72 }] },
      { kind: 'line', poseA: [{ x: 60, y: 88 }, { x: 90, y: 88 }], poseB: [{ x: 60, y: 85 }, { x: 92, y: 75 }] },
    ],
  },
  bird_dog: {
    ground: true,
    durationSeconds: 2.0,
    segments: [
      { kind: 'circle', poseA: { x: 25, y: 68, r: 9 }, poseB: { x: 20, y: 63, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 68 }, { x: 60, y: 70 }], poseB: [{ x: 30, y: 65 }, { x: 60, y: 70 }] },
      { kind: 'line', poseA: [{ x: 35, y: 68 }, { x: 35, y: 88 }], poseB: [{ x: 30, y: 65 }, { x: 8, y: 58 }] },
      { kind: 'line', poseA: [{ x: 60, y: 70 }, { x: 60, y: 90 }], poseB: [{ x: 60, y: 70 }, { x: 95, y: 66 }] },
      { kind: 'line', poseA: [{ x: 38, y: 68 }, { x: 38, y: 90 }], poseB: [{ x: 38, y: 68 }, { x: 38, y: 90 }], width: 9 },
      { kind: 'line', poseA: [{ x: 58, y: 70 }, { x: 58, y: 92 }], poseB: [{ x: 58, y: 70 }, { x: 58, y: 92 }], width: 9 },
    ],
  },
  dead_bug: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 90, r: 9 }, poseB: { x: 20, y: 90, r: 9 } },
      { kind: 'line', poseA: [{ x: 30, y: 90 }, { x: 55, y: 90 }], poseB: [{ x: 30, y: 90 }, { x: 55, y: 90 }] },
      { kind: 'line', poseA: [{ x: 30, y: 90 }, { x: 30, y: 65 }], poseB: [{ x: 30, y: 90 }, { x: 10, y: 80 }] },
      { kind: 'line', poseA: [{ x: 55, y: 90 }, { x: 70, y: 70 }], poseB: [{ x: 55, y: 90 }, { x: 70, y: 70 }] },
      { kind: 'line', poseA: [{ x: 70, y: 70 }, { x: 65, y: 90 }], poseB: [{ x: 70, y: 70 }, { x: 95, y: 80 }] },
    ],
  },
  russian_twist: {
    ground: true,
    durationSeconds: 1.3,
    segments: [
      { kind: 'circle', poseA: { x: 35, y: 50, r: 9 }, poseB: { x: 65, y: 50, r: 9 } },
      { kind: 'line', poseA: [{ x: 38, y: 58 }, { x: 50, y: 75 }], poseB: [{ x: 62, y: 58 }, { x: 50, y: 75 }] },
      { kind: 'line', poseA: [{ x: 38, y: 58 }, { x: 18, y: 68 }], poseB: [{ x: 62, y: 58 }, { x: 82, y: 68 }] },
      { kind: 'line', poseA: [{ x: 50, y: 75 }, { x: 28, y: 92 }], poseB: [{ x: 50, y: 75 }, { x: 28, y: 92 }] },
      { kind: 'line', poseA: [{ x: 50, y: 75 }, { x: 72, y: 92 }], poseB: [{ x: 50, y: 75 }, { x: 72, y: 92 }] },
    ],
  },
  hollow_hold: {
    ground: true,
    durationSeconds: 2.0,
    segments: [
      { kind: 'circle', poseA: { x: 15, y: 85, r: 9 }, poseB: { x: 15, y: 82, r: 9 } },
      { kind: 'line', poseA: [{ x: 28, y: 85 }, { x: 60, y: 88 }], poseB: [{ x: 28, y: 82 }, { x: 60, y: 86 }] },
      { kind: 'line', poseA: [{ x: 28, y: 85 }, { x: 8, y: 80 }], poseB: [{ x: 28, y: 82 }, { x: 8, y: 76 }] },
      { kind: 'line', poseA: [{ x: 60, y: 88 }, { x: 95, y: 92 }], poseB: [{ x: 60, y: 86 }, { x: 95, y: 88 }] },
    ],
  },
  v_up: {
    ground: true,
    durationSeconds: 1.6,
    segments: [
      { kind: 'circle', poseA: { x: 15, y: 90, r: 9 }, poseB: { x: 35, y: 60, r: 9 } },
      { kind: 'line', poseA: [{ x: 28, y: 90 }, { x: 60, y: 90 }], poseB: [{ x: 40, y: 65 }, { x: 60, y: 90 }] },
      { kind: 'line', poseA: [{ x: 28, y: 90 }, { x: 8, y: 90 }], poseB: [{ x: 40, y: 65 }, { x: 65, y: 55 }] },
      { kind: 'line', poseA: [{ x: 60, y: 90 }, { x: 95, y: 90 }], poseB: [{ x: 60, y: 90 }, { x: 70, y: 55 }] },
    ],
  },
  dragon_flag: {
    durationSeconds: 2.1,
    segments: [
      { kind: 'circle', poseA: { x: 18, y: 85, r: 9 }, poseB: { x: 20, y: 80, r: 9 } },
      { kind: 'line', poseA: [{ x: 30, y: 88 }, { x: 60, y: 88 }], poseB: [{ x: 30, y: 88 }, { x: 55, y: 60 }] },
      { kind: 'line', poseA: [{ x: 60, y: 88 }, { x: 90, y: 88 }], poseB: [{ x: 55, y: 60 }, { x: 80, y: 35 }] },
      { kind: 'line', poseA: [{ x: 10, y: 78 }, { x: 10, y: 93 }], poseB: [{ x: 10, y: 78 }, { x: 10, y: 93 }], role: 'prop', width: 7 },
      { kind: 'line', poseA: [{ x: 5, y: 90 }, { x: 45, y: 90 }], poseB: [{ x: 5, y: 90 }, { x: 45, y: 90 }], role: 'prop', width: 9 },
      { kind: 'line', poseA: [{ x: 10, y: 90 }, { x: 10, y: 108 }], poseB: [{ x: 10, y: 90 }, { x: 10, y: 108 }], role: 'prop' },
      { kind: 'line', poseA: [{ x: 40, y: 90 }, { x: 40, y: 108 }], poseB: [{ x: 40, y: 90 }, { x: 40, y: 108 }], role: 'prop' },
    ],
  },
  l_sit: {
    durationSeconds: 2.2,
    segments: [
      { kind: 'circle', poseA: { x: 35, y: 55, r: 9 }, poseB: { x: 35, y: 55, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 60 }, { x: 45, y: 80 }], poseB: [{ x: 35, y: 60 }, { x: 45, y: 80 }] },
      { kind: 'line', poseA: [{ x: 35, y: 60 }, { x: 35, y: 90 }], poseB: [{ x: 35, y: 60 }, { x: 35, y: 90 }] },
      { kind: 'line', poseA: [{ x: 45, y: 80 }, { x: 80, y: 82 }], poseB: [{ x: 45, y: 80 }, { x: 85, y: 78 }] },
      { kind: 'line', poseA: [{ x: 25, y: 90 }, { x: 45, y: 90 }], poseB: [{ x: 25, y: 90 }, { x: 45, y: 90 }], role: 'prop', width: 8 },
    ],
  },
  ab_wheel: {
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 60, y: 55, r: 9 }, poseB: { x: 15, y: 75, r: 9 } },
      { kind: 'line', poseA: [{ x: 58, y: 60 }, { x: 55, y: 80 }], poseB: [{ x: 25, y: 78 }, { x: 45, y: 80 }] },
      { kind: 'line', poseA: [{ x: 58, y: 60 }, { x: 50, y: 85 }], poseB: [{ x: 25, y: 78 }, { x: 10, y: 85 }] },
      { kind: 'line', poseA: [{ x: 55, y: 80 }, { x: 55, y: 95 }], poseB: [{ x: 45, y: 80 }, { x: 55, y: 95 }] },
    ],
  },
  ghd_situp: {
    durationSeconds: 1.7,
    segments: [
      { kind: 'circle', poseA: { x: 75, y: 70, r: 9 }, poseB: { x: 25, y: 55, r: 9 } },
      { kind: 'line', poseA: [{ x: 70, y: 75 }, { x: 50, y: 80 }], poseB: [{ x: 30, y: 60 }, { x: 50, y: 80 }] },
      { kind: 'line', poseA: [{ x: 70, y: 75 }, { x: 80, y: 65 }], poseB: [{ x: 30, y: 60 }, { x: 15, y: 55 }] },
      { kind: 'line', poseA: [{ x: 50, y: 80 }, { x: 50, y: 100 }], poseB: [{ x: 50, y: 80 }, { x: 50, y: 100 }] },
      { kind: 'line', poseA: [{ x: 40, y: 100 }, { x: 60, y: 100 }], poseB: [{ x: 40, y: 100 }, { x: 60, y: 100 }], role: 'prop', width: 8 },
    ],
  },
  landmine_rotation: {
    ground: true,
    durationSeconds: 1.3,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 18, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 75, y: 45 }], poseB: [{ x: 50, y: 32 }, { x: 25, y: 45 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
    ],
  },

  // ── Mobilité / souplesse family ────────────────────────────────────────
  hamstring_stretch: {
    ground: true,
    durationSeconds: 2.2,
    segments: [
      { kind: 'circle', poseA: { x: 60, y: 50, r: 9 }, poseB: { x: 45, y: 65, r: 9 } },
      { kind: 'line', poseA: [{ x: 60, y: 55 }, { x: 65, y: 80 }], poseB: [{ x: 48, y: 70 }, { x: 65, y: 80 }] },
      { kind: 'line', poseA: [{ x: 60, y: 55 }, { x: 75, y: 60 }], poseB: [{ x: 48, y: 70 }, { x: 32, y: 80 }] },
      { kind: 'line', poseA: [{ x: 65, y: 80 }, { x: 30, y: 85 }], poseB: [{ x: 65, y: 80 }, { x: 30, y: 85 }] },
    ],
  },
  assisted_stretch: {
    ground: true,
    durationSeconds: 2.2,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 25, r: 9 }, poseB: { x: 60, y: 50, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 35 }, { x: 50, y: 60 }], poseB: [{ x: 58, y: 55 }, { x: 50, y: 60 }] },
      { kind: 'line', poseA: [{ x: 50, y: 35 }, { x: 55, y: 55 }], poseB: [{ x: 58, y: 55 }, { x: 60, y: 95 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 60 }, { x: 50, y: 105 }] },
      { kind: 'line', poseA: [{ x: 52, y: 100 }, { x: 68, y: 100 }], poseB: [{ x: 52, y: 100 }, { x: 68, y: 100 }], role: 'prop', width: 8 },
    ],
  },
  floor_mobility: {
    ground: true,
    durationSeconds: 1.9,
    segments: [
      { kind: 'circle', poseA: { x: 55, y: 72, r: 9 }, poseB: { x: 58, y: 68, r: 9 } },
      { kind: 'line', poseA: [{ x: 55, y: 75 }, { x: 50, y: 78 }], poseB: [{ x: 58, y: 72 }, { x: 50, y: 80 }] },
      { kind: 'line', poseA: [{ x: 55, y: 75 }, { x: 65, y: 90 }], poseB: [{ x: 58, y: 72 }, { x: 65, y: 90 }] },
      { kind: 'line', poseA: [{ x: 50, y: 78 }, { x: 30, y: 90 }], poseB: [{ x: 50, y: 80 }, { x: 30, y: 90 }] },
    ],
  },
  massage_ball_back: {
    ground: true,
    durationSeconds: 1.6,
    segments: [
      { kind: 'circle', poseA: { x: 20, y: 88, r: 9 }, poseB: { x: 20, y: 85, r: 9 } },
      { kind: 'line', poseA: [{ x: 32, y: 88 }, { x: 60, y: 90 }], poseB: [{ x: 32, y: 85 }, { x: 60, y: 93 }] },
      { kind: 'line', poseA: [{ x: 60, y: 90 }, { x: 62, y: 70 }], poseB: [{ x: 60, y: 93 }, { x: 62, y: 70 }] },
      { kind: 'line', poseA: [{ x: 62, y: 70 }, { x: 60, y: 90 }], poseB: [{ x: 62, y: 70 }, { x: 58, y: 93 }] },
    ],
  },
  massage_ball_feet: {
    durationSeconds: 1.6,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 40, r: 9 }, poseB: { x: 50, y: 40, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 45 }, { x: 55, y: 65 }], poseB: [{ x: 50, y: 45 }, { x: 55, y: 65 }] },
      { kind: 'line', poseA: [{ x: 50, y: 45 }, { x: 50, y: 60 }], poseB: [{ x: 50, y: 45 }, { x: 50, y: 60 }] },
      { kind: 'line', poseA: [{ x: 55, y: 65 }, { x: 60, y: 95 }], poseB: [{ x: 55, y: 65 }, { x: 75, y: 98 }] },
    ],
  },

  // ── Fonctionnel / explosif (matériel spécifique) ───────────────────────
  box_jump: {
    durationSeconds: 1.2,
    segments: [
      { kind: 'circle', poseA: { x: 30, y: 45, r: 9 }, poseB: { x: 70, y: 25, r: 9 } },
      { kind: 'line', poseA: [{ x: 30, y: 55 }, { x: 30, y: 75 }], poseB: [{ x: 70, y: 35 }, { x: 70, y: 55 }] },
      { kind: 'line', poseA: [{ x: 30, y: 55 }, { x: 45, y: 70 }], poseB: [{ x: 70, y: 35 }, { x: 78, y: 55 }] },
      { kind: 'line', poseA: [{ x: 30, y: 75 }, { x: 30, y: 105 }], poseB: [{ x: 70, y: 55 }, { x: 70, y: 80 }] },
      { kind: 'line', poseA: [{ x: 55, y: 80 }, { x: 90, y: 80 }], poseB: [{ x: 55, y: 80 }, { x: 90, y: 80 }], role: 'prop', width: 9 },
      { kind: 'line', poseA: [{ x: 90, y: 80 }, { x: 90, y: 105 }], poseB: [{ x: 90, y: 80 }, { x: 90, y: 105 }], role: 'prop' },
      { kind: 'line', poseA: [{ x: 55, y: 80 }, { x: 55, y: 105 }], poseB: [{ x: 55, y: 80 }, { x: 55, y: 105 }], role: 'prop' },
    ],
  },
  med_ball_slam: {
    ground: true,
    durationSeconds: 1.1,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 15, r: 9 }, poseB: { x: 60, y: 70, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 28 }, { x: 50, y: 58 }], poseB: [{ x: 58, y: 72 }, { x: 50, y: 60 }] },
      { kind: 'line', poseA: [{ x: 50, y: 28 }, { x: 50, y: 8 }], poseB: [{ x: 58, y: 72 }, { x: 60, y: 95 }] },
      { kind: 'line', poseA: [{ x: 50, y: 58 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 60 }, { x: 50, y: 105 }] },
    ],
  },
  clean: {
    ground: true,
    durationSeconds: 1.2,
    segments: [
      { kind: 'circle', poseA: { x: 60, y: 70, r: 9 }, poseB: { x: 50, y: 20, r: 9 } },
      { kind: 'line', poseA: [{ x: 58, y: 72 }, { x: 50, y: 65 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 60 }] },
      { kind: 'line', poseA: [{ x: 58, y: 72 }, { x: 62, y: 95 }], poseB: [{ x: 50, y: 32 }, { x: 58, y: 35 }] },
      { kind: 'line', poseA: [{ x: 50, y: 65 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 60 }, { x: 50, y: 105 }] },
    ],
  },
  jumping_jacks: {
    ground: true,
    durationSeconds: 0.6,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 15, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 60 }], poseB: [{ x: 50, y: 28 }, { x: 50, y: 58 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 48, y: 58 }], poseB: [{ x: 50, y: 28 }, { x: 30, y: 10 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 52, y: 58 }], poseB: [{ x: 50, y: 28 }, { x: 70, y: 10 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 58 }, { x: 30, y: 105 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 58 }, { x: 70, y: 105 }] },
    ],
  },
  lateral_shuffle: {
    ground: true,
    durationSeconds: 0.6,
    segments: [
      { kind: 'circle', poseA: { x: 40, y: 20, r: 9 }, poseB: { x: 60, y: 20, r: 9 } },
      { kind: 'line', poseA: [{ x: 40, y: 34 }, { x: 40, y: 62 }], poseB: [{ x: 60, y: 34 }, { x: 60, y: 62 }] },
      { kind: 'line', poseA: [{ x: 40, y: 34 }, { x: 35, y: 55 }], poseB: [{ x: 60, y: 34 }, { x: 65, y: 55 }] },
      { kind: 'line', poseA: [{ x: 40, y: 62 }, { x: 30, y: 105 }], poseB: [{ x: 60, y: 62 }, { x: 50, y: 100 }] },
      { kind: 'line', poseA: [{ x: 40, y: 62 }, { x: 50, y: 100 }], poseB: [{ x: 60, y: 62 }, { x: 70, y: 105 }] },
    ],
  },
  bear_crawl: {
    ground: true,
    durationSeconds: 1.0,
    segments: [
      { kind: 'circle', poseA: { x: 30, y: 65, r: 9 }, poseB: { x: 40, y: 63, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 65 }, { x: 60, y: 68 }], poseB: [{ x: 40, y: 63 }, { x: 65, y: 66 }] },
      { kind: 'line', poseA: [{ x: 35, y: 65 }, { x: 15, y: 90 }], poseB: [{ x: 40, y: 63 }, { x: 25, y: 88 }] },
      { kind: 'line', poseA: [{ x: 60, y: 68 }, { x: 75, y: 90 }], poseB: [{ x: 65, y: 66 }, { x: 85, y: 88 }] },
    ],
  },
  punch: {
    ground: true,
    durationSeconds: 0.5,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 20, r: 9 }, poseB: { x: 50, y: 20, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 34 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 34 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 34 }, { x: 55, y: 38 }], poseB: [{ x: 50, y: 34 }, { x: 80, y: 35 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
      { kind: 'line', poseA: [{ x: 80, y: 8 }, { x: 80, y: 18 }], poseB: [{ x: 80, y: 8 }, { x: 80, y: 18 }], role: 'prop', width: 4 },
      { kind: 'line', poseA: [{ x: 80, y: 20 }, { x: 80, y: 62 }], poseB: [{ x: 80, y: 20 }, { x: 80, y: 62 }], role: 'prop', width: 15 },
    ],
  },
  battle_rope: {
    ground: true,
    durationSeconds: 0.5,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 20, r: 9 }, poseB: { x: 50, y: 20, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 35, y: 15 }], poseB: [{ x: 50, y: 32 }, { x: 35, y: 55 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 35, y: 55 }], poseB: [{ x: 50, y: 32 }, { x: 35, y: 15 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
    ],
  },
  sledgehammer: {
    ground: true,
    durationSeconds: 1.0,
    segments: [
      { kind: 'circle', poseA: { x: 45, y: 20, r: 9 }, poseB: { x: 55, y: 55, r: 9 } },
      { kind: 'line', poseA: [{ x: 45, y: 32 }, { x: 45, y: 60 }], poseB: [{ x: 55, y: 60 }, { x: 45, y: 60 }] },
      { kind: 'line', poseA: [{ x: 45, y: 32 }, { x: 30, y: 10 }], poseB: [{ x: 55, y: 60 }, { x: 65, y: 90 }] },
      { kind: 'line', poseA: [{ x: 45, y: 60 }, { x: 45, y: 105 }], poseB: [{ x: 45, y: 60 }, { x: 45, y: 105 }] },
      { kind: 'line', poseA: [{ x: 55, y: 92 }, { x: 80, y: 100 }], poseB: [{ x: 55, y: 92 }, { x: 80, y: 100 }], role: 'prop', width: 12 },
    ],
  },
  tire_flip: {
    ground: true,
    durationSeconds: 1.4,
    segments: [
      { kind: 'circle', poseA: { x: 60, y: 75, r: 9 }, poseB: { x: 50, y: 25, r: 9 } },
      { kind: 'line', poseA: [{ x: 58, y: 78 }, { x: 48, y: 68 }], poseB: [{ x: 50, y: 35 }, { x: 50, y: 60 }] },
      { kind: 'line', poseA: [{ x: 58, y: 78 }, { x: 65, y: 95 }], poseB: [{ x: 50, y: 35 }, { x: 65, y: 30 }] },
      { kind: 'line', poseA: [{ x: 48, y: 68 }, { x: 48, y: 105 }], poseB: [{ x: 50, y: 60 }, { x: 50, y: 105 }] },
    ],
  },
  agility_ladder: {
    ground: true,
    durationSeconds: 0.4,
    segments: [
      { kind: 'circle', poseA: { x: 45, y: 20, r: 9 }, poseB: { x: 55, y: 20, r: 9 } },
      { kind: 'line', poseA: [{ x: 45, y: 32 }, { x: 45, y: 58 }], poseB: [{ x: 55, y: 32 }, { x: 55, y: 58 }] },
      { kind: 'line', poseA: [{ x: 45, y: 32 }, { x: 40, y: 50 }], poseB: [{ x: 55, y: 32 }, { x: 60, y: 50 }] },
      { kind: 'line', poseA: [{ x: 45, y: 58 }, { x: 40, y: 105 }], poseB: [{ x: 55, y: 58 }, { x: 40, y: 80 }] },
      { kind: 'line', poseA: [{ x: 45, y: 58 }, { x: 60, y: 80 }], poseB: [{ x: 55, y: 58 }, { x: 60, y: 105 }] },
    ],
  },
  sled_push: {
    ground: true,
    durationSeconds: 0.9,
    segments: [
      { kind: 'circle', poseA: { x: 30, y: 55, r: 9 }, poseB: { x: 32, y: 55, r: 9 } },
      { kind: 'line', poseA: [{ x: 35, y: 58 }, { x: 55, y: 75 }], poseB: [{ x: 37, y: 58 }, { x: 57, y: 75 }] },
      { kind: 'line', poseA: [{ x: 35, y: 58 }, { x: 15, y: 65 }], poseB: [{ x: 37, y: 58 }, { x: 17, y: 65 }] },
      { kind: 'line', poseA: [{ x: 55, y: 75 }, { x: 70, y: 105 }], poseB: [{ x: 57, y: 75 }, { x: 40, y: 100 }] },
      { kind: 'line', poseA: [{ x: 55, y: 75 }, { x: 40, y: 100 }], poseB: [{ x: 57, y: 75 }, { x: 70, y: 105 }] },
      { kind: 'line', poseA: [{ x: 8, y: 55 }, { x: 8, y: 90 }], poseB: [{ x: 8, y: 55 }, { x: 8, y: 90 }], role: 'prop', width: 8 },
    ],
  },
  sled_pull: {
    ground: true,
    durationSeconds: 1.3,
    segments: [
      { kind: 'circle', poseA: { x: 65, y: 30, r: 9 }, poseB: { x: 60, y: 32, r: 9 } },
      { kind: 'line', poseA: [{ x: 62, y: 38 }, { x: 55, y: 62 }], poseB: [{ x: 58, y: 40 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 62, y: 38 }, { x: 80, y: 50 }], poseB: [{ x: 58, y: 40 }, { x: 75, y: 55 }] },
      { kind: 'line', poseA: [{ x: 55, y: 62 }, { x: 55, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 40, y: 105 }] },
    ],
  },
  wall_ball: {
    durationSeconds: 1.4,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 45, r: 9 }, poseB: { x: 50, y: 15, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 58 }, { x: 50, y: 80 }], poseB: [{ x: 50, y: 28 }, { x: 50, y: 58 }] },
      { kind: 'line', poseA: [{ x: 50, y: 58 }, { x: 55, y: 68 }], poseB: [{ x: 50, y: 28 }, { x: 50, y: 5 }] },
      { kind: 'line', poseA: [{ x: 50, y: 80 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 58 }, { x: 50, y: 105 }] },
      { kind: 'line', poseA: [{ x: 82, y: 8 }, { x: 82, y: 105 }], poseB: [{ x: 82, y: 8 }, { x: 82, y: 105 }], role: 'prop', width: 8 },
    ],
  },

  // ── Cardio / agilité ─────────────────────────────────────────────────────
  running: {
    ground: true,
    durationSeconds: 0.6,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 20, r: 9 }, poseB: { x: 50, y: 20, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 35 }, { x: 50, y: 60 }], poseB: [{ x: 50, y: 35 }, { x: 50, y: 60 }] },
      { kind: 'line', poseA: [{ x: 50, y: 35 }, { x: 65, y: 50 }], poseB: [{ x: 50, y: 35 }, { x: 35, y: 55 }] },
      { kind: 'line', poseA: [{ x: 50, y: 35 }, { x: 35, y: 55 }], poseB: [{ x: 50, y: 35 }, { x: 65, y: 50 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 70, y: 100 }], poseB: [{ x: 50, y: 60 }, { x: 35, y: 100 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 35, y: 100 }], poseB: [{ x: 50, y: 60 }, { x: 70, y: 100 }] },
    ],
  },
  jump_rope: {
    ground: true,
    durationSeconds: 0.5,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 12, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 60 }], poseB: [{ x: 50, y: 26 }, { x: 50, y: 54 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 60, y: 55 }], poseB: [{ x: 50, y: 26 }, { x: 55, y: 48 }] },
      { kind: 'line', poseA: [{ x: 50, y: 60 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 54 }, { x: 50, y: 100 }] },
      { kind: 'line', poseA: [{ x: 60, y: 55 }, { x: 78, y: 15 }], poseB: [{ x: 55, y: 48 }, { x: 50, y: 102 }], role: 'prop', width: 4 },
    ],
  },
  carry: {
    ground: true,
    durationSeconds: 0.8,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 18, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 65, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 35, y: 100 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 35, y: 100 }], poseB: [{ x: 50, y: 62 }, { x: 65, y: 105 }] },
    ],
    handAnchor: { poseA: { x: 50, y: 62 }, poseB: { x: 50, y: 62 } },
  },
  burpee: {
    ground: true,
    durationSeconds: 1.3,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 10, r: 9 }, poseB: { x: 15, y: 85, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 25 }, { x: 50, y: 55 }], poseB: [{ x: 30, y: 85 }, { x: 60, y: 88 }] },
      { kind: 'line', poseA: [{ x: 50, y: 25 }, { x: 50, y: 5 }], poseB: [{ x: 30, y: 85 }, { x: 30, y: 100 }] },
      { kind: 'line', poseA: [{ x: 50, y: 55 }, { x: 50, y: 105 }], poseB: [{ x: 60, y: 88 }, { x: 90, y: 90 }] },
    ],
  },
  mountain_climber: {
    ground: true,
    durationSeconds: 0.7,
    segments: [
      { kind: 'circle', poseA: { x: 15, y: 80, r: 9 }, poseB: { x: 15, y: 80, r: 9 } },
      { kind: 'line', poseA: [{ x: 30, y: 80 }, { x: 60, y: 82 }], poseB: [{ x: 30, y: 80 }, { x: 60, y: 82 }] },
      { kind: 'line', poseA: [{ x: 30, y: 80 }, { x: 30, y: 100 }], poseB: [{ x: 30, y: 80 }, { x: 30, y: 100 }] },
      { kind: 'line', poseA: [{ x: 60, y: 82 }, { x: 90, y: 85 }], poseB: [{ x: 60, y: 82 }, { x: 45, y: 70 }] },
    ],
  },
  stretch: {
    ground: true,
    durationSeconds: 2.2,
    segments: [
      { kind: 'circle', poseA: { x: 50, y: 18, r: 9 }, poseB: { x: 50, y: 18, r: 9 } },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 50, y: 62 }], poseB: [{ x: 50, y: 32 }, { x: 50, y: 62 }] },
      { kind: 'line', poseA: [{ x: 50, y: 32 }, { x: 55, y: 60 }], poseB: [{ x: 50, y: 32 }, { x: 85, y: 22 }] },
      { kind: 'line', poseA: [{ x: 50, y: 62 }, { x: 50, y: 105 }], poseB: [{ x: 50, y: 62 }, { x: 50, y: 105 }] },
    ],
  },
  wrist_curl: {
    durationSeconds: 1.4,
    segments: [
      { kind: 'circle', poseA: { x: 60, y: 38, r: 9 }, poseB: { x: 60, y: 38, r: 9 } },
      { kind: 'line', poseA: [{ x: 58, y: 46 }, { x: 52, y: 70 }], poseB: [{ x: 58, y: 46 }, { x: 52, y: 70 }] },
      { kind: 'line', poseA: [{ x: 52, y: 70 }, { x: 80, y: 73 }], poseB: [{ x: 52, y: 70 }, { x: 80, y: 73 }] },
      { kind: 'line', poseA: [{ x: 80, y: 73 }, { x: 86, y: 82 }], poseB: [{ x: 80, y: 73 }, { x: 84, y: 58 }], width: 8 },
    ],
  },
  cycling: {
    durationSeconds: 1.1,
    segments: [
      { kind: 'circle', poseA: { x: 58, y: 33, r: 9 }, poseB: { x: 58, y: 33, r: 9 } },
      { kind: 'line', poseA: [{ x: 56, y: 40 }, { x: 35, y: 55 }], poseB: [{ x: 56, y: 40 }, { x: 35, y: 55 }] },
      { kind: 'line', poseA: [{ x: 56, y: 40 }, { x: 72, y: 60 }], poseB: [{ x: 56, y: 40 }, { x: 72, y: 60 }] },
      {
        kind: 'orbitLine',
        from: { type: 'fixed', pt: { x: 35, y: 55 } },
        to: { type: 'orbit', center: { x: 45, y: 60 }, radius: 8, phaseDeg: 0 },
      },
      {
        kind: 'orbitLine',
        from: { type: 'orbit', center: { x: 45, y: 60 }, radius: 8, phaseDeg: 0 },
        to: { type: 'orbit', center: { x: 50, y: 80 }, radius: 15, phaseDeg: 0 },
      },
      { kind: 'circle', poseA: { x: 25, y: 95, r: 14 }, poseB: { x: 25, y: 95, r: 14 }, role: 'prop' },
      { kind: 'circle', poseA: { x: 78, y: 95, r: 14 }, poseB: { x: 78, y: 95, r: 14 }, role: 'prop' },
      { kind: 'line', poseA: [{ x: 25, y: 95 }, { x: 35, y: 55 }], poseB: [{ x: 25, y: 95 }, { x: 35, y: 55 }], role: 'prop' },
      { kind: 'line', poseA: [{ x: 25, y: 95 }, { x: 72, y: 60 }], poseB: [{ x: 25, y: 95 }, { x: 72, y: 60 }], role: 'prop' },
      { kind: 'line', poseA: [{ x: 78, y: 95 }, { x: 72, y: 60 }], poseB: [{ x: 78, y: 95 }, { x: 72, y: 60 }], role: 'prop' },
    ],
  },
};

// ─────────────────────────────────────────────────────────────────────────────
// Exact exercise name → shape key. Deliberately explicit (rather than
// string-matching on keywords) so a name never silently maps to the wrong
// pictogram as the exercise list evolves.
// ─────────────────────────────────────────────────────────────────────────────
const EXACT_MAP: Record<string, string> = {
  // Squat family
  'Squat': 'squat', 'Squat Barre': 'squat_barbell_back', 'Squat Avant': 'squat_barbell_front', 'Squat Overhead': 'squat_overhead',
  'Box Squat': 'squat_box', 'Zercher Squat': 'squat_zercher', 'Squat Goblet': 'squat_front_load', 'Squat Goblet Lent': 'squat_front_load',
  'Squat Machine': 'squat_machine', 'Hack Squat Machine': 'squat_hack', 'Leg Press': 'leg_press', 'Press Cuisses': 'leg_press',
  'Squat Jump': 'squat_jump', 'Jump Squat': 'squat_jump', 'Sandbag Squat': 'squat_front_load', 'Landmine Squat': 'squat_front_load',
  'Squat Lesté (gilet)': 'squat', 'Pistol Squat': 'squat_unilateral', 'Pistol Squat Assisté': 'squat_unilateral',
  'Thruster': 'thruster',

  // Hinge family
  'Soulevé de Terre': 'hinge', 'Soulevé de Terre Roumain': 'hinge', 'Good Morning': 'good_morning',
  'Hip Hinge Kettlebell': 'hinge', 'Kettlebell Swing': 'kettlebell_swing', 'Soulevé de Terre Trap Bar': 'hinge',
  'Extension Lombaire': 'back_extension', 'Single Leg RDL': 'hinge_unilateral',
  'Hip Thrust': 'hip_thrust', 'Hip Thrust Barre': 'hip_thrust', 'Ischio Hip Thrust': 'hip_thrust',
  'Pont Fessier (Glute Bridge)': 'glute_bridge', 'Pont Fessier Unilatéral': 'glute_bridge',

  // Chest press
  'Développé Couché': 'bench_press_flat', 'Développé Couché Barre': 'bench_press_flat',
  'Développé Couché Haltères': 'bench_press_flat', 'Développé Couché Machine': 'bench_press_flat',
  'Développé Incliné': 'bench_press_incline', 'Développé Incliné Haltères': 'bench_press_incline',
  'Développé Incliné Machine': 'bench_press_incline',
  'Pompes': 'pushup', 'Pompes Diamant': 'pushup_diamond', 'Pompes Inclinées': 'pushup_incline', 'Pompes Déclinées': 'pushup_decline',
  'Pompes Pieds Surélevés': 'pushup_decline', 'Pompes Serrées': 'pushup_close', 'Pompes sur poings': 'pushup_fist',
  'Dips': 'dip', 'Pompes Lestées': 'pushup_weighted', 'Pompes Archer': 'pushup_archer',
  'Écartés Haltères': 'chest_fly',

  // Shoulder press
  'Développé Militaire': 'overhead_press', 'Développé Militaire Haltères': 'overhead_press',
  'Développé Machine': 'overhead_press', 'Landmine Press': 'landmine_press',
  'Pompes Épaules': 'pike_pushup', 'Pike Push-up': 'pike_pushup',
  'Élévations Latérales': 'lateral_raise', 'Élévations Frontales': 'raise_front',

  // Back / rowing
  'Tirage Horizontal': 'seated_row', 'Tirage Horizontal Barre': 'seated_row',
  'Tirage Horizontal Poulie': 'seated_row', 'Tirage Poulie Basse': 'seated_row', 'Tirage Poulie Bas': 'seated_row',
  'Rowing Haltères Buste Penché': 'row_bilateral', 'Rowing Barre': 'row_bilateral', 'Rowing Landmine': 'row_bilateral',
  'Rowing Barre Hexagonale': 'row_bilateral', 'Face Pull': 'face_pull', 'Tirage Élastique Horizontal': 'seated_row',
  'Tirage Poulie Face Pull': 'face_pull', 'Tirage Élastique Nage': 'seated_row', 'Rowing': 'row_bilateral',
  'Rowing Haltère Un Bras': 'row_unilateral', 'Rowing Élastique': 'row_unilateral', 'Rowing Kettlebell': 'row_unilateral',
  'Rowing Sac de Sable': 'row_unilateral', 'Renegade Row': 'row_unilateral',
  'Traction Australienne': 'inverted_row', 'Traction Australes': 'inverted_row',
  'Y-T-W Raises (dos nageur)': 'swimmer_raise',

  // Pull-ups
  'Traction Pronation': 'pullup', 'Traction Supination': 'pullup', 'Traction Pronation Lestée': 'pullup_weighted',
  'Lat Pulldown': 'lat_pulldown', 'Tirage Nuque Poulie': 'lat_pulldown', 'Pull-down': 'lat_pulldown', 'Pull-up Ladder': 'pullup',
  'Traction Assistée Élastique': 'pullup_assisted', 'Muscle-up': 'muscle_up',
  'Deadhang': 'deadhang', 'Deadhang (suspension)': 'deadhang',

  // Legs unilateral / lunge
  'Fentes': 'lunge', 'Fentes Marchées': 'lunge_walking', 'Fentes Profondes': 'lunge_deep', 'Fentes Sautées': 'lunge_jump',
  'Lunges': 'lunge', 'Step Up': 'step_up', 'Step Up Haltères': 'step_up',

  // Arms
  'Curl Biceps': 'curl', 'Curl Barre': 'curl', 'Curl Concentré': 'curl_concentrated', 'Curl Haltères': 'curl',
  'Curl Marteau': 'curl', 'Curl Poulie': 'curl', 'Curl Pupitre': 'curl_preacher',
  'Wrist Curl': 'wrist_curl', 'Wrist Curl Inversé': 'wrist_curl',
  'Extension Triceps': 'triceps_extension', 'Extension Triceps Haltère': 'triceps_extension',
  'Extension Triceps Poulie': 'triceps_extension', 'Kick-back Triceps': 'triceps_kickback',
  'Shrugs': 'shrug', 'Shrugs Haltères': 'shrug', 'Shrugs Trap Bar': 'shrug',

  // Legs isolation
  'Mollets Debout': 'calf_raise', 'Calf Raise Machine': 'calf_raise', 'Calf Raises Excentrique': 'calf_raise',
  'Leg Curl': 'leg_curl', 'Leg Curl Assis': 'leg_curl_seated', 'Nordic Hamstring': 'nordic_hamstring',
  'Leg Extension': 'leg_extension', 'Extensions Jambes Machine': 'leg_extension',

  // Core (approximate: plank family for now, see note to user)
  'Gainage Planche': 'plank', 'Gainage Latéral': 'side_plank', 'Gainage Dynamique': 'plank_dynamic',
  'Superman': 'superman', 'Bird-Dog': 'bird_dog', 'Dead Bug': 'dead_bug',
  'Russian Twist': 'russian_twist', 'Russian Twist Lesté': 'russian_twist', 'Russian Twist Médecine Ball': 'russian_twist',
  'Hollow Body Hold': 'hollow_hold', 'V-Up': 'v_up', 'Dragon Flag': 'dragon_flag', 'L-Sit': 'l_sit',
  'L-Sit (anneaux ou sol)': 'l_sit', 'Plank Up-Down': 'plank_dynamic', 'Plank Shoulder Tap': 'plank_dynamic',
  'Ab Wheel Rollout': 'ab_wheel', 'GHD Sit-up': 'ghd_situp', 'Landmine Rotation': 'landmine_rotation',
  'Rotation Assise (Buste)': 'russian_twist',

  // Explosive / conditioning
  'Burpees': 'burpee', 'Mountain Climber': 'mountain_climber', 'High Knees': 'running',
  'Box Jump': 'box_jump', 'Médecine Ball Slam': 'med_ball_slam', 'Medicine Ball Slam': 'med_ball_slam',
  'Sandbag Clean': 'clean', 'Jumping Jacks': 'jumping_jacks', 'Pas Chassés (Shuffle)': 'lateral_shuffle',

  // Carries
  'Marche Lestée (Rucking)': 'carry', 'Farmer Walk': 'carry', 'Sandbag Carry': 'carry', 'Bear Crawl': 'bear_crawl',

  // Climbing (approximate: grip/hang family)
  'Finger Board': 'deadhang', 'Finger Board (tendon)': 'deadhang', 'Campus Board': 'pullup', 'System Board': 'deadhang',

  // Cardio machines
  'Cycling': 'cycling', 'Elliptique': 'running', 'Stairmaster': 'running', 'Sprint Interval (tapis)': 'running',
  'Corde à Sauter Intervalles': 'jump_rope', 'Jump Rope': 'jump_rope', 'Assault Bike Intervalles': 'cycling',
  'Assault Bike Continu': 'cycling',

  // Sport / functional (approximate)
  'Speed Bag': 'punch', 'Punching Bag Combo': 'punch',
  'Battle Rope Wave': 'battle_rope', 'Sledgehammer Swing': 'sledgehammer', 'Tyre Flip': 'tire_flip',
  'Échelle Agilité Ickey Shuffle': 'agility_ladder', 'Sprint Navette (cônes)': 'agility_ladder',
  'Sled Push': 'sled_push', 'Prowler Push': 'sled_push', 'Sled Pull': 'sled_pull', 'Wall Ball Shot': 'wall_ball',

  // Mobilité
  'Étirements Ischio-Jambiers (sangle)': 'hamstring_stretch', 'Étirements Assistés (bloc)': 'assisted_stretch',
  'Mobilité Guidée (tapis de sol)': 'floor_mobility', 'Auto-massage Dos (balle)': 'massage_ball_back', 'Auto-massage Pieds (balle)': 'massage_ball_feet',
};

// Fallback when an exercise isn't in EXACT_MAP above (e.g. newly added):
// route by its movement pattern to the closest bespoke shape, so nothing is
// ever left without an animation.
const PATTERN_FALLBACK: Record<string, string> = {
  poussee_horizontale: 'pushup',
  poussee_horizontale_isolation: 'chest_fly',
  poussee_verticale: 'overhead_press',
  poussee_verticale_isolation: 'lateral_raise',
  tirage_horizontal: 'row_bilateral',
  tirage_vertical: 'pullup',
  squat: 'squat',
  hinge: 'hinge',
  fente: 'lunge',
  biceps: 'curl',
  avant_bras: 'curl',
  triceps: 'triceps_extension',
  mollets: 'calf_raise',
  jambes_isolation_ischio: 'leg_curl',
  jambes_isolation_quad: 'leg_extension',
  core: 'plank',
  explosif: 'burpee',
  trapezes: 'shrug',
  doigts_escalade: 'deadhang',
  complexe_full_body: 'squat',
  portage_charge: 'carry',
};

export function getPictogramShape(exerciseName: string): PictogramShape | null {
  const key = EXACT_MAP[exerciseName]
    ?? PATTERN_FALLBACK[getMovementPatternName(exerciseName) ?? '']
    ?? null;
  if (!key) return null;
  return SHAPES[key] ?? null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Which small equipment icon (if any) should follow the hand in the
// animation. Deliberately keyed by exercise NAME rather than shape, because
// the same pose is shared across equipment variants of a movement (e.g. the
// 'curl' shape covers Curl Barre, Curl Haltères, Curl Poulie...) — the shape
// alone can't tell us which one is in the person's hand.
//
// Only names where the equipment is unambiguous from the name itself are
// listed; a generic name like 'Curl Biceps' (which could be barbell,
// dumbbell, cable, or band per equipment.ts) is deliberately left out rather
// than guessed, and simply renders with no marker.
// ─────────────────────────────────────────────────────────────────────────────
const EQUIPMENT_MARKER: Record<string, 'dumbbell' | 'barbell' | 'kettlebell' | 'sandbag' | 'band'> = {
  // Squat / hinge
  'Squat Goblet': 'dumbbell', 'Squat Goblet Lent': 'dumbbell', 'Squat Lesté (gilet)': 'dumbbell',
  'Sandbag Squat': 'sandbag', 'Landmine Squat': 'barbell',
  'Soulevé de Terre': 'barbell', 'Soulevé de Terre Roumain': 'barbell', 'Good Morning': 'barbell',
  'Soulevé de Terre Trap Bar': 'barbell', 'Hip Hinge Kettlebell': 'kettlebell', 'Kettlebell Swing': 'kettlebell',
  'Single Leg RDL': 'dumbbell', 'Hip Thrust Barre': 'barbell',

  // Chest / shoulders
  'Développé Couché Barre': 'barbell', 'Développé Couché': 'barbell',
  'Développé Couché Haltères': 'dumbbell', 'Développé Incliné': 'barbell', 'Développé Incliné Haltères': 'dumbbell',
  'Écartés Haltères': 'dumbbell', 'Développé Militaire': 'barbell', 'Développé Militaire Haltères': 'dumbbell',
  'Landmine Press': 'barbell', 'Élévations Latérales': 'dumbbell', 'Élévations Frontales': 'dumbbell',

  // Back / rowing
  'Rowing Barre': 'barbell', 'Rowing Haltères Buste Penché': 'dumbbell', 'Rowing Landmine': 'barbell',
  'Rowing Barre Hexagonale': 'barbell', 'Rowing Haltère Un Bras': 'dumbbell', 'Rowing Kettlebell': 'kettlebell',
  'Rowing Sac de Sable': 'sandbag', 'Renegade Row': 'dumbbell', 'Rowing Élastique': 'band',

  // Arms
  'Curl Barre': 'barbell', 'Curl Haltères': 'dumbbell', 'Curl Marteau': 'dumbbell', 'Curl Concentré': 'dumbbell',
  'Curl Pupitre': 'barbell', 'Extension Triceps Haltère': 'dumbbell', 'Kick-back Triceps': 'dumbbell',
  'Shrugs Haltères': 'dumbbell', 'Shrugs': 'barbell', 'Shrugs Trap Bar': 'barbell',

  // Carries
  'Farmer Walk': 'dumbbell', 'Sandbag Carry': 'sandbag',
};

export function getEquipmentMarkerKind(exerciseName: string): 'dumbbell' | 'barbell' | 'kettlebell' | 'sandbag' | 'band' | null {
  return EQUIPMENT_MARKER[exerciseName] ?? null;
}