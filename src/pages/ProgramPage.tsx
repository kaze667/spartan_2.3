import { useEffect, useState, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import { Dumbbell, ChevronDown, ChevronUp, CircleAlert as AlertCircle, ArrowLeftRight, Repeat, X, Loader as Loader2, Play } from 'lucide-react';
import { getMuscleGroups } from '../lib/exerciseDatabase';
import { getGenericInstructions } from '../lib/exerciseDatabase';
import { swapProgramSessions, repairProgramInstructions, replaceExerciseAcrossProgram, getExerciseReplacementOptions, type SessionSlot, type SwapScope } from '../lib/programTemplates';
import { addExcludedExercise } from '../lib/exerciseFeedback';
import ExercisePictogram from '../components/ExercisePictogram';
import { getExerciseMeta } from '../lib/exerciseMeta';
import { getCurrentWeekNumber, getFrenchDayName, dateDepartPourSemaine } from '../lib/workoutIntegration';
import { Meander, ShieldRing } from '../components/Hud';
import ExportAgenda from '../components/ExportAgenda';
import HistoriqueProgrammes from '../components/HistoriqueProgrammes';
import { nomExercice } from '../lib/nomExercice';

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

const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];

function formatReps(reps: string): string {
  return reps.replace(/(\d)\s*-\s*(\d)/, '$1 à $2');
}

function rirSemaine(semaine: Semaine | undefined): string | null {
  for (const s of semaine?.sessions ?? []) {
    for (const e of s.exercises) {
      const m = e.intensite?.match(/RIR\s*(\d+)/i);
      if (m) return `${m[1]} rep${m[1] === '1' ? '' : 's'} en réserve`;
    }
  }
  return null;
}

interface ProgramPageProps {
  onNavigateGuided?: () => void;
  onNavigateExport?: () => void;
  onNavigateBuilder?: () => void;
}

