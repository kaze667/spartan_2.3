// ─────────────────────────────────────────────────────────────────────────────
// EXERCISE SCENE — turns a sampled clip into drawable layers for the
// hologram renderer (ExercisePictogram.tsx). Everything is precomputed per
// frame here (path strings, positions, opacities); the component only maps
// layers to SVG elements with SMIL <animate> lists.
//
// Body: tapered capsules (thick at the proximal joint, thinner at the
// distal one), a torso that is deeper at the chest than at the hips, hands,
// feet, a head with a small Spartan crest. Far limbs are dimmed. Target
// muscles are patches drawn on top of their segment, whose glow follows the
// effort of the movement (strong while pushing, softer on the way back).
// Equipment is drawn in a separate steel colour at real-world proportions
// (a 20 kg plate is as tall as the forearm is long).
// ─────────────────────────────────────────────────────────────────────────────

import type { Clip, JointName, Skeleton, StaticProp, Vec, AttachedProp } from './exerciseRig';
import { projectTop, projectSide, projectFront } from './exerciseRig';
import type { VolumeMuscle } from './exerciseMeta';

// side : profil tel qu'écrit ; front : de face (projeté) ; top : de dessus
// (projeté, exercices allongés) ; profil : de profil, projeté d'un clip écrit
// de face.
export type View = 'side' | 'front' | 'top' | 'profil';

/** Colours are CSS variables so pages can theme the hologram. */
export const COLORS = {
  body: 'currentColor',
  fill: 'var(--rig-fill, #0d2431)',
  fillFar: 'var(--rig-fill-far, #0b151d)',
  muscle: 'var(--rig-muscle, #e0a64a)',
  gear: 'var(--rig-gear, #c9cfe6)',
  crest: 'var(--rig-crest, #c8a060)',
  guide: 'var(--rig-guide, #c8a060)',
};

export type Layer =
  // Each body group is drawn twice: a wide outline pass, then an opaque fill
  // pass on top, so only the outer silhouette of the group keeps its outline.
  | { kind: 'outline'; d: string[]; opacity: number }
  | { kind: 'fill'; d: string[]; far: boolean }
  | { kind: 'muscle'; d: string[]; opacity: number[] }
  | { kind: 'crest'; d: string[] }
  | { kind: 'prop'; pos: Vec[]; markup: string; opacity: number }
  | { kind: 'line'; a: Vec[]; b: Vec[]; opacity: number; width: number }
  | { kind: 'static'; markup: string };

// ── Geometry ────────────────────────────────────────────────────────────────

const f1 = (n: number) => (Math.round(n * 10) / 10).toString();

function capsule(a: Vec, b: Vec, ra: number, rb: number): string {
  let dx = b[0] - a[0], dy = b[1] - a[1];
  let L = Math.hypot(dx, dy);
  if (L < 0.01) { dx = 0; dy = 1; L = 1; }
  const ux = dx / L, uy = dy / L;
  const nx = -uy, ny = ux;
  const p1: Vec = [a[0] + nx * ra, a[1] + ny * ra];
  const p2: Vec = [b[0] + nx * rb, b[1] + ny * rb];
  const p3: Vec = [b[0] - nx * rb, b[1] - ny * rb];
  const p4: Vec = [a[0] - nx * ra, a[1] - ny * ra];
  return `M${f1(p1[0])} ${f1(p1[1])}L${f1(p2[0])} ${f1(p2[1])}A${rb} ${rb} 0 0 0 ${f1(p3[0])} ${f1(p3[1])}L${f1(p4[0])} ${f1(p4[1])}A${ra} ${ra} 0 0 0 ${f1(p1[0])} ${f1(p1[1])}Z`;
}

function circlePath(c: Vec, r: number): string {
  return `M${f1(c[0] - r)} ${f1(c[1])}A${r} ${r} 0 1 1 ${f1(c[0] + r)} ${f1(c[1])}A${r} ${r} 0 1 1 ${f1(c[0] - r)} ${f1(c[1])}Z`;
}

