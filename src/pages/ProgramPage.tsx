import { useEffect, useState, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import { Dumbbell, ChevronDown, ChevronUp, CircleAlert as AlertCircle, Calendar, Zap, Clock, Activity, ArrowLeftRight, Repeat, X, Loader as Loader2 } from 'lucide-react';
import { getMuscleGroups } from '../lib/exerciseDatabase';
import { getGenericInstructions } from '../lib/exerciseDatabase';
import { swapProgramSessions, repairProgramInstructions, replaceExerciseAcrossProgram, getExerciseReplacementOptions, type SessionSlot, type SwapScope } from '../lib/programTemplates';
import { addExcludedExercise } from '../lib/exerciseFeedback';
import ExercisePictogram from '../components/ExercisePictogram';

interface Exercice {
  name: string;
  sets: number;
  reps: string;
  rest_seconds: number;
  instructions?: string;
  intensite?: string;
}

interface Seance {
  day: string;
  session_type: string;
  duration_minutes: number;
  exercises: Exercice[];
}

interface Semaine {
  week_number: number;
  theme: string;
  sessions: Seance[];
}

interface TrainingProgram {
  id: string;
  title: string;
  description?: string;
  version: number;
  duration_weeks: number;
  program_data?: { weeks: Semaine[] };
  ai_notes?: string;
  created_at: string;
}

const COULEURS_THEME: Record<string, string> = {
  'Adaptation': '#a07840',
  'Hypertrophie': '#00c8ff',
  'Force': '#c8a060',
  'Décharge': '#8083a9',
};

export default function ProgramPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [programme, setProgramme] = useState<TrainingProgram | null>(null);
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState('');
  const [semaineDeveloppee, setSemaineDeveloppee] = useState<number | null>(1);
  const [seanceDeveloppee, setSeanceDeveloppee] = useState<string | null>(null);
  const [selection, setSelection] = useState<SessionSlot[]>([]);
  const [echangeEnCours, setEchangeEnCours] = useState(false);
  const [exerciceARemplacer, setExerciceARemplacer] = useState<string | null>(null);
  const [remplacementEnCours, setRemplacementEnCours] = useState(false);
  const [aussiEviter, setAussiEviter] = useState(false);

  const charger = useCallback(async () => {
    if (!user) return;
    setErreur('');
    try {
      const { data, error } = await supabase
        .from('training_programs')
        .select('*')
        .eq('user_id', user.id)
        .order('version', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      setProgramme(data);
    } catch {
      setErreur('Impossible de charger le programme.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount; the lint rule flags this call site even when no setState happens synchronously before the first await
  useEffect(() => { charger(); }, [charger]);

  // repairProgramInstructions normalizes exercises against the CURRENT
  // generator logic (e.g. Deadhang forced to a real duration instead of a
  // stray rep count) — needed because program_data is a static snapshot
  // saved at generation time: a generator bugfix doesn't retroactively
  // touch programs that were already generated and stored before it.
  const semaines: Semaine[] = useMemo(() => repairProgramInstructions(programme?.program_data?.weeks ?? []) as Semaine[], [programme]);

  const isSelected = useCallback(
    (slot: SessionSlot) => selection.some(s => s.weekNumber === slot.weekNumber && s.sessionIndex === slot.sessionIndex),
    [selection]
  );

  const toggleSelection = (slot: SessionSlot) => {
    setSelection(prev => {
      if (prev.some(s => s.weekNumber === slot.weekNumber && s.sessionIndex === slot.sessionIndex)) {
        return prev.filter(s => !(s.weekNumber === slot.weekNumber && s.sessionIndex === slot.sessionIndex));
      }
      // Cap at 2: picking a 3rd replaces the older of the two currently held.
      const next = [...prev, slot];
      return next.length > 2 ? next.slice(next.length - 2) : next;
    });
  };

  const handleEchanger = async (scope: SwapScope) => {
    if (!programme || !user || selection.length !== 2) return;
    const [a, b] = selection;
    setEchangeEnCours(true);
    try {
      const nouvellesSemaines = swapProgramSessions(semaines, a, b, scope);

      // Deliberately NOT a direct `update` of this row's program_data:
      // every other write path in this app (initial generation, onboarding)
      // saves a program by inserting a new version and deactivating the
      // old one — there's no proven-working direct-mutation path, and if
      // the row-level security policy doesn't happen to permit updating
      // program_data in place, Supabase can silently affect zero rows
      // without raising an error, leaving the UI showing a change that was
      // never actually persisted (it would then vanish on next load, e.g.
      // after signing out and back in). Reusing the exact pattern that's
      // already proven to work everywhere else avoids that risk entirely.
      const { data: allVersions } = await supabase
        .from('training_programs')
        .select('version')
        .eq('user_id', user.id)
        .order('version', { ascending: false })
        .limit(1);
      const nextVersion = (allVersions?.[0]?.version ?? programme.version ?? 0) + 1;

      const { data: inserted, error: insertError } = await supabase
        .from('training_programs')
        .insert({
          user_id: user.id,
          title: programme.title,
          description: programme.description ?? null,
          version: nextVersion,
          is_active: true,
          duration_weeks: programme.duration_weeks,
          program_data: { ...programme.program_data, weeks: nouvellesSemaines },
          ai_notes: programme.ai_notes ?? null,
        })
        .select()
        .single();
      if (insertError) throw insertError;

      const { error: deactivateError } = await supabase
        .from('training_programs')
        .update({ is_active: false })
        .eq('user_id', user.id)
        .eq('is_active', true)
        .neq('version', nextVersion);
      if (deactivateError) throw deactivateError;

      setProgramme(inserted);
      setSelection([]);
      showToast(
        scope === 'once' ? 'Séances échangées pour cette semaine.' : 'Séances échangées à partir de cette semaine, jusqu\'à la fin du programme.',
        'success'
      );
    } catch {
      showToast("L'échange n'a pas pu être enregistré. Réessaie dans un instant.", 'error');
    } finally {
      setEchangeEnCours(false);
    }
  };

  const handleRemplacerExercice = async (oldName: string, newName: string) => {
    if (!programme || !user) return;
    setRemplacementEnCours(true);
    try {
      const nouvellesSemaines = replaceExerciseAcrossProgram(semaines, oldName, newName);

      // Same insert-new-version-then-deactivate-old pattern as
      // handleEchanger above — see the comment there for why this is used
      // instead of a direct `update` of program_data.
      const { data: allVersions } = await supabase
        .from('training_programs')
        .select('version')
        .eq('user_id', user.id)
        .order('version', { ascending: false })
        .limit(1);
      const nextVersion = (allVersions?.[0]?.version ?? programme.version ?? 0) + 1;

      const { data: inserted, error: insertError } = await supabase
        .from('training_programs')
        .insert({
          user_id: user.id,
          title: programme.title,
          description: programme.description ?? null,
          version: nextVersion,
          is_active: true,
          duration_weeks: programme.duration_weeks,
          program_data: { ...programme.program_data, weeks: nouvellesSemaines },
          ai_notes: programme.ai_notes ?? null,
        })
        .select()
        .single();
      if (insertError) throw insertError;

      const { error: deactivateError } = await supabase
        .from('training_programs')
        .update({ is_active: false })
        .eq('user_id', user.id)
        .eq('is_active', true)
        .neq('version', nextVersion);
      if (deactivateError) throw deactivateError;

      // Persisting the exclusion is opt-in (via the checkbox in the
      // popover) rather than automatic: swapping an exercise once doesn't
      // necessarily mean the person never wants to see it again — maybe
      // they just want variety today. Only actually avoid it going forward
      // when they've said so explicitly.
      if (aussiEviter) {
        try {
          await addExcludedExercise(user.id, oldName, `Remplacé par "${newName}" depuis la page Programme`);
        } catch {
          showToast(`"${oldName}" remplacé, mais n'a pas pu être ajouté à ta liste d'exercices évités.`, 'error');
        }
      }

      setProgramme(inserted);
      setExerciceARemplacer(null);
      setAussiEviter(false);
      showToast(
        aussiEviter
          ? `"${oldName}" remplacé par "${newName}" dans tout le programme et ajouté à tes exercices évités.`
          : `"${oldName}" remplacé par "${newName}" dans tout le programme.`,
        'success'
      );
    } catch {
      showToast("Le remplacement n'a pas pu être enregistré. Réessaie dans un instant.", 'error');
    } finally {
      setRemplacementEnCours(false);
    }
  };

  const statsTotal = useMemo(() => {
    let totalSeances = 0;
    let totalExercices = 0;
    semaines.slice(0, 1).forEach(s => {
      totalSeances += s.sessions.length;
      s.sessions.forEach(se => { totalExercices += se.exercises.length; });
    });
    return { totalSeances, totalExercices };
  }, [semaines]);

  if (loading) {
    return (
      <div className="space-y-4">
        {[1,2,3].map(k => <div key={k} className="card animate-pulse h-20" />)}
      </div>
    );
  }

  if (erreur) {
    return (
      <div role="alert" className="flex items-center gap-2 p-4 rounded-xl text-sm" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
        <AlertCircle className="w-4 h-4 flex-shrink-0" />
        <span className="flex-1">{erreur}</span>
        <button onClick={charger} className="underline text-xs font-semibold flex-shrink-0">Réessayer</button>
      </div>
    );
  }

  if (!programme) {
    return (
      <div className="space-y-4 animate-fade-in">
        <h1 className="text-3xl font-black" style={{ color: '#f0f2fa', letterSpacing: '-0.02em' }}>Mon Programme</h1>
        <div className="card text-center py-12 space-y-4">
          <Dumbbell className="w-12 h-12 mx-auto" style={{ color: '#40425a' }} />
          <p className="font-semibold" style={{ color: '#c0c2d8' }}>Aucun programme actif</p>
          <p className="text-sm" style={{ color: '#8083a9' }}>
            Créez votre programme dans "Créer / Générer" pour commencer votre progression.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-black" style={{ color: '#f0f2fa', letterSpacing: '-0.02em' }}>
          {programme.title}
        </h1>
        <p className="text-sm mt-1" style={{ color: '#8083a9' }}>{programme.description}</p>
      </div>

      {/* Stats header */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Version', val: `v${programme.version}`, c: '#4de8ff' },
          { label: 'Durée', val: `${programme.duration_weeks} sem`, c: '#f0f2fa' },
          { label: 'Séances / sem', val: statsTotal.totalSeances, c: '#c8a060' },
          { label: 'Exercices / sem', val: statsTotal.totalExercices, c: '#a0a2b8' },
        ].map(s => (
          <div key={s.label} className="card py-3 px-4">
            <p className="stat-label">{s.label}</p>
            <p className="text-xl font-black mt-1" style={{ color: s.c }}>{s.val}</p>
          </div>
        ))}
      </div>

      {/* Infos programme */}
      {programme.ai_notes && (
        <div className="card-steel">
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-4 h-4" style={{ color: '#c8a060' }} />
            <p className="stat-label">Programme adapté</p>
          </div>
          <p className="text-sm" style={{ color: '#a0a2b8' }}>{programme.ai_notes}</p>
        </div>
      )}

      {/* Status */}
      <div className="flex items-center gap-2">
        <span className="w-2 h-2 rounded-full" style={{ background: '#00c8ff', boxShadow: '0 0 6px rgba(0,200,255,0.8)' }} />
        <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: '#40425a' }}>Programme actif</span>
      </div>

      {/* Barre d'échange de séances */}
      {selection.length > 0 && (
        <div className="card sticky top-2 z-10" style={{ borderColor: 'rgba(0,200,255,0.35)', background: 'rgba(8,9,14,0.97)' }}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <ArrowLeftRight className="w-4 h-4 flex-shrink-0" style={{ color: '#4de8ff' }} />
              {selection.map((slot, i) => {
                const s = semaines.find(w => w.week_number === slot.weekNumber)?.sessions[slot.sessionIndex];
                return (
                  <span key={i} className="text-xs px-2 py-1 rounded-full font-semibold" style={{ background: 'rgba(0,200,255,0.10)', color: '#4de8ff' }}>
                    S{slot.weekNumber} · {s?.day} · {s?.session_type ?? '—'}
                  </span>
                );
              })}
              {selection.length === 1 && (
                <span className="text-xs" style={{ color: '#8083a9' }}>Sélectionne une deuxième séance à échanger.</span>
              )}
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {selection.length === 2 && (
                <>
                  {selection[0].weekNumber === selection[1].weekNumber ? (
                    <>
                      <button
                        disabled={echangeEnCours}
                        onClick={() => handleEchanger('once')}
                        className="btn-secondary text-xs py-1.5 px-3"
                        style={{ opacity: echangeEnCours ? 0.6 : 1 }}
                      >
                        {echangeEnCours ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                        Cette semaine seulement
                      </button>
                      <button
                        disabled={echangeEnCours}
                        onClick={() => handleEchanger('forward')}
                        className="btn-primary text-xs py-1.5 px-3"
                        style={{ opacity: echangeEnCours ? 0.6 : 1 }}
                      >
                        {echangeEnCours ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                        Jusqu'à la fin du programme
                      </button>
                    </>
                  ) : (
                    <button
                      disabled={echangeEnCours}
                      onClick={() => handleEchanger('once')}
                      className="btn-primary text-xs py-1.5 px-3"
                      style={{ opacity: echangeEnCours ? 0.6 : 1 }}
                    >
                      {echangeEnCours ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                      Échanger ces deux séances
                    </button>
                  )}
                </>
              )}
              <button onClick={() => setSelection([])} disabled={echangeEnCours} className="p-1.5 rounded-lg" style={{ color: '#8083a9' }} title="Annuler la sélection">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Semaines */}
      {semaines.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>
            <Dumbbell className="w-4 h-4 inline mr-2" style={{ color: '#00c8ff' }} />
            Programme détaillé — {semaines.length} semaines
          </h2>

          {semaines.map(semaine => {
            const couleurTheme = COULEURS_THEME[semaine.theme] ?? '#707090';
            const developpee = semaineDeveloppee === semaine.week_number;

            return (
              <div key={semaine.week_number} className="card overflow-hidden p-0">
                <button
                  onClick={() => setSemaineDeveloppee(developpee ? null : semaine.week_number)}
                  className="w-full p-4 flex items-center gap-4 transition-colors text-left"
                  aria-expanded={developpee}
                  style={{ background: developpee ? 'rgba(255,255,255,0.02)' : 'transparent' }}
                >
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-sm font-black"
                    style={{ background: `${couleurTheme}15`, border: `1px solid ${couleurTheme}30`, color: couleurTheme }}>
                    {semaine.week_number}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm" style={{ color: '#d8daf0' }}>Semaine {semaine.week_number}</p>
                    <p className="text-xs font-semibold" style={{ color: couleurTheme }}>{semaine.theme}</p>
                  </div>
                  <div className="text-xs mr-3" style={{ color: '#40425a' }}>
                    {semaine.sessions.length} séance{semaine.sessions.length > 1 ? 's' : ''}
                  </div>
                  {developpee ? <ChevronUp className="w-4 h-4 flex-shrink-0" style={{ color: '#40425a' }} /> : <ChevronDown className="w-4 h-4 flex-shrink-0" style={{ color: '#40425a' }} />}
                </button>

                {developpee && (
                  <div className="space-y-2 px-4 pb-4" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                    {semaine.sessions.map((seance, sIdx) => {
                      const cle = `${semaine.week_number}-${sIdx}`;
                      const seanceDev = seanceDeveloppee === cle;

                      return (
                        <div key={cle} className="rounded-xl overflow-hidden mt-3" style={{ background: 'rgba(255,255,255,0.02)', border: isSelected({ weekNumber: semaine.week_number, sessionIndex: sIdx }) ? '1px solid rgba(0,200,255,0.45)' : '1px solid rgba(255,255,255,0.07)' }}>
                          <div className="w-full flex items-center gap-1">
                            <button
                              onClick={() => setSeanceDeveloppee(seanceDev ? null : cle)}
                              className="flex-1 p-3 flex items-center gap-3 text-left transition-all"
                              aria-expanded={seanceDev}
                            >
                              <Calendar className="w-4 h-4 flex-shrink-0" style={{ color: '#a07840' }} />
                              <div className="flex-1">
                                <p className="text-sm font-semibold" style={{ color: '#c0c2d8' }}>{seance.day}</p>
                                <p className="text-xs" style={{ color: '#8083a9' }}>{seance.session_type}</p>
                              </div>
                              <div className="flex items-center gap-1 text-xs" style={{ color: '#40425a' }}>
                                <Clock className="w-3 h-3" />
                                {seance.duration_minutes} min
                              </div>
                              {seanceDev ? <ChevronUp className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#40425a' }} /> : <ChevronDown className="w-3.5 h-3.5 flex-shrink-0" style={{ color: '#40425a' }} />}
                            </button>
                            <button
                              onClick={() => toggleSelection({ weekNumber: semaine.week_number, sessionIndex: sIdx })}
                              className="p-2 mr-2 rounded-lg flex-shrink-0 transition-all"
                              title={isSelected({ weekNumber: semaine.week_number, sessionIndex: sIdx }) ? 'Retirer de la sélection' : 'Sélectionner pour échanger cette séance avec une autre'}
                              aria-pressed={isSelected({ weekNumber: semaine.week_number, sessionIndex: sIdx })}
                              style={{
                                background: isSelected({ weekNumber: semaine.week_number, sessionIndex: sIdx }) ? 'rgba(0,200,255,0.16)' : 'rgba(255,255,255,0.04)',
                                border: isSelected({ weekNumber: semaine.week_number, sessionIndex: sIdx }) ? '1px solid rgba(0,200,255,0.40)' : '1px solid rgba(255,255,255,0.08)',
                                color: isSelected({ weekNumber: semaine.week_number, sessionIndex: sIdx }) ? '#4de8ff' : '#8083a9',
                              }}
                            >
                              <ArrowLeftRight className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {seanceDev && (
                            <div className="space-y-2 p-3" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                              {seance.exercises.map((ex, eIdx) => {
                                const muscles = getMuscleGroups(ex.name);
                                // Any raw duration ("18 min" or "45s") is a continuous/timed
                                // exercise, not a rep count — this used to only check for
                                // "min", so second-based holds (planks, Deadhang...) fell
                                // through to the rep-count layout below and showed nonsense
                                // like "Reps: 45s" / "Volume: 3×45".
                                const estDuree = /\d+\s*(min|s)\b/i.test(ex.reps);
                                const instructionsAffichees = ex.instructions || getGenericInstructions(ex.name, ex.sets, ex.reps, ex.rest_seconds);
                                const stats = estDuree
                                  ? [
                                      { label: 'Format', val: 'Continu', c: '#c8a060' },
                                      { label: 'Durée', val: ex.reps, c: '#4de8ff' },
                                      { label: 'Repos', val: ex.rest_seconds > 0 ? `${ex.rest_seconds}s` : '—', c: '#a0a2b8' },
                                      { label: 'Total', val: ex.sets > 1 ? `${ex.sets}×${ex.reps}` : ex.reps, c: '#8083a9' },
                                    ]
                                  : [
                                      { label: 'Séries', val: ex.sets, c: '#c8a060' },
                                      { label: 'Reps', val: ex.reps, c: '#4de8ff' },
                                      { label: 'Repos', val: `${ex.rest_seconds}s`, c: '#a0a2b8' },
                                      { label: 'Volume', val: `${ex.sets}×${ex.reps.split('-')[0]}`, c: '#8083a9' },
                                    ];
                                return (
                                  <div key={eIdx} className="p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
                                    <div className="flex items-start justify-between gap-2 mb-2">
                                      <p className="text-sm font-semibold flex items-center gap-1.5 min-w-0" style={{ color: '#d8daf0' }}>
                                        <ExercisePictogram exerciseName={ex.name} size={44} style={{ color: '#4de8ff', flexShrink: 0 }} />
                                        <span className="truncate">{ex.name}</span>
                                        <button
                                          onClick={() => { setExerciceARemplacer(exerciceARemplacer === ex.name ? null : ex.name); setAussiEviter(false); }}
                                          className="p-1 rounded-lg flex-shrink-0 transition-all"
                                          title="Remplacer cet exercice dans tout le programme"
                                          aria-pressed={exerciceARemplacer === ex.name}
                                          style={{
                                            background: exerciceARemplacer === ex.name ? 'rgba(0,200,255,0.16)' : 'rgba(255,255,255,0.04)',
                                            border: exerciceARemplacer === ex.name ? '1px solid rgba(0,200,255,0.40)' : '1px solid rgba(255,255,255,0.08)',
                                            color: exerciceARemplacer === ex.name ? '#4de8ff' : '#8083a9',
                                          }}
                                        >
                                          <Repeat className="w-3 h-3" />
                                        </button>
                                      </p>
                                      <div className="flex flex-wrap gap-1 justify-end">
                                        {muscles.map(m => (
                                          <span key={m} className="badge text-xs py-0.5 px-2">{m}</span>
                                        ))}
                                      </div>
                                    </div>
                                    <div className="grid grid-cols-4 gap-2">
                                      {stats.map(stat => (
                                        <div key={stat.label} className="text-center py-2 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)' }}>
                                          <p className="text-xs mb-0.5" style={{ color: '#40425a' }}>{stat.label}</p>
                                          <p className="text-sm font-black" style={{ color: stat.c }}>{stat.val}</p>
                                        </div>
                                      ))}
                                    </div>
                                    {ex.intensite && (
                                      <p className="text-xs mt-2 font-semibold" style={{ color: '#4de8ff' }}>
                                        Effort : {ex.intensite}
                                      </p>
                                    )}
                                    {instructionsAffichees && (
                                      <p className="text-xs mt-2 leading-relaxed" style={{ color: '#a07840' }}>
                                        {instructionsAffichees}
                                      </p>
                                    )}
                                    {exerciceARemplacer === ex.name && (
                                      <div className="mt-3 pt-3" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                                        <label className="flex items-center gap-2 mb-3 cursor-pointer select-none">
                                          <input
                                            type="checkbox"
                                            checked={aussiEviter}
                                            onChange={e => setAussiEviter(e.target.checked)}
                                            className="w-4 h-4 rounded"
                                          />
                                          <span className="text-xs" style={{ color: '#8083a9' }}>
                                            Aussi éviter cet exercice dans mes prochains programmes générés
                                          </span>
                                        </label>
                                        <p className="text-xs font-semibold mb-2" style={{ color: '#8083a9' }}>
                                          Remplacer par (appliqué à tout le programme) :
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                          {getExerciseReplacementOptions(ex.name).map(option => (
                                            <button
                                              key={option}
                                              disabled={remplacementEnCours}
                                              onClick={() => handleRemplacerExercice(ex.name, option)}
                                              className="px-3 py-1.5 rounded-xl text-xs font-medium transition-all"
                                              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#c0c2d8', opacity: remplacementEnCours ? 0.6 : 1 }}
                                            >
                                              {remplacementEnCours ? <Loader2 className="w-3 h-3 animate-spin inline mr-1" /> : null}
                                              {option}
                                            </button>
                                          ))}
                                          {getExerciseReplacementOptions(ex.name).length === 0 && (
                                            <p className="text-xs" style={{ color: '#40425a' }}>Aucune alternative similaire trouvée.</p>
                                          )}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Légende */}
      <div className="card">
        <div className="flex items-center gap-2 mb-3">
          <Zap className="w-4 h-4" style={{ color: '#00c8ff' }} />
          <p className="text-sm font-bold" style={{ color: '#c0c2d8' }}>Guide des phases</p>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          {Object.entries(COULEURS_THEME).map(([theme, couleur]) => (
            <div key={theme} className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: couleur }} />
              <span style={{ color: '#8083a9' }}>{theme}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}