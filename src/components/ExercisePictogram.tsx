import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { getExerciseClip } from '../lib/exerciseMotions';
import { sampleFrames, sampleEffort, clipDuration, representativeFrame, phaseAt, secondView, type Clip, type Skeleton } from '../lib/exerciseRig';
import { buildLayers, computeFit, loadPath, COLORS, WEIGHT_KINDS, type Fit, type Layer, type MuscleLoad, type View } from '../lib/exerciseScene';
import { getExerciseMeta } from '../lib/exerciseMeta';

// ─────────────────────────────────────────────────────────────────────────────
// Exercise animation, hologram style: an anatomical silhouette (tapered
// limbs, torso, hands, feet, crested helmet) drawn as cyan outlines, its
// target muscles glowing bronze with the effort, the equipment in steel.
// Frames are computed once per movement and played by the browser with SMIL
// (no JS per frame). "Reduce motion" shows one still pose.
//
// <ExercisePictogram>  small, used in lists (no guides)
// <ExerciseCoach>      large, for the guided workout: phase cue synced with
//                      the movement, load trajectory, side / front toggle
// ─────────────────────────────────────────────────────────────────────────────

const FRAMES = 36;

interface Prepared {
  dur: number;
  fit: Fit;
  layers: Layer[];
  path: string | null;
  frameCount: number;
}

const cache = new Map<string, Prepared>();
const clipIds = new WeakMap<Clip, number>();
let nextId = 1;