function quad(a: Vec, b: Vec, c: Vec, d: Vec): string {
  return `M${f1(a[0])} ${f1(a[1])}L${f1(b[0])} ${f1(b[1])}L${f1(c[0])} ${f1(c[1])}L${f1(d[0])} ${f1(d[1])}Z`;
}

const lerpV = (a: Vec, b: Vec, t: number): Vec => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Unit normals of a→b: "front" of a limb, and of the torso. */
function limbFront(a: Vec, b: Vec): Vec {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L = Math.hypot(dx, dy) || 1;
  return [dy / L, -dx / L];
}

// Radii [proximal, distal] in rig units (torso 29 ≈ 50 cm).
const R = {
  upperArm: [4.1, 3.2] as const,
  foreArm: [3.1, 2.3] as const,
  hand: 2.5,
  thigh: [6.0, 4.1] as const,
  shin: [4.0, 2.7] as const,
  foot: [2.5, 1.7] as const,
  torsoHip: 6.2,
  torsoChest: 7.3,
  neck: 2.6,
  head: 6.4,
};

// ── Muscles ─────────────────────────────────────────────────────────────────

interface PatchSpec { a: JointName | 'neck'; b: JointName | 'neck'; f: [number, number]; side: 1 | -1 | 0; off: number; r: number; torso?: boolean }

const limbSide = (j: string, s: 'N' | 'F') => (j.endsWith('N') || j.endsWith('F') ? `${j.slice(0, -1)}${s}` : j) as JointName;

const SIDE_PATCHES: Record<VolumeMuscle, PatchSpec[]> = {
  Pectoraux: [{ a: 'hip', b: 'shoulder', f: [0.6, 0.88], side: 1, off: 3.6, r: 3.3, torso: true }],
  Abdominaux: [{ a: 'hip', b: 'shoulder', f: [0.12, 0.52], side: 1, off: 3.7, r: 2.6, torso: true }],
  Dos: [{ a: 'hip', b: 'shoulder', f: [0.36, 0.9], side: -1, off: 3.7, r: 3.4, torso: true }],
  Trapèzes: [{ a: 'shoulder', b: 'neck', f: [-0.4, 0.9], side: -1, off: 2.4, r: 2.5, torso: true }],
  Fessiers: [{ a: 'hip', b: 'shoulder', f: [-0.12, 0.14], side: -1, off: 3.9, r: 3.8, torso: true }],
  Épaules: [{ a: 'shoulderN', b: 'elbowN', f: [-0.04, 0.3], side: 0, off: 0, r: 4.3 }],
  Biceps: [{ a: 'shoulderN', b: 'elbowN', f: [0.3, 0.85], side: 1, off: 1.3, r: 2.6 }],
  Triceps: [{ a: 'shoulderN', b: 'elbowN', f: [0.25, 0.85], side: -1, off: 1.3, r: 2.6 }],
  'Avant-bras': [{ a: 'elbowN', b: 'wristN', f: [0.08, 0.6], side: 0, off: 0, r: 2.6 }],
  Quadriceps: [{ a: 'hipN', b: 'kneeN', f: [0.14, 0.86], side: 1, off: 2.0, r: 3.8 }],
  'Ischio-jambiers': [{ a: 'hipN', b: 'kneeN', f: [0.2, 0.86], side: -1, off: 2.0, r: 3.3 }],
  Mollets: [{ a: 'kneeN', b: 'ankleN', f: [0.1, 0.5], side: -1, off: 1.3, r: 2.8 }],
};

function patchPath(s: Skeleton, p: PatchSpec, view: View): string {
  const A = s[p.a as keyof Skeleton], B = s[p.b as keyof Skeleton];
  const P1 = lerpV(A, B, p.f[0]), P2 = lerpV(A, B, p.f[1]);
  if (view === 'front' || p.side === 0) return capsule(P1, P2, p.r, p.r * 0.85);
  // torso: front = rotate a→b by +90 ; limbs: front = rotate by −90
  const n = limbFront(A, B);
  const dir = p.torso ? -1 : 1;
  const o = p.side * p.off * dir;
  return capsule([P1[0] + n[0] * o, P1[1] + n[1] * o], [P2[0] + n[0] * o, P2[1] + n[1] * o], p.r, p.r * 0.85);
}

