import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import {
  Play, Pause, SkipForward, SkipBack, Check, RotateCcw,
  Dumbbell, Calendar, PartyPopper, Volume2, VolumeX, Waves, ChevronLeft,
} from 'lucide-react';
import type { Semaine, Exercice } from '../lib/programTemplates';
import { getExerciseTimerPlan, type ExerciseTimerPlan } from '../lib/programTemplates';
import { findTodaysSession, type TodaysSession } from '../lib/workoutIntegration';
import { getGenericInstructions } from '../lib/exerciseDatabase';
import type { RoutineMobilite } from '../lib/mobilityTemplates';
import { pickEncouragement } from '../lib/encouragement';
import ExercisePictogram from '../components/ExercisePictogram';

// ─────────────────────────────────────────────────────────────────────────────
// GUIDED WORKOUT PLAYER
//
// A pure pacing tool: walks through today's session one work/rest phase at a
// time, auto-advancing where it can. It does NOT log weights/reps — that
// still happens on the "Enregistrer une séance" screen, deliberately kept
// separate. What this screen adds:
//   - Continuous/timed exercises (isometric holds like "45s", or a single
//     continuous block like "5 min"): the work timer counts down on its own,
//     then the rest timer starts automatically the moment it hits zero.
//   - Rep-based exercises ("8-10" reps): no work timer (nobody can time an
//     app to their barbell), so the person taps "Série terminée" once they're
//     done — which starts the rest timer exactly the same way.
//   - Once the rest timer reaches zero, it auto-advances to the next
//     set/exercise either way — the two paths converge at that point.
// ─────────────────────────────────────────────────────────────────────────────

type Phase =
  | { kind: 'work'; exerciseIndex: number; setNumber: number; totalSets: number; side?: 1 | 2; timer: ExerciseTimerPlan }
  | { kind: 'rest'; exerciseIndex: number; seconds: number };

function buildPhases(exercises: Exercice[]): Phase[] {
  const phases: Phase[] = [];
  exercises.forEach((ex, exerciseIndex) => {
    const timer = getExerciseTimerPlan(ex.reps);
    // Both a single continuous block (Warrior Flow, "5 min", sets: 1) and a
    // multi-round timed exercise (Punching Bag Combo, "2 min" x 5 rounds
    // with rest between) use the same "continuous" timer kind — the only
    // difference between them is the exercise's own `sets` value, which
    // already correctly encodes "do this once" vs "do this 5 times". There
    // is no reason to override it: forcing sets to 1 here silently dropped
    // every round after the first one and jumped straight to the next
    // exercise instead of the next round.
    const sets = Math.max(1, ex.sets);
    for (let setNumber = 1; setNumber <= sets; setNumber++) {
      if (timer.kind === 'isometric_per_side') {
        phases.push({ kind: 'work', exerciseIndex, setNumber, totalSets: sets, side: 1, timer });
        phases.push({ kind: 'work', exerciseIndex, setNumber, totalSets: sets, side: 2, timer });
      } else {
        phases.push({ kind: 'work', exerciseIndex, setNumber, totalSets: sets, timer });
      }
      const isLastSetOfExercise = setNumber === sets;
      const isLastExercise = exerciseIndex === exercises.length - 1;
      const skipRest = ex.rest_seconds <= 0 || (isLastSetOfExercise && isLastExercise);
      if (!skipRest) {
        phases.push({ kind: 'rest', exerciseIndex, seconds: ex.rest_seconds });
      }
    }
  });
  return phases;
}

// Short beep via Web Audio — no external asset needed, and it works even if
// the tab has never played audio before (a fresh AudioContext per call is
// wasteful but this fires at most a couple of times a minute).
function playBeep(pattern: 'work-end' | 'rest-end') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const freqs = pattern === 'rest-end' ? [880, 1174] : [660];
    let t = ctx.currentTime;
    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
      t += 0.16;
    }
    window.setTimeout(() => ctx.close(), 600);
  } catch {
    // Audio isn't available in every environment (e.g. autoplay policies
    // before any user gesture) — never let this crash the timer.
  }
}

function vibrate(pattern: number | number[]) {
  try {
    if ('vibrate' in navigator) navigator.vibrate(pattern);
  } catch {
    // non-critical
  }
}

interface GuidedWorkoutPageProps {
  onNavigateBuilder?: () => void;
}