export default function ProgramPage({ onNavigateGuided, onNavigateExport, onNavigateBuilder }: ProgramPageProps = {}) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [programme, setProgramme] = useState<TrainingProgram | null>(null);
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState('');
  const [semaineChoisie, setSemaineChoisie] = useState<number | null>(null);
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
          // Même date de départ que la version d'avant : c'est elle qui
          // donne la semaine en cours. Sans ça, un échange de séances en
          // semaine 5 faisait repartir le programme en semaine 1.
          created_at: programme.created_at,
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
          // Même date de départ que la version d'avant : c'est elle qui
          // donne la semaine en cours. Sans ça, un échange de séances en
          // semaine 5 faisait repartir le programme en semaine 1.
          created_at: programme.created_at,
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
          showToast(`${nomExercice(oldName)} remplacé, mais n'a pas pu être ajouté à ta liste d'exercices évités.`, 'error');
        }
      }

      setProgramme(inserted);
      setExerciceARemplacer(null);
      setAussiEviter(false);
      showToast(
        aussiEviter
          ? `${nomExercice(oldName)} remplacé par ${nomExercice(newName)} dans tout le programme et ajouté à tes exercices évités.`
          : `${nomExercice(oldName)} remplacé par ${nomExercice(newName)} dans tout le programme.`,
        'success'
      );
    } catch {
      showToast("Le remplacement n'a pas pu être enregistré. Réessaie dans un instant.", 'error');
    } finally {
      setRemplacementEnCours(false);
    }
  };

  const semaineCourante = programme ? getCurrentWeekNumber(programme.created_at, programme.duration_weeks || semaines.length) : 1;
  const semaineActive = semaineChoisie ?? semaineCourante;

  // « Je suis en semaine X » : on recule la date de départ du cycle pour
  // qu'aujourd'hui tombe au début de la semaine choisie. Toutes les versions
  // du cycle partagent cette date, on les décale ensemble.
  const [recalage, setRecalage] = useState(false);
  const definirSemaineCourante = async (n: number) => {
    if (!programme || !user) return;
    setRecalage(true);
    const depart = dateDepartPourSemaine(n).toISOString();
    const { error } = await supabase.from('training_programs').update({ created_at: depart })
      .eq('user_id', user.id).eq('created_at', programme.created_at);
    setRecalage(false);
    if (error) { showToast("La semaine n'a pas pu être changée. Réessaie dans un instant.", 'error'); return; }
    setProgramme({ ...programme, created_at: depart });
    setSemaineChoisie(null);
    showToast(`Tu es maintenant en semaine ${n}.`, 'success');
  };
  const semaine = semaines.find(w => w.week_number === semaineActive) ?? semaines[0];
  const jourAujourdhui = getFrenchDayName();
  const seancesTriees = useMemo(
    () => (semaine?.sessions ?? []).map((seance, sIdx) => ({ seance, sIdx })).sort((a, b) => JOURS.indexOf(a.seance.day) - JOURS.indexOf(b.seance.day)),
    [semaine]
  );
  const seriesSemaine = (semaine?.sessions ?? []).reduce((n, s) => n + s.exercises.reduce((m, e) => m + Math.max(1, e.sets), 0), 0);

  if (loading) {
    return (
      <div className="space-y-4">
        {[1,2,3].map(k => <div key={k} className="hud animate-pulse h-24" />)}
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
        <h1 className="font-display m-0" style={{ fontSize: 30, fontWeight: 700, color: '#f0f2fa' }}>Mon programme</h1>
        <div className="hud text-center py-12 flex flex-col items-center gap-3">
          <Dumbbell className="w-10 h-10" style={{ color: '#3a3220' }} aria-hidden="true" />
          <p className="font-semibold m-0" style={{ color: '#c0c2d8' }}>Aucun programme actif</p>
          <p className="text-sm m-0" style={{ color: '#8d90ad' }}>Crée ton programme dans "Créer ou générer" pour commencer ta progression.</p>
          {onNavigateBuilder && <button onClick={onNavigateBuilder} className="hud-btn-bronze mt-2">Créer mon programme</button>}
        </div>
      </div>
    );
  }

  const detailExercice = (ex: Exercice) => {
    const muscles = getMuscleGroups(ex.name);
    // Any raw duration ("18 min" or "45s") is a continuous/timed exercise,
    // not a rep count.
    const estDuree = /\d+\s*(min|s)\b/i.test(ex.reps);
    const instructionsAffichees = ex.instructions || getGenericInstructions(ex.name, ex.sets, ex.reps, ex.rest_seconds);
    const stats = estDuree
      ? [
          { label: 'Format', val: 'Continu', c: '#c8a060' },
          { label: 'Durée', val: ex.reps, c: '#4de8ff' },
          { label: 'Repos', val: ex.rest_seconds > 0 ? `${ex.rest_seconds} s` : '—', c: '#a4a7c2' },
          { label: 'Total', val: ex.sets > 1 ? `${ex.sets}×${ex.reps}` : ex.reps, c: '#8d90ad' },
        ]
      : [
          { label: 'Séries', val: ex.sets, c: '#c8a060' },
          { label: 'Reps', val: formatReps(ex.reps), c: '#4de8ff' },
          { label: 'Repos', val: `${ex.rest_seconds} s`, c: '#a4a7c2' },
          { label: 'Volume', val: `${ex.sets}×${ex.reps.split('-')[0]}`, c: '#8d90ad' },
        ];
    return (
      <div className="mt-1 mb-2 p-3 rounded" style={{ background: '#0c0e15', border: '1px solid #1a1f2d' }}>
        <div className="flex items-start justify-between gap-3 mb-3">
          <ExercisePictogram exerciseName={ex.name} size={72} style={{ color: '#4de8ff', flexShrink: 0 }} />
          <div className="flex flex-wrap gap-1 justify-end">
            {muscles.map(m => (
              <span key={m} className="hud-tag" style={{ background: '#003a50', color: '#7ff0ff' }}>{m}</span>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {stats.map(stat => (
            <div key={stat.label} className="text-center py-2 rounded" style={{ background: '#10121a' }}>
              <p className="hud-lbl" style={{ fontSize: 12 }}>{stat.label}</p>
              <p className="hud-num m-0 mt-1" style={{ fontSize: 17, color: stat.c }}>{stat.val}</p>
            </div>
          ))}
        </div>
        {ex.intensite && <p className="text-xs mt-2.5 mb-0 font-semibold" style={{ color: '#4de8ff' }}>Effort : {ex.intensite}</p>}
        {instructionsAffichees && <p className="text-xs mt-2 mb-0 leading-relaxed" style={{ color: '#c8a060' }}>{instructionsAffichees}</p>}
        <div className="mt-3">
          <button
            onClick={() => { setExerciceARemplacer(exerciceARemplacer === ex.name ? null : ex.name); setAussiEviter(false); }}
            className="hud-btn-ghost"
            style={{ padding: '8px 12px', fontSize: 12 }}
            aria-pressed={exerciceARemplacer === ex.name}
          >
            <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
            Remplacer dans tout le programme
          </button>
        </div>
        {exerciceARemplacer === ex.name && (
          <div className="mt-3 pt-3" style={{ borderTop: '1px solid #1a1f2d' }}>
            <label className="flex items-center gap-2 mb-3 cursor-pointer select-none">
              <input type="checkbox" checked={aussiEviter} onChange={e => setAussiEviter(e.target.checked)} className="w-4 h-4 rounded" />
              <span className="text-xs" style={{ color: '#8d90ad' }}>Aussi éviter cet exercice dans mes prochains programmes générés</span>
            </label>
            <p className="text-xs font-semibold mb-2" style={{ color: '#8d90ad' }}>Remplacer par :</p>
            <div className="flex flex-wrap gap-2">
              {getExerciseReplacementOptions(ex.name).map(option => (
                <button
                  key={option}
                  disabled={remplacementEnCours}
                  onClick={() => handleRemplacerExercice(ex.name, option)}
                  className="px-3 py-1.5 rounded text-xs font-medium"
                  style={{ background: '#10121a', border: '1px solid #1f2535', color: '#c0c2d8', opacity: remplacementEnCours ? 0.6 : 1 }}
                >
                  {remplacementEnCours ? <Loader2 className="w-3 h-3 animate-spin inline mr-1" /> : null}
                  {nomExercice(option)}
                </button>
              ))}
              {getExerciseReplacementOptions(ex.name).length === 0 && (
                <p className="text-xs m-0" style={{ color: '#8d90ad' }}>Aucune alternative similaire trouvée.</p>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const nbSemaines = Math.max(semaines.length, 1);

  return (
    <div className="flex flex-col gap-5 animate-fade-in">
      <header className="flex flex-wrap justify-between items-end gap-4">
        <div className="min-w-0">
          <p className="hud-lbl" style={{ color: '#a07840' }}>Programme actif, version {programme.version}</p>
          <h1 className="font-display mt-2 mb-1.5" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>{programme.title}</h1>
          {programme.description && <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>{programme.description}</p>}
        </div>
        <div className="flex gap-2.5 flex-wrap">
          {onNavigateExport && <button onClick={onNavigateExport} className="hud-btn-ghost">Exporter en PDF</button>}
          {onNavigateBuilder && <button onClick={onNavigateBuilder} className="hud-btn-ghost" style={{ borderColor: '#6a4c20', color: '#e0c080' }}>Régénérer</button>}
          {user && semaines.length > 0 && (
            <ExportAgenda userId={user.id} programmeId={programme.id} weeks={semaines} durationWeeks={programme.duration_weeks || semaines.length} createdAt={programme.created_at} />
          )}
        </div>
      </header>

      <Meander />

      {semaines.length > 0 && (
        <section className="hud" aria-label="Semaines du cycle">
          <div className="flex justify-between gap-4 flex-wrap items-center">
            <div className="flex gap-1.5 flex-wrap" role="group" aria-label="Choisir la semaine">
              {semaines.map(w => {
                const sel = w.week_number === semaineActive;
                const passee = w.week_number < semaineCourante;
                return (
                  <button
                    key={w.week_number}
                    onClick={() => { setSemaineChoisie(w.week_number); setSeanceDeveloppee(null); }}
                    className="hud-week"
                    aria-current={w.week_number === semaineCourante ? 'date' : undefined}
                    aria-pressed={sel}
                    title={`Semaine ${w.week_number}, ${w.theme}`}
                    style={sel
                      ? { background: '#00c8ff', borderColor: '#00c8ff', color: '#04121a' }
                      : passee ? { borderColor: '#3a3220', color: '#a07840' } : undefined}
                  >
                    S{w.week_number}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-6 flex-wrap items-center">
              <ShieldRing value={semaineActive} max={nbSemaines} size={64} label={`Semaine ${semaineActive} sur ${nbSemaines}`} center={`${semaineActive}/${nbSemaines}`} />
              <div><p className="hud-lbl">Phase</p><p className="m-0 mt-1.5 text-sm font-semibold" style={{ color: '#4de8ff' }}>{semaine?.theme}</p></div>
              {rirSemaine(semaine) && <div><p className="hud-lbl">Effort visé</p><p className="m-0 mt-1.5 text-sm font-semibold" style={{ color: '#f0f2fa' }}>{rirSemaine(semaine)}</p></div>}
              <div><p className="hud-lbl">Séries / semaine</p><p className="hud-num m-0 mt-1" style={{ fontSize: 20, color: '#f0f2fa' }}>{seriesSemaine}</p></div>
            </div>
          </div>
          <p className="m-0 mt-3 text-xs flex items-center gap-3 flex-wrap" style={{ color: '#8d90ad' }}>
            {semaineActive === semaineCourante
              ? `D'après la date de départ, tu es en semaine ${semaineCourante}. Sélectionne une autre semaine pour la changer.`
              : `D'après la date de départ, tu es en semaine ${semaineCourante}.`}
            {semaineActive !== semaineCourante && (
              <button onClick={() => void definirSemaineCourante(semaineActive)} disabled={recalage}
                className="hud-btn-ghost" style={{ padding: '8px 12px', fontSize: 13, opacity: recalage ? 0.6 : 1 }}>
                Je suis en semaine {semaineActive}
              </button>
            )}
          </p>
        </section>
      )}

      {programme.ai_notes && (
        <section className="hud">
          <p className="hud-lbl mb-2" style={{ color: '#e0c080' }}>Programme adapté</p>
          <p className="text-sm m-0" style={{ color: '#a4a7c2' }}>{programme.ai_notes}</p>
        </section>
      )}

      {/* Barre d'échange de séances */}
      {selection.length > 0 && (
        <div className="hud sticky top-16 md:top-2 z-10" style={{ borderColor: '#00586f', background: 'rgba(12,14,21,0.97)' }}>
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <ArrowLeftRight className="w-4 h-4 flex-shrink-0" style={{ color: '#4de8ff' }} aria-hidden="true" />
              {selection.map((slot, i) => {
                const s = semaines.find(w => w.week_number === slot.weekNumber)?.sessions[slot.sessionIndex];
                return (
                  <span key={i} className="hud-tag" style={{ background: '#003a50', color: '#7ff0ff' }}>
                    Semaine {slot.weekNumber}, {s?.day?.toLowerCase()} : {s?.session_type ?? 'séance'}
                  </span>
                );
              })}
              {selection.length === 1 && <span className="text-xs" style={{ color: '#8d90ad' }}>Sélectionne une deuxième séance à échanger.</span>}
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              {selection.length === 2 && (
                selection[0].weekNumber === selection[1].weekNumber ? (
                  <>
                    <button disabled={echangeEnCours} onClick={() => handleEchanger('once')} className="hud-btn-ghost" style={{ padding: '8px 12px', fontSize: 12 }}>
                      {echangeEnCours ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                      Cette semaine seulement
                    </button>
                    <button disabled={echangeEnCours} onClick={() => handleEchanger('forward')} className="hud-btn-bronze" style={{ padding: '8px 12px', fontSize: 12 }}>
                      {echangeEnCours ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                      Jusqu'à la fin du programme
                    </button>
                  </>
                ) : (
                  <button disabled={echangeEnCours} onClick={() => handleEchanger('once')} className="hud-btn-bronze" style={{ padding: '8px 12px', fontSize: 12 }}>
                    {echangeEnCours ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                    Échanger ces deux séances
                  </button>
                )
              )}
              <button onClick={() => setSelection([])} disabled={echangeEnCours} className="hud-icon-btn" style={{ width: 36, height: 36 }} aria-label="Annuler la sélection">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {semaine && (
        <div className="grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
          {seancesTriees.map(({ seance, sIdx }) => {
            const slot = { weekNumber: semaine.week_number, sessionIndex: sIdx };
            const choisie = isSelected(slot);
            const aujourdhui = semaine.week_number === semaineCourante && seance.day === jourAujourdhui;
            return (
              <section key={sIdx} className="hud flex flex-col" style={{ borderColor: choisie ? '#4de8ff' : aujourdhui ? '#00586f' : undefined }} aria-label={seance.session_type}>
                <div className="flex justify-between items-start gap-2 mb-2">
                  <div className="min-w-0">
                    <h2 className="font-display m-0" style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.2, color: '#f0f2fa' }}>{seance.session_type}</h2>
                    <p className="m-0 mt-1 text-xs" style={{ color: '#8d90ad' }}>{seance.duration_minutes} min, {seance.exercises.length} exercices</p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <span className="hud-tag" style={aujourdhui ? { background: '#003a50', color: '#7ff0ff' } : { background: '#161b27', color: '#a4a7c2' }}>
                      {aujourdhui ? 'Aujourd\'hui' : seance.day}
                    </span>
                    <button
                      onClick={() => toggleSelection(slot)}
                      className="hud-icon-btn"
                      style={{ width: 32, height: 32, borderColor: choisie ? '#4de8ff' : undefined, color: choisie ? '#4de8ff' : undefined }}
                      aria-pressed={choisie}
                      aria-label={choisie ? 'Retirer de la sélection' : 'Sélectionner pour échanger cette séance avec une autre'}
                      title={choisie ? 'Retirer de la sélection' : 'Échanger avec une autre séance'}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                {seance.exercises.map((ex, eIdx) => {
                  const cle = `${semaine.week_number}-${sIdx}-${eIdx}`;
                  const ouvert = seanceDeveloppee === cle;
                  const base = getExerciseMeta(ex.name).role === 'principal';
                  return (
                    <div key={cle}>
                      <button
                        onClick={() => setSeanceDeveloppee(ouvert ? null : cle)}
                        className="w-full grid items-center gap-2.5 py-2.5 text-left"
                        style={{ gridTemplateColumns: '18px 1fr auto 14px', borderBottom: eIdx < seance.exercises.length - 1 || ouvert ? '1px solid #161b27' : 'none' }}
                        aria-expanded={ouvert}
                      >
                        <span className="hud-num" style={{ color: '#a07840' }}>{eIdx + 1}</span>
                        <span className="text-sm min-w-0" style={{ color: '#f0f2fa' }}>
                          {nomExercice(ex.name)}
                          {base && <span className="hud-tag ml-1.5 align-middle" style={{ background: '#2a1e08', color: '#e0c080' }}>base</span>}
                        </span>
                        <span className="hud-num" style={{ fontSize: 16, color: '#c0c2d8' }}>{Math.max(1, ex.sets)} × {formatReps(ex.reps)}</span>
                        {ouvert ? <ChevronUp className="w-3.5 h-3.5" style={{ color: '#8d90ad' }} /> : <ChevronDown className="w-3.5 h-3.5" style={{ color: '#8d90ad' }} />}
                      </button>
                      {ouvert && detailExercice(ex)}
                    </div>
                  );
                })}
                {aujourdhui && onNavigateGuided && (
                  <button onClick={onNavigateGuided} className="hud-btn-bronze mt-3" style={{ height: 46, padding: 0, fontSize: 14 }}>
                    <Play className="w-4 h-4" fill="#140e04" aria-hidden="true" />
                    Entrer dans l'arène
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}

      <Meander />
      <p className="m-0 text-[13px]" style={{ color: '#8d90ad' }}>
        Le tag base marque les exercices polyarticulés qui ouvrent la séance : repos plus long et charge suivie d'une semaine sur l'autre. Touche un exercice pour voir sa démonstration, ses consignes ou le remplacer.
      </p>

      {user && <HistoriqueProgrammes userId={user.id} />}
    </div>
  );
}