function frontTorsoPatches(m: VolumeMuscle): ((s: Skeleton) => string)[] {
  switch (m) {
    case 'Pectoraux': return [s => capsule(lerpV(s.shoulderF, s.hip, 0.22), lerpV(s.shoulderN, s.hip, 0.22), 3.4, 3.4)];
    case 'Abdominaux': return [s => capsule(lerpV(s.shoulder, s.hip, 0.42), lerpV(s.shoulder, s.hip, 0.88), 3.2, 2.8)];
    case 'Dos': return [s => capsule(lerpV(s.shoulderN, s.hipN, 0.25), lerpV(s.shoulderN, s.hipN, 0.7), 2.4, 2), s => capsule(lerpV(s.shoulderF, s.hipF, 0.25), lerpV(s.shoulderF, s.hipF, 0.7), 2.4, 2)];
    case 'Trapèzes': return [s => capsule(lerpV(s.shoulderF, s.neck, 0.45), lerpV(s.shoulderN, s.neck, 0.45), 2.2, 2.2)];
    case 'Fessiers': return [s => capsule(s.hipF, s.hipN, 3.4, 3.4)];
    default: return [];
  }
}

// ── Props ───────────────────────────────────────────────────────────────────

const GEAR = `stroke="${COLORS.gear}" stroke-width="1.1" fill="${COLORS.gear}"`;

export function propMarkup(kind: AttachedProp['kind'], view: View = 'side'): string {
  if (view === 'front') {
    switch (kind) {
      case 'plate': case 'bar_back': case 'bar_front':
        return `<line x1="-30" y1="0" x2="30" y2="0" stroke="${COLORS.gear}" stroke-width="1.6" stroke-linecap="round"/>`
          + `<rect x="-27" y="-11" width="4.5" height="22" rx="1.2" ${GEAR} fill-opacity="0.25"/><rect x="22.5" y="-11" width="4.5" height="22" rx="1.2" ${GEAR} fill-opacity="0.25"/>`;
      case 'disc_small':
        return `<line x1="-20" y1="0" x2="20" y2="0" stroke="${COLORS.gear}" stroke-width="1.4" stroke-linecap="round"/>`
          + `<rect x="-18" y="-6" width="3.5" height="12" rx="1" ${GEAR} fill-opacity="0.25"/><rect x="14.5" y="-6" width="3.5" height="12" rx="1" ${GEAR} fill-opacity="0.25"/>`;
      case 'dumbbell':
        return `<line x1="-5" y1="0" x2="5" y2="0" stroke="${COLORS.gear}" stroke-width="1.6"/><rect x="-7.5" y="-4" width="3" height="8" rx="1" ${GEAR} fill-opacity="0.3"/><rect x="4.5" y="-4" width="3" height="8" rx="1" ${GEAR} fill-opacity="0.3"/>`;
      default:
        return propMarkup(kind, 'side');
    }
  }
  switch (kind) {
    case 'plate': case 'bar_back': case 'bar_front':
      // 20 kg plate seen edge-on from the side: a disc, the bar sleeve at the centre
      return `<circle r="11" ${GEAR} fill-opacity="0.12"/><circle r="7.5" fill="none" stroke="${COLORS.gear}" stroke-opacity="0.35" stroke-width="0.8"/><circle r="2.2" ${GEAR} fill-opacity="0.9"/>`;
    case 'disc_small':
      return `<circle r="6" ${GEAR} fill-opacity="0.14"/><circle r="1.6" ${GEAR} fill-opacity="0.9"/>`;
    case 'dumbbell':
      return `<path d="M0 -4.6L4 -2.3V2.3L0 4.6L-4 2.3V-2.3Z" ${GEAR} fill-opacity="0.2" stroke-linejoin="round"/><circle r="1.4" ${GEAR} fill-opacity="0.9"/>`;
    case 'kettlebell':
      return `<path d="M-3.2 2A3.2 3.6 0 0 1 3.2 2" fill="none" stroke="${COLORS.gear}" stroke-width="1.4"/><circle cy="7" r="5.6" ${GEAR} fill-opacity="0.2"/>`;
    case 'bell_chest':
      return `<path d="M0 -5.2L4.5 -2.6V2.6L0 5.2L-4.5 2.6V-2.6Z" ${GEAR} fill-opacity="0.2" stroke-linejoin="round"/>`;
    case 'medball':
      return `<circle r="7" ${GEAR} fill-opacity="0.18"/><path d="M-7 0H7M0 -7V7" stroke="${COLORS.gear}" stroke-opacity="0.45" stroke-width="0.8"/>`;
    case 'sandbag':
      return `<rect x="-9" y="-5" width="18" height="10" rx="5" ${GEAR} fill-opacity="0.2"/>`;
    case 'footplate':
      return `<rect x="-2" y="-12" width="4" height="24" rx="1.5" ${GEAR} fill-opacity="0.2" transform="rotate(-40)"/>`;
    default:
      return '';
  }
}

