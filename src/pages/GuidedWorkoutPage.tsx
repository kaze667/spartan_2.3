import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import {
  Play, Pause, SkipForward, SkipBack, RotateCcw, X, Minus, Plus,
  Dumbbell, PartyPopper, Volume2, VolumeX, Waves, ChevronLeft, Save, Feather,
} from 'lucide-react';
import type { Semaine, Exercice } from '../lib/programTemplates';
import { getExerciseTimerPlan, type ExerciseTimerPlan } from '../lib/programTemplates';
import { findTodaysSession, suggestNextWeight, alleger, type TodaysSession } from '../lib/workoutIntegration';
import { getGenericInstructions } from '../lib/exerciseDatabase';
import { getExerciseMeta } from '../lib/exerciseMeta';
import type { RoutineMobilite } from '../lib/mobilityTemplates';
import { pickEncouragement, contextFromStreak } from '../lib/encouragement';
import { recordWorkoutAndCheckAchievements, checkPersonalRecords, formatBadgeUnlockedMessage } from '../lib/achievements';
import ExercisePictogram, { ExerciseCoach } from '../components/ExercisePictogram';
import { Meander, HudCorners } from '../components/Hud';

// ─────────────────────────────────────────────────────────────────────────────
// GUIDED WORKOUT PLAYER (habillage HUD validé en maquette, décembre 2026)
//
// Walks through today's session one work/rest phase at a time:
//   - Continuous/timed exercises (holds like "45s", blocks like "5 min"): the
//     work timer counts down on its own, then rest starts automatically.
//   - Rep-based exercises ("8-10"): the person taps "Série terminée", which
//     starts the rest timer the same way.
//   - When rest reaches zero it auto-advances to the next set/exercise.
// New: the load used on each set can be adjusted with a stepper (prefilled
// from the last logged weight + the usual progression suggestion), and at
// the end the whole session can be saved to the training log in one tap,
// so the person no longer has to retype it on the "Entraînements" screen.
// Only sets actually validated (button or timer reaching zero) are saved;
// a skipped set is not counted.
// ─────────────────────────────────────────────────────────────────────────────

type Phase =
  | { kind: 'work'; exerciseIndex: number; setNumber: number; totalSets: number; side?: 1 | 2; timer: ExerciseTimerPlan }
  | { kind: 'rest'; exerciseIndex: number; seconds: number };

function buildPhases(exercises: Exercice[]): Phase[] {
  const phases: Phase[] = [];
  exercises.forEach((ex, exerciseIndex) => {
    const timer = getExerciseTimerPlan(ex.reps);
    // Both a single continuous block (sets: 1) and a multi-round timed
    // exercise use the "continuous" kind; the exercise's own `sets` already
    // encodes "once" vs "5 rounds", so it is never overridden here.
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

// Short beep via Web Audio, no external asset needed.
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
    // Audio isn't available everywhere (autoplay policies): never crash the timer.
  }
}

function vibrate(pattern: number | number[]) {
  try {
    if ('vibrate' in navigator) navigator.vibrate(pattern);
  } catch {
    // non-critical
  }
}

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
    : `${m}:${String(sec).padStart(2, '0')}`;
}

function formatKg(kg: number | null): string {
  if (kg === null) return '';
  return Number.isInteger(kg) ? String(kg) : String(kg).replace('.', ',');
}

function formatReps(reps: string): string {
  return reps.replace(/(\d)\s*-\s*(\d)/, '$1–$2');
}

function rirCourt(intensite?: string): string | null {
  const m = intensite?.match(/RIR\s*\d+(\s*[-à]\s*\d+)?/i);
  return m ? m[0].replace(/\s+/g, ' ') : null;
}

function porteCharge(name: string): boolean {
  const tier = getExerciseMeta(name).tier;
  return tier === 'lourde' || tier === 'moderee';
}

interface SetFait { exerciseIndex: number; weight: number | null }
interface DernierLog { weight: number | null; rpe: number | null; best: number | null }

interface GuidedWorkoutPageProps {
  onNavigateBuilder?: () => void;
  /** Ouvre directement la version allégée (bouton de l'accueil). */
  initialLight?: boolean;
}

