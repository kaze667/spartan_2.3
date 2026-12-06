import { useMemo, useSyncExternalStore } from 'react';
import { getExerciseClip } from '../lib/exerciseMotions';
import { sampleFrames, clipDuration, representativeFrame, type Clip, type Skeleton, type JointName } from '../lib/exerciseRig';
import { buildScene, computeFit, jointPos, propMarkup, staticMarkup, isTetherStatic, type Fit, type Primitive } from '../lib/exerciseScene';

// ─────────────────────────────────────────────────────────────────────────────
// Exercise animation — an articulated figure (real elbows/knees, rigid
// limbs, feet that stay on the floor, several keyframes per movement) with
// its equipment, rendered as SVG and animated with SMIL: the frames are
// computed once per movement and the browser plays them, no JS per frame.
// Respects "reduce motion": a single representative pose is shown instead.
// ─────────────────────────────────────────────────────────────────────────────

const FRAMES = 40;
const HALO = 'var(--rig-bg, #0b0c14)';

interface Prepared {
  clip: Clip;
  frames: Skeleton[];
  still: Skeleton;
  dur: number;
  fit: Fit;
  scene: Primitive[];
}

const cache = new WeakMap<Clip, Prepared>();

function prepare(clip: Clip): Prepared {
  const hit = cache.get(clip);
  if (hit) return hit;
  const frames = sampleFrames(clip, FRAMES);
  const prepared: Prepared = {
    clip,
    frames,
    still: representativeFrame(clip),
    dur: clipDuration(clip),
    fit: computeFit(clip, frames),
    scene: buildScene(clip),
  };
  cache.set(clip, prepared);
  return prepared;
}

function subscribeReducedMotion(cb: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  mq.addEventListener?.('change', cb);
  return () => mq.removeEventListener?.('change', cb);
}
function getReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const f1 = (n: number) => n.toFixed(1);

function Anim({ attr, values, dur }: { attr: string; values: string; dur: number }) {
  return <animate attributeName={attr} values={values} dur={`${dur}s`} repeatCount="indefinite" calcMode="linear" />;
}

function series(frames: Skeleton[], j: JointName | 'neck', axis: 0 | 1): string {
  return frames.map(f => f1(jointPos(f, j)[axis])).join(';');
}

function Figure({ p, animate }: { p: Prepared; animate: boolean }) {
  const { frames, still, dur, scene } = p;
  return (
    <>
      {scene.map((prim, i) => {
        if (prim.type === 'static') {
          if (isTetherStatic(prim.prop)) {
            const to = prim.prop.to;
            const end = jointPos(still, to);
            return (
              <line key={i} x1={prim.prop.at[0]} y1={prim.prop.at[1]} x2={f1(end[0])} y2={f1(end[1])}
                stroke="currentColor" strokeOpacity={0.35} strokeWidth={1.6} strokeLinecap="round">
                {animate && <Anim attr="x2" values={series(frames, to, 0)} dur={dur} />}
                {animate && <Anim attr="y2" values={series(frames, to, 1)} dur={dur} />}
              </line>
            );
          }
          return <g key={i} dangerouslySetInnerHTML={{ __html: staticMarkup(prim.prop) }} />;
        }
        if (prim.type === 'bone') {
          const a = jointPos(still, prim.a), b = jointPos(still, prim.b);
          return (
            <line key={i} x1={f1(a[0])} y1={f1(a[1])} x2={f1(b[0])} y2={f1(b[1])}
              stroke={prim.halo ? HALO : 'currentColor'} strokeOpacity={prim.o} strokeWidth={prim.w} strokeLinecap="round">
              {animate && <Anim attr="x1" values={series(frames, prim.a, 0)} dur={dur} />}
              {animate && <Anim attr="y1" values={series(frames, prim.a, 1)} dur={dur} />}
              {animate && <Anim attr="x2" values={series(frames, prim.b, 0)} dur={dur} />}
              {animate && <Anim attr="y2" values={series(frames, prim.b, 1)} dur={dur} />}
            </line>
          );
        }
        if (prim.type === 'head') {
          return (
            <circle key={i} cx={f1(still.head[0])} cy={f1(still.head[1])} r={prim.r} fill={prim.halo ? HALO : 'currentColor'}>
              {animate && <Anim attr="cx" values={series(frames, 'head', 0)} dur={dur} />}
              {animate && <Anim attr="cy" values={series(frames, 'head', 1)} dur={dur} />}
            </circle>
          );
        }
        // attached prop
        const off = prim.prop.offset ?? [0, 0];
        const at = jointPos(still, prim.joint);
        const values = frames.map(f => { const j = jointPos(f, prim.joint); return `${f1(j[0] + off[0])},${f1(j[1] + off[1])}`; }).join(';');
        return (
          <g key={i} opacity={prim.o} transform={`translate(${f1(at[0] + off[0])} ${f1(at[1] + off[1])})`}>
            {animate && <animateTransform attributeName="transform" type="translate" values={values} dur={`${dur}s`} repeatCount="indefinite" calcMode="linear" />}
            <g dangerouslySetInnerHTML={{ __html: propMarkup(prim.prop.kind) }} />
          </g>
        );
      })}
    </>
  );
}

export function ExerciseAnimation({ clip, size = 56, className }: { clip: Clip; size?: number; className?: string }) {
  const p = useMemo(() => prepare(clip), [clip]);
  const reduced = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
  const { fit } = p;
  return (
    <svg
      viewBox="0 0 100 120"
      width={size}
      height={Math.round(size * 1.2)}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {clip.ground !== false && (
        <line x1="6" y1="110" x2="94" y2="110" stroke="currentColor" strokeOpacity="0.18" strokeWidth="2.5" strokeLinecap="round" />
      )}
      <g transform={`translate(${fit.tx.toFixed(2)} ${fit.ty.toFixed(2)}) scale(${fit.s.toFixed(3)})`}>
        <Figure p={p} animate={!reduced} />
      </g>
    </svg>
  );
}

// Looks up the right movement for an exercise by name (see
// exerciseMotions.ts) and renders it. Pages use this one.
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
  const clip = useMemo(() => getExerciseClip(exerciseName), [exerciseName]);
  if (!clip) return null;
  return (
    <span style={{ display: 'inline-flex', color: 'inherit', ...style }} className={className} title={exerciseName}>
      <ExerciseAnimation clip={clip} size={size} />
    </span>
  );
}