const WORN = new Set<AttachedProp['kind']>(['bar_back', 'plate', 'bar_front']);
export const WEIGHT_KINDS = new Set<AttachedProp['kind']>(['plate', 'bar_back', 'bar_front', 'disc_small', 'dumbbell', 'kettlebell', 'bell_chest', 'medball', 'sandbag']);

export function staticMarkup(p: StaticProp): string {
  const o = `fill="${COLORS.gear}" fill-opacity="0.14" stroke="${COLORS.gear}" stroke-opacity="0.45" stroke-width="0.9"`;
  const so = `stroke="${COLORS.gear}" stroke-opacity="0.45" stroke-linecap="round" fill="none"`;
  switch (p.kind) {
    case 'bar':
      return `<line x1="${p.at[0] - 14}" y1="${p.at[1]}" x2="${p.at[0] + 14}" y2="${p.at[1]}" ${so} stroke-width="2"/><circle cx="${p.at[0]}" cy="${p.at[1]}" r="2.4" ${o}/>`;
    case 'bench': {
      const [a, b] = [p.from, p.to];
      const legs = [a, b].map(q => `<line x1="${q[0]}" y1="${q[1] + 3}" x2="${q[0]}" y2="110" ${so} stroke-width="2"/>`).join('');
      return `<path d="${capsule(a, b, 2.6, 2.6)}" ${o}/>${legs}`;
    }
    case 'pad':
      return `<path d="${capsule(p.from, p.to, 2.6, 2.6)}" ${o}/>`;
    case 'box':
      return `<rect x="${p.x}" y="${110 - p.h}" width="${p.w}" height="${p.h}" rx="1.5" ${o}/>`;
    case 'parallels':
      return `<line x1="${p.at[0]}" y1="${p.at[1]}" x2="${p.at[0]}" y2="110" ${so} stroke-width="2"/><circle cx="${p.at[0]}" cy="${p.at[1]}" r="2.4" ${o}/>`;
    case 'seat':
      return `<path d="${capsule([p.at[0] - p.w / 2, p.at[1]], [p.at[0] + p.w / 2, p.at[1]], 2.2, 2.2)}" ${o}/><line x1="${p.at[0]}" y1="${p.at[1] + 2}" x2="${p.at[0]}" y2="110" ${so} stroke-width="2"/>`;
    case 'wheel':
      return `<circle cx="${p.at[0]}" cy="${p.at[1]}" r="${p.r}" ${so} stroke-width="1.8"/><circle cx="${p.at[0]}" cy="${p.at[1]}" r="1.5" ${o}/>`;
    case 'bag':
      return `<line x1="${p.at[0]}" y1="4" x2="${p.at[0]}" y2="${p.at[1] - 22}" ${so} stroke-width="1"/><rect x="${p.at[0] - 7}" y="${p.at[1] - 22}" width="14" height="44" rx="6" ${o}/>`;
    case 'sled':
      return `<path d="M ${p.at[0] - 10} 108 H ${p.at[0] + 14} M ${p.at[0] - 6} 108 V ${p.at[1]} M ${p.at[0] + 8} 108 V ${p.at[1] + 10}" ${so} stroke-width="2"/><rect x="${p.at[0] - 4}" y="98" width="14" height="9" rx="2" ${o}/>`;
    case 'ladder':
      return `<path d="M 10 109 H 92 M 22 106 V 112 M 38 106 V 112 M 54 106 V 112 M 70 106 V 112 M 86 106 V 112" ${so} stroke-width="1.2"/>`;
    case 'mat':
      return `<line x1="8" y1="111.4" x2="92" y2="111.4" stroke="${COLORS.gear}" stroke-opacity="0.25" stroke-width="2.4" stroke-linecap="round"/>`;
    default:
      return '';
  }
}

