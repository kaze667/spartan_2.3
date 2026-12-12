import { useState, useCallback, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import { Plus, Zap, CircleAlert as AlertCircle, Clock, Dumbbell, Calendar, TrendingUp, TrendingDown, Flag } from 'lucide-react';
import { reportExercise } from '../lib/exerciseFeedback';
import { recordWorkoutAndCheckAchievements, checkPersonalRecords, formatBadgeUnlockedMessage } from '../lib/achievements';
import type { Semaine } from '../lib/programTemplates';
import { seanceEffective } from '../lib/seancesManquees';
import { chargerDeplacements } from '../lib/seancesManqueesDonnees';
import { suggestNextWeight, detectStagnation, type TodaysSession } from '../lib/workoutIntegration';
import { todayISO } from '../lib/mealLog';
import { useOnlineStatus } from '../lib/useOnlineStatus';
import { pickEncouragement, contextFromStreak } from '../lib/encouragement';
import ExercisePictogram from '../components/ExercisePictogram';
import { dateLocale } from '../lib/dates';
import { nomExercice } from '../lib/nomExercice';

interface LigneSeance {
  exercise_name: string;
  weight_kg: string;
  reps_done: string;
  rpe: string; // '' (non renseigné) or '1'..'10'
  notes: string;
  completed: boolean;
  fromProgram: boolean;
  target_sets?: number;
  target_reps?: string;
  suggestionText?: string;
  stagnant?: boolean;
}

const EXERCICES_SUGGERES = [
  'Développé Couché', 'Squat Barre', 'Soulevé de Terre', 'Traction Pronation',
  'Tirage Horizontal', 'Développé Militaire', 'Leg Press', 'Curl Barre',
  'Dips', 'Fentes Marchées',
];

const ligneVide = (): LigneSeance => ({
  exercise_name: '', weight_kg: '', reps_done: '', rpe: '', notes: '',
  completed: false, fromProgram: false,
});

// A localStorage-backed draft, scoped to the user and the current day, so a
// dropped connection or a closed tab mid-séance doesn't lose what's already
// been typed in. Deliberately day-scoped (not persisted indefinitely) so a
// stale draft from a previous session never silently resurfaces days later.
function draftKey(userId: string): string {
  return `spartan-workout-draft:${userId}:${todayISO()}`;
}

function hasDraftContent(lignes: LigneSeance[]): boolean {
  return lignes.some(l => l.weight_kg || l.reps_done || l.rpe || l.notes || l.completed);
}

function readDraft(userId: string): LigneSeance[] | null {
  try {
    const raw = localStorage.getItem(draftKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed as LigneSeance[];
  } catch {
    return null; // corrupted/unexpected content — just ignore it, never crash the page over a draft
  }
}

function clearDraft(userId: string): void {
  try {
    localStorage.removeItem(draftKey(userId));
  } catch {
    // non-critical
  }
}

function valider(lignes: LigneSeance[]): string | null {
  for (const l of lignes) {
    if (!l.exercise_name.trim()) return 'Le nom de l\'exercice est requis.';
    if (l.exercise_name.trim().length > 100) return 'Nom trop long (100 caractères max).';
    if (l.weight_kg && (isNaN(parseFloat(l.weight_kg)) || parseFloat(l.weight_kg) < 0)) {
      return 'Le poids doit être un nombre positif.';
    }
    if (l.weight_kg && parseFloat(l.weight_kg) > 1000) return 'Poids irréaliste (max 1000 kg).';
  }
  return null;
}

export default function WorkoutPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();
  const [lignes, setLignes] = useState<LigneSeance[]>([ligneVide()]);
  const [loading, setLoading] = useState(false);
  const [loadingProgramme, setLoadingProgramme] = useState(true);
  const [erreur, setErreur] = useState('');
  const [signalementIdx, setSignalementIdx] = useState<number | null>(null);
  const [signalementRaison, setSignalementRaison] = useState('');
  const [signalementEnvoi, setSignalementEnvoi] = useState(false);
  const [programmeId, setProgrammeId] = useState<string | null>(null);
  const [todaysSession, setTodaysSession] = useState<TodaysSession | null>(null);
  const [timerActif, setTimerActif] = useState(false);
  const [timerRestant, setTimerRestant] = useState(0);
  const [timerDuree, setTimerDuree] = useState(90);
  const timerIdRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Clear any running interval if the user navigates away mid-timer —
  // otherwise the setInterval keeps firing every second in the background
  // indefinitely (it was previously only ever cleared from inside its own
  // callback when it reached 0, never on unmount).
  useEffect(() => {
    return () => {
      if (timerIdRef.current) clearInterval(timerIdRef.current);
    };
  }, []);

  // Pulls today's scheduled session from the active program (if any) and
  // pre-fills the form with it, including a progressive-load suggestion
  // based on the last time each exercise was logged. Falls back to a blank
  // free-text row — exactly the previous behaviour — when there's no active
  // program, or today happens to be a rest day in it.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    (async () => {
      setLoadingProgramme(true);
      try {
        const { data: programme } = await supabase
          .from('training_programs')
          .select('id, program_data, duration_weeks, created_at')
          .eq('user_id', user.id)
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();

        if (cancelled) return;

        const weeks: Semaine[] = programme?.program_data?.weeks ?? [];
        const session = programme && weeks.length > 0
          ? seanceEffective({ weeks, duration_weeks: programme.duration_weeks, created_at: programme.created_at }, new Date(), await chargerDeplacements(user.id))
          : null;

        if (!session) {
          setProgrammeId(null);
          setTodaysSession(null);
          const draft = readDraft(user.id);
          setLignes(draft ?? [ligneVide()]);
          if (draft) showToast('Brouillon de séance restauré depuis ta dernière visite aujourd\'hui.', 'info');
          return;
        }

        setProgrammeId(programme!.id);
        setTodaysSession(session);

        const names = session.session.exercises.map(ex => ex.name);
        const { data: lastLogs } = await supabase
          .from('exercise_performances')
          .select('exercise_name, weight_kg, sets_data, training_date')
          .eq('user_id', user.id)
          .in('exercise_name', names)
          .order('training_date', { ascending: false });

        if (cancelled) return;

        const lastLogByName = new Map<string, { weight_kg: number | null; rpe: number | null }>();
        const historyByName = new Map<string, { training_date: string; weight_kg: number | null }[]>();
        for (const log of lastLogs ?? []) {
          if (!lastLogByName.has(log.exercise_name)) {
            const rpe = log.sets_data && typeof log.sets_data === 'object' && 'rpe' in log.sets_data
              ? (log.sets_data as { rpe: number | null }).rpe
              : null;
            lastLogByName.set(log.exercise_name, { weight_kg: log.weight_kg, rpe });
          }
          const history = historyByName.get(log.exercise_name) ?? [];
          history.push({ training_date: log.training_date, weight_kg: log.weight_kg });
          historyByName.set(log.exercise_name, history);
        }

        const rows: LigneSeance[] = session.session.exercises.map(ex => {
          const last = lastLogByName.get(ex.name);
          const suggestion = last ? suggestNextWeight(last.weight_kg, last.rpe) : { suggestedKg: null, rationale: '' };
          return {
            exercise_name: ex.name,
            weight_kg: suggestion.suggestedKg !== null ? String(suggestion.suggestedKg) : '',
            reps_done: '',
            rpe: '',
            notes: '',
            completed: false,
            fromProgram: true,
            target_sets: ex.sets,
            target_reps: ex.reps,
            suggestionText: suggestion.rationale,
            stagnant: detectStagnation(historyByName.get(ex.name) ?? []),
          };
        });

        const draft = readDraft(user.id);
        setLignes(draft ?? (rows.length > 0 ? rows : [ligneVide()]));
        if (draft) showToast('Brouillon de séance restauré depuis ta dernière visite aujourd\'hui.', 'info');
      } catch {
        // Non-critical: silently fall back to the free-text form rather
        // than blocking the whole page over a program-linking hiccup.
        setProgrammeId(null);
        setTodaysSession(null);
      } finally {
        if (!cancelled) setLoadingProgramme(false);
      }
    })();

    return () => { cancelled = true; };
  }, [user]);

  // Debounced draft auto-save: only writes when there's actual input (never
  // persists the blank auto-filled prefill), and only after loading has
  // finished (so the prefill itself doesn't get mistaken for a draft write).
  useEffect(() => {
    if (!user || loadingProgramme) return;
    const timeout = window.setTimeout(() => {
      try {
        if (hasDraftContent(lignes)) {
          localStorage.setItem(draftKey(user.id), JSON.stringify(lignes));
        } else {
          clearDraft(user.id);
        }
      } catch {
        // non-critical: e.g. storage quota/private-browsing restrictions
      }
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [lignes, user, loadingProgramme]);

  const mettreAJourLigne = (idx: number, champ: keyof LigneSeance, val: string | boolean) => {
    setLignes(prev => prev.map((l, i) => i === idx ? { ...l, [champ]: val } : l));
  };

  const ajouterLigne = () => setLignes(prev => [...prev, ligneVide()]);
  const supprimerLigne = (idx: number) => {
    if (lignes.length === 1) return;
    setLignes(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSignalerExercice = async (exerciseName: string) => {
    if (!user) return;
    setSignalementEnvoi(true);
    try {
      await reportExercise(user.id, exerciseName, signalementRaison);
      showToast(`"${exerciseName}" signalé. Merci, ça aide à améliorer les adaptations.`, 'success');
      setSignalementIdx(null);
      setSignalementRaison('');
    } catch {
      showToast("Le signalement n'a pas pu être envoyé. Réessaie dans un instant.", 'error');
    } finally {
      setSignalementEnvoi(false);
    }
  };

  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const err = valider(lignes);
    if (err) { setErreur(err); return; }

    const lignesRenseignees = lignes.filter(l => l.exercise_name.trim());
    if (lignesRenseignees.length === 0) return;

    setLoading(true);
    setErreur('');
    try {
      const date = dateLocale();

      // Snapshot each exercise's best-ever weight BEFORE inserting today's
      // rows — this is the only point where "before" and "after" are still
      // distinguishable, since the new rows are about to join the same table.
      const nomsAvecPoids = [...new Set(
        lignesRenseignees.filter(l => l.weight_kg).map(l => l.exercise_name.trim())
      )];
      const recordsAnterieurs = new Map<string, number>();
      if (nomsAvecPoids.length > 0) {
        const { data: historique } = await supabase
          .from('exercise_performances')
          .select('exercise_name, weight_kg')
          .eq('user_id', user.id)
          .in('exercise_name', nomsAvecPoids)
          .not('weight_kg', 'is', null);
        for (const row of historique ?? []) {
          const actuel = recordsAnterieurs.get(row.exercise_name) ?? 0;
          if ((row.weight_kg ?? 0) > actuel) recordsAnterieurs.set(row.exercise_name, row.weight_kg);
        }
      }

      const enregistrements = lignesRenseignees.map(l => ({
        user_id: user.id,
        exercise_name: l.exercise_name.trim().slice(0, 100),
        weight_kg: l.weight_kg ? parseFloat(l.weight_kg) : null,
        sets_reps: l.reps_done.trim() || (l.fromProgram && l.target_sets && l.target_reps ? `${l.target_sets}×${l.target_reps}` : null),
        training_date: date,
        notes: l.notes.trim().slice(0, 500) || null,
        program_id: l.fromProgram ? programmeId : null,
        week_number: l.fromProgram ? todaysSession?.weekNumber ?? null : null,
        session_day: l.fromProgram ? todaysSession?.session.day ?? null : null,
        target_sets: l.fromProgram ? l.target_sets ?? null : null,
        target_reps: l.fromProgram ? l.target_reps ?? null : null,
        sets_data: (l.rpe || l.completed) ? { rpe: l.rpe ? parseInt(l.rpe) : null, completed: l.completed } : null,
      }));

      const { error } = await supabase.from('exercise_performances').insert(enregistrements);
      if (error) throw error;

      // Awaited (not fire-and-forget) specifically because the fresh
      // streak data is what makes the encouragement message below actually
      // fit the moment — right after logging is the most meaningful time
      // to notice "you're 7 days in a row" or "welcome back", not just a
      // generic "nice session" every single time regardless of context.
      const { unlockedBadges, streak } = await recordWorkoutAndCheckAchievements(user.id);
      unlockedBadges.forEach(badge => showToast(formatBadgeUnlockedMessage(badge), 'success'));

      // A new record requires an actual prior entry to beat — the very
      // first time an exercise is ever logged isn't a "record" yet, just a
      // starting point.
      const nouveauxRecords = enregistrements
        .filter(e => e.weight_kg !== null && recordsAnterieurs.has(e.exercise_name) && e.weight_kg! > recordsAnterieurs.get(e.exercise_name)!)
        .map(e => e.exercise_name);
      if (nouveauxRecords.length > 0) {
        checkPersonalRecords(user.id, nouveauxRecords).then(unlocked => {
          unlocked.forEach(badge => showToast(formatBadgeUnlockedMessage(badge), 'success'));
        }); // fire-and-forget, non-critical
      }

      setLignes(todaysSession ? lignes.map(l => ({ ...l, weight_kg: l.weight_kg, reps_done: '', rpe: '', notes: '', completed: false })) : [ligneVide()]);
      clearDraft(user.id);
      const context = contextFromStreak(streak, todayISO());
      const message = pickEncouragement(context, user.id);
      showToast(`Séance enregistrée avec succès ! ${message}`, 'success');
    } catch {
      showToast('L\'enregistrement a échoué. Vérifie ta connexion et réessaie.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, lignes, programmeId, todaysSession, showToast]);

  const demarrerTimer = useCallback(() => {
    if (timerIdRef.current) clearInterval(timerIdRef.current);
    setTimerRestant(timerDuree);
    setTimerActif(true);
    const id = setInterval(() => {
      setTimerRestant(prev => {
        if (prev <= 1) { clearInterval(id); setTimerActif(false); return 0; }
        return prev - 1;
      });
    }, 1000);
    timerIdRef.current = id;
  }, [timerDuree]);

  return (
    <div className="space-y-6 animate-fade-in">
      <h1 className="font-display m-0" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>
        Enregistrer une séance
      </h1>

      {/* Séance du jour issue du programme, ou rappel qu'aucune séance n'est prévue */}
      {loadingProgramme && <div className="card animate-pulse h-20" />}
      {!loadingProgramme && todaysSession && (
        <div className="card" style={{ borderColor: 'rgba(0,200,255,0.25)' }}>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4" style={{ color: '#4de8ff' }} />
            <p className="text-sm font-bold" style={{ color: '#c0c2d8' }}>
              Séance du jour : {todaysSession.session.session_type}, semaine {todaysSession.weekNumber}
            </p>
          </div>
          <p className="text-xs mt-1" style={{ color: '#8083a9' }}>
            Reprise de ton programme. Ajuste le poids, les répétitions faites et ton ressenti pour chaque exercice.
          </p>
        </div>
      )}
      {!loadingProgramme && !todaysSession && (
        <div className="card">
          <p className="text-sm" style={{ color: '#8083a9' }}>
            Aucune séance prévue aujourd'hui. Tu peux quand même noter un entraînement libre ci-dessous.
          </p>
        </div>
      )}

      {/* Timer de repos */}
      <div className="card">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4" style={{ color: '#c8a060' }} />
            <p className="text-sm font-semibold" style={{ color: '#c0c2d8' }}>Minuterie de repos</p>
          </div>
          <div className="flex items-center gap-2" role="group" aria-label="Durée de la minuterie">
            {[60, 90, 120, 180].map(sec => (
              <button
                key={sec}
                type="button"
                aria-pressed={timerDuree === sec}
                onClick={() => setTimerDuree(sec)}
                className="px-2 py-1 rounded text-xs font-semibold transition-all"
                style={{
                  background: timerDuree === sec ? 'rgba(0,200,255,0.14)' : 'rgba(255,255,255,0.04)',
                  border: timerDuree === sec ? '1px solid rgba(0,200,255,0.30)' : '1px solid rgba(255,255,255,0.07)',
                  color: timerDuree === sec ? '#4de8ff' : '#8083a9',
                }}
              >
                {sec}s
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-3xl font-black" style={{ color: timerActif ? '#4de8ff' : '#8d90ad', fontVariantNumeric: 'tabular-nums' }}>
            {timerActif ? `${timerRestant}s` : `${timerDuree}s`}
          </div>
          <button onClick={demarrerTimer} disabled={timerActif} className="btn-steel text-sm" style={{ opacity: timerActif ? 0.5 : 1 }}>
            {timerActif ? 'En cours...' : 'Démarrer'}
          </button>
        </div>
        {timerActif && (
          <div className="mt-2 h-1.5 rounded-full" style={{ background: 'rgba(255,255,255,0.05)' }}>
            <div
              className="h-full rounded-full transition-all duration-1000"
              style={{
                background: 'linear-gradient(90deg, #00c8ff, #c8a060)',
                width: `${(timerRestant / timerDuree) * 100}%`,
              }}
            />
          </div>
        )}
      </div>

      {/* Formulaire */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {erreur && (
          <div role="alert" className="flex items-center gap-2 p-3 rounded-xl text-sm" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {erreur}
          </div>
        )}

        {lignes.map((ligne, idx) => (
          <div key={idx} className="card space-y-3" style={ligne.completed ? { borderColor: 'rgba(0,200,255,0.30)' } : undefined}>
            <div className="flex items-center gap-2 mb-1">
              {ligne.fromProgram && (
                <ExercisePictogram exerciseName={ligne.exercise_name} size={52} style={{ color: '#00c8ff', flexShrink: 0 }} />
              )}
              <Dumbbell className="w-4 h-4" style={{ color: '#00c8ff' }} />
              <span className="text-sm font-semibold" style={{ color: '#c0c2d8' }}>
                {ligne.fromProgram ? ligne.exercise_name : `Exercice ${idx + 1}`}
              </span>
              {ligne.fromProgram && ligne.target_sets && ligne.target_reps && (
                <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: 'rgba(200,160,96,0.10)', color: '#c8a060' }}>
                  Objectif : {ligne.target_sets}×{ligne.target_reps}
                </span>
              )}
              {ligne.stagnant && (
                <span
                  className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full"
                  style={{ background: 'rgba(255, 160, 60, 0.10)', color: '#ffa03c' }}
                  title="Pas de hausse de charge sur tes 3 dernières séances pour cet exercice. Une semaine allégée ou une variante peut relancer la progression."
                >
                  <TrendingDown className="w-3 h-3" />
                  Plateau détecté
                </span>
              )}
              {ligne.fromProgram && (
                <button
                  type="button"
                  onClick={() => { setSignalementIdx(signalementIdx === idx ? null : idx); setSignalementRaison(''); }}
                  className="flex items-center gap-1 text-xs px-1.5 py-0.5 rounded"
                  style={{ color: '#8083a9' }}
                  aria-expanded={signalementIdx === idx}
                  title="Signaler cet exercice comme inadapté"
                >
                  <Flag className="w-3 h-3" />
                </button>
              )}
              <label className="ml-auto flex items-center gap-1.5 text-xs cursor-pointer select-none" style={{ color: ligne.completed ? '#4de8ff' : '#8083a9' }}>
                <input
                  type="checkbox"
                  checked={ligne.completed}
                  onChange={e => mettreAJourLigne(idx, 'completed', e.target.checked)}
                  className="w-3.5 h-3.5"
                />
                Fait
              </label>
              {!ligne.fromProgram && lignes.length > 1 && (
                <button type="button" onClick={() => supprimerLigne(idx)} className="text-xs" style={{ color: '#8083a9' }}
                  onMouseEnter={e => (e.currentTarget.style.color = '#c8a060')}
                  onMouseLeave={e => (e.currentTarget.style.color = '#8083a9')}>
                  Supprimer
                </button>
              )}
            </div>

            {signalementIdx === idx && (
              <div className="flex gap-2 p-2.5 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                <input
                  type="text"
                  value={signalementRaison}
                  onChange={e => setSignalementRaison(e.target.value.slice(0, 300))}
                  placeholder="Pourquoi cet exercice ne te convient pas ? (optionnel)"
                  aria-label={`Raison du signalement pour ${nomExercice(ligne.exercise_name)}`}
                  maxLength={300}
                  className="input text-xs py-1.5 flex-1"
                />
                <button
                  type="button"
                  disabled={signalementEnvoi}
                  onClick={() => handleSignalerExercice(ligne.exercise_name)}
                  className="px-3 py-1 rounded-lg text-xs font-semibold"
                  style={{ background: 'rgba(255,90,90,0.12)', border: '1px solid rgba(255,90,90,0.30)', color: '#ff9a9a', opacity: signalementEnvoi ? 0.6 : 1 }}
                >
                  Envoyer
                </button>
              </div>
            )}

            {!ligne.fromProgram && (
              <>
                <input
                  type="text"
                  list={`suggestions-${idx}`}
                  value={ligne.exercise_name}
                  onChange={e => mettreAJourLigne(idx, 'exercise_name', e.target.value)}
                  placeholder="Nom de l'exercice (ex: Développé Couché)"
                  aria-label="Nom de l'exercice"
                  maxLength={100}
                  required
                  className="input"
                />
                <datalist id={`suggestions-${idx}`}>
                  {EXERCICES_SUGGERES.map(ex => <option key={ex} value={ex} />)}
                </datalist>
              </>
            )}

            {ligne.suggestionText && (
              <div className="flex items-center gap-1.5 text-xs" style={{ color: '#4de8ff' }}>
                <TrendingUp className="w-3.5 h-3.5 flex-shrink-0" />
                {ligne.suggestionText}
              </div>
            )}

            {ligne.stagnant && (
              <div className="flex items-center gap-1.5 text-xs" style={{ color: '#ffa03c' }}>
                <TrendingDown className="w-3.5 h-3.5 flex-shrink-0" />
                Pas de hausse de charge sur tes 3 dernières séances. Une semaine allégée ou une variante peut relancer la progression.
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <input
                type="number"
                value={ligne.weight_kg}
                onChange={e => mettreAJourLigne(idx, 'weight_kg', e.target.value)}
                placeholder="Poids (kg)"
                step="0.5"
                min="0"
                max="1000"
                className="input"
                aria-label="Poids en kilogrammes"
              />
              <input
                type="text"
                value={ligne.reps_done}
                onChange={e => mettreAJourLigne(idx, 'reps_done', e.target.value)}
                placeholder={ligne.fromProgram ? 'Reps réalisées' : 'Séries × Reps (ex: 4×8)'}
                maxLength={50}
                className="input"
                aria-label="Répétitions réalisées"
              />
              <select
                value={ligne.rpe}
                onChange={e => mettreAJourLigne(idx, 'rpe', e.target.value)}
                className="select"
                aria-label="Ressenti d'effort (RPE)"
              >
                <option value="">Ressenti</option>
                {Array.from({ length: 10 }, (_, i) => i + 1).map(n => (
                  <option key={n} value={n}>{n}/10</option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={ligne.notes}
              onChange={e => mettreAJourLigne(idx, 'notes', e.target.value)}
              placeholder="Notes (optionnel)"
              aria-label="Notes"
              maxLength={500}
              className="input"
            />
          </div>
        ))}

        <button type="button" onClick={ajouterLigne} className="btn-secondary w-full">
          <Plus className="w-4 h-4" />
          Ajouter un exercice
        </button>

        <button type="submit" disabled={loading || !isOnline} className="btn-primary w-full py-3 text-base justify-center" style={{ opacity: !isOnline ? 0.5 : 1 }}>
          {loading ? (
            <>
              <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
              Enregistrement...
            </>
          ) : !isOnline ? (
            <>Hors ligne, réessaie une fois le réseau revenu</>
          ) : (
            <>
              <Zap className="w-5 h-5" />
              Enregistrer la séance
            </>
          )}
        </button>
        {!isOnline && (
          <p className="text-xs text-center" style={{ color: '#8083a9' }}>
            Ce que tu as déjà rempli reste enregistré localement et ne sera pas perdu.
          </p>
        )}
      </form>
    </div>
  );
}