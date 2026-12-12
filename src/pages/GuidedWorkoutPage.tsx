import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import {
  Play, Pause, SkipForward, SkipBack, RotateCcw, X, Minus, Plus,
  Dumbbell, PartyPopper, Volume2, VolumeX, Waves, ChevronLeft, Save, Feather, Flame, Luggage, Shuffle, Trophy, Share2, Metronome, Megaphone, MegaphoneOff, TrendingUp, TrendingDown, Minus as Equal, Repeat,
} from 'lucide-react';
import type { Semaine } from '../lib/programTemplates';
import { getExerciseTimerPlan, remplacerExercice, optionsRemplacement } from '../lib/programTemplates';
import { seanceEffective } from '../lib/seancesManquees';
import { chargerDeplacements } from '../lib/seancesManqueesDonnees';
import { alleger, type TodaysSession } from '../lib/workoutIntegration';
import { objectifDeCharge, seriesEchauffement, conseillerAllegee, proposerDecharge, dechargeEnCours, demarrerDecharge, arreterDecharge, type Objectif, type Ressenti, type SeanceLog, type SerieEchauffement, type BilanForme, type BilanDate } from '../lib/progression';
import { mettreEnAttente, estErreurReseau, avecIdentifiants, insererSansDoublon } from '../lib/offlineQueue';
import { notifierFinRepos, programmerFinRepos, annulerFinRepos } from '../lib/push';
import { useEcranAllume } from '../lib/ecranAllume';
import { getGenericInstructions } from '../lib/exerciseDatabase';
import { getExerciseMeta } from '../lib/exerciseMeta';
import { genererRoutineMobilite, titreRoutine, type RoutineMobilite } from '../lib/mobilityTemplates';
import { pickEncouragement, contextFromStreak } from '../lib/encouragement';
import { recordWorkoutAndCheckAchievements, checkPersonalRecords, formatBadgeUnlockedMessage } from '../lib/achievements';
import ExercisePictogram, { ExerciseCoach } from '../components/ExercisePictogram';
import { Meander, HudCorners } from '../components/Hud';
import { dateLocale } from '../lib/dates';
import { consigneEnPoints } from '../lib/consignePoints';
import { versionSansMateriel } from '../lib/sansMateriel';
import { recordsDuJour } from '../lib/progres';
import { partagerRecord } from '../lib/imageRecord';
import { construirePhases, grouperExercices, minutesGagnees, type Enchainement, type Phase } from '../lib/enchainements';
import { annoncer, ecrirePrefsSon, lirePrefsSon, useMetronome, voixDisponible, TEMPOS, type PrefsSon } from '../lib/sonsSeance';
import { nomExercice } from '../lib/nomExercice';
import { chargerRecuperation } from '../lib/recuperationDonnees';
import { ajusterSerieSuivante } from '../lib/analyseEntrainement';
import { appliquerPlafond, plafondPour, MATERIEL_PLAFONNABLE, type Plafond } from '../lib/plafonds';
import PlafondForm from '../components/PlafondForm';
import { COULEUR_ZONE, type ScoreRecuperation } from '../lib/recuperation';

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
// Since December 2026 the player also handles: automatic load targets
// (lib/progression.ts), a short readiness check that can suggest the light
// session, a "how was that set?" answer during rest, a guided warm-up
// before the first main lift, and offline saving (lib/offlineQueue.ts) plus
// resuming a session after the page was reloaded.
// ─────────────────────────────────────────────────────────────────────────────

// Construction des étapes (séries, repos, enchaînements) : lib/enchainements.ts.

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
  return reps.replace(/(\d)\s*-\s*(\d)/, '$1-$2');
}

/** Bornes d'une fourchette de répétitions (« 8-10 », « 12 », « 10 par jambe »). */
function bornesReps(reps: string): { bas: number; haut: number } | null {
  const m = reps.match(/(\d+)\s*(?:-|–|à)\s*(\d+)/);
  if (m) return { bas: Number(m[1]), haut: Number(m[2]) };
  const n = reps.match(/^\s*(\d+)(?!\s*(s|sec|min))/);
  return n ? { bas: Number(n[1]), haut: Number(n[1]) } : null;
}

// « RIR 2 » ne parle qu'aux initiés : on affiche le nombre de répétitions
// à garder en réserve sous l'étiquette « Reps en réserve ».
function rirCourt(intensite?: string): string | null {
  const m = intensite?.match(/RIR\s*(\d+(?:\s*[-à]\s*\d+)?)/i);
  if (!m) return null;
  const n = m[1].replace(/\s*[-à]\s*/, ' à ');
  return n;
}

function porteCharge(name: string): boolean {
  const tier = getExerciseMeta(name).tier;
  return tier === 'lourde' || tier === 'moderee';
}

interface SetFait { exerciseIndex: number; weight: number | null; reps?: number; ressenti?: Ressenti }
interface DernierLog { weight: number | null; best: number | null; historique: SeanceLog[] }

const CLE_REPRISE = 'spartan_guided_session_v1';
interface Reprise {
  date: string;
  kind: 'training' | 'mobility';
  allegee: boolean;
  sansMateriel?: boolean;
  enchainement?: Enchainement;
  phaseIndex: number;
  setsFaits: SetFait[];
  startedAt: number;
  charges: Record<string, number | null>;
  plan: Record<number, SerieEchauffement[]>;
  /** Exercices remplacés pendant la séance (index -> nouveau nom). */
  remplacements?: Record<number, string>;
}

function lireReprise(): Reprise | null {
  try {
    const r = JSON.parse(localStorage.getItem(CLE_REPRISE) ?? 'null') as Reprise | null;
    return r && r.date === dateLocale() ? r : null;
  } catch {
    return null;
  }
}

const QUESTIONS_FORME: { cle: keyof BilanForme; label: string; choix: [string, string, string] }[] = [
  { cle: 'sommeil', label: 'Sommeil', choix: ['Bien dormi', 'Moyen', 'Mal dormi'] },
  { cle: 'courbatures', label: 'Courbatures', choix: ['Aucune', 'Légères', 'Fortes'] },
  { cle: 'energie', label: 'Énergie', choix: ['En forme', 'Moyenne', 'À plat'] },
];

interface GuidedWorkoutPageProps {
  onNavigateBuilder?: () => void;
  /** Ouvre directement la version allégée (bouton de l'accueil). */
  initialLight?: boolean;
  initialSansMateriel?: boolean;
}