export function isTetherStatic(p: StaticProp): p is Extract<StaticProp, { kind: 'pulley' | 'band' | 'rope' }> {
  return p.kind === 'pulley' || p.kind === 'band' || p.kind === 'rope';
}

// ── Layers ──────────────────────────────────────────────────────────────────

export interface MuscleLoad { primary: VolumeMuscle[]; secondary: VolumeMuscle[] }

interface BuildOpts { view: View; muscles?: MuscleLoad; effort: number[] }

type Seg = { a: keyof Skeleton; b: keyof Skeleton; r: readonly [number, number] };

export function jointPos(s: Skeleton, j: JointName | 'neck'): Vec {
  return s[j as keyof Skeleton];
}

/** Front-view frames (projected) or the side frames unchanged. */
export function viewFrames(frames: Skeleton[], view: View): { frames: Skeleton[]; depth: Record<keyof Skeleton, number> | null } {
  if (view === 'side') return { frames, depth: null };
  if (view === 'top' || view === 'profil') {
    const n = frames.length || 1;
    const cx = frames.reduce((s, f) => s + f.hip[0], 0) / n;
    const yRef = frames.reduce((s, f) => s + f.hip[1], 0) / n;
    return { frames: frames.map(f => view === 'top' ? projectTop(f, 60, yRef) : projectSide(f, cx)), depth: null };
  }
  const cx = frames.reduce((s, f) => s + f.hip[0], 0) / frames.length;
  const depthSum = {} as Record<keyof Skeleton, number>;
  const out = frames.map(f => {
    const { sk, depth } = projectFront(f, cx);
    for (const k of Object.keys(depth) as (keyof Skeleton)[]) depthSum[k] = (depthSum[k] ?? 0) + depth[k];
    return sk;
  });
  for (const k of Object.keys(depthSum) as (keyof Skeleton)[]) depthSum[k] /= frames.length;
  return { frames: out, depth: depthSum };
}

