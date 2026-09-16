import { useMemo } from 'react';
import { getPictogramShape, getEquipmentMarkerKind } from '../lib/exercisePictograms';

// ─────────────────────────────────────────────────────────────────────────────
// A tiny, original, looping pictogram illustrating how to perform an exercise
// — NOT a photo/video GIF (we can't source or host those), but a bold, solid
// silhouette in the style of Olympic sport pictograms: thick rounded limbs
// and a filled head that visually blend into one continuous shape at each
// joint, rather than thin stick-figure lines. It morphs between two poses via
// native SVG/SMIL animation (<animate>), so it loops on its own with zero JS.
// ─────────────────────────────────────────────────────────────────────────────

export interface Pt { x: number; y: number; }

// A point that's either fixed, or continuously orbits a center at a fixed
// radius — used for motions that are truly circular (pedaling) rather than
// a back-and-forth pose morph (which reads as a pendulum, not a rotation).
export type OrbitEndpoint =
  | { type: 'fixed'; pt: Pt }
  | { type: 'orbit'; center: Pt; radius: number; phaseDeg?: number };

export type PictogramSegment =
  | { kind: 'line'; poseA: [Pt, Pt]; poseB: [Pt, Pt]; width?: number; role?: 'prop' }
  | { kind: 'circle'; poseA: Pt & { r: number }; poseB: Pt & { r: number }; role?: 'prop' }
  | { kind: 'orbitLine'; from: OrbitEndpoint; to: OrbitEndpoint; width?: number; role?: 'prop' };

export interface PictogramShape {
  segments: PictogramSegment[];
  durationSeconds?: number; // time for one A → B half-cycle (full loop = 2×)
  ground?: boolean; // draw a faint ground line under the figure
  // Where the hand/grip is in each pose, so an equipment marker (see below)
  // can follow it. Optional — only set on shapes where an equipment marker
  // actually makes sense to attach.
  handAnchor?: { poseA: Pt; poseB: Pt };
}

export type EquipmentMarkerKind = 'dumbbell' | 'barbell' | 'kettlebell' | 'sandbag' | 'band';

function EquipmentMarkerShape({ kind }: { kind: EquipmentMarkerKind }) {
  const outline = { stroke: 'rgba(0,0,0,0.55)', strokeWidth: 1 };
  switch (kind) {
    case 'dumbbell':
      return (
        <>
          <rect x="-6.5" y="-2" width="13" height="4" rx="2" {...outline} />
          <circle cx="-6.5" cy="0" r="4.2" {...outline} />
          <circle cx="6.5" cy="0" r="4.2" {...outline} />
        </>
      );
    case 'barbell':
      return (
        <>
          <rect x="-11" y="-1" width="22" height="2" rx="1" {...outline} />
          <rect x="-12" y="-5" width="3.2" height="10" rx="1.2" {...outline} />
          <rect x="8.8" y="-5" width="3.2" height="10" rx="1.2" {...outline} />
        </>
      );
    case 'kettlebell':
      return (
        <>
          <path d="M -3.2 -2.8 A 3.2 3.6 0 0 1 3.2 -2.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="0" cy="3.5" r="6.5" {...outline} />
        </>
      );
    case 'sandbag':
      return <rect x="-7.5" y="-4.5" width="15" height="9" rx="4.5" {...outline} />;
    case 'band':
      return <path d="M -6 -4 Q 0 5 6 -4" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />;
    default:
      return null;
  }
}

function EquipmentMarker({ kind, poseA, poseB, dur }: { kind: EquipmentMarkerKind; poseA: Pt; poseB: Pt; dur: number }) {
  const values = `${poseA.x},${poseA.y};${poseB.x},${poseB.y};${poseA.x},${poseA.y}`;
  return (
    <g fill="currentColor" opacity={0.9}>
      <animateTransform
        attributeName="transform"
        type="translate"
        values={values}
        dur={`${dur}s`}
        repeatCount="indefinite"
        calcMode="spline"
        keyTimes="0;0.5;1"
        keySplines={EASE}
      />
      <EquipmentMarkerShape kind={kind} />
    </g>
  );
}

const EASE = '0.4 0 0.2 1;0.4 0 0.2 1';
// Bold, rounded strokes are what actually reads as a "body" instead of a
// wire skeleton. Segments sharing an endpoint (e.g. torso→shoulder→arm) get
// round line caps that overlap into a smooth joint automatically — no
// separate joint-circle bookkeeping needed.
// Bold enough to read as a solid body, but not so thick that limbs merge
// into an unreadable blob at the small sizes used in list rows (~30-40px
// tall) — the earlier, even bolder widths looked great at 100px+ but
// collapsed into indistinct shapes once scaled down.
const DEFAULT_LIMB_WIDTH = 11;
const TORSO_WIDTH = 15;