export default function GuidedWorkoutPage({ onNavigateBuilder, initialLight = false, initialSansMateriel = false }: GuidedWorkoutPageProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const demanderConfirmation = useConfirm();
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
  // Répétitions réellement faites sur la série en cours (par exercice).
  const [repsFaites, setRepsFaites] = useState<Record<string, number>>({});
  const aujourdhui = dateLocale();
  const [finDecharge, setFinDecharge] = useState<string | null>(() => dechargeEnCours(aujourdhui));
  const [propositionDecharge, setPropositionDecharge] = useState(false);
  const [allegee, setAllegee] = useState(() => initialLight || !!dechargeEnCours(aujourdhui));
  const [sansMateriel, setSansMateriel] = useState(initialSansMateriel);
  const [enchainement, setEnchainement] = useState<Enchainement>('normal');
  const [setsFaits, setSetsFaits] = useState<SetFait[]>([]);
  const [enregistrement, setEnregistrement] = useState<'idle' | 'saving' | 'done' | 'attente'>('idle');
  const [objectifs, setObjectifs] = useState<Record<string, Objectif>>({});
  const [avecEchauffement, setAvecEchauffement] = useState(true);
  const [plan, setPlan] = useState<Record<number, SerieEchauffement[]>>({});
  const [remplacements, setRemplacements] = useState<Record<number, string>>({});
  // Remplacement définitif : appliqué à tout le programme (machine absente
  // de la salle, gêne durable), pas seulement à la séance du jour.
  const [pourToujours, setPourToujours] = useState(false);
  const [materiel, setMateriel] = useState<string[] | null>(null);
  const [sexe, setSexe] = useState<string | null>(null);
  const [choixRemplacement, setChoixRemplacement] = useState(false);
  const [bilan, setBilan] = useState<Partial<BilanForme>>({});
  const [conseilForme, setConseilForme] = useState(false);
  // Score de récupération du jour (bilan du matin, sommeil, charge) : il
  // préremplit le bilan de forme et ajuste la séance.
  const [recup, setRecup] = useState<ScoreRecuperation | null>(null);
  // Plafonds de charge (matériel limité, gêne) et formulaire ouvert.
  const [plafonds, setPlafonds] = useState<Plafond[]>([]);
  const [formPlafond, setFormPlafond] = useState(false);
  const [reprise, setReprise] = useState<Reprise | null>(() => lireReprise());
  const [reprendreA, setReprendreA] = useState<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Voix et bips de tempo, réglages gardés d'une séance à l'autre.
  const [prefsSon, setPrefsSonEtat] = useState<PrefsSon>(lirePrefsSon);
  const setPrefsSon = (p: Partial<PrefsSon>) => setPrefsSonEtat(a => { const n = { ...a, ...p }; ecrirePrefsSon(n); return n; });
  const voixRef = useRef(prefsSon.voix);
  useEffect(() => { voixRef.current = prefsSon.voix; }, [prefsSon.voix]);
  const soundOnRef = useRef(soundOn);
  useEffect(() => { soundOnRef.current = soundOn; }, [soundOn]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [{ data: programme }, { data: mobilite }, { data: profil }] = await Promise.all([
          supabase
            .from('training_programs')
            .select('id, program_data, duration_weeks, created_at')
            .eq('user_id', user.id)
            .eq('is_active', true)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
          supabase
            .from('mobility_routines')
            .select('enabled, routine_data')
            .eq('user_id', user.id)
            .maybeSingle(),
          supabase.from('profiles').select('gender').eq('id', user.id).maybeSingle(),
        ]);
        const sexeProfil = (profil?.gender as string | null | undefined) ?? null;
        setSexe(sexeProfil);
        if (cancelled) return;
        let zoneRecup: ScoreRecuperation['zone'] | null = null;
        let scoreRecup: number | null = null;
        try {
          const r = await chargerRecuperation(user.id, dateLocale());
          if (cancelled) return;
          setRecup(r.score);
          zoneRecup = r.score?.zone ?? null;
          scoreRecup = r.score?.score ?? null;
          const n = r.nuitDuJour;
          if (n) {
            const pre: Partial<BilanForme> = {};
            if (n.hours > 0) pre.sommeil = n.hours >= r.besoin - 0.5 ? 0 : n.hours >= r.besoin - 1.5 ? 1 : 2;
            if (n.energy != null) pre.energie = n.energy as 0 | 1 | 2;
            if (n.soreness != null) pre.courbatures = n.soreness as 0 | 1 | 2;
            setBilan(b => ({ ...pre, ...b }));
          }
          if (zoneRecup === 'bas' && !initialLight) setAllegee(true);
        } catch { /* sans suivi du sommeil, la séance se fait comme avant */ }
        // Avant la migration des plafonds, la table n'existe pas : liste vide.
        const { data: caps } = await supabase.from('load_caps').select('scope, key, max_kg, reason').eq('user_id', user.id);
        if (cancelled) return;
        const listePlafonds = ((caps ?? []) as Plafond[]).map(c => ({ ...c, max_kg: Number(c.max_kg) }));
        setPlafonds(listePlafonds);
        const weeks: Semaine[] = programme?.program_data?.weeks ?? [];
        const eq = programme?.program_data?.constraints?.equipment;
        setMateriel(Array.isArray(eq) ? eq : null);
        const session = programme && weeks.length > 0
          ? seanceEffective({ weeks, duration_weeks: programme.duration_weeks, created_at: programme.created_at }, new Date(), await chargerDeplacements(user.id))
          : null;
        setTodaysSession(session);
        setProgrammeId(programme?.id ?? null);
        // Jour de repos sans routine de mobilité activée : on propose 10
        // minutes de mobilité au poids du corps, avec les mêmes exclusions
        // santé que le programme.
        const routineRepos = !session && !mobilite?.enabled && programme
          ? { ...genererRoutineMobilite({ dureeMinutes: 10, equipment: [], healthIssues: String(programme.program_data?.constraints?.healthIssues ?? '') }), title: 'Mobilité du jour de repos' }
          : null;
        const routine = mobilite?.enabled ? mobilite.routine_data : routineRepos;
        setMobilityRoutine(routine);
        if (session && !routine) setSelectedKind('training');
        else if (!session && routine) setSelectedKind('mobility');

        // Bilans de forme des dernières semaines : trois mauvais d'affilée
        // déclenchent la proposition d'une semaine de décharge.
        const jour = dateLocale();
        if (!dechargeEnCours(jour)) {
          const depuis = new Date();
          depuis.setDate(depuis.getDate() - 21);
          const { data: recents } = await supabase
            .from('exercise_performances')
            .select('training_date, sets_data')
            .eq('user_id', user.id)
            .gte('training_date', dateLocale(depuis))
            .order('training_date', { ascending: false });
          if (cancelled) return;
          const bilans: BilanDate[] = [];
          for (const r of recents ?? []) {
            const f = (r.sets_data as { forme?: BilanForme | null } | null)?.forme;
            if (f && typeof f.sommeil === 'number' && typeof f.energie === 'number' && typeof f.courbatures === 'number') {
              bilans.push({ date: r.training_date, bilan: f });
            }
          }
          let ignoree = false;
          try { ignoree = localStorage.getItem('spartan_decharge_ignoree') === jour; } catch { /* stockage indisponible */ }
          setPropositionDecharge(!ignoree && proposerDecharge(bilans, jour).proposer);
        }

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
            const sd = (log.sets_data && typeof log.sets_data === 'object' ? log.sets_data : {}) as {
              rpe?: number | null; completed?: boolean; allegee?: boolean; series?: { kg: number | null; reps?: number | null; ressenti?: Ressenti }[]; reps_objectif?: number | null; reps_haut?: number | null;
            };
            const entree: SeanceLog = {
              date: log.training_date, weight: w, completed: typeof sd.completed === 'boolean' ? sd.completed : null,
              allegee: !!sd.allegee, rpe: sd.rpe ?? null, series: sd.series, repsObjectif: sd.reps_objectif ?? null, repsHaut: sd.reps_haut ?? null,
            };
            const existant = map[log.exercise_name];
            if (!existant) {
              map[log.exercise_name] = { weight: w, best: w, historique: [entree] };
            } else {
              existant.historique.push(entree);
              if (w !== null && (existant.best === null || w > existant.best)) existant.best = w;
            }
          }
          setDerniers(map);
          const obj: Record<string, Objectif> = {};
          const init: Record<string, number | null> = {};
          session!.session.exercises.forEach(ex => {
            if (!porteCharge(ex.name)) return;
            let o = objectifDeCharge(ex.name, map[ex.name]?.historique ?? [], undefined, sexeProfil);
            // Récupération moyenne : on garde la dernière charge réussie.
            if (zoneRecup === 'moyen' && o.type === 'hausse') {
              const derniere = map[ex.name]?.historique.find(h => h.weight && !h.allegee)?.weight ?? o.kg;
              o = { ...o, type: 'maintien', kg: derniere, raison: `Récupération moyenne aujourd'hui (${scoreRecup}/100) : charge gardée, la hausse attendra une meilleure forme.` };
            }
            o = appliquerPlafond(o, plafondPour(ex.name, listePlafonds), map[ex.name]?.historique ?? [], bornesReps(ex.reps)?.haut ?? null);
            obj[ex.name] = o;
            init[ex.name] = o.kg;
          });
          setObjectifs(obj);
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
  }, [user, initialLight]);

  // Version sans matériel (hôtel, voyage) : appliquée avant l'allègement.
  const versionHotel = useMemo(
    () => (todaysSession && sansMateriel ? versionSansMateriel(todaysSession.session.exercises) : null),
    [todaysSession, sansMateriel]
  );
  const exercicesBase = versionHotel?.exercises ?? todaysSession?.session.exercises ?? null;
  const versionAllegee = useMemo(
    () => (exercicesBase ? alleger(exercicesBase) : null),
    [exercicesBase]
  );

  const activeContent = useMemo(() => {
    if (selectedKind === 'training' && todaysSession) {
      const exs = allegee && versionAllegee ? versionAllegee.exercises : (exercicesBase ?? todaysSession.session.exercises);
      return { title: todaysSession.session.session_type, subtitle: `Semaine ${todaysSession.weekNumber}${sansMateriel ? ', sans matériel' : ''}${allegee ? ', séance allégée' : ''}`, exercises: exs };
    }
    if (selectedKind === 'mobility' && mobilityRoutine) {
      return { title: titreRoutine(mobilityRoutine.title), subtitle: `${mobilityRoutine.duration_minutes} min`, exercises: mobilityRoutine.exercises };
    }
    return null;
  }, [selectedKind, todaysSession, mobilityRoutine, allegee, versionAllegee, exercicesBase, sansMateriel]);

  const exercises = useMemo(
    () => (activeContent?.exercises ?? []).map((ex, i) => remplacements[i] ? remplacerExercice(ex, remplacements[i]) : ex),
    [activeContent, remplacements]
  );
  const phases = useMemo(() => construirePhases(exercises, plan, enchainement), [exercises, plan, enchainement]);
  const phase = phases[phaseIndex] as Phase | undefined;
  const currentExercise = phase ? exercises[phase.exerciseIndex] : undefined;
  const nextWork = phases.slice(phaseIndex + 1).find((p): p is Extract<Phase, { kind: 'work' }> => p.kind === 'work');
  const finished = started && phaseIndex >= phases.length;
  useMetronome(started && !finished && !paused && soundOn && phase?.kind === 'work' && phase.timer.kind === 'reps' && !phase.warmup, prefsSon.tempo);
  // Annonce à 10 secondes de la fin du repos.
  useEffect(() => {
    if (started && !paused && soundOnRef.current && voixRef.current && phase?.kind === 'rest' && secondsLeft === 10) annoncer('Dix secondes');
  }, [secondsLeft, phase, started, paused]);
  useEcranAllume(started && !finished);
  // Pendant la séance, l'écran est à la séance : on masque l'en-tête et la
  // barre du bas de l'appli (l'en-tête recouvrait le chrono et le bouton
  // pour quitter, et la barre du bas se touchait par erreur).
  useEffect(() => {
    if (!started || finished) return;
    document.body.dataset.seance = '1';
    return () => { delete document.body.dataset.seance; };
  }, [started, finished]);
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
      .update({ last_completed_at: dateLocale() })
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

  // Charge de départ : l'objectif calculé, ou en séance allégée la dernière
  // charge réussie (pas de hausse un jour sans énergie).
  const chargesPourLeMode = (): Record<string, number | null> => {
    const out: Record<string, number | null> = { ...charges };
    for (const [nom, o] of Object.entries(objectifs)) {
      if (allegee && o.type === 'hausse') {
        const derniere = derniers[nom]?.historique.find(h => h.weight && !h.allegee)?.weight ?? o.kg;
        out[nom] = derniere;
      }
    }
    return out;
  };

  const handleStart = () => {
    const depart = isTraining ? chargesPourLeMode() : charges;
    let nouveauPlan: Record<number, SerieEchauffement[]> = {};
    if (isTraining && avecEchauffement) {
      const idx = exercises.findIndex(e => getExerciseMeta(e.name).role === 'principal' && porteCharge(e.name));
      if (idx >= 0) {
        const series = seriesEchauffement(exercises[idx].name, depart[exercises[idx].name] ?? null, sexe);
        if (series.length) nouveauPlan = { [idx]: series };
      }
    }
    setCharges(depart);
    setPlan(nouveauPlan);
    setStarted(true);
    setStartedAt(Date.now());
    setNowTick(Date.now());
    setSetsFaits([]);
    setEnregistrement('idle');
    setReprendreA(0);
  };

  // Démarrage ou reprise : on attend que les phases soient recalculées avec
  // le plan d'échauffement avant de se placer sur la bonne étape.
  useEffect(() => {
    if (reprendreA === null || !started) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-shot jump once the phases (with warm-up) are rebuilt; cannot happen during render
    goToPhase(Math.min(reprendreA, Math.max(0, phases.length - 1)));
    setReprendreA(null);
  }, [reprendreA, started, phases, goToPhase]);

  const reprendre = () => {
    if (!reprise) return;
    setSelectedKind(reprise.kind);
    setAllegee(reprise.allegee);
    setSansMateriel(!!reprise.sansMateriel);
    setEnchainement(reprise.enchainement ?? 'normal');
    setCharges(reprise.charges);
    setPlan(reprise.plan);
    setRemplacements(reprise.remplacements ?? {});
    setSetsFaits(reprise.setsFaits);
    setStartedAt(reprise.startedAt);
    setNowTick(Date.now());
    setEnregistrement('idle');
    setStarted(true);
    setReprendreA(reprise.phaseIndex);
    setReprise(null);
  };

  // Sauvegarde de la séance en cours, pour la reprendre après un
  // rechargement de la page ou une fermeture accidentelle.
  useEffect(() => {
    if (!started || finished || !selectedKind || startedAt === null) return;
    try {
      const r: Reprise = { date: dateLocale(), kind: selectedKind, allegee, sansMateriel, enchainement, phaseIndex, setsFaits, startedAt, charges, plan, remplacements };
      localStorage.setItem(CLE_REPRISE, JSON.stringify(r));
    } catch { /* stockage indisponible */ }
  }, [started, finished, selectedKind, allegee, sansMateriel, enchainement, phaseIndex, setsFaits, startedAt, charges, plan, remplacements]);

  const oublierReprise = () => {
    try { localStorage.removeItem(CLE_REPRISE); } catch { /* rien */ }
  };

  // `valider` = la série de travail qui se termine compte comme faite (bouton
  // ou minuteur arrivé à zéro). Passer une étape ne la compte pas.
  const advance = useCallback((valider: boolean) => {
    const isEnteringRest = phase?.kind === 'work';
    if (phase?.kind === 'work' && valider && phase.side !== 1 && !phase.warmup) {
      const idx = phase.exerciseIndex;
      const nomEx = exercises[idx]?.name;
      const bornes = phase.timer.kind === 'reps' && nomEx ? bornesReps(exercises[idx].reps) : null;
      const reps = bornes ? (repsFaites[nomEx!] ?? bornes.haut) : undefined;
      setSetsFaits(prev => [...prev, { exerciseIndex: idx, weight: charges[nomEx] ?? null, reps }]);
    }
    alert(isEnteringRest ? 'work-end' : 'rest-end');
    // Fin du repos : la voix annonce ce qui vient, utile téléphone posé loin.
    const suite = phases[phaseIndex + 1];
    if (phase?.kind === 'rest' && suite?.kind === 'work' && soundOnRef.current && voixRef.current) {
      const nom = nomExercice(exercises[suite.exerciseIndex]?.name ?? '');
      annoncer(suite.warmup ? `Échauffement, ${nom}` : `C'est reparti. ${nom}, série ${suite.setNumber} sur ${suite.totalSets}`);
    }
    goToPhase(phaseIndex + 1);
  }, [phase, phases, phaseIndex, goToPhase, alert, charges, exercises, repsFaites]);

  const markSetDone = () => {
    if (!phase || phase.kind !== 'work' || phase.timer.kind !== 'reps') return;
    advance(true);
  };

  useEffect(() => {
    if (!started || finished || paused || !phase) return;
    if (phase.kind === 'work' && phase.timer.kind === 'reps') return;
    if (secondsLeft <= 0) return;

    // Décompte calé sur l'horloge : en arrière-plan, le navigateur ralentit
    // les minuteries et un simple « -1 par tick » prenait du retard.
    const fin = Date.now() + secondsLeft * 1000;
    intervalRef.current = setInterval(() => {
      const reste = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
      setSecondsLeft(reste);
      if (reste <= 0) {
        clearTimer();
        window.setTimeout(() => advance(true), 0);
      }
    }, 250);

    // Fin du repos pendant que l'appli est en arrière-plan : notification.
    let notif: number | undefined;
    if (phase.kind === 'rest') {
      const suite = phases.slice(phaseIndex + 1).find((p): p is Extract<Phase, { kind: 'work' }> => p.kind === 'work');
      const nom = suite ? exercises[suite.exerciseIndex]?.name ?? null : null;
      notif = window.setTimeout(() => {
        if (document.visibilityState === 'hidden') void notifierFinRepos(nom);
      }, secondsLeft * 1000);
      // Copie côté serveur pour le téléphone verrouillé (la page est alors
      // en pause et le minuteur ci-dessus ne part pas). Annulée si le repos
      // se termine ou est sauté appli ouverte.
      if (secondsLeft >= 20) void programmerFinRepos(secondsLeft, nom).then(id => { minuteurServeur = id; if (fini) annulerFinRepos(id); });
    }
    let minuteurServeur: string | null = null;
    let fini = false;
    return () => {
      clearTimer();
      if (notif !== undefined) clearTimeout(notif);
      fini = true;
      if (document.visibilityState === 'visible') annulerFinRepos(minuteurServeur);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-armed manually via phaseIndex/paused/started, not secondsLeft (would restart the interval every tick)
  }, [phaseIndex, paused, started, finished]);

  const handleSkip = () => { if (!finished) advance(false); };
  const handleBack = () => { if (phaseIndex > 0) goToPhase(phaseIndex - 1); };
  const handleRestart = () => { setStarted(false); setPhaseIndex(0); clearTimer(); setStartedAt(null); setPlan({}); setRemplacements({}); setChoixRemplacement(false); oublierReprise(); };
  const noterRessenti = (r: Ressenti) => {
    setSetsFaits(prev => prev.length === 0 ? prev : [...prev.slice(0, -1), { ...prev[prev.length - 1], ressenti: prev[prev.length - 1].ressenti === r ? undefined : r }]);
  };
  const repondreForme = (cle: keyof BilanForme, v: 0 | 1 | 2) => {
    const suivant = { ...bilan, [cle]: v };
    setBilan(suivant);
    const complet = QUESTIONS_FORME.every(q => suivant[q.cle] !== undefined);
    if (complet && conseillerAllegee(suivant as BilanForme)) {
      if (!allegee) setAllegee(true);
      setConseilForme(true);
    } else {
      setConseilForme(false);
    }
  };
  const handleQuit = async () => {
    if (setsFaits.length === 0 || await demanderConfirmation({ message: 'Les séries validées ne seront pas enregistrées.', titre: 'Quitter la séance ?', confirmer: 'Quitter', annuler: 'Continuer la séance', danger: true })) handleRestart();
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
      const date = dateLocale();
      const lignes = avecIdentifiants([...parExercice.entries()].map(([idx, sets]) => {
        const ex = exercises[idx];
        const poids = sets.map(s => s.weight).filter((w): w is number => w !== null && w > 0);
        return {
          user_id: user.id,
          exercise_name: ex.name.slice(0, 100),
          weight_kg: poids.length ? Math.max(...poids) : null,
          sets_reps: (sets.every(x => x.reps !== undefined) ? `${sets.length}× ${sets.map(x => x.reps).join('/')}` : `${sets.length}×${ex.reps}`).slice(0, 100),
          training_date: date,
          notes: [allegee ? 'Séance allégée' : null, sansMateriel ? 'Sans matériel' : null].filter(Boolean).join(', ') || null,
          program_id: programmeId,
          week_number: todaysSession.weekNumber,
          session_day: todaysSession.session.day,
          target_sets: ex.sets,
          target_reps: ex.reps,
          sets_data: {
            rpe: null,
            completed: sets.length >= ex.sets,
            allegee,
            sans_materiel: sansMateriel || undefined,
            series: sets.map(x => ({ kg: x.weight, reps: x.reps ?? null, ressenti: x.ressenti ?? 'correct' })),
            reps_objectif: bornesReps(ex.reps)?.bas ?? null,
            reps_haut: bornesReps(ex.reps)?.haut ?? null,
            forme: QUESTIONS_FORME.every(q => bilan[q.cle] !== undefined) ? bilan : null,
          },
        };
      }));

      // Pas de réseau : la séance est gardée sur l'appareil et partira
      // toute seule au retour de la connexion (voir App.tsx).
      const garderHorsLigne = () => {
        mettreEnAttente('exercise_performances', lignes);
        oublierReprise();
        setEnregistrement('attente');
        showToast('Pas de réseau : séance gardée sur ce téléphone, elle sera envoyée dès le retour de la connexion.', 'info');
      };
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        garderHorsLigne();
        return;
      }
      const { error } = await insererSansDoublon('exercise_performances', lignes);
      if (error) {
        if (estErreurReseau(error)) { garderHorsLigne(); return; }
        throw error;
      }
      oublierReprise();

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

  // Enregistrement automatique : une séance faite ne doit jamais se perdre
  // parce qu'on a fermé l'appli sans toucher au bouton. 15 s après la fin
  // (le temps de noter le ressenti), dès que l'appli passe en arrière-plan,
  // ou en quittant l'écran.
  const enregistrerRef = useRef(enregistrerSeance);
  useEffect(() => { enregistrerRef.current = enregistrerSeance; });
  const aSauverRef = useRef(false);
  const aSauver = finished && isTraining && enregistrement === 'idle' && setsFaits.length > 0;
  useEffect(() => { aSauverRef.current = aSauver; }, [aSauver]);
  useEffect(() => {
    if (!aSauver) return;
    const t = window.setTimeout(() => { void enregistrerRef.current(); }, 15000);
    const cache = () => { if (document.visibilityState === 'hidden') void enregistrerRef.current(); };
    document.addEventListener('visibilitychange', cache);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', cache); };
  }, [aSauver]);
  useEffect(() => () => { if (aSauverRef.current) void enregistrerRef.current(); }, []);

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

  const repriseDispo = reprise && ((reprise.kind === 'training' && todaysSession) || (reprise.kind === 'mobility' && mobilityRoutine));
  const bandeauReprise = repriseDispo ? (
    <div className="hud flex items-center justify-between gap-3 flex-wrap" style={{ borderColor: '#00586f' }}>
      <div>
        <p className="hud-lbl" style={{ color: '#4de8ff' }}>Séance en cours</p>
        <p className="m-0 mt-1.5 text-sm" style={{ color: '#c0c2d8' }}>
          {reprise!.setsFaits.length} série{reprise!.setsFaits.length > 1 ? 's' : ''} déjà validée{reprise!.setsFaits.length > 1 ? 's' : ''}. Tu peux reprendre là où tu t'es arrêté.
        </p>
      </div>
      <div className="flex gap-2">
        <button onClick={reprendre} className="hud-btn-bronze" style={{ padding: '10px 16px', fontSize: 14 }}>Reprendre</button>
        <button onClick={() => { oublierReprise(); setReprise(null); }} className="hud-btn-ghost" style={{ padding: '10px 14px' }}>Abandonner</button>
      </div>
    </div>
  ) : null;

  if (!selectedKind) {
    return (
      <div className="flex flex-col gap-5 animate-fade-in max-w-xl">
        <div>
          <p className="hud-lbl" style={{ color: '#a07840' }}>Aujourd'hui</p>
          <h1 className="font-display m-0 mt-2" style={{ fontSize: 30, fontWeight: 700, color: '#f0f2fa' }}>Que veux-tu lancer ?</h1>
        </div>
        {bandeauReprise}
        {todaysSession && (
          <button onClick={() => setSelectedKind('training')} className="hud text-left flex items-center gap-4">
            <Dumbbell className="w-6 h-6 flex-shrink-0" style={{ color: '#4de8ff' }} aria-hidden="true" />
            <div>
              <p className="hud-lbl" style={{ color: '#4de8ff' }}>Entraînement, semaine {todaysSession.weekNumber}</p>
              <p className="font-display m-0 mt-1.5" style={{ fontSize: 20, color: '#f0f2fa' }}>{todaysSession.session.session_type}</p>
            </div>
          </button>
        )}
        {mobilityRoutine && (
          <button onClick={() => setSelectedKind('mobility')} className="hud text-left flex items-center gap-4">
            <Waves className="w-6 h-6 flex-shrink-0" style={{ color: '#c8a060' }} aria-hidden="true" />
            <div>
              <p className="hud-lbl" style={{ color: '#e0c080' }}>Mobilité, {mobilityRoutine.duration_minutes} min</p>
              <p className="font-display m-0 mt-1.5" style={{ fontSize: 20, color: '#f0f2fa' }}>{titreRoutine(mobilityRoutine.title)}</p>
            </div>
          </button>
        )}
      </div>
    );
  }

  const peutChangerDeType = !!todaysSession && !!mobilityRoutine;
  const totalWork = phases.filter(p => p.kind === 'work' && p.side !== 2 && !p.warmup).length;
  const dernierRessenti = setsFaits[setsFaits.length - 1]?.ressenti;
  const choixRessenti = (
    <div className="flex flex-col items-center gap-2">
      <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>Cette série était :</p>
      <div className="flex gap-2" role="group" aria-label="Ressenti de la série">
        {([['facile', 'Facile'], ['correct', 'Correcte'], ['dur', 'Dure']] as const).map(([v, l]) => {
          const actif = (dernierRessenti ?? 'correct') === v;
          return (
            <button key={v} onClick={() => noterRessenti(v)} aria-pressed={actif}
              className="px-3.5 py-2 rounded text-[13px] font-semibold"
              style={{ border: `1px solid ${actif ? (v === 'dur' ? '#e0a060' : '#4de8ff') : '#2a3145'}`, color: actif ? (v === 'dur' ? '#e0a060' : '#4de8ff') : '#a4a7c2', background: '#0c0e15' }}>
              {l}
            </button>
          );
        })}
      </div>
    </div>
  );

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
          {isTraining && (() => {
            // Ce que la séance a rapporté : records face aux séances d'avant,
            // et le total soulevé. Calculé sur les séries réellement validées.
            const series = setsFaits.map(x => ({ exercice: exercises[x.exerciseIndex]?.name ?? '', kg: x.weight, reps: x.reps }));
            const records = recordsDuJour(series, Object.fromEntries(Object.entries(derniers).map(([k, v]) => [k, v.historique])), dateLocale());
            const total = Math.round(series.reduce((n, x) => n + (x.kg ?? 0) * (x.reps ?? 0), 0));
            return (
              <>
                {total > 0 && <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>{total.toLocaleString('fr-FR')} kg soulevés au total.</p>}
                {records.length > 0 && (
                  <div className="w-full text-left flex flex-col gap-2 p-3 rounded mt-1" style={{ border: '1px solid #6a4c20', background: '#12100b' }}>
                    <p className="m-0 text-sm font-semibold flex items-center gap-2" style={{ color: '#e0c080' }}>
                      <Trophy className="w-4 h-4" aria-hidden="true" /> {records.length === 1 ? 'Un record aujourd\'hui' : `${records.length} records aujourd'hui`}
                    </p>
                    <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
                      {records.map(r => (
                        <li key={r.exercice} className="text-sm flex items-start justify-between gap-2" style={{ color: '#f0f2fa' }}>
                          <span>
                            <span className="font-semibold">{nomExercice(r.exercice)}</span>
                            <span style={{ color: '#c0c2d8' }}> : {r.texte}</span>
                          </span>
                          <button onClick={() => { void partagerRecord({ exercice: nomExercice(r.exercice), chiffre: r.chiffre, detail: r.detail, date: new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) }); }}
                            className="hud-icon-btn flex-shrink-0" style={{ width: 40, height: 40 }} aria-label={`Partager le record de ${nomExercice(r.exercice)} en image`} title="Partager en image (story)">
                            <Share2 className="w-4 h-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            );
          })()}
          {finishedMessage && <p className="text-sm max-w-sm m-0" style={{ color: '#a4a7c2' }}>{finishedMessage}</p>}
          {isTraining && enregistrement !== 'done' && enregistrement !== 'attente' && setsFaits.length > 0 && choixRessenti}
          {isTraining && (
            enregistrement === 'done'
              ? <p className="text-sm font-semibold m-0 mt-2" style={{ color: '#4de8ff' }}>Séance enregistrée dans ton journal.</p>
              : enregistrement === 'attente'
              ? <p className="text-sm font-semibold m-0 mt-2" style={{ color: '#e0c080' }}>Séance gardée sur cet appareil : elle partira dès le retour du réseau.</p>
              : (
                <div className="flex flex-col items-center gap-1.5 mt-3">
                  <button onClick={enregistrerSeance} disabled={enregistrement === 'saving' || setsFaits.length === 0} className="hud-btn-bronze">
                    <Save className="w-4 h-4" aria-hidden="true" />
                    {enregistrement === 'saving' ? 'Enregistrement…' : 'Enregistrer la séance'}
                  </button>
                  {setsFaits.length > 0 && enregistrement === 'idle' && <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>Sinon, elle s'enregistre toute seule dans 15 secondes.</p>}
                </div>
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
    const seriesTotal = phases.filter(p => p.kind === 'work' && p.side !== 2 && !p.warmup).length;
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
        {bandeauReprise}
        <Meander />
        <section className="hud flex flex-col gap-4">
          {isTraining && finDecharge && (
            <div className="flex items-start justify-between gap-3 p-3 rounded" style={{ border: '1px solid #6a4c20', background: '#12100b' }}>
              <p className="m-0 text-xs" style={{ color: '#e0c080' }}>
                Semaine de décharge jusqu'au {new Date(finDecharge).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} : toutes tes séances passent en version allégée pour laisser la fatigue retomber.
              </p>
              <button className="btn-secondary text-xs px-2.5 py-1 flex-shrink-0" onClick={() => { arreterDecharge(); setFinDecharge(null); setAllegee(false); }}>
                Arrêter
              </button>
            </div>
          )}
          {isTraining && !finDecharge && propositionDecharge && (
            <div className="flex flex-col gap-2 p-3 rounded" style={{ border: '1px solid #6a4c20', background: '#12100b' }}>
              <p className="m-0 text-xs" style={{ color: '#e0c080' }}>
                Tes trois derniers bilans de forme étaient mauvais. Quand la fatigue s'accumule comme ça, une semaine plus légère fait souvent mieux progresser que de forcer : toutes tes séances passent en version allégée pendant 7 jours.
              </p>
              <div className="flex gap-2 flex-wrap">
                <button className="btn-primary text-xs px-3 py-1.5" onClick={() => { setFinDecharge(demarrerDecharge(aujourdhui)); setAllegee(true); setPropositionDecharge(false); }}>
                  Passer en décharge 7 jours
                </button>
                <button className="btn-secondary text-xs px-3 py-1.5" onClick={() => {
                  try { localStorage.setItem('spartan_decharge_ignoree', aujourdhui); } catch { /* stockage indisponible */ }
                  setPropositionDecharge(false);
                }}>
                  Pas cette fois
                </button>
              </div>
            </div>
          )}
          {isTraining && recup && (
            <p className="m-0 text-sm" role="status" style={{ color: COULEUR_ZONE[recup.zone] }}>
              Récupération {recup.score}/100.{' '}
              {recup.zone === 'pret' && 'Séance normale.'}
              {recup.zone === 'moyen' && "Les charges restent celles de ta dernière séance réussie, pas de hausse aujourd'hui."}
              {recup.zone === 'bas' && 'Version allégée choisie par défaut, tu peux la désactiver plus bas.'}
              {recup.freins.length > 0 && ` En cause : ${recup.freins.join(', ')}.`}
            </p>
          )}
          {isTraining && (
            <div className="flex flex-col gap-2.5">
              <p className="hud-lbl" style={{ color: '#e0c080' }}>Ta forme aujourd'hui</p>
              {QUESTIONS_FORME.map(q => (
                <div key={q.cle} className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs w-24 flex-shrink-0" style={{ color: '#a4a7c2' }}>{q.label}</span>
                  <div className="flex gap-1.5 flex-wrap" role="group" aria-label={q.label}>
                    {q.choix.map((c, v) => {
                      const actif = bilan[q.cle] === v;
                      return (
                        <button key={c} onClick={() => repondreForme(q.cle, v as 0 | 1 | 2)} aria-pressed={actif}
                          className="px-2.5 py-1.5 rounded text-xs font-semibold"
                          style={{ border: `1px solid ${actif ? (v === 2 ? '#e0a060' : '#4de8ff') : '#2a3145'}`, color: actif ? (v === 2 ? '#e0a060' : '#4de8ff') : '#a4a7c2', background: '#0c0e15' }}>
                          {c}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {conseilForme && (
                <p className="m-0 text-xs" style={{ color: '#e0c080' }}>
                  Vu tes réponses, la séance allégée est activée. Tu peux la désactiver si tu te sens d'attaque.
                </p>
              )}
            </div>
          )}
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
          {isTraining && todaysSession && (
            <div className="flex items-start justify-between gap-3 p-3 rounded" style={{ border: `1px solid ${sansMateriel ? '#6a4c20' : '#1f2535'}`, background: sansMateriel ? '#12100b' : '#0c0e15' }}>
              <div className="flex items-start gap-3 min-w-0">
                <Luggage className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: sansMateriel ? '#e0c080' : '#8d90ad' }} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="m-0 text-sm font-semibold" style={{ color: '#f0f2fa' }}>Sans matériel</p>
                  <p className="m-0 mt-1 text-xs" style={{ color: '#a4a7c2' }}>
                    Pas de salle aujourd'hui (hôtel, voyage, maison) : chaque exercice devient un équivalent au poids du corps.
                    {versionHotel && versionHotel.remplaces.length > 0 && ` ${versionHotel.remplaces.length} remplacé${versionHotel.remplaces.length > 1 ? 's' : ''}.`}
                    {versionHotel && versionHotel.retires.length > 0 && ` Sans équivalent, retiré${versionHotel.retires.length > 1 ? 's' : ''} : ${versionHotel.retires.map(nomExercice).join(', ')}.`}
                  </p>
                </div>
              </div>
              <button
                role="switch"
                aria-checked={sansMateriel}
                aria-label="Sans matériel"
                onClick={() => setSansMateriel(a => !a)}
                className="flex-shrink-0 relative rounded-full transition-colors"
                style={{ width: 44, height: 24, background: sansMateriel ? '#c8a060' : '#1c2233', border: '1px solid #2a3145' }}
              >
                <span className="absolute rounded-full transition-all" style={{ top: 2, left: sansMateriel ? 22 : 2, width: 18, height: 18, background: sansMateriel ? '#140e04' : '#8d90ad' }} />
              </button>
            </div>
          )}
          {isTraining && exercises.length >= 2 && (() => {
            const pairesPossibles = grouperExercices(exercises, 'supersets').some(g => g.length > 1);
            const options: { v: Enchainement; label: string; aide: string }[] = [
              { v: 'normal', label: 'Normal', aide: 'Toutes les séries d\'un exercice, puis le suivant.' },
              ...(pairesPossibles ? [{ v: 'supersets' as const, label: 'Supersets', aide: `Deux exercices d'assistance enchaînés sans repos, les exercices de base restent seuls. Environ ${minutesGagnees(exercises, 'supersets')} min de gagnées.` }] : []),
              { v: 'circuit', label: 'Circuit', aide: `Un tour de tous les exercices, puis le repos. Environ ${minutesGagnees(exercises, 'circuit')} min de gagnées, plus cardio, charges un peu plus basses.` },
            ];
            const choisi = options.find(o => o.v === enchainement) ?? options[0];
            return (
              <div className="flex flex-col gap-2 p-3 rounded" style={{ border: '1px solid #1f2535', background: '#0c0e15' }}>
                <p className="m-0 text-sm font-semibold flex items-center gap-2" style={{ color: '#f0f2fa' }} id="enchainement-lbl">
                  <Shuffle className="w-4 h-4" style={{ color: enchainement !== 'normal' ? '#4de8ff' : '#8d90ad' }} aria-hidden="true" /> Enchaînement
                </p>
                <div role="radiogroup" aria-labelledby="enchainement-lbl" className="flex gap-1.5 flex-wrap">
                  {options.map(o => (
                    <button key={o.v} role="radio" aria-checked={enchainement === o.v} onClick={() => setEnchainement(o.v)}
                      className="text-sm rounded" style={{ minHeight: 40, padding: '0 14px', border: `1px solid ${enchainement === o.v ? '#00586f' : '#1f2535'}`, background: enchainement === o.v ? '#062a36' : 'transparent', color: enchainement === o.v ? '#4de8ff' : '#a4a7c2' }}>
                      {o.label}
                    </button>
                  ))}
                </div>
                <p className="m-0 text-xs" style={{ color: '#a4a7c2' }}>{choisi.aide}</p>
              </div>
            );
          })()}
          {isTraining && exercises.some(e => getExerciseMeta(e.name).role === 'principal' && porteCharge(e.name)) && (
            <label className="flex items-center justify-between gap-3 p-3 rounded cursor-pointer" style={{ border: '1px solid #1f2535', background: '#0c0e15' }}>
              <span className="flex items-start gap-3">
                <Flame className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: avecEchauffement ? '#4de8ff' : '#8d90ad' }} aria-hidden="true" />
                <span>
                  <span className="block text-sm font-semibold" style={{ color: '#f0f2fa' }}>Échauffement guidé</span>
                  <span className="block mt-1 text-xs" style={{ color: '#a4a7c2' }}>2 ou 3 séries de montée en charge avant le premier exercice de base.</span>
                </span>
              </span>
              <input type="checkbox" checked={avecEchauffement} onChange={e => setAvecEchauffement(e.target.checked)} className="w-4 h-4" />
            </label>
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
                  <span className="text-sm truncate" style={{ color: '#f0f2fa' }}>{nomExercice(ex.name)}</span>
                </span>
                <span className="flex flex-col items-end flex-shrink-0">
                  <span className="hud-num" style={{ fontSize: 16, color: '#a4a7c2' }}>{Math.max(1, ex.sets)} × {formatReps(ex.reps)}</span>
                  {isTraining && objectifs[ex.name]?.kg != null && (
                    <span className="flex items-center gap-1 text-xs mt-0.5" title={objectifs[ex.name].raison}
                      style={{ color: objectifs[ex.name].type === 'hausse' && !allegee ? '#4de8ff' : ['decharge', 'reprise', 'baisse'].includes(objectifs[ex.name].type) ? '#e0c080' : '#8d90ad' }}>
                      {objectifs[ex.name].type === 'hausse' && !allegee ? <TrendingUp className="w-3 h-3" /> : ['decharge', 'reprise', 'baisse'].includes(objectifs[ex.name].type) ? <TrendingDown className="w-3 h-3" /> : <Equal className="w-3 h-3" />}
                      {formatKg(allegee && objectifs[ex.name].type === 'hausse' ? (derniers[ex.name]?.historique.find(h => h.weight && !h.allegee)?.weight ?? objectifs[ex.name].kg) : objectifs[ex.name].kg)} kg
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
          {isTraining && Object.values(objectifs).some(o => o.type !== 'premiere') && (
            <p className="text-xs m-0" style={{ color: '#8d90ad' }}>
              Charges calculées d'après tes dernières séances : on monte quand la séance précédente était réussie, on garde sinon, on décharge après 3 séances bloquées.
            </p>
          )}
          <button onClick={handleStart} className="hud-btn-bronze w-full" style={{ height: 54 }} aria-describedby="arene-aide">
            <Play className="w-4 h-4" fill="#140e04" aria-hidden="true" />
            Entrer dans l'arène
          </button>
          <p id="arene-aide" className="m-0 text-xs text-center" style={{ color: '#8d90ad' }}>
            {isTraining
              ? "L'écran reste allumé. Chaque série affiche sa charge, tu valides, et le repos se lance tout seul."
              : "L'écran reste allumé. Chaque mouvement a son minuteur et s'enchaîne avec le suivant."}
          </p>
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
  // Consigne à jour (comme la page Programme) : un programme enregistré
  // garde le texte du jour où il a été généré.
  const instructions = (currentExercise.instructionsLocked ? null : getGenericInstructions(currentExercise.name, currentExercise.sets, currentExercise.reps, currentExercise.rest_seconds))
    || currentExercise.instructions;
  // Remplacement possible tant qu'aucune série de travail de cet exercice
  // n'est validée (sinon les séries déjà faites changeraient de nom).
  const peutRemplacer = !setsFaits.some(f => f.exerciseIndex === phase.exerciseIndex);
  const nomPrevu = activeContent?.exercises[phase.exerciseIndex]?.name ?? currentExercise.name;
  const optionsCourantes = optionsRemplacement(nomPrevu, materiel).filter(o => o !== currentExercise.name);

  // Met à jour le programme enregistré : l'exercice est remplacé dans toutes
  // les semaines (séries, répétitions et repos gardés, voir remplacerExercice).
  async function remplacerDansProgramme(ancien: string, nouveau: string) {
    if (!programmeId || !user) return;
    try {
      const { data, error } = await supabase.from('training_programs').select('program_data').eq('id', programmeId).eq('user_id', user.id).single();
      if (error) throw error;
      const pd = data.program_data as { weeks?: Semaine[] };
      const weeks = (pd.weeks ?? []).map(w => ({
        ...w,
        sessions: w.sessions.map(se => ({ ...se, exercises: se.exercises.map(e => (e.name === ancien ? remplacerExercice(e, nouveau) : e)) })),
      }));
      const { error: e2 } = await supabase.from('training_programs').update({ program_data: { ...pd, weeks } }).eq('id', programmeId).eq('user_id', user.id);
      if (e2) throw e2;
      showToast(`${nomExercice(ancien)} remplacé par ${nomExercice(nouveau)} dans tout le programme.`, 'success');
    } catch {
      showToast('Le programme n\'a pas pu être modifié ; le remplacement vaut pour cette séance.', 'error');
    }
  }
  const pointsConsigne = instructions ? consigneEnPoints(instructions) : [];
  const rir = rirCourt(currentExercise.intensite);
  const avecCharge = isTraining && porteCharge(currentExercise.name);
  const dernier = derniers[currentExercise.name];
  const derniereSeance = dernier?.historique.find(h => !h.allegee && h.series?.length);
  const serieEnCours = phase.kind === 'work' ? phase.setNumber - 1 : -1;
  const dernierSet = setsFaits[setsFaits.length - 1];
  const setsDeLExercice = setsFaits.filter(s => s.exerciseIndex === phase.exerciseIndex).length;
  const prochainEx = nextWork ? exercises[nextWork.exerciseIndex] : undefined;
  const echauffe = phase.kind === 'work' ? phase.warmup : undefined;
  const bornesSerie = bornesReps(currentExercise.reps);
  const repsSerie = bornesSerie ? (repsFaites[currentExercise.name] ?? bornesSerie.haut) : 0;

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
        <p className="hud-lbl" style={{ color: '#a07840', fontSize: 12 }}>{activeContent?.title}</p>
        <p className="hud-num m-0 mt-1" style={{ fontSize: 20, color: '#f0f2fa' }}>{formatClock(elapsed)}</p>
      </div>
      <div className="flex gap-2">
        {voixDisponible() && (
          <button onClick={() => setPrefsSon({ voix: !prefsSon.voix })} className="hud-icon-btn" aria-label="Annonces à voix haute pendant le repos" aria-pressed={prefsSon.voix} title={prefsSon.voix ? 'Couper la voix' : 'Activer la voix'}>
            {prefsSon.voix ? <Megaphone className="w-[18px] h-[18px]" /> : <MegaphoneOff className="w-[18px] h-[18px]" style={{ color: '#8d90ad' }} />}
          </button>
        )}
        <button onClick={() => setSoundOn(s => !s)} className="hud-icon-btn" aria-label={soundOn ? 'Couper le son' : 'Activer le son'} aria-pressed={!soundOn}>
          {soundOn ? <Volume2 className="w-[18px] h-[18px]" /> : <VolumeX className="w-[18px] h-[18px]" style={{ color: '#8d90ad' }} />}
        </button>
      </div>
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
    const chargeProchaine = nextWork?.warmup ? nextWork.warmup.kg : charges[exercises[prochainIdx]?.name];
    const precedente = phases[phaseIndex - 1];
    const apresVraieSerie = precedente?.kind === 'work' && !precedente.warmup && !!dernierSet && dernierSet.exerciseIndex === precedente.exerciseIndex && precedente.side !== 1;
    // Autorégulation : charge de la série suivante du même exercice, d'après
    // les répétitions faites et le ressenti de celle-ci.
    const exDernier = dernierSet ? exercises[dernierSet.exerciseIndex] : undefined;
    const nomAjuste = exDernier?.name;
    const bornesDernier = exDernier ? bornesReps(exDernier.reps) : null;
    const ajustementBrut = apresVraieSerie && isTraining && dernierSet && nomAjuste && nextWork && !nextWork.warmup && nextWork.exerciseIndex === dernierSet.exerciseIndex
      ? ajusterSerieSuivante({ kg: dernierSet.weight, repsFaites: dernierSet.reps ?? null, repsBas: bornesDernier?.bas ?? null, repsHaut: bornesDernier?.haut ?? null, ressenti: dernierSet.ressenti, palier: objectifs[nomAjuste]?.palier })
      : null;
    const plafondDernier = nomAjuste ? plafondPour(nomAjuste, plafonds) : null;
    const ajustement = ajustementBrut && plafondDernier && ajustementBrut.kg > plafondDernier.max_kg ? null : ajustementBrut;
    return (
      <div className="max-w-md mx-auto flex flex-col gap-4 animate-fade-in" style={{ background: flash ? 'rgba(200,160,96,0.04)' : undefined }}>
        {topBar}
        {progression}
        <div className="text-center mt-2">
          <p className="hud-lbl" style={{ color: '#e0c080' }}>Repos</p>
          {apresVraieSerie && dernierSet && (
            <p className="m-0 mt-2 text-[13px]" style={{ color: '#a4a7c2' }}>
              Série {setsDeLExercice} validée{dernierSet.weight ? ` : ${formatKg(dernierSet.weight)} kg` : ''}
            </p>
          )}
          {precedente?.kind === 'work' && precedente.warmup && (
            <p className="m-0 mt-2 text-[13px]" style={{ color: '#a4a7c2' }}>Échauffement {precedente.setNumber} sur {precedente.totalSets} fait</p>
          )}
        </div>
        {apresVraieSerie && isTraining && choixRessenti}
        {ajustement && nomAjuste && (
          charges[nomAjuste] === ajustement.kg
            ? <p className="m-0 text-center text-[13px]" role="status" style={{ color: '#4de8ff' }}>Série suivante à {formatKg(ajustement.kg)} kg.</p>
            : (
              <div className="flex items-center justify-between gap-3 p-3 rounded" style={{ border: '1px solid #00586f', background: '#0a141a' }}>
                <p className="m-0 text-[13px]" style={{ color: '#c0c2d8' }}>{ajustement.raison}</p>
                <button onClick={() => setCharges(c => ({ ...c, [nomAjuste]: ajustement.kg }))} className="hud-btn-ghost flex-shrink-0" style={{ padding: '10px 12px', fontSize: 13, minHeight: 44 }}>
                  Passer à {formatKg(ajustement.kg)} kg
                </button>
              </div>
            )
        )}
        <div className="flex justify-center">
          <svg width="280" height="280" viewBox="0 0 280 280" role="timer" aria-live="off" aria-label={`Repos : ${formatClock(secondsLeft)} restant sur ${formatClock(restTotal)}`} style={{ maxWidth: '100%' }}>
            <circle cx="140" cy="140" r="128" fill="none" stroke="#3a3220" strokeWidth="1" strokeDasharray="2 6" />
            <circle cx="140" cy="140" r={r} fill="none" stroke="#1d1a13" strokeWidth="12" />
            <circle cx="140" cy="140" r={r} fill="none" stroke="#c8a060" strokeWidth="12" strokeLinecap="round"
              strokeDasharray={`${(c * pct).toFixed(1)} ${c.toFixed(1)}`} transform="rotate(-90 140 140)"
              style={{ transition: 'stroke-dasharray 0.9s linear' }} />
            <path d="M140 44 L148 62 L140 58 L132 62 Z" fill="#c8a060" />
            <text x="140" y="158" textAnchor="middle" fontFamily="Rajdhani, Inter, sans-serif" fontWeight="700" fontSize="76" fill="#f0f2fa">{formatClock(secondsLeft)}</text>
            <text x="140" y="190" textAnchor="middle" fontFamily="Inter, sans-serif" fontWeight="600" fontSize="13" fill="#8d90ad">
              {paused ? 'en pause' : `sur ${formatClock(restTotal)}`}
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
              <p className="hud-lbl" style={{ color: '#4de8ff', fontSize: 12 }}>
                {nextWork.warmup ? `Échauffement ${nextWork.setNumber} sur ${nextWork.totalSets}` : nextWork.exerciseIndex === phase.exerciseIndex ? `Série ${nextWork.setNumber} sur ${nextWork.totalSets}` : 'Exercice suivant'}
              </p>
              <p className="font-display m-0 mt-1.5 truncate" style={{ fontSize: 16, fontWeight: 700, color: '#f0f2fa' }}>{nomExercice(prochainEx.name)}</p>
              <p className="m-0 mt-1 text-xs" style={{ color: '#a4a7c2' }}>
                {nextWork.warmup ? `${nextWork.warmup.reps}` : formatReps(prochainEx.reps)}{nextWork.warmup || getExerciseTimerPlan(prochainEx.reps).kind === 'reps' ? ' reps' : ''}
                {chargeProchaine ? ` à ${formatKg(chargeProchaine)} kg` : ''}
                {!nextWork.warmup && rirCourt(prochainEx.intensite) ? `, ${rirCourt(prochainEx.intensite)} reps en réserve` : ''}
              </p>
            </div>
          </div>
        )}
        {nextWork && !nextWork.warmup && nextWork.exerciseIndex === phase.exerciseIndex && (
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
        <p className="hud-lbl absolute" style={{ top: 14, left: 16, color: '#4de8ff', fontSize: 12 }}>
          Exercice {phase.exerciseIndex + 1} / {exercises.length}
          {phase.kind === 'work' && phase.groupe && <span style={{ color: '#e0c080' }}>{enchainement === 'circuit' ? `, circuit, tour ${phase.setNumber}` : `, superset ${phase.groupe.lettre}${phase.groupe.position}`}</span>}
        </p>
        <div className="py-8">
          <ExerciseCoach exerciseName={currentExercise.name} size={190} />
        </div>
      </div>

      <Meander height={12} />
      <div>
        <div className="flex items-start justify-between gap-3">
          <h1 className="font-display m-0" style={{ fontSize: 26, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>{nomExercice(currentExercise.name)}</h1>
          {isTraining && peutRemplacer && (
            <button onClick={() => setChoixRemplacement(v => !v)} className="hud-icon-btn flex-shrink-0" aria-expanded={choixRemplacement} aria-label="Remplacer cet exercice" title="Machine prise, douleur : remplacer cet exercice">
              <Repeat className="w-4 h-4" />
            </button>
          )}
        </div>
        {pointsConsigne.length > 0 && (
          <ul className="m-0 mt-2 pl-4 flex flex-col gap-1 text-[13px]" style={{ color: '#a4a7c2', listStyle: 'disc' }}>
            {pointsConsigne.map((p, i) => <li key={i}>{p}</li>)}
          </ul>
        )}
        {choixRemplacement && peutRemplacer && (
          <div className="mt-3 p-3 rounded flex flex-col gap-2" style={{ background: '#0c0e15', border: '1px solid #2a3145' }}>
            <p className="m-0 text-xs" style={{ color: '#a4a7c2' }}>
              Remplacer{materiel ? ' avec ton matériel' : ''} :
            </p>
            {programmeId && (
              <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: '#c0c2d8', minHeight: 32 }}>
                <input type="checkbox" checked={pourToujours} onChange={e => setPourToujours(e.target.checked)} />
                Pour toutes les séances du programme, pas seulement aujourd'hui
              </label>
            )}
            {optionsCourantes.length === 0 ? (
              <p className="m-0 text-xs" style={{ color: '#8083a9' }}>Pas d'équivalent connu pour cet exercice.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {optionsCourantes.map(o => (
                  <button key={o} className="px-2.5 py-1.5 rounded text-xs font-semibold" style={{ border: '1px solid #2a3145', color: '#4de8ff', background: '#10121a' }}
                    onClick={() => {
                      setRemplacements(r => ({ ...r, [phase.exerciseIndex]: o }));
                      setChoixRemplacement(false);
                      if (pourToujours) void remplacerDansProgramme(nomPrevu, o);
                    }}>
                    {nomExercice(o)}
                  </button>
                ))}
              </div>
            )}
            {remplacements[phase.exerciseIndex] && (
              <button className="text-xs self-start" style={{ color: '#8083a9', textDecoration: 'underline' }}
                onClick={() => { setRemplacements(r => { const n = { ...r }; delete n[phase.exerciseIndex]; return n; }); setChoixRemplacement(false); }}>
                Revenir à l'exercice prévu
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded p-3" style={{ background: '#10121a', border: '1px solid #1f2535' }}>
          <p className="hud-lbl" style={{ fontSize: 12, color: echauffe ? '#e0c080' : undefined }}>{echauffe ? 'Échauffement' : phase.timer.kind === 'continuous' ? 'Round' : 'Série'}</p>
          <p className="hud-num m-0 mt-2" style={{ fontSize: 30, color: '#f0f2fa' }}>
            {phase.setNumber}<span style={{ fontSize: 18, color: '#8d90ad' }}>/{phase.totalSets}</span>
          </p>
          {phase.side && <p className="m-0 mt-1 text-xs" style={{ color: '#8d90ad' }}>côté {phase.side}</p>}
        </div>
        <div className="rounded p-3" style={{ background: '#10121a', border: '1px solid #1f2535' }}>
          <p className="hud-lbl" style={{ fontSize: 12 }}>{isTimedWork ? 'Temps' : 'Reps'}</p>
          <p className="hud-num m-0 mt-2" style={{ fontSize: 30, color: isTimedWork ? '#4de8ff' : '#f0f2fa' }}>
            {isTimedWork ? formatClock(secondsLeft) : echauffe ? echauffe.reps : formatReps(currentExercise.reps)}
          </p>
        </div>
        <div className="rounded p-3" style={{ background: '#10121a', border: '1px solid #1f2535' }}>
          <p className="hud-lbl" style={{ fontSize: 12 }}>{echauffe ? 'Charge' : 'Reps en réserve'}</p>
          <p className="hud-num m-0 mt-2" style={{ fontSize: echauffe ? 26 : 30, color: echauffe ? '#e0c080' : rir ? '#4de8ff' : '#8d90ad' }}>{echauffe ? `${formatKg(echauffe.kg)} kg` : rir ?? '—'}</p>
        </div>
      </div>

      {echauffe && (
        <p className="m-0 text-xs" style={{ color: '#a4a7c2' }}>
          Montée en charge, sans fatigue : {echauffe.reps} reps tranquilles à {Math.round(echauffe.pct * 100)} % de ta charge de travail ({formatKg(charges[currentExercise.name] ?? null)} kg).
        </p>
      )}

      {avecCharge && !echauffe && (
        <div className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded" style={{ border: '1px solid #3a3220', background: '#0f1119' }}>
          <div className="min-w-0">
            <p className="hud-lbl" style={{ color: '#a07840', fontSize: 12 }}>Charge (kg)</p>
            <p className="m-0 mt-1.5 text-xs" style={{ color: '#a4a7c2' }}>
              {objectifs[currentExercise.name] && !allegee
                ? objectifs[currentExercise.name].raison
                : dernier?.weight ? `la dernière fois : ${formatKg(dernier.weight)} kg` : 'première fois : note ta charge'}
            </p>
            {user && !formPlafond && (() => {
              const pl = plafondPour(currentExercise.name, plafonds);
              return (
                <button onClick={() => setFormPlafond(true)} className="mt-1.5 text-xs underline" style={{ color: '#8d90ad', minHeight: 32 }}>
                  {pl ? `Plafond : ${formatKg(pl.max_kg)} kg${pl.scope === 'materiel' ? ` (${MATERIEL_PLAFONNABLE[pl.key]})` : ''}. Modifier` : 'Je ne peux pas monter plus'}
                </button>
              );
            })()}
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => changerCharge(currentExercise.name, -2.5)} className="hud-icon-btn hud-icon-btn-lg" aria-label="Retirer 2,5 kg"><Minus className="w-5 h-5" /></button>
            <input
              value={formatKg(charges[currentExercise.name] ?? null)}
              onChange={e => saisirCharge(currentExercise.name, e.target.value)}
              inputMode="decimal"
              enterKeyHint="done"
              onFocus={e => e.currentTarget.select()}
              placeholder="0"
              aria-label="Charge en kilos"
              className="hud-num text-center bg-transparent rounded"
              style={{ width: 70, fontSize: 26, color: '#f0f2fa' }}
            />
            <button onClick={() => changerCharge(currentExercise.name, 2.5)} className="hud-icon-btn hud-icon-btn-lg" aria-label="Ajouter 2,5 kg"><Plus className="w-5 h-5" /></button>
          </div>
        </div>
      )}

      {avecCharge && !echauffe && formPlafond && user && (
        <PlafondForm userId={user.id} exercice={currentExercise.name} kgActuel={charges[currentExercise.name] ?? null}
          onAnnuler={() => setFormPlafond(false)}
          onEnregistre={p => {
            const liste = [...plafonds.filter(x => !(x.scope === p.scope && x.key === p.key)), p];
            setPlafonds(liste);
            setFormPlafond(false);
            // Objectifs et charges du jour recalculés avec le nouveau plafond.
            setObjectifs(prev => {
              const next = { ...prev };
              for (const ex of exercises) {
                const o = prev[ex.name];
                if (o) next[ex.name] = appliquerPlafond(o, plafondPour(ex.name, liste), derniers[ex.name]?.historique ?? [], bornesReps(ex.reps)?.haut ?? null);
              }
              return next;
            });
            setCharges(prev => {
              const next = { ...prev };
              for (const ex of exercises) {
                const pl = plafondPour(ex.name, liste);
                if (pl && (next[ex.name] ?? 0) > pl.max_kg) next[ex.name] = pl.max_kg;
              }
              return next;
            });
          }} />
      )}

      {isRepsWork && !echauffe && isTraining && bornesSerie && (
        <div className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded" style={{ border: '1px solid #1f2535', background: '#0f1119' }}>
          <div className="min-w-0">
            <p className="hud-lbl" style={{ fontSize: 12 }}>Répétitions faites</p>
            <p className="m-0 mt-1.5 text-xs" style={{ color: '#a4a7c2' }}>
              objectif {formatReps(currentExercise.reps)}{repsSerie < bornesSerie.bas ? ' : charge à baisser la prochaine fois' : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setRepsFaites(r => ({ ...r, [currentExercise.name]: Math.max(0, repsSerie - 1) }))} className="hud-icon-btn hud-icon-btn-lg" aria-label="Une répétition de moins"><Minus className="w-5 h-5" /></button>
            <span className="hud-num text-center" style={{ width: 52, fontSize: 26, color: repsSerie < bornesSerie.bas ? '#e0a060' : '#f0f2fa' }} aria-live="polite">{repsSerie}</span>
            <button onClick={() => setRepsFaites(r => ({ ...r, [currentExercise.name]: Math.min(99, repsSerie + 1) }))} className="hud-icon-btn hud-icon-btn-lg" aria-label="Une répétition de plus"><Plus className="w-5 h-5" /></button>
          </div>
        </div>
      )}

      {isRepsWork && !echauffe && (
        <div className="flex items-center justify-between gap-2.5 flex-wrap">
          <p className="m-0 text-xs flex items-center gap-1.5" style={{ color: '#a4a7c2' }} id="tempo-lbl">
            <Metronome className="w-4 h-4" aria-hidden="true" /> Bips de tempo
          </p>
          <div role="radiogroup" aria-labelledby="tempo-lbl" className="flex gap-1">
            {TEMPOS.map(t => {
              const actif = prefsSon.tempo === t.v;
              return (
                <button key={t.v} role="radio" aria-checked={actif} title={t.aide} onClick={() => setPrefsSon({ tempo: t.v })}
                  className="text-xs rounded" style={{ minHeight: 36, padding: '0 10px', border: `1px solid ${actif ? '#00586f' : '#1f2535'}`, background: actif ? '#062a36' : 'transparent', color: actif ? '#4de8ff' : '#a4a7c2' }}>
                  {t.label}
                </button>
              );
            })}
          </div>
          {prefsSon.tempo !== 'aucun' && !soundOn && <p className="m-0 w-full text-xs" style={{ color: '#e0a060' }}>Le son est coupé : active-le en haut pour entendre les bips.</p>}
        </div>
      )}

      {/* La dernière fois, série par série : on sait tout de suite quoi
          battre sur la série en cours (elle est mise en évidence). */}
      {isTraining && !echauffe && derniereSeance?.series && derniereSeance.series.length > 0 && (
        <div className="px-3 py-2.5 rounded" style={{ border: '1px solid #1f2535' }}>
          <p className="m-0 text-xs" style={{ color: '#a4a7c2' }}>
            La dernière fois, {new Date(derniereSeance.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' })}
          </p>
          <ol className="m-0 mt-1.5 p-0 flex flex-wrap gap-x-3 gap-y-1 list-none">
            {derniereSeance.series.map((x, i) => (
              <li key={i} className="hud-num text-sm"
                style={{ color: i === serieEnCours ? '#f0f2fa' : '#8d90ad', fontWeight: i === serieEnCours ? 700 : 400 }}
                aria-current={i === serieEnCours ? 'step' : undefined}>
                {x.kg ? `${formatKg(x.kg)} kg` : 'PDC'}{typeof x.reps === 'number' ? ` × ${x.reps}` : ''}
              </li>
            ))}
          </ol>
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
              ? <>Ensuite : <span className="font-semibold" style={{ color: '#c0c2d8' }}>{nomExercice(prochainEx.name)}, {Math.max(1, prochainEx.sets)} × {formatReps(prochainEx.reps)}</span></>
              : !nextWork ? 'Dernière série de la séance' : echauffe ? (phase.setNumber < phase.totalSets ? `Encore ${phase.totalSets - phase.setNumber} série${phase.totalSets - phase.setNumber > 1 ? 's' : ''} d'échauffement` : 'Ensuite : les séries de travail') : `Encore ${phase.totalSets - phase.setNumber} série${phase.totalSets - phase.setNumber > 1 ? 's' : ''} après celle-ci`}
          </p>
          <button onClick={handleSkip} className="hud-icon-btn" aria-label="Passer à l'étape suivante sans la valider"><SkipForward className="w-4 h-4" /></button>
        </div>
      </div>
    </div>
  );
}