export function buildLayers(clip: Clip, frames: Skeleton[], opts: BuildOpts): Layer[] {
  const { view, muscles, effort } = opts;
  const front = view === 'front' || (clip.view === 'front' && view !== 'profil');
  const layers: Layer[] = [];
  const { frames: F, depth } = viewFrames(frames, view);

  // Gear that stands on the ground (not shown face-on: it is drawn for a side camera).
  if (view === 'side') {
    for (const s of clip.statics ?? []) {
      if (isTetherStatic(s)) {
        layers.push({ kind: 'line', a: F.map(() => s.at), b: F.map(f => f[s.to as keyof Skeleton]), opacity: 0.5, width: 1 });
      } else {
        layers.push({ kind: 'static', markup: staticMarkup(s) });
      }
    }
  }

  const loads = new Map<VolumeMuscle, number>();
  for (const m of muscles?.secondary ?? []) loads.set(m, 0.45);
  for (const m of muscles?.primary ?? []) loads.set(m, 0.9);
  const muscleOpacity = (base: number, dim: number) => effort.map(e => +(base * dim * (0.28 + 0.72 * e)).toFixed(2));

  const group = (paths: string[][], op: number) => {
    for (const d of paths) layers.push({ kind: 'outline', d, opacity: op });
    for (const d of paths) layers.push({ kind: 'fill', d, far: op < 0.6 });
  };
  const segPaths = (seg: Seg) => F.map(f => capsule(f[seg.a], f[seg.b], seg.r[0], seg.r[1]));
  const handPaths = (j: keyof Skeleton) => F.map(f => circlePath(f[j], R.hand));

  const limbMuscles = (s: 'N' | 'F', dim: number, segs: Seg[]) => {
    for (const [m, base] of loads) {
      for (const p of SIDE_PATCHES[m]) {
        if (p.torso) continue;
        const a = limbSide(p.a, s), b = limbSide(p.b, s);
        if (!segs.some(sg => sg.a === a && sg.b === b)) continue;
        const spec = { ...p, a, b };
        layers.push({ kind: 'muscle', d: F.map(f => patchPath(f, spec, front ? 'front' : 'side')), opacity: muscleOpacity(base, dim) });
      }
    }
  };

  const arm = (s: 'N' | 'F'): Seg[] => [
    { a: `shoulder${s}` as keyof Skeleton, b: `elbow${s}` as keyof Skeleton, r: R.upperArm },
    { a: `elbow${s}` as keyof Skeleton, b: `wrist${s}` as keyof Skeleton, r: R.foreArm },
  ];
  const leg = (s: 'N' | 'F'): Seg[] => [
    { a: `hip${s}` as keyof Skeleton, b: `knee${s}` as keyof Skeleton, r: R.thigh },
    { a: `knee${s}` as keyof Skeleton, b: `ankle${s}` as keyof Skeleton, r: R.shin },
    { a: `ankle${s}` as keyof Skeleton, b: `toe${s}` as keyof Skeleton, r: R.foot },
  ];

  const drawLimb = (segs: Seg[], s: 'N' | 'F', op: number, withHand: boolean) => {
    const paths = segs.map(segPaths);
    if (withHand) paths.push(handPaths(`wrist${s}` as keyof Skeleton));
    group(paths, op);
    limbMuscles(s, op, segs);
  };

  const props = clip.props ?? [];
  const pushProp = (p: AttachedProp, j: keyof Skeleton, o: number) => {
    const off = p.offset ?? [0, 0];
    if (front && view === 'front' && (WORN.has(p.kind) || p.kind === 'disc_small')) {
      // A barbell seen from the front spans both hands, centred on the body.
      const cx = F[0].hip[0];
      layers.push({ kind: 'prop', pos: F.map(f => [cx, f[j][1] + off[1]] as Vec), markup: propMarkup(p.kind, 'front'), opacity: o });
      return;
    }
    layers.push({ kind: 'prop', pos: F.map(f => [f[j][0] + (view === 'front' ? 0 : off[0]), f[j][1] + off[1]] as Vec), markup: propMarkup(p.kind, view === 'front' ? 'front' : 'side'), opacity: o });
  };
  const farOf = (j: JointName) => (j.endsWith('N') ? `${j.slice(0, -1)}F` : j) as keyof Skeleton;

  const torso = () => {
    const paths: string[][] = [];
    if (front) {
      paths.push(F.map(f => quad(f.shoulderF, f.shoulderN, f.hipN, f.hipF)));
      paths.push(F.map(f => capsule(f.shoulderF, f.shoulderN, 3.6, 3.6)));
      paths.push(F.map(f => capsule(f.hipF, f.hipN, 4.4, 4.4)));
    } else {
      paths.push(F.map(f => capsule(f.hip, f.shoulder, R.torsoHip, R.torsoChest)));
    }
    paths.push(F.map(f => capsule(f.shoulder, f.neck, R.neck, R.neck)));
    paths.push(F.map(f => circlePath(f.head, R.head)));
    group(paths, 1);
    for (const [m, base] of loads) {
      if (front) {
        for (const fn of frontTorsoPatches(m)) layers.push({ kind: 'muscle', d: F.map(fn), opacity: muscleOpacity(base, 1) });
      } else {
        for (const p of SIDE_PATCHES[m]) if (p.torso) layers.push({ kind: 'muscle', d: F.map(f => patchPath(f, p, 'side')), opacity: muscleOpacity(base, 1) });
      }
    }
    layers.push({ kind: 'crest', d: F.map(f => crestPath(f, front)) });
  };

  if (front) {
    // Face-on: both sides equally bright, drawn back to front by depth.
    const op = 0.9;
    const parts: { depth: number; draw: () => void }[] = [
      { depth: depth ? (depth.elbowF + depth.wristF) / 2 : -1, draw: () => drawLimb(arm('F'), 'F', op, true) },
      { depth: depth ? (depth.kneeF + depth.ankleF) / 2 : -1, draw: () => drawLimb(leg('F'), 'F', op, false) },
      { depth: depth ? (depth.kneeN + depth.ankleN) / 2 : -1, draw: () => drawLimb(leg('N'), 'N', op, false) },
      { depth: depth ? depth.shoulder : 0, draw: torso },
      { depth: depth ? (depth.elbowN + depth.wristN) / 2 : 1, draw: () => drawLimb(arm('N'), 'N', op, true) },
    ];
    if (clip.view === 'front') {
      parts[0].depth = -1; parts[1].depth = -1; parts[2].depth = -1; parts[3].depth = 0; parts[4].depth = 1;
    }
    for (const p of props) {
      const j = p.at as keyof Skeleton;
      parts.push({ depth: depth ? depth[j] + 0.5 : 2, draw: () => { pushProp(p, j, 0.95); if (p.both && !(view === 'front' && WORN.has(p.kind))) pushProp(p, farOf(p.at), 0.95); } });
    }
    parts.sort((x, y) => x.depth - y.depth).forEach(p => p.draw());
    return layers;
  }

  const FAR = 0.42;
  drawLimb(arm('F'), 'F', FAR, true);
  for (const p of props.filter(p => p.both)) pushProp(p, farOf(p.at), 0.5);
  drawLimb(leg('F'), 'F', FAR, false);
  for (const p of props.filter(p => WORN.has(p.kind) && p.at !== 'wristN')) pushProp(p, p.at as keyof Skeleton, 0.95);
  torso();
  drawLimb(leg('N'), 'N', 1, false);
  drawLimb(arm('N'), 'N', 1, true);
  for (const p of props.filter(p => !(WORN.has(p.kind) && p.at !== 'wristN'))) pushProp(p, p.at as keyof Skeleton, 0.95);
  return layers;
}