function prepare(clip: Clip, view: View, muscles: MuscleLoad | undefined, still: boolean): Prepared {
  let id = clipIds.get(clip);
  if (!id) { id = nextId++; clipIds.set(clip, id); }
  const key = `${id}|${view}|${still ? 1 : 0}|${muscles ? muscles.primary.join(',') + '/' + muscles.secondary.join(',') : ''}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const frames: Skeleton[] = still ? [representativeFrame(clip)] : sampleFrames(clip, FRAMES);
  const effort = still ? [0.8] : sampleEffort(clip, FRAMES);
  const prepared: Prepared = {
    dur: clipDuration(clip),
    fit: computeFit(clip, still ? sampleFrames(clip, FRAMES) : frames, view),
    layers: buildLayers(clip, frames, { view, muscles, effort }),
    path: still ? null : loadPath(clip, frames, view),
    frameCount: frames.length,
  };
  if (cache.size > 300) cache.clear();
  cache.set(key, prepared);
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

const f1 = (n: number) => (Math.round(n * 10) / 10).toString();

function A({ attr, values, dur }: { attr: string; values: string[] | string; dur: number }) {
  const v = Array.isArray(values) ? values.join(';') : values;
  return <animate attributeName={attr} values={v} dur={`${dur}s`} repeatCount="indefinite" calcMode="linear" />;
}

function Layers({ p, animate }: { p: Prepared; animate: boolean }) {
  const { layers, dur } = p;
  return (
    <>
      {layers.map((l, i) => {
        switch (l.kind) {
          case 'static':
            return <g key={i} dangerouslySetInnerHTML={{ __html: l.markup }} />;
          case 'line':
            return (
              <line key={i} x1={f1(l.a[0][0])} y1={f1(l.a[0][1])} x2={f1(l.b[0][0])} y2={f1(l.b[0][1])}
                stroke={COLORS.gear} strokeOpacity={l.opacity} strokeWidth={l.width} strokeLinecap="round">
                {animate && <A attr="x2" values={l.b.map(q => f1(q[0]))} dur={dur} />}
                {animate && <A attr="y2" values={l.b.map(q => f1(q[1]))} dur={dur} />}
              </line>
            );
          case 'outline':
            return (
              <path key={i} d={l.d[0]} fill="none" stroke={COLORS.body} strokeOpacity={l.opacity} strokeWidth={2.3} strokeLinejoin="round">
                {animate && l.d.length > 1 && <A attr="d" values={l.d} dur={dur} />}
              </path>
            );
          case 'fill':
            return (
              <path key={i} d={l.d[0]} fill={l.far ? COLORS.fillFar : COLORS.fill} stroke="none">
                {animate && l.d.length > 1 && <A attr="d" values={l.d} dur={dur} />}
              </path>
            );
          case 'muscle':
            return (
              <path key={i} d={l.d[0]} fill={COLORS.muscle} fillOpacity={l.opacity[0]} stroke="none">
                {animate && l.d.length > 1 && <A attr="d" values={l.d} dur={dur} />}
                {animate && l.opacity.length > 1 && <A attr="fill-opacity" values={l.opacity.map(String)} dur={dur} />}
              </path>
            );
          case 'crest':
            return (
              <path key={i} d={l.d[0]} fill="none" stroke={COLORS.crest} strokeWidth={1.8} strokeLinecap="round">
                {animate && l.d.length > 1 && <A attr="d" values={l.d} dur={dur} />}
              </path>
            );
          case 'prop':
            return (
              <g key={i} opacity={l.opacity} transform={`translate(${f1(l.pos[0][0])} ${f1(l.pos[0][1])})`}>
                {animate && l.pos.length > 1 && (
                  <animateTransform attributeName="transform" type="translate" values={l.pos.map(q => `${f1(q[0])},${f1(q[1])}`).join(';')}
                    dur={`${dur}s`} repeatCount="indefinite" calcMode="linear" />
                )}
                <g dangerouslySetInnerHTML={{ __html: l.markup }} />
              </g>
            );
        }
      })}
    </>
  );
}

export interface AnimationProps {
  clip: Clip;
  size?: number;
  className?: string;
  muscles?: MuscleLoad;
  view?: View;
  /** dotted trajectory of the load */
  guides?: boolean;
  /** soft cyan glow (large sizes) */
  glow?: boolean;
  svgRef?: React.Ref<SVGSVGElement>;
}

export function ExerciseAnimation({ clip, size = 56, className, muscles, view = 'side', guides = false, glow, svgRef }: AnimationProps) {
  const reduced = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
  const p = useMemo(() => prepare(clip, view, muscles, reduced), [clip, view, muscles, reduced]);
  const { fit } = p;
  const showGlow = glow ?? size >= 90;
  const clipId = useId().replace(/:/g, '');
  const travel = view === 'side' && clip.travel ? clip.travel : 0;
  // Ground marks scroll under the feet at the athlete's speed (camera follows).
  const tickGap = travel ? travel / Math.max(1, Math.round(travel / 11)) : 0;
  const ticks: number[] = [];
  if (travel) for (let x = -60; x <= 160 + travel; x += tickGap) ticks.push(x);
  return (
    <svg
      ref={svgRef}
      viewBox="0 0 100 120"
      width={size}
      height={Math.round(size * 1.2)}
      className={className}
      aria-hidden="true"
      focusable="false"
      style={showGlow ? { filter: 'drop-shadow(0 0 2.5px rgba(0, 200, 255, 0.45))', overflow: 'visible' } : { overflow: 'visible' }}
    >
      {clip.ground !== false && view !== 'top' && (
        <line x1="6" y1="110" x2="94" y2="110" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1.4" strokeLinecap="round" />
      )}
      <g transform={`translate(${fit.tx.toFixed(2)} ${fit.ty.toFixed(2)}) scale(${fit.s.toFixed(3)})`}>
        {travel > 0 && (
          <>
            <defs><clipPath id={clipId}><rect x={(6 - fit.tx) / fit.s} y="0" width={88 / fit.s} height="130" /></clipPath></defs>
            <g clipPath={`url(#${clipId})`}>
              <g>
                {!reduced && (
                  <animateTransform attributeName="transform" type="translate" values={`0,0;${-travel},0`} dur={`${p.dur}s`} repeatCount="indefinite" calcMode="linear" />
                )}
                {ticks.map(x => <line key={x} x1={x} y1="110" x2={x - 3} y2="113.5" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1" strokeLinecap="round" />)}
              </g>
            </g>
          </>
        )}
        {guides && p.path && (
          <path d={p.path} fill="none" stroke={COLORS.guide} strokeOpacity={0.75} strokeWidth={1.1} strokeDasharray="1.5 2.5" strokeLinecap="round" />
        )}
        <Layers p={p} animate={!reduced} />
      </g>
    </svg>
  );
}

function musclesFor(exerciseName: string): MuscleLoad | undefined {
  const m = getExerciseMeta(exerciseName);
  if (!m.primary.length && !m.secondary.length) return undefined;
  return { primary: m.primary, secondary: m.secondary };
}

// Looks up the right movement for an exercise by name (see
// exerciseMotions.ts) and renders it. Lists and cards use this one.
export default function ExercisePictogram({
  exerciseName,
  size = 56,
  className,
  style,
  showMuscles = true,
}: {
  exerciseName: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  showMuscles?: boolean;
}) {
  const clip = useMemo(() => getExerciseClip(exerciseName), [exerciseName]);
  const muscles = useMemo(() => (showMuscles ? musclesFor(exerciseName) : undefined), [exerciseName, showMuscles]);
  if (!clip) return null;
  return (
    <span style={{ display: 'inline-flex', color: 'inherit', ...style }} className={className} title={exerciseName}>
      <ExerciseAnimation clip={clip} size={size} muscles={muscles} />
    </span>
  );
}

// ── Guided workout version ──────────────────────────────────────────────────

