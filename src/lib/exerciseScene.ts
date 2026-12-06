// Turns a Clip into drawable primitives (bones, head, props, static gear)
// shared by the React component (animated, SMIL) and by the preview tooling
// (static SVG frames). Draw order = list order: far side → torso → near side.

import type { Clip, JointName, Skeleton, StaticProp, Vec, AttachedProp } from './exerciseRig';

export type Primitive =
  | { type: 'bone'; a: JointName | 'neck'; b: JointName | 'neck'; w: number; o: number; halo?: boolean }
  | { type: 'head'; r: number; o: number; halo?: boolean }
  | { type: 'prop'; prop: AttachedProp; joint: JointName; o: number }
  | { type: 'static'; prop: StaticProp };

const W = { torso: 12.5, neck: 6.5, upperArm: 7.5, foreArm: 6.5, thigh: 9.5, shin: 8, foot: 5 };
const FAR = 0.42;

export function buildScene(clip: Clip): Primitive[] {
  const front = clip.view === 'front';
  const far = front ? 0.8 : FAR;
  const prims: Primitive[] = [];
  for (const s of clip.statics ?? []) prims.push({ type: 'static', prop: s });

  const props = clip.props ?? [];
  const farProps = props.filter(p => p.both).map(p => ({ ...p, at: (p.at.endsWith('N') ? `${p.at.slice(0, -1)}F` : p.at) as JointName }));

  // far leg & arm
  prims.push(
    { type: 'bone', a: 'hipF', b: 'kneeF', w: W.thigh, o: far },
    { type: 'bone', a: 'kneeF', b: 'ankleF', w: W.shin, o: far },
    { type: 'bone', a: 'ankleF', b: 'toeF', w: W.foot, o: far },
    { type: 'bone', a: 'shoulderF', b: 'elbowF', w: W.upperArm, o: far },
    { type: 'bone', a: 'elbowF', b: 'wristF', w: W.foreArm, o: far },
  );
  for (const p of farProps) prims.push({ type: 'prop', prop: p, joint: p.at, o: front ? 0.85 : 0.5 });

  // A thin background-coloured "halo" is drawn under each near-side group
  // (trunk, near leg, near arm) so overlapping limbs stay readable — the
  // separation line used by sport pictograms.
  const group = (bones: { a: JointName | 'neck'; b: JointName | 'neck'; w: number }[], withHead = false) => {
    for (const b of bones) prims.push({ type: 'bone', ...b, w: b.w + 3, o: 1, halo: true });
    if (withHead) prims.push({ type: 'head', r: 8.6, o: 1, halo: true });
    for (const b of bones) prims.push({ type: 'bone', ...b, o: 1 });
    if (withHead) prims.push({ type: 'head', r: 7, o: 1 });
  };

  // trunk
  group([
    { a: 'hip', b: 'shoulder', w: W.torso },
    { a: 'shoulder', b: 'neck', w: W.neck },
    ...(front ? [{ a: 'shoulderF' as const, b: 'shoulderN' as const, w: 7 }, { a: 'hipF' as const, b: 'hipN' as const, w: 9 }] : []),
  ], true);

  // props worn on the body (bar on the back...) go before the near arm
  for (const p of props.filter(p => p.kind === 'bar_back' || p.kind === 'plate' || p.kind === 'bar_front')) {
    prims.push({ type: 'prop', prop: p, joint: p.at, o: 0.9 });
  }

  // near leg & arm
  group([
    { a: 'hipN', b: 'kneeN', w: W.thigh },
    { a: 'kneeN', b: 'ankleN', w: W.shin },
    { a: 'ankleN', b: 'toeN', w: W.foot },
  ]);
  group([
    { a: 'shoulderN', b: 'elbowN', w: W.upperArm },
    { a: 'elbowN', b: 'wristN', w: W.foreArm },
  ]);
  for (const p of props.filter(p => !(p.kind === 'bar_back' || p.kind === 'plate' || p.kind === 'bar_front'))) {
    prims.push({ type: 'prop', prop: p, joint: p.at, o: 0.92 });
  }
  return prims;
}