export default function GuidedWorkoutPage({ onNavigateBuilder, initialLight = false }: GuidedWorkoutPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [todaysSession, setTodaysSession] = useState<TodaysSession | null>(null);
  const [programmeId, setProgrammeId] = useState<string | null>(null);
  const [mobilityRoutine, setMobilityRoutine] = useState<RoutineMobilite | null>(null);
  const [selectedKind, setSelectedKind] = useState<'training' | 'mobility' | null>(null);
  const [started, setStarted] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [phaseIndex, setPhaseIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [restTotal, setRestTotal] = useState(0);
  const [paused, setPaused] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [flash, setFlash] = useState(false);
  const [derniers, setDerniers] = useState<Record<string, DernierLog>>({});
  const [charges, setCharges] = useState<Record<string, number | null>>({});
  const [allegee, setAllegee] = useState(initialLight);
  const [setsFaits, setSetsFaits] = useState<SetFait[]>([]);
  const [enregistrement, setEnregistrement] = useState<'idle' | 'saving' | 'done'>('idle');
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
            .select('id, program_data, duration_weeks, created_at')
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
        setProgrammeId(programme?.id ?? null);
        setMobilityRoutine(mobilite?.enabled ? mobilite.routine_data : null);
        if (session && !mobilite?.enabled) setSelectedKind('training');
        else if (!session && mobilite?.enabled) setSelectedKind('mobility');

        // Dernière charge et record par exercice, pour préremplir la charge
        // et repérer les nouveaux records à l'enregistrement.
        const noms = session ? [...new Set(session.session.exercises.map(e => e.name))] : [];
        if (noms.length > 0) {
          const { data: logs } = await supabase
            .from('exercise_performances')
            .select('exercise_name, weight_kg, sets_data, training_date')
            .eq('user_id', user.id)
            .in('exercise_name', noms)
            .order('training_date', { ascending: false });
          if (cancelled) return;
          const map: Record<string, DernierLog> = {};
          for (const log of logs ?? []) {
            const w = log.weight_kg === null || log.weight_kg === undefined ? null : Number(log.weight_kg);
            const existant = map[log.exercise_name];
            if (!existant) {
              const rpe = log.sets_data && typeof log.sets_data === 'object' && 'rpe' in log.sets_data
                ? (log.sets_data as { rpe: number | null }).rpe
                : null;
              map[log.exercise_name] = { weight: w, rpe, best: w };
            } else if (w !== null && (existant.best === null || w > existant.best)) {
              existant.best = w;
            }
          }
          setDerniers(map);
          const init: Record<string, number | null> = {};
          session!.session.exercises.forEach(ex => {
            if (!porteCharge(ex.name)) return;
            const d = map[ex.name];
            init[ex.name] = d ? (suggestNextWeight(d.weight, d.rpe).suggestedKg ?? d.weight) : null;
          });
          setCharges(init);
        }
      } catch {
        setTodaysSession(null);
        setMobilityRoutine(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  const versionAllegee = useMemo(
    () => (todaysSession ? alleger(todaysSession.session.exercises) : null),
    [todaysSession]
  );

  const activeContent = useMemo(() => {
    if (selectedKind === 'training' && todaysSession) {
      const exs = allegee && versionAllegee ? versionAllegee.exercises : todaysSession.session.exercises;
      return { title: todaysSession.session.session_type, subtitle: `Semaine ${todaysSession.weekNumber}${allegee ? ' · séance allégée' : ''}`, exercises: exs };
    }
    if (selectedKind === 'mobility' && mobilityRoutine) {
      return { title: mobilityRoutine.title, subtitle: `${mobilityRoutine.duration_minutes} min`, exercises: mobilityRoutine.exercises };
    }
    return null;
  }, [selectedKind, todaysSession, mobilityRoutine, allegee, versionAllegee]);

  const exercises = useMemo(() => activeContent?.exercises ?? [], [activeContent]);
  const phases = useMemo(() => buildPhases(exercises), [exercises]);
  const phase = phases[phaseIndex] as Phase | undefined;
  const currentExercise = phase ? exercises[phase.exerciseIndex] : undefined;
  const nextWork = phases.slice(phaseIndex + 1).find((p): p is Extract<Phase, { kind: 'work' }> => p.kind === 'work');
  const finished = started && phaseIndex >= phases.length;
  const isTraining = selectedKind === 'training';

  const finishedMessage = useMemo(() => {
    if (!finished || !user) return '';
    return pickEncouragement(selectedKind === 'mobility' ? 'apres_seance_mobilite' : 'apres_seance_entrainement', user.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, selectedKind, user?.id]);

  // Mark today's mobility routine as done once the guided run completes.
  useEffect(() => {
    if (!finished || selectedKind !== 'mobility' || !user) return;
    supabase.from('mobility_routines')
      .update({ last_completed_at: new Date().toISOString().slice(0, 10) })
      .eq('user_id', user.id)
      .then(() => {});
  }, [finished, selectedKind, user]);

  // Chrono de séance (affiché en haut), une mise à jour par seconde.
  useEffect(() => {
    if (!started || finished) return;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [started, finished]);

  const clearTimer = useCallback(() => {
    if (intervalRef.current) { clearInterval(intervalRef.current); intervalRef.current = null; }
  }, []);

  useEffect(() => clearTimer, [clearTimer]);

  const alert = useCallback((pattern: 'work-end' | 'rest-end') => {
    if (soundOnRef.current) playBeep(pattern);
    vibrate(pattern === 'rest-end' ? [120, 80, 120] : [150]);
    setFlash(true);
    window.setTimeout(() => setFlash(false), 600);
  }, []);

  const goToPhase = useCallback((index: number) => {
    clearTimer();
    setPhaseIndex(index);
    setPaused(false);
    const next = phases[index];
    if (!next) return;
    if (next.kind === 'rest') { setSecondsLeft(next.seconds); setRestTotal(next.seconds); return; }
    if (next.kind === 'work' && next.timer.kind !== 'reps') { setSecondsLeft(next.timer.workSeconds ?? 0); return; }
    setSecondsLeft(0);
  }, [phases, clearTimer]);

  const handleStart = () => {
    setStarted(true);
    setStartedAt(Date.now());
    setNowTick(Date.now());
    setSetsFaits([]);
    setEnregistrement('idle');
    goToPhase(0);
  };

  // `valider` = la série de travail qui se termine compte comme faite (bouton
  // ou minuteur arrivé à zéro). Passer une étape ne la compte pas.
  const advance = useCallback((valider: boolean) => {
    const isEnteringRest = phase?.kind === 'work';
    if (phase?.kind === 'work' && valider && phase.side !== 1) {
      const idx = phase.exerciseIndex;
      setSetsFaits(prev => [...prev, { exerciseIndex: idx, weight: charges[exercises[idx]?.name] ?? null }]);
    }
    alert(isEnteringRest ? 'work-end' : 'rest-end');
    goToPhase(phaseIndex + 1);
  }, [phase, phaseIndex, goToPhase, alert, charges, exercises]);

  const markSetDone = () => {
    if (!phase || phase.kind !== 'work' || phase.timer.kind !== 'reps') return;
    advance(true);
  };

  useEffect(() => {
    if (!started || finished || paused || !phase) return;
    if (phase.kind === 'work' && phase.timer.kind === 'reps') return;
    if (secondsLeft <= 0) return;

    intervalRef.current = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          clearTimer();
          window.setTimeout(() => advance(true), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return clearTimer;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-armed manually via phaseIndex/paused/started, not secondsLeft (would restart the interval every tick)
  }, [phaseIndex, paused, started, finished]);

  const handleSkip = () => { if (!finished) advance(false); };
  const handleBack = () => { if (phaseIndex > 0) goToPhase(phaseIndex - 1); };
  const handleRestart = () => { setStarted(false); setPhaseIndex(0); clearTimer(); setStartedAt(null); };
  const handleQuit = () => {
    if (setsFaits.length === 0 || window.confirm('Quitter la séance ? Les séries validées ne seront pas enregistrées.')) handleRestart();
  };
  const ajouterRepos = () => {
    setSecondsLeft(s => s + 30);
    setRestTotal(t => t + 30);
  };
  const changerCharge = (nom: string, delta: number) => {
    setCharges(prev => {
      const actuelle = prev[nom] ?? 0;
      const nouvelle = Math.max(0, Math.round((actuelle + delta) * 4) / 4);
      return { ...prev, [nom]: nouvelle };
    });
  };
  const saisirCharge = (nom: string, texte: string) => {
    const v = parseFloat(texte.replace(',', '.'));
    setCharges(prev => ({ ...prev, [nom]: Number.isFinite(v) && v >= 0 ? Math.min(v, 500) : null }));
  };

  const enregistrerSeance = async () => {
    if (!user || !todaysSession || enregistrement !== 'idle') return;
    const parExercice = new Map<number, SetFait[]>();
    for (const s of setsFaits) parExercice.set(s.exerciseIndex, [...(parExercice.get(s.exerciseIndex) ?? []), s]);
    if (parExercice.size === 0) {
      showToast('Aucune série validée à enregistrer.', 'info');
      return;
    }
    setEnregistrement('saving');
    try {
      const date = new Date().toISOString().split('T')[0];
      const lignes = [...parExercice.entries()].map(([idx, sets]) => {
        const ex = exercises[idx];
        const poids = sets.map(s => s.weight).filter((w): w is number => w !== null && w > 0);
        return {
          user_id: user.id,
          exercise_name: ex.name.slice(0, 100),
          weight_kg: poids.length ? Math.max(...poids) : null,
          sets_reps: `${sets.length}×${ex.reps}`.slice(0, 100),
          training_date: date,
          notes: allegee ? 'Séance allégée' : null,
          program_id: programmeId,
          week_number: todaysSession.weekNumber,
          session_day: todaysSession.session.day,
          target_sets: ex.sets,
          target_reps: ex.reps,
          sets_data: { rpe: null, completed: sets.length >= ex.sets, allegee },
        };
      });
      const { error } = await supabase.from('exercise_performances').insert(lignes);
      if (error) throw error;

      const { unlockedBadges, streak } = await recordWorkoutAndCheckAchievements(user.id);
      unlockedBadges.forEach(badge => showToast(formatBadgeUnlockedMessage(badge), 'success'));
      const records = lignes
        .filter(l => l.weight_kg !== null && derniers[l.exercise_name]?.best != null && l.weight_kg > (derniers[l.exercise_name].best as number))
        .map(l => l.exercise_name);
      if (records.length > 0) {
        checkPersonalRecords(user.id, records).then(unlocked => {
          unlocked.forEach(badge => showToast(formatBadgeUnlockedMessage(badge), 'success'));
        });
      }
      setEnregistrement('done');
      showToast(`Séance enregistrée. ${pickEncouragement(contextFromStreak(streak, date), user.id)}`, 'success');
    } catch {
      setEnregistrement('idle');
      showToast('Enregistrement échoué. Vérifie ta connexion et réessaie.', 'error');
    }
  };

  // ── Écrans hors séance ────────────────────────────────────────────────

  if (loading) {
    return <div className="max-w-md mx-auto"><div className="hud animate-pulse" style={{ height: 420 }} /></div>;
  }

  if (!todaysSession && !mobilityRoutine) {
    return (
      <div className="flex flex-col gap-5 animate-fade-in max-w-xl">
        <h1 className="font-display m-0" style={{ fontSize: 30, fontWeight: 700, color: '#f0f2fa' }}>Séance guidée</h1>
        <div className="hud text-center py-12 flex flex-col items-center gap-3">
          <Dumbbell className="w-10 h-10" style={{ color: '#3a3220' }} aria-hidden="true" />
          <p className="font-semibold m-0" style={{ color: '#c0c2d8' }}>Aucune séance programmée aujourd'hui</p>
          <p className="text-sm m-0" style={{ color: '#8d90ad' }}>Jour de repos, aucun programme actif, et pas de routine de mobilité activée.</p>
          {onNavigateBuilder && <button onClick={onNavigateBuilder} className="hud-btn-bronze mt-2">Créer un programme</button>}
        </div>
      </div>
    );
  }

  if (!selectedKind) {
    return (
      <div className="flex flex-col gap-5 animate-fade-in max-w-xl">
        <div>
          <p className="hud-lbl" style={{ color: '#a07840' }}>Aujourd'hui</p>
          <h1 className="font-display m-0 mt-2" style={{ fontSize: 30, fontWeight: 700, color: '#f0f2fa' }}>Que veux-tu lancer ?</h1>
        </div>
        {todaysSession && (
          <button onClick={() => setSelectedKind('training')} className="hud text-left flex items-center gap-4">
            <Dumbbell className="w-6 h-6 flex-shrink-0" style={{ color: '#4de8ff' }} aria-hidden="true" />
            <div>
              <p className="hud-lbl" style={{ color: '#4de8ff' }}>Entraînement · semaine {todaysSession.weekNumber}</p>
              <p className="font-display m-0 mt-1.5" style={{ fontSize: 20, color: '#f0f2fa' }}>{todaysSession.session.session_type}</p>
            </div>
          </button>
        )}
        {mobilityRoutine && (
          <button onClick={() => setSelectedKind('mobility')} className="hud text-left flex items-center gap-4">
            <Waves className="w-6 h-6 flex-shrink-0" style={{ color: '#c8a060' }} aria-hidden="true" />
            <div>
              <p className="hud-lbl" style={{ color: '#e0c080' }}>Routine quotidienne · {mobilityRoutine.duration_minutes} min</p>
              <p className="font-display m-0 mt-1.5" style={{ fontSize: 20, color: '#f0f2fa' }}>{mobilityRoutine.title}</p>
            </div>
          </button>
        )}
      </div>
    );
  }

  const peutChangerDeType = !!todaysSession && !!mobilityRoutine;
  const totalWork = phases.filter(p => p.kind === 'work' && p.side !== 2).length;

  if (finished) {
    const dureeTotale = startedAt ? (nowTick - startedAt) / 1000 : 0;
    return (
      <div className="max-w-md mx-auto flex flex-col gap-5 animate-fade-in">
        <div className="hud text-center py-12 flex flex-col items-center gap-3">
          <PartyPopper className="w-12 h-12" style={{ color: '#e0c080' }} aria-hidden="true" />
          <p className="hud-lbl" style={{ color: '#a07840' }}>{activeContent?.title}</p>
          <p className="font-display m-0" style={{ fontSize: 26, fontWeight: 700, color: '#f0f2fa' }}>
            {selectedKind === 'mobility' ? 'Routine terminée' : 'Séance terminée'}
          </p>
          <div className="flex gap-8 my-2">
            <div><p className="hud-lbl">Durée</p><p className="hud-num m-0 mt-1.5" style={{ fontSize: 26, color: '#f0f2fa' }}>{formatClock(dureeTotale)}</p></div>
            {isTraining && <div><p className="hud-lbl">Séries validées</p><p className="hud-num m-0 mt-1.5" style={{ fontSize: 26, color: '#4de8ff' }}>{setsFaits.length}<span style={{ fontSize: 16, color: '#8d90ad' }}> / {totalWork}</span></p></div>}
          </div>
          {finishedMessage && <p className="text-sm max-w-sm m-0" style={{ color: '#a4a7c2' }}>{finishedMessage}</p>}
          {isTraining && (
            enregistrement === 'done'
              ? <p className="text-sm font-semibold m-0 mt-2" style={{ color: '#4de8ff' }}>Séance enregistrée dans ton journal.</p>
              : (
                <button onClick={enregistrerSeance} disabled={enregistrement === 'saving' || setsFaits.length === 0} className="hud-btn-bronze mt-3">
                  <Save className="w-4 h-4" aria-hidden="true" />
                  {enregistrement === 'saving' ? 'Enregistrement…' : 'Enregistrer la séance'}
                </button>
              )
          )}
          <div className="flex items-center justify-center gap-3 mt-2 flex-wrap">
            <button onClick={handleRestart} className="hud-btn-ghost"><RotateCcw className="w-4 h-4" aria-hidden="true" />Relancer</button>
            {peutChangerDeType && (
              <button onClick={() => { setSelectedKind(null); handleRestart(); }} className="hud-btn-ghost">Changer de séance</button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!started) {
    const seriesTotal = phases.filter(p => p.kind === 'work' && p.side !== 2).length;
    return (
      <div className="flex flex-col gap-5 animate-fade-in max-w-2xl">
        <div className="flex items-center gap-2">
          {peutChangerDeType && (
            <button onClick={() => setSelectedKind(null)} className="hud-icon-btn" style={{ width: 38, height: 38 }} aria-label="Changer de séance">
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}
          <div>
            <p className="hud-lbl" style={{ color: '#a07840' }}>{activeContent?.subtitle}</p>
            <h1 className="font-display m-0 mt-1.5" style={{ fontSize: 30, fontWeight: 700, color: '#f0f2fa' }}>{activeContent?.title}</h1>
          </div>
        </div>
        <Meander />
        <section className="hud flex flex-col gap-4">
          {isTraining && versionAllegee && (
            <div className="flex items-start justify-between gap-3 p-3 rounded" style={{ border: `1px solid ${allegee ? '#6a4c20' : '#1f2535'}`, background: allegee ? '#12100b' : '#0c0e15' }}>
              <div className="flex items-start gap-3 min-w-0">
                <Feather className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: allegee ? '#e0c080' : '#8d90ad' }} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="m-0 text-sm font-semibold" style={{ color: '#f0f2fa' }}>Séance allégée</p>
                  <p className="m-0 mt-1 text-xs" style={{ color: '#a4a7c2' }}>
                    Pour les jours sans énergie : moins de séries, une répétition de plus en réserve, les exercices de base gardés.
                    {allegee && ` ${versionAllegee.seriesAvant} séries ramenées à ${versionAllegee.seriesApres}.`}
                    {allegee && versionAllegee.retires.length > 0 && ` Retiré${versionAllegee.retires.length > 1 ? 's' : ''} : ${versionAllegee.retires.join(', ')}.`}
                  </p>
                </div>
              </div>
              <button
                role="switch"
                aria-checked={allegee}
                aria-label="Séance allégée"
                onClick={() => setAllegee(a => !a)}
                className="flex-shrink-0 relative rounded-full transition-colors"
                style={{ width: 44, height: 24, background: allegee ? '#c8a060' : '#1c2233', border: '1px solid #2a3145' }}
              >
                <span className="absolute rounded-full transition-all" style={{ top: 2, left: allegee ? 22 : 2, width: 18, height: 18, background: allegee ? '#140e04' : '#8d90ad' }} />
              </button>
            </div>
          )}
          <div className="flex gap-7 flex-wrap">
            <div><p className="hud-lbl">Exercices</p><p className="hud-num m-0 mt-1.5" style={{ fontSize: 28, color: '#f0f2fa' }}>{exercises.length}</p></div>
            <div><p className="hud-lbl">Séries</p><p className="hud-num m-0 mt-1.5" style={{ fontSize: 28, color: '#f0f2fa' }}>{seriesTotal}</p></div>
          </div>
          <p className="text-xs m-0" style={{ color: '#8d90ad' }}>
            Le chrono part seul pour les exercices en temps. Pour les autres, valide chaque série : le repos démarre tout seul. Ajuste la charge au fil des séries, puis enregistre la séance à la fin.
          </p>
          <ol className="list-none m-0 p-0 flex flex-col">
            {exercises.map((ex, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2" style={{ borderBottom: i < exercises.length - 1 ? '1px solid #161b27' : 'none' }}>
                <span className="flex items-center gap-3 min-w-0">
                  <span className="hud-num" style={{ color: '#a07840', width: 22 }}>{String(i + 1).padStart(2, '0')}</span>
                  <ExercisePictogram exerciseName={ex.name} size={40} style={{ color: '#4de8ff', flexShrink: 0 }} />
                  <span className="text-sm truncate" style={{ color: '#f0f2fa' }}>{ex.name}</span>
                </span>
                <span className="hud-num flex-shrink-0" style={{ fontSize: 16, color: '#a4a7c2' }}>{Math.max(1, ex.sets)} × {formatReps(ex.reps)}</span>
              </li>
            ))}
          </ol>
          <button onClick={handleStart} className="hud-btn-bronze w-full" style={{ height: 54 }}>
            <Play className="w-4 h-4" fill="#140e04" aria-hidden="true" />
            Entrer dans l'arène
          </button>
        </section>
      </div>
    );
  }

  if (!phase || !currentExercise) return null;

  // ── Séance en cours ───────────────────────────────────────────────────

  const isRest = phase.kind === 'rest';
  const isRepsWork = phase.kind === 'work' && phase.timer.kind === 'reps';
  const isTimedWork = phase.kind === 'work' && phase.timer.kind !== 'reps';
  const elapsed = startedAt ? (nowTick - startedAt) / 1000 : 0;
  const instructions = currentExercise.instructions || getGenericInstructions(currentExercise.name, currentExercise.sets, currentExercise.reps, currentExercise.rest_seconds);
  const consigneCourte = instructions ? (instructions.split(/(?<=\.)\s/)[0] ?? instructions) : '';
  const rir = rirCourt(currentExercise.intensite);
  const avecCharge = isTraining && porteCharge(currentExercise.name);
  const dernier = derniers[currentExercise.name];
  const dernierSet = setsFaits[setsFaits.length - 1];
  const setsDeLExercice = setsFaits.filter(s => s.exerciseIndex === phase.exerciseIndex).length;
  const prochainEx = nextWork ? exercises[nextWork.exerciseIndex] : undefined;

  const topBar = (
    <div className="flex items-center justify-between">
      {isRest
        ? (
          <button onClick={() => setPaused(p => !p)} className="hud-icon-btn" aria-label={paused ? 'Reprendre le repos' : 'Mettre en pause'}>
            {paused ? <Play className="w-[18px] h-[18px]" /> : <Pause className="w-[18px] h-[18px]" />}
          </button>
        )
        : (
          <button onClick={handleQuit} className="hud-icon-btn" aria-label="Quitter la séance"><X className="w-[18px] h-[18px]" /></button>
        )}
      <div className="text-center">
        <p className="hud-lbl" style={{ color: '#a07840', fontSize: 10 }}>{activeContent?.title}</p>
        <p className="hud-num m-0 mt-1" style={{ fontSize: 20, color: '#f0f2fa' }}>{formatClock(elapsed)}</p>
      </div>
      <button onClick={() => setSoundOn(s => !s)} className="hud-icon-btn" aria-label={soundOn ? 'Couper le son' : 'Activer le son'} aria-pressed={!soundOn}>
        {soundOn ? <Volume2 className="w-[18px] h-[18px]" /> : <VolumeX className="w-[18px] h-[18px]" style={{ color: '#8d90ad' }} />}
      </button>
    </div>
  );

  const progression = (
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${exercises.length}, minmax(0, 1fr))` }}
      role="img" aria-label={`Exercice ${phase.exerciseIndex + 1} sur ${exercises.length}`}>
      {exercises.map((_, i) => (
        <div key={i} style={{ height: 4, background: i < phase.exerciseIndex ? '#a07840' : i === phase.exerciseIndex ? '#00c8ff' : '#1c2233' }} />
      ))}
    </div>
  );

  if (isRest) {
    const r = 112;
    const c = 2 * Math.PI * r;
    const pct = restTotal > 0 ? secondsLeft / restTotal : 0;
    const prochainIdx = nextWork?.exerciseIndex ?? phase.exerciseIndex;
    const chargeProchaine = charges[exercises[prochainIdx]?.name];
    return (
      <div className="max-w-md mx-auto flex flex-col gap-4 animate-fade-in" style={{ background: flash ? 'rgba(200,160,96,0.04)' : undefined }}>
        {topBar}
        {progression}
        <div className="text-center mt-2">
          <p className="hud-lbl" style={{ color: '#e0c080' }}>Repos</p>
          {dernierSet && dernierSet.exerciseIndex === phase.exerciseIndex && (
            <p className="m-0 mt-2 text-[13px]" style={{ color: '#a4a7c2' }}>
              Série {setsDeLExercice} validée{dernierSet.weight ? ` : ${formatKg(dernierSet.weight)} kg` : ''}
            </p>
          )}
        </div>
        <div className="flex justify-center">
          <svg width="280" height="280" viewBox="0 0 280 280" role="timer" aria-live="off" aria-label={`Repos : ${formatClock(secondsLeft)} restant sur ${formatClock(restTotal)}`} style={{ maxWidth: '100%' }}>
            <circle cx="140" cy="140" r="128" fill="none" stroke="#3a3220" strokeWidth="1" strokeDasharray="2 6" />
            <circle cx="140" cy="140" r={r} fill="none" stroke="#1d1a13" strokeWidth="12" />
            <circle cx="140" cy="140" r={r} fill="none" stroke="#c8a060" strokeWidth="12" strokeLinecap="round"
              strokeDasharray={`${(c * pct).toFixed(1)} ${c.toFixed(1)}`} transform="rotate(-90 140 140)"
              style={{ transition: 'stroke-dasharray 0.9s linear' }} />
            <path d="M140 44 L148 62 L140 58 L132 62 Z" fill="#c8a060" />
            <text x="140" y="158" textAnchor="middle" fontFamily="Rajdhani, Inter, sans-serif" fontWeight="700" fontSize="76" fill="#f0f2fa">{formatClock(secondsLeft)}</text>
            <text x="140" y="190" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="600" fontSize="12" letterSpacing="2" fill="#8d90ad">
              {paused ? 'EN PAUSE' : `SUR ${formatClock(restTotal)}`}
            </text>
          </svg>
        </div>
        <Meander height={12} />
        <div className="grid grid-cols-2 gap-2">
          <button onClick={ajouterRepos} className="rounded font-semibold text-sm" style={{ height: 48, border: '1px solid #3a3220', background: '#12100b', color: '#e0c080' }}>+ 30 s</button>
          <button onClick={handleSkip} className="rounded font-semibold text-sm" style={{ height: 48, border: '1px solid #3a3220', background: '#12100b', color: '#e0c080' }}>Passer le repos</button>
        </div>
        {prochainEx && nextWork && (
          <div className="flex items-center gap-3.5 p-3.5 rounded" style={{ background: '#10121a', border: '1px solid #1f2535' }}>
            <div className="flex-shrink-0 rounded" style={{ background: '#0c0e15' }}>
              <ExercisePictogram exerciseName={prochainEx.name} size={56} style={{ color: '#4de8ff' }} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="hud-lbl" style={{ color: '#4de8ff', fontSize: 10 }}>
                {nextWork.exerciseIndex === phase.exerciseIndex ? `Série ${nextWork.setNumber} sur ${nextWork.totalSets}` : 'Exercice suivant'}
              </p>
              <p className="font-display m-0 mt-1.5 truncate" style={{ fontSize: 16, fontWeight: 700, color: '#f0f2fa' }}>{prochainEx.name}</p>
              <p className="m-0 mt-1 text-xs" style={{ color: '#a4a7c2' }}>
                {formatReps(prochainEx.reps)}{getExerciseTimerPlan(prochainEx.reps).kind === 'reps' ? ' reps' : ''}
                {chargeProchaine ? ` à ${formatKg(chargeProchaine)} kg` : ''}
                {rirCourt(prochainEx.intensite) ? `, ${rirCourt(prochainEx.intensite)}` : ''}
              </p>
            </div>
          </div>
        )}
        {nextWork && nextWork.exerciseIndex === phase.exerciseIndex && (
          <div className="flex gap-1.5 justify-center" role="img" aria-label={`Séries : ${setsDeLExercice} faites sur ${nextWork.totalSets}`}>
            {Array.from({ length: nextWork.totalSets }, (_, i) => (
              <div key={i} style={{ width: 36, height: 6, background: i < setsDeLExercice ? '#c8a060' : '#1c2233' }} />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto flex flex-col gap-3.5 animate-fade-in">
      {topBar}
      {progression}

      <div className="hud-corners flex items-center justify-center" style={{ minHeight: 250, borderColor: flash ? '#00c8ff' : undefined, transition: 'border-color 0.3s' }}>
        <HudCorners />
        <p className="hud-lbl absolute" style={{ top: 14, left: 16, color: '#4de8ff', fontSize: 10 }}>Exercice {phase.exerciseIndex + 1} / {exercises.length}</p>
        <div className="py-8">
          <ExerciseCoach exerciseName={currentExercise.name} size={190} />
        </div>
      </div>

      <Meander height={12} />
      <div>
        <h1 className="font-display m-0" style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>{currentExercise.name}</h1>
        {consigneCourte && <p className="m-0 mt-1.5 text-[13px]" style={{ color: '#a4a7c2' }}>{consigneCourte}</p>}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded p-3" style={{ background: '#10121a', border: '1px solid #1f2535' }}>
          <p className="hud-lbl" style={{ fontSize: 10 }}>{phase.timer.kind === 'continuous' ? 'Round' : 'Série'}</p>
          <p className="hud-num m-0 mt-2" style={{ fontSize: 30, color: '#f0f2fa' }}>
            {phase.setNumber}<span style={{ fontSize: 18, color: '#8d90ad' }}>/{phase.totalSets}</span>
          </p>
          {phase.side && <p className="m-0 mt-1 text-[11px]" style={{ color: '#8d90ad' }}>côté {phase.side}</p>}
        </div>
        <div className="rounded p-3" style={{ background: '#10121a', border: '1px solid #1f2535' }}>
          <p className="hud-lbl" style={{ fontSize: 10 }}>{isTimedWork ? 'Temps' : 'Reps'}</p>
          <p className="hud-num m-0 mt-2" style={{ fontSize: 30, color: isTimedWork ? '#4de8ff' : '#f0f2fa' }}>
            {isTimedWork ? formatClock(secondsLeft) : formatReps(currentExercise.reps)}
          </p>
        </div>
        <div className="rounded p-3" style={{ background: '#10121a', border: '1px solid #1f2535' }}>
          <p className="hud-lbl" style={{ fontSize: 10 }}>Réserve</p>
          <p className="hud-num m-0 mt-2" style={{ fontSize: 30, color: rir ? '#4de8ff' : '#8d90ad' }}>{rir ?? '—'}</p>
        </div>
      </div>

      {avecCharge && (
        <div className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded" style={{ border: '1px solid #3a3220', background: '#0f1119' }}>
          <div className="min-w-0">
            <p className="hud-lbl" style={{ color: '#a07840', fontSize: 10 }}>Charge (kg)</p>
            <p className="m-0 mt-1.5 text-xs" style={{ color: '#a4a7c2' }}>
              {dernier?.weight ? `la dernière fois : ${formatKg(dernier.weight)} kg` : 'première fois : note ta charge'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => changerCharge(currentExercise.name, -2.5)} className="hud-icon-btn" aria-label="Retirer 2,5 kg"><Minus className="w-4 h-4" /></button>
            <input
              value={formatKg(charges[currentExercise.name] ?? null)}
              onChange={e => saisirCharge(currentExercise.name, e.target.value)}
              inputMode="decimal"
              placeholder="0"
              aria-label="Charge en kilos"
              className="hud-num text-center bg-transparent outline-none"
              style={{ width: 70, fontSize: 26, color: '#f0f2fa' }}
            />
            <button onClick={() => changerCharge(currentExercise.name, 2.5)} className="hud-icon-btn" aria-label="Ajouter 2,5 kg"><Plus className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      {currentExercise.intensite && !rir && (
        <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>Effort : {currentExercise.intensite}</p>
      )}

      <div className="flex flex-col gap-2.5 mt-1">
        {isRepsWork ? (
          <button onClick={markSetDone} className="rounded font-bold" style={{ height: 58, background: '#00c8ff', color: '#04121a', fontSize: 17, letterSpacing: '0.02em' }}>
            Série terminée
          </button>
        ) : (
          <button onClick={() => setPaused(p => !p)} className="rounded font-bold flex items-center justify-center gap-2" style={{ height: 58, background: paused ? '#00c8ff' : '#10121a', color: paused ? '#04121a' : '#4de8ff', border: '1px solid #00586f', fontSize: 17 }}>
            {paused ? <><Play className="w-5 h-5" /> Reprendre</> : <><Pause className="w-5 h-5" /> Pause</>}
          </button>
        )}
        <div className="flex items-center justify-between gap-2.5">
          <button onClick={handleBack} disabled={phaseIndex === 0} className="hud-icon-btn" aria-label="Étape précédente"><SkipBack className="w-4 h-4" /></button>
          <p className="m-0 text-xs text-center flex-1 min-w-0 truncate" style={{ color: '#8d90ad' }}>
            {prochainEx && nextWork && nextWork.exerciseIndex !== phase.exerciseIndex
              ? <>Ensuite : <span className="font-semibold" style={{ color: '#c0c2d8' }}>{prochainEx.name}, {Math.max(1, prochainEx.sets)} × {formatReps(prochainEx.reps)}</span></>
              : !nextWork ? 'Dernière série de la séance' : `Encore ${phase.totalSets - phase.setNumber} série${phase.totalSets - phase.setNumber > 1 ? 's' : ''} après celle-ci`}
          </p>
          <button onClick={handleSkip} className="hud-icon-btn" aria-label="Passer à l'étape suivante sans la valider"><SkipForward className="w-4 h-4" /></button>
        </div>
      </div>
    </div>
  );
}