function crestPath(s: Skeleton, front: boolean): string {
  const [hx, hy] = s.head;
  if (front) return `M${f1(hx)} ${f1(hy - R.head - 0.5)}L${f1(hx)} ${f1(hy - R.head - 4.2)}`;
  // Head direction (neck → head); the crest runs over the top and back of the helmet.
  const dx = hx - s.neck[0], dy = hy - s.neck[1];
  const a = Math.atan2(dy, dx);
  const r = R.head + 1.6;
  const p = (ang: number): Vec => [hx + Math.cos(ang) * r, hy + Math.sin(ang) * r];
  const a1 = a + 0.25, a2 = a - 1.75;
  const P1 = p(a1), P2 = p(a2);
  return `M${f1(P1[0])} ${f1(P1[1])}A${f1(r)} ${f1(r)} 0 0 0 ${f1(P2[0])} ${f1(P2[1])}`;
}

/** Path followed by the load (bar, dumbbell...), for the trajectory guide. */
export function loadPath(clip: Clip, frames: Skeleton[], view: View): string | null {
  const p = (clip.props ?? []).find(q => WEIGHT_KINDS.has(q.kind));
  if (!p) return null;
  const { frames: F } = viewFrames(frames, view);
  const off = p.offset ?? [0, 0];
  const pts = F.map(f => {
    const j = f[p.at as keyof Skeleton];
    const x = view === 'front' && (WORN.has(p.kind) || p.kind === 'disc_small') ? F[0].hip[0] : j[0] + (view === 'front' ? 0 : off[0]);
    return [x, j[1] + off[1]] as Vec;
  });
  const span = pts.reduce((m, q) => Math.max(m, Math.hypot(q[0] - pts[0][0], q[1] - pts[0][1])), 0);
  if (span < 4) return null;
  return pts.map((q, i) => `${i ? 'L' : 'M'}${f1(q[0])} ${f1(q[1])}`).join('');
}