export function jointPos(s: Skeleton, j: JointName | 'neck'): Vec {
  return s[j as keyof Skeleton];
}

// ── Prop and static shapes as SVG markup (strings: shared by both renderers)

export function propMarkup(kind: AttachedProp['kind']): string {
  switch (kind) {
    case 'plate':
      return '<circle r="8.5" fill="currentColor"/><circle r="2.2" fill="var(--rig-bg, #0b0d18)"/>';
    case 'bar_back':
    case 'bar_front':
      return '<circle r="8" fill="currentColor"/><circle r="2" fill="var(--rig-bg, #0b0d18)"/>';
    case 'dumbbell':
      return '<rect x="-2" y="-5.5" width="4" height="11" rx="1.5" fill="currentColor"/><circle r="4.2" fill="currentColor"/>';
    case 'disc_small':
      return '<circle r="4.5" fill="currentColor"/>';
    case 'kettlebell':
      return '<path d="M -3 1 A 3 3.4 0 0 1 3 1" fill="none" stroke="currentColor" stroke-width="2"/><circle cy="6.5" r="5.5" fill="currentColor"/>';
    case 'bell_chest':
      return '<circle r="5.5" fill="currentColor"/>';
    case 'medball':
      return '<circle r="6.5" fill="currentColor"/><path d="M -6.5 0 H 6.5" stroke="var(--rig-bg, #0b0d18)" stroke-width="1.2"/>';
    case 'sandbag':
      return '<rect x="-8" y="-4.5" width="16" height="9" rx="4.5" fill="currentColor"/>';
    case 'footplate':
      return '<rect x="-2" y="-11" width="4" height="22" rx="1.5" fill="currentColor" fill-opacity="0.35" transform="rotate(-40)"/>';
    default:
      return '';
  }
}

export function staticMarkup(p: StaticProp): string {
  const o = 'fill="currentColor" fill-opacity="0.26"';
  const so = 'stroke="currentColor" stroke-opacity="0.3" stroke-linecap="round" fill="none"';
  switch (p.kind) {
    case 'bar':
      return `<line x1="${p.at[0] - 14}" y1="${p.at[1]}" x2="${p.at[0] + 14}" y2="${p.at[1]}" ${so} stroke-width="3"/><circle cx="${p.at[0]}" cy="${p.at[1]}" r="3" ${o}/>`;
    case 'bench': {
      const [a, b] = [p.from, p.to];
      const legs = [a, b].map(q => `<line x1="${q[0]}" y1="${q[1] + 3}" x2="${q[0]}" y2="110" ${so} stroke-width="3"/>`).join('');
      return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" ${so} stroke-width="6"/>${legs}`;
    }
    case 'pad':
      return `<line x1="${p.from[0]}" y1="${p.from[1]}" x2="${p.to[0]}" y2="${p.to[1]}" ${so} stroke-width="6"/>`;
    case 'box':
      return `<rect x="${p.x}" y="${110 - p.h}" width="${p.w}" height="${p.h}" rx="2" ${o}/>`;
    case 'parallels':
      return `<line x1="${p.at[0]}" y1="${p.at[1]}" x2="${p.at[0]}" y2="110" ${so} stroke-width="3"/><circle cx="${p.at[0]}" cy="${p.at[1]}" r="3" ${o}/>`;
    case 'seat':
      return `<line x1="${p.at[0] - p.w / 2}" y1="${p.at[1]}" x2="${p.at[0] + p.w / 2}" y2="${p.at[1]}" ${so} stroke-width="5"/><line x1="${p.at[0]}" y1="${p.at[1]}" x2="${p.at[0]}" y2="110" ${so} stroke-width="3"/>`;
    case 'wheel':
      return `<circle cx="${p.at[0]}" cy="${p.at[1]}" r="${p.r}" ${so} stroke-width="3"/>`;
    case 'bag':
      return `<line x1="${p.at[0]}" y1="4" x2="${p.at[0]}" y2="${p.at[1] - 22}" ${so} stroke-width="1.5"/><rect x="${p.at[0] - 7}" y="${p.at[1] - 22}" width="14" height="44" rx="6" ${o}/>`;
    case 'sled':
      return `<path d="M ${p.at[0] - 10} 108 H ${p.at[0] + 14} M ${p.at[0] - 6} 108 V ${p.at[1]} M ${p.at[0] + 8} 108 V ${p.at[1] + 10}" ${so} stroke-width="3"/><rect x="${p.at[0] - 4}" y="98" width="14" height="9" rx="2" ${o}/>`;
    case 'ladder':
      return `<path d="M 10 109 H 92 M 22 106 V 112 M 38 106 V 112 M 54 106 V 112 M 70 106 V 112 M 86 106 V 112" ${so} stroke-width="1.6"/>`;
    case 'mat':
      return `<line x1="6" y1="111.5" x2="94" y2="111.5" stroke="currentColor" stroke-opacity="0.22" stroke-width="3" stroke-linecap="round"/>`;
    default:
      return '';
  }
}