export default function GuidedWorkoutPage({ onNavigateBuilder }: GuidedWorkoutPageProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [todaysSession, setTodaysSession] = useState<TodaysSession | null>(null);
  const [mobilityRoutine, setMobilityRoutine] = useState<RoutineMobilite | null>(null);
  const [selectedKind, setSelectedKind] = useState<'training' | 'mobility' | null>(null);
  const [started, setStarted] = useState(false);
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [paused, setPaused] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [flash, setFlash] = useState<'work' | 'rest' | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const soundOnRef = useRef(soundOn);
  useEffect(() => { soundOnRef.current = soundOn; }, [soundOn]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [{ data: programme }, { data: mobilite }] = await Promise.all([
          supabase
            .from('training_programs')
            .select('program_data, duration_weeks, created_at')
            .eq('user_id', user.id)
            .eq('is_active', true)
            .maybeSingle(),
          supabase
            .from('mobility_routines')
            .select('enabled, routine_data')
            .eq('user_id', user.id)
            .maybeSingle(),
        ]);
        if (cancelled) return;
        const weeks: Semaine[] = programme?.program_data?.weeks ?? [];
        const session = programme && weeks.length > 0
          ? findTodaysSession(weeks, programme.duration_weeks, programme.created_at)
          : null;
        setTodaysSession(session);
        setMobilityRoutine(mobilite?.enabled ? mobilite.routine_data : null);
        // Only one of the two available: skip the picker and go straight to
        // it. Both available: leave selectedKind unset so the picker shows.
        if (session && !mobilite?.enabled) setSelectedKind('training');
        else if (!session && mobilite?.enabled) setSelectedKind('mobility');
      } catch {
        setTodaysSession(null);
        setMobilityRoutine(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  const activeContent = useMemo(() => {
    if (selectedKind === 'training' && todaysSession) {
      return { title: todaysSession.session.session_type, subtitle: `Semaine ${todaysSession.weekNumber}`, exercises: todaysSession.session.exercises };
    }
    if (selectedKind === 'mobility' && mobilityRoutine) {
      return { title: mobilityRoutine.title, subtitle: `${mobilityRoutine.duration_minutes} min`, exercises: mobilityRoutine.exercises };
    }
    return null;
  }, [selectedKind, todaysSession, mobilityRoutine]);

  const exercises = activeContent?.exercises ?? [];
  const phases = useMemo(() => buildPhases(exercises), [exercises]);
  const phase = phases[phaseIndex] as Phase | undefined;
  const currentExercise = phase ? exercises[phase.exerciseIndex] : undefined;
  const nextExercise = phase && phase.kind === 'rest'
    ? exercises[phases[phaseIndex + 1]?.exerciseIndex ?? phase.exerciseIndex]
    : undefined;
  const finished = started && phaseIndex >= phases.length;
  // Memoized (not recomputed inline in the render below): picking a new
  // random message on every re-render while this screen is showing would
  // make the encouragement text flicker/change under the person's eyes,
  // which undercuts the whole point of a warm, deliberate message.
  const finishedMessage = useMemo(() => {
    if (!finished || !user) return '';
    return pickEncouragement(selectedKind === 'mobility' ? 'apres_seance_mobilite' : 'apres_seance_entrainement', user.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, selectedKind, user?.id]);

  // Mark today's mobility routine as done once the guided run completes —
  // lets the dashboard/reminder know not to nag again today. Training
  // sessions aren't marked here: their completion is tracked by actually
  // logging weights/reps on the "Enregistrer une séance" page, which this
  // guided player deliberately doesn't duplicate.
  useEffect(() => {
    if (!finished || selectedKind !== 'mobility' || !user) return;
    supabase.from('mobility_routines')
      .update({ last_completed_at: new Date().toISOString().slice(0, 10) })
      .eq('user_id', user.id)
      .then(() => {});
  }, [finished, selectedKind, user]);

  const clearTimer = useCallback(() => {
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const alert = useCallback((pattern: 'work-end' | 'rest-end') => {
    if (soundOnRef.current) playBeep(pattern);
    vibrate(pattern === 'rest-end' ? [120, 80, 120] : [150]);
    setFlash(pattern === 'rest-end' ? 'work' : 'rest');
    window.setTimeout(() => setFlash(null), 600);
  }, []);

  // Advances to the next phase, starting its countdown immediately if it's
  // an auto-timed one (work timer or rest timer) — a manual "reps" work
  // phase just sits there with no countdown until the person taps done.
  const goToPhase = useCallback((index: number) => {
    clearTimer();
    setPhaseIndex(index);
    setPaused(false);
    const next = phases[index];
    if (!next) return;
    if (next.kind === 'rest') { setSecondsLeft(next.seconds); return; }
    if (next.kind === 'work' && next.timer.kind !== 'reps') { setSecondsLeft(next.timer.workSeconds ?? 0); return; }
    setSecondsLeft(0);
  }, [phases, clearTimer]);

  const handleStart = () => {
    setStarted(true);
    goToPhase(0);
  };

  const advance = useCallback(() => {
    const isEnteringRest = phase?.kind === 'work';
    alert(isEnteringRest ? 'work-end' : 'rest-end');
    goToPhase(phaseIndex + 1);
  }, [phase, phaseIndex, goToPhase, alert]);

  // Marks the current rep-based work phase as done (button tap) — starts
  // rest exactly like a timed phase reaching zero would.
  const markSetDone = () => {
    if (!phase || phase.kind !== 'work' || phase.timer.kind !== 'reps') return;
    advance();
  };

  // Auto-countdown for any phase that has a running timer (rest, or a
  // timed/isometric/continuous work phase). A 'reps' work phase never gets
  // an interval — it waits for markSetDone().
  useEffect(() => {
    if (!started || finished || paused || !phase) return;
    if (phase.kind === 'work' && phase.timer.kind === 'reps') return;
    if (secondsLeft <= 0) return;

    intervalRef.current = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          clearTimer();
          // Deferred so we don't call setState-heavy advance() mid-render.
          window.setTimeout(() => advance(), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return clearTimer;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-armed manually via phaseIndex/paused/started, not secondsLeft (would restart the interval every tick)
  }, [phaseIndex, paused, started, finished]);

  const handleSkip = () => { if (!finished) advance(); };
  const handleBack = () => { if (phaseIndex > 0) goToPhase(phaseIndex - 1); };
  const handleRestart = () => { setStarted(false); setPhaseIndex(0); clearTimer(); };

  if (loading) {
    return <div className="space-y-4"><div className="card animate-pulse h-40" /></div>;
  }

  if (!todaysSession && !mobilityRoutine) {
    return (
      <div className="space-y-6 animate-fade-in">
        <h1 className="text-3xl font-black" style={{ color: '#f0f2fa', letterSpacing: '-0.02em' }}>Séance guidée</h1>
        <div className="card text-center py-12 space-y-4">
          <Dumbbell className="w-12 h-12 mx-auto" style={{ color: '#40425a' }} />
          <p className="font-semibold" style={{ color: '#c0c2d8' }}>Aucune séance programmée aujourd'hui</p>
          <p className="text-sm" style={{ color: '#8083a9' }}>
            Jour de repos, aucun programme actif, et pas de routine de mobilité activée pour l'instant.
          </p>
          {onNavigateBuilder && (
            <button onClick={onNavigateBuilder} className="btn-primary mx-auto">Créer un programme</button>
          )}
        </div>
      </div>
    );
  }

  if (!selectedKind) {
    return (
      <div className="space-y-6 animate-fade-in">
        <h1 className="text-3xl font-black" style={{ color: '#f0f2fa', letterSpacing: '-0.02em' }}>Séance guidée</h1>
        <p className="text-sm" style={{ color: '#8083a9' }}>Que veux-tu lancer aujourd'hui ?</p>
        <div className="grid grid-cols-1 gap-3">
          {todaysSession && (
            <button onClick={() => setSelectedKind('training')} className="card text-left flex items-center gap-4" style={{ borderColor: 'rgba(0,200,255,0.3)' }}>
              <div className="p-3 rounded-xl flex-shrink-0" style={{ background: 'rgba(0,200,255,0.10)' }}>
                <Dumbbell className="w-5 h-5" style={{ color: '#4de8ff' }} />
              </div>
              <div>
                <p className="text-sm font-bold" style={{ color: '#f0f2fa' }}>{todaysSession.session.session_type}</p>
                <p className="text-xs" style={{ color: '#8083a9' }}>Séance d'entraînement — Semaine {todaysSession.weekNumber}</p>
              </div>
            </button>
          )}
          {mobilityRoutine && (
            <button onClick={() => setSelectedKind('mobility')} className="card text-left flex items-center gap-4" style={{ borderColor: 'rgba(200,160,96,0.3)' }}>
              <div className="p-3 rounded-xl flex-shrink-0" style={{ background: 'rgba(200,160,96,0.10)' }}>
                <Waves className="w-5 h-5" style={{ color: '#c8a060' }} />
              </div>
              <div>
                <p className="text-sm font-bold" style={{ color: '#f0f2fa' }}>{mobilityRoutine.title}</p>
                <p className="text-xs" style={{ color: '#8083a9' }}>Routine quotidienne — {mobilityRoutine.duration_minutes} min</p>
              </div>
            </button>
          )}
        </div>
      </div>
    );
  }

  const peutChangerDeType = !!todaysSession && !!mobilityRoutine;

  if (finished) {
    const message = finishedMessage;
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="card text-center py-16 space-y-4" style={{ borderColor: 'rgba(0,200,255,0.30)' }}>
          <PartyPopper className="w-14 h-14 mx-auto" style={{ color: '#4de8ff' }} />
          <p className="text-xl font-black" style={{ color: '#f0f2fa' }}>
            {selectedKind === 'mobility' ? 'Routine terminée !' : 'Séance terminée !'}
          </p>
          <p className="text-sm" style={{ color: '#8083a9' }}>
            {activeContent?.title} — {exercises.length} exercice{exercises.length > 1 ? 's' : ''} bouclé{exercises.length > 1 ? 's' : ''}.
          </p>
          {message && (
            <p className="text-sm max-w-md mx-auto" style={{ color: '#4de8ff' }}>{message}</p>
          )}
          {selectedKind === 'training' && (
            <p className="text-xs" style={{ color: '#8083a9' }}>
              Pense à enregistrer tes poids et reps sur la page "Enregistrer une séance".
            </p>
          )}
          <div className="flex items-center justify-center gap-3">
            <button onClick={handleRestart} className="btn-secondary mx-auto">
              <RotateCcw className="w-4 h-4" />
              Relancer
            </button>
            {peutChangerDeType && (
              <button onClick={() => { setSelectedKind(null); handleRestart(); }} className="btn-secondary mx-auto">
                Changer de séance
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="space-y-6 animate-fade-in">
        <div className="flex items-center gap-2">
          {peutChangerDeType && (
            <button onClick={() => setSelectedKind(null)} className="p-1.5 rounded-lg" style={{ color: '#8083a9' }} title="Changer de séance">
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          <h1 className="text-3xl font-black" style={{ color: '#f0f2fa', letterSpacing: '-0.02em' }}>Séance guidée</h1>
        </div>
        <div className="card space-y-4" style={{ borderColor: selectedKind === 'mobility' ? 'rgba(200,160,96,0.25)' : 'rgba(0,200,255,0.25)' }}>
          <div className="flex items-center gap-2">
            {selectedKind === 'mobility'
              ? <Waves className="w-4 h-4" style={{ color: '#c8a060' }} />
              : <Calendar className="w-4 h-4" style={{ color: '#4de8ff' }} />}
            <p className="text-sm font-bold" style={{ color: '#c0c2d8' }}>
              {activeContent?.title} — {activeContent?.subtitle}
            </p>
          </div>
          <p className="text-xs" style={{ color: '#8083a9' }}>
            {exercises.length} exercice{exercises.length > 1 ? 's' : ''} · {phases.filter(p => p.kind === 'work').length} série{phases.filter(p => p.kind === 'work').length > 1 ? 's' : ''} au total.
            Le chrono se lance seul pour les exercices en continu (isométrie/temps) ; pour les autres, tu tapes "Série terminée" et le repos démarre automatiquement.
          </p>
          <div className="space-y-2">
            {exercises.map((ex, i) => (
              <div key={i} className="flex items-center justify-between text-xs py-1.5 px-2 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)' }}>
                <span className="flex items-center gap-2">
                  <ExercisePictogram exerciseName={ex.name} size={40} style={{ color: '#4de8ff', flexShrink: 0 }} />
                  <span style={{ color: '#c0c2d8' }}>{ex.name}</span>
                </span>
                <span style={{ color: '#8083a9' }}>{ex.sets}×{ex.reps}</span>
              </div>
            ))}
          </div>
          <button onClick={handleStart} className="btn-primary w-full py-3 text-base justify-center">
            <Play className="w-5 h-5" />
            Démarrer
          </button>
        </div>
      </div>
    );
  }

  if (!phase || !currentExercise) return null;

  const workDoneCount = phases.slice(0, phaseIndex).filter(p => p.kind === 'work').length;
  const totalWork = phases.filter(p => p.kind === 'work').length;
  const instructions = currentExercise.instructions || getGenericInstructions(currentExercise.name, currentExercise.sets, currentExercise.reps, currentExercise.rest_seconds);
  const isRest = phase.kind === 'rest';
  const isRepsWork = phase.kind === 'work' && phase.timer.kind === 'reps';
  const isTimedWork = phase.kind === 'work' && phase.timer.kind !== 'reps';

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-black" style={{ color: '#f0f2fa', letterSpacing: '-0.02em' }}>Séance guidée</h1>
        <button
          onClick={() => setSoundOn(s => !s)}
          className="p-2 rounded-lg"
          style={{ color: soundOn ? '#4de8ff' : '#40425a', background: 'rgba(255,255,255,0.04)' }}
          title={soundOn ? 'Couper le son' : 'Activer le son'}
        >
          {soundOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
      </div>

      {/* Progression globale */}
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 rounded-full" style={{ background: 'rgba(255,255,255,0.06)' }}>
          <div className="h-full rounded-full transition-all duration-500"
            style={{ background: 'linear-gradient(90deg, #00c8ff, #c8a060)', width: `${totalWork > 0 ? (workDoneCount / totalWork) * 100 : 0}%` }} />
        </div>
        <span className="text-xs flex-shrink-0" style={{ color: '#40425a' }}>{workDoneCount}/{totalWork} séries</span>
      </div>

      {/* Carte principale */}
      <div
        className="card text-center py-10 space-y-5 transition-colors duration-300"
        style={{
          borderColor: flash ? 'rgba(0,200,255,0.6)' : isRest ? 'rgba(200,160,96,0.30)' : 'rgba(0,200,255,0.30)',
          background: flash ? 'rgba(0,200,255,0.06)' : undefined,
        }}
      >
        <p className="text-xs font-semibold uppercase tracking-widest" style={{ color: isRest ? '#c8a060' : '#4de8ff' }}>
          {isRest ? 'Repos' : 'Exercice ' + (phase.exerciseIndex + 1) + '/' + exercises.length}
        </p>

        {isRest ? (
          <>
            <p className="text-5xl font-black tabular-nums" style={{ color: '#c8a060', fontVariantNumeric: 'tabular-nums' }}>
              {secondsLeft}s
            </p>
            {nextExercise && (
              <p className="text-sm flex items-center justify-center gap-1.5" style={{ color: '#8083a9' }}>
                Ensuite :
                <ExercisePictogram exerciseName={nextExercise.name} size={36} style={{ color: '#c0c2d8' }} />
                <span style={{ color: '#c0c2d8', fontWeight: 600 }}>{nextExercise.name}</span>
              </p>
            )}
          </>
        ) : (
          <>
            <ExercisePictogram exerciseName={currentExercise.name} size={104} style={{ color: '#4de8ff', margin: '0 auto' }} />
            <p className="text-2xl font-black" style={{ color: '#f0f2fa' }}>{currentExercise.name}</p>
            <p className="text-sm" style={{ color: '#8083a9' }}>
              {phase.kind === 'work' && phase.timer.kind === 'continuous' ? 'Round' : 'Série'} {phase.kind === 'work' ? phase.setNumber : 1}/{phase.kind === 'work' ? phase.totalSets : 1}
              {phase.kind === 'work' && phase.side ? ` · Côté ${phase.side}` : ''}
            </p>

            {isTimedWork ? (
              <p className="text-5xl font-black tabular-nums" style={{ color: '#4de8ff' }}>{secondsLeft}s</p>
            ) : (
              <p className="text-4xl font-black" style={{ color: '#4de8ff' }}>{currentExercise.reps}</p>
            )}

            {currentExercise.intensite && (
              <p className="text-xs font-semibold" style={{ color: '#4de8ff' }}>Effort : {currentExercise.intensite}</p>
            )}
            {instructions && (
              <p className="text-xs leading-relaxed max-w-md mx-auto" style={{ color: '#a07840' }}>{instructions}</p>
            )}
          </>
        )}

        {isRepsWork && (
          <button onClick={markSetDone} className="btn-primary py-3 px-8 text-base mx-auto">
            <Check className="w-5 h-5" />
            Série terminée
          </button>
        )}
      </div>

      {/* Contrôles */}
      <div className="flex items-center justify-center gap-3">
        <button onClick={handleBack} disabled={phaseIndex === 0} className="btn-secondary p-3" style={{ opacity: phaseIndex === 0 ? 0.4 : 1 }} title="Étape précédente">
          <SkipBack className="w-4 h-4" />
        </button>
        {!isRepsWork && (
          <button onClick={() => setPaused(p => !p)} className="btn-primary p-3" title={paused ? 'Reprendre' : 'Mettre en pause'}>
            {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
        )}
        <button onClick={handleSkip} className="btn-secondary p-3" title="Passer à l'étape suivante">
          <SkipForward className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}