function AnimatedLine({ seg, dur, width }: { seg: Extract<PictogramSegment, { kind: 'line' }>; dur: number; width: number }) {
  const [a1, a2] = seg.poseA;
  const [b1, b2] = seg.poseB;
  const vals = (from: number, to: number) => `${from};${to};${from}`;
  const isProp = seg.role === 'prop';
  return (
    <line
      strokeLinecap="round"
      strokeWidth={seg.width ?? (isProp ? 7 : width)}
      stroke="currentColor"
      strokeOpacity={isProp ? 0.32 : 1}
      fill="none"
    >
      <animate attributeName="x1" values={vals(a1.x, b1.x)} dur={`${dur}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines={EASE} />
      <animate attributeName="y1" values={vals(a1.y, b1.y)} dur={`${dur}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines={EASE} />
      <animate attributeName="x2" values={vals(a2.x, b2.x)} dur={`${dur}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines={EASE} />
      <animate attributeName="y2" values={vals(a2.y, b2.y)} dur={`${dur}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines={EASE} />
    </line>
  );
}

function AnimatedCircle({ seg, dur }: { seg: Extract<PictogramSegment, { kind: 'circle' }>; dur: number }) {
  const a = seg.poseA;
  const b = seg.poseB;
  const vals = (from: number, to: number) => `${from};${to};${from}`;
  const isProp = seg.role === 'prop';
  return (
    <circle fill="currentColor" fillOpacity={isProp ? 0.32 : 1} stroke="none">
      <animate attributeName="cx" values={vals(a.x, b.x)} dur={`${dur}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines={EASE} />
      <animate attributeName="cy" values={vals(a.y, b.y)} dur={`${dur}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines={EASE} />
      <animate attributeName="r" values={vals(a.r, b.r)} dur={`${dur}s`} repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines={EASE} />
    </circle>
  );
}

// 24 samples/turn is plenty smooth for the sizes these render at, and keeps
// the generated SMIL value strings short.
const ORBIT_STEPS = 24;

function pointAtStep(ep: OrbitEndpoint, step: number): Pt {
  if (ep.type === 'fixed') return ep.pt;
  const angle = ((step / ORBIT_STEPS) * 360 + (ep.phaseDeg ?? 0)) * (Math.PI / 180);
  return { x: ep.center.x + Math.cos(angle) * ep.radius, y: ep.center.y + Math.sin(angle) * ep.radius };
}

function AnimatedOrbitLine({ seg, dur, width }: { seg: Extract<PictogramSegment, { kind: 'orbitLine' }>; dur: number; width: number }) {
  const isProp = seg.role === 'prop';
  // Build one full, continuous revolution (step 0..ORBIT_STEPS inclusive so
  // it loops seamlessly back to the start) rather than an A→B→A morph —
  // that's what actually reads as pedaling instead of a leg swinging back
  // and forth like a pendulum.
  const x1: number[] = [];
  const y1: number[] = [];
  const x2: number[] = [];
  const y2: number[] = [];
  for (let step = 0; step <= ORBIT_STEPS; step++) {
    const p1 = pointAtStep(seg.from, step);
    const p2 = pointAtStep(seg.to, step);
    x1.push(p1.x); y1.push(p1.y); x2.push(p2.x); y2.push(p2.y);
  }
  return (
    <line
      strokeLinecap="round"
      strokeWidth={seg.width ?? (isProp ? 7 : width)}
      stroke="currentColor"
      strokeOpacity={isProp ? 0.32 : 1}
      fill="none"
    >
      <animate attributeName="x1" values={x1.join(';')} dur={`${dur}s`} repeatCount="indefinite" calcMode="linear" />
      <animate attributeName="y1" values={y1.join(';')} dur={`${dur}s`} repeatCount="indefinite" calcMode="linear" />
      <animate attributeName="x2" values={x2.join(';')} dur={`${dur}s`} repeatCount="indefinite" calcMode="linear" />
      <animate attributeName="y2" values={y2.join(';')} dur={`${dur}s`} repeatCount="indefinite" calcMode="linear" />
    </line>
  );
}

export function ExercisePictogramFromShape({
  shape,
  size = 56,
  className,
  equipment,
}: {
  shape: PictogramShape;
  size?: number;
  className?: string;
  equipment?: EquipmentMarkerKind | null;
}) {
  const dur = shape.durationSeconds ?? 1.1;
  // Authoring convention across every shape in exercisePictograms.ts: the
  // head is the one circle segment, and the FIRST line segment is always
  // the torso (shoulder→hip), with limb segments listed after it. That lets
  // the torso render a touch wider than the limbs — closer to the reference
  // silhouette's taper — without needing per-shape width tuning everywhere.
  let torsoDrawn = false;
  return (
    <svg
      viewBox="0 0 100 120"
      width={size}
      height={Math.round(size * 1.2)}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {shape.ground && <line x1="8" y1="109" x2="92" y2="109" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" strokeLinecap="round" />}
      {shape.segments.map((seg, i) => {
        if (seg.kind === 'circle') return <AnimatedCircle key={i} seg={seg} dur={dur} />;
        if (seg.kind === 'orbitLine') return <AnimatedOrbitLine key={i} seg={seg} dur={dur} width={DEFAULT_LIMB_WIDTH} />;
        const isTorso = !torsoDrawn && seg.role !== 'prop';
        if (isTorso) torsoDrawn = true;
        return <AnimatedLine key={i} seg={seg} dur={dur} width={isTorso ? TORSO_WIDTH : DEFAULT_LIMB_WIDTH} />;
      })}
      {equipment && shape.handAnchor && (
        <EquipmentMarker kind={equipment} poseA={shape.handAnchor.poseA} poseB={shape.handAnchor.poseB} dur={dur} />
      )}
    </svg>
  );
}

// Convenience wrapper: looks up the right pictogram for an exercise by name
// (see exercisePictograms.ts) and renders it. This is the component pages
// should actually use — ExercisePictogramFromShape above is the lower-level
// primitive it's built on.
export default function ExercisePictogram({
  exerciseName,
  size = 56,
  className,
  style,
}: {
  exerciseName: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}) {
  const shape = useMemo(() => getPictogramShape(exerciseName), [exerciseName]);
  const equipment = useMemo(() => getEquipmentMarkerKind(exerciseName), [exerciseName]);
  if (!shape) return null;
  return (
    <span style={{ display: 'inline-flex', color: 'inherit', ...style }} className={className}>
      <ExercisePictogramFromShape shape={shape} size={size} equipment={equipment} />
    </span>
  );
}