// ── Auto-framing ────────────────────────────────────────────────────────────
export interface Fit { s: number; tx: number; ty: number }

function staticPoints(p: StaticProp): Vec[] {
  switch (p.kind) {
    case 'bar': case 'parallels': case 'bag': case 'sled': return [p.at, [p.at[0] - 14, p.at[1]], [p.at[0] + 14, p.at[1]]];
    case 'bench': case 'pad': return [p.from, p.to];
    case 'box': return [[p.x, 110 - p.h], [p.x + p.w, 110]];
    case 'seat': return [[p.at[0] - p.w / 2, p.at[1]], [p.at[0] + p.w / 2, p.at[1]]];
    case 'wheel': return [[p.at[0] - p.r, p.at[1] - p.r], [p.at[0] + p.r, p.at[1] + p.r]];
    case 'pulley': case 'band': case 'rope': return [p.at];
    default: return [];
  }
}

export function computeFit(clip: Clip, frames: Skeleton[], view: View = 'side'): Fit {
  const { frames: F } = viewFrames(frames, view);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const add = (x: number, y: number, m: number) => {
    minX = Math.min(minX, x - m); maxX = Math.max(maxX, x + m);
    minY = Math.min(minY, y - m); maxY = Math.max(maxY, y + m);
  };
  for (const f of F) {
    for (const k of Object.keys(f) as (keyof Skeleton)[]) add(f[k][0], f[k][1], k === 'head' ? 9.5 : 6.5);
  }
  if (view === 'side') for (const p of clip.statics ?? []) for (const q of staticPoints(p)) add(q[0], q[1], 3);
  for (const p of clip.props ?? []) {
    const big = p.kind === 'plate' || p.kind === 'bar_back' || p.kind === 'bar_front';
    if (view === 'front' && (big || p.kind === 'disc_small')) {
      const half = big ? 31 : 21;
      for (const f of F) { const j = f[p.at as keyof Skeleton]; add(F[0].hip[0] - half, j[1], 1); add(F[0].hip[0] + half, j[1], 1); }
      continue;
    }
    const r = big ? 11.5 : p.kind === 'medball' ? 7.5 : 6;
    for (const f of F) { const j = f[p.at as keyof Skeleton]; const o = p.offset ?? [0, 0]; add(j[0] + (view === 'front' ? 0 : o[0]), j[1] + o[1], r); }
  }
  const GROUND = 110, LEFT = 3, RIGHT = 97, TOP = 3, BOTTOM = 119;
  const w = maxX - minX;
  if (clip.ground === false || view === 'top') {
    const h = maxY - minY;
    const sf = Math.max(0.5, Math.min(1, (RIGHT - LEFT) / w, (BOTTOM - TOP) / h));
    return { s: sf, tx: 50 - sf * (minX + maxX) / 2, ty: (TOP + BOTTOM) / 2 - sf * (minY + maxY) / 2 };
  }
  const above = GROUND - minY;
  const below = maxY - GROUND;
  let s = Math.min(1, (RIGHT - LEFT) / w, (GROUND - TOP) / Math.max(1, above), below > 0 ? (BOTTOM - GROUND) / below : 1);
  s = Math.max(0.5, s);
  const cx = (minX + maxX) / 2;
  return { s, tx: 50 - s * cx, ty: GROUND * (1 - s) };
}