/** Lines whose far end follows a joint (cable, band, battle rope). */
export function isTetherStatic(p: StaticProp): p is Extract<StaticProp, { kind: 'pulley' | 'band' | 'rope' }> {
  return p.kind === 'pulley' || p.kind === 'band' || p.kind === 'rope';
}

// ── Auto-framing ────────────────────────────────────────────────────────────
// Every clip is framed automatically: the union of all frames (and of the
// static gear) is centred horizontally and, when needed, scaled down around
// the ground line so nothing is ever cut off — authors don't have to place
// lying/hanging figures by hand.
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

export function computeFit(clip: Clip, frames: Skeleton[]): Fit {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const add = (x: number, y: number, m: number) => {
    minX = Math.min(minX, x - m); maxX = Math.max(maxX, x + m);
    minY = Math.min(minY, y - m); maxY = Math.max(maxY, y + m);
  };
  for (const f of frames) {
    for (const k of Object.keys(f) as (keyof Skeleton)[]) add(f[k][0], f[k][1], k === 'head' ? 8.5 : 6);
  }
  for (const p of clip.statics ?? []) for (const q of staticPoints(p)) add(q[0], q[1], 3);
  for (const p of clip.props ?? []) {
    const r = p.kind === 'plate' || p.kind === 'bar_back' || p.kind === 'bar_front' ? 9 : 7;
    for (const f of frames) { const j = f[p.at]; const o = p.offset ?? [0, 0]; add(j[0] + o[0], j[1] + o[1], r); }
  }
  const GROUND = 110, LEFT = 3, RIGHT = 97, TOP = 3, BOTTOM = 119;
  const w = maxX - minX;
  if (clip.ground === false) {
    // Hanging / seated clips: no floor to stay on, centre in the frame.
    const h = maxY - minY;
    const sf = Math.max(0.55, Math.min(1, (RIGHT - LEFT) / w, (BOTTOM - TOP) / h));
    return { s: sf, tx: 50 - sf * (minX + maxX) / 2, ty: (TOP + BOTTOM) / 2 - sf * (minY + maxY) / 2 };
  }
  const above = GROUND - minY;
  const below = maxY - GROUND;
  let s = Math.min(1, (RIGHT - LEFT) / w, (GROUND - TOP) / Math.max(1, above), below > 0 ? (BOTTOM - GROUND) / below : 1);
  s = Math.max(0.55, s);
  const cx = (minX + maxX) / 2;
  return { s, tx: 50 - s * cx, ty: GROUND * (1 - s) };
}