const MUSCLE_LABEL: Record<string, string> = {
  Pectoraux: 'pectoraux', Dos: 'dos', Épaules: 'épaules', Biceps: 'biceps', Triceps: 'triceps', Quadriceps: 'quadriceps',
  'Ischio-jambiers': 'ischios', Fessiers: 'fessiers', Mollets: 'mollets', Abdominaux: 'abdos', Trapèzes: 'trapèzes', 'Avant-bras': 'avant-bras',
};

/** Reads the SVG's own animation clock, so the cue is always in step with
 * the figure (both stop when the page is hidden, both restart together). */
function usePhaseCue(clip: Clip | null, svg: React.RefObject<SVGSVGElement | null>, enabled: boolean) {
  const [cue, setCue] = useState<{ label: string; seconds: number }>({ label: '', seconds: 0 });
  useEffect(() => {
    if (!clip || !enabled) return;
    let raf = 0;
    let last = '';
    const tick = () => {
      const el = svg.current;
      const t = el && typeof el.getCurrentTime === 'function' ? el.getCurrentTime() : performance.now() / 1000;
      const ph = phaseAt(clip, t);
      const key = `${ph.label}|${ph.seconds}`;
      if (key !== last) { last = key; setCue({ label: ph.label, seconds: ph.seconds }); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); setCue({ label: '', seconds: 0 }); };
  }, [clip, svg, enabled]);
  return enabled ? cue : { label: '', seconds: 0 };
}

export function ExerciseCoach({ exerciseName, size = 180 }: { exerciseName: string; size?: number }) {
  const clip = useMemo(() => getExerciseClip(exerciseName), [exerciseName]);
  const muscles = useMemo(() => musclesFor(exerciseName), [exerciseName]);
  // Deux caméras pour chaque mouvement : celle dans laquelle il est écrit
  // et une seconde (face, dessus pour les exercices allongés, ou profil pour
  // ceux écrits de face).
  const [seconde, setSeconde] = useState(false);
  const [guides, setGuides] = useState(true);
  const svg = useRef<SVGSVGElement>(null);
  const reduced = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
  const cue = usePhaseCue(clip, svg, !reduced);
  const autre = useMemo(() => (clip ? secondView(clip) : 'front'), [clip]);
  const view: View = seconde ? autre : 'side';
  const ecritDeFace = clip?.view === 'front';
  const libelles = ecritDeFace ? ['Face', 'Profil'] : ['Profil', autre === 'top' ? 'Dessus' : 'Face'];
  if (!clip) return null;
  const hasPath = (clip.props ?? []).some(p => WEIGHT_KINDS.has(p.kind));
  const cueText = cue.label ? (cue.seconds >= 1.6 ? `${cue.label}, ${Math.round(cue.seconds)} s` : cue.label) : '';
  const btn = (active: boolean): React.CSSProperties => ({
    minHeight: 32, padding: '4px 10px', borderRadius: 4, fontSize: 12, fontWeight: 600, cursor: 'pointer',
    border: `1px solid ${active ? '#00c8ff' : '#1f2535'}`, background: active ? 'rgba(0,200,255,0.12)' : 'transparent',
    color: active ? '#7ff0ff' : '#a4a7c2',
  });
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <div style={{ color: '#4de8ff' }}>
        <ExerciseAnimation clip={clip} size={size} muscles={muscles} view={view} guides={guides && hasPath} svgRef={svg} glow />
      </div>
      <p aria-live="polite" style={{ margin: 0, minHeight: 20, fontFamily: 'Rajdhani, Inter, sans-serif', fontWeight: 700, fontSize: 17, letterSpacing: '0.04em', color: '#e0c080' }}>
        {cueText}
      </p>
      {muscles && (
        <p style={{ margin: 0, fontSize: 12, color: '#8d90ad' }}>
          <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: '#e0a64a', marginRight: 6, verticalAlign: 'middle' }} />
          {muscles.primary.map(m => MUSCLE_LABEL[m] ?? m).join(', ')}
          {muscles.secondary.length > 0 && <span style={{ opacity: 0.7 }}>, {muscles.secondary.map(m => MUSCLE_LABEL[m] ?? m).join(', ')}</span>}
        </p>
      )}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
        <button type="button" onClick={() => setSeconde(false)} style={btn(!seconde)} aria-pressed={!seconde}>{libelles[0]}</button>
        <button type="button" onClick={() => setSeconde(true)} style={btn(seconde)} aria-pressed={seconde}
          title={autre === 'top' ? 'Vue de dessus : de face, un corps allongé ne se lit pas' : undefined}>{libelles[1]}</button>
        {hasPath && (
          <button type="button" onClick={() => setGuides(g => !g)} style={btn(guides)} aria-pressed={guides}>Trajectoire</button>
        )}
      </div>
    </div>
  );
}
