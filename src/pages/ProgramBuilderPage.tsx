import { useEffect, useState, useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { Zap, Plus, Trash2, CircleCheck as Check, Activity, Lightbulb, Clock, Dumbbell, Heart, TriangleAlert as AlertTriangle } from 'lucide-react';
import { creerProgramme, customWeekPhase, DISCIPLINES_SPORT, OBJECTIFS_PAR_DISCIPLINE, calculateExerciseTimeSeconds, detectHealthCategories, detectRedFlags, HIGH_RISK_HEALTH_CATEGORIES, type ProgramConstraints } from '../lib/programTemplates';
import type { Seance, Exercice } from '../lib/programTemplates';
import { DEFAULT_EQUIPMENT, type EquipmentItem } from '../lib/equipment';
import { getGenericInstructions } from '../lib/exerciseDatabase';
import { fetchExcludedExercises } from '../lib/exerciseFeedback';
import HealthNotesFeedback from '../components/HealthNotesFeedback';
import WeakPointsPicker from '../components/WeakPointsPicker';
import WeakPointsSuggestion from '../components/WeakPointsSuggestion';
import ExercisePictogram from '../components/ExercisePictogram';

interface Analyse {
  totalExercices: number;
  totalSeances: number;
  taux: 'fort' | 'modere' | 'faible';
  recommandation: string;
  versionActuelle: number | null;
  version: number;
}

interface Contraintes {
  dureeSeanceMinutes: number;
  materiel: string[];
  problemeSante: string;
  niveauFitness: 'debutant' | 'intermediaire' | 'avance';
}

interface ProfileData {
  training_frequency?: number;
  training_days?: string[] | null;
  sport_discipline?: string;
  sport_objectives?: string[];
  age?: number;
  gender?: string | null;
}

interface PerfCountRecord {
  exercise_name: string;
}

const NIVEAUX_FITNESS = [
  { value: 'debutant', label: 'Débutant (< 6 mois)' },
  { value: 'intermediaire', label: 'Intermédiaire (6-24 mois)' },
  { value: 'avance', label: 'Avancé (> 2 ans)' },
];

export default function ProgramBuilderPage() {
  const { user } = useAuth();
  const [mode, setMode] = useState<'auto' | 'custom'>('auto');
  const [etape, setEtape] = useState(0);
  const [sauvegarde, setSauvegarde] = useState(false);
  const [clearanceConfirmee, setClearanceConfirmee] = useState(false);
  const [succes, setSucces] = useState(false);
  const [erreur, setErreur] = useState('');

  // Analyse auto
  const [analyse, setAnalyse] = useState<Analyse | null>(null);
  const [chargementAnalyse, setChargementAnalyse] = useState(true);
  const [profil, setProfil] = useState<ProfileData | null>(null);
  const [excludedExerciseNames, setExcludedExerciseNames] = useState<string[]>([]);
  const [pointsFaibles, setPointsFaibles] = useState<string[]>([]);
  const [pointsFaiblesDuProfil, setPointsFaiblesDuProfil] = useState<string[] | null>(null);

  // Config auto
  const [disciplineAuto, setDisciplineAuto] = useState('');
  const [objectifsAuto, setObjectifsAuto] = useState<string[]>([]);
  const [dureeAuto, setDureeAuto] = useState(8);

  // Contraintes programme
  const [contraintes, setContraintes] = useState<Contraintes>({
    dureeSeanceMinutes: 60,
    materiel: [],
    problemeSante: '',
    niveauFitness: 'intermediaire',
  });

  // Config custom
  const [nomProgramme, setNomProgramme] = useState('Mon programme personnalisé');
  const [description, setDescription] = useState('');
  const [dureeCustom, setDureeCustom] = useState(8);
  const [discipline, setDiscipline] = useState('');
  const [objectifsCustom, setObjectifsCustom] = useState<string[]>([]);
  const [seances, setSeances] = useState<Seance[]>([{
    day: 'Lundi', session_type: 'Full Body', duration_minutes: 60,
    exercises: [
      { name: 'Développé Couché', sets: 4, reps: '6-8', rest_seconds: 120 },
      { name: 'Tirage Horizontal', sets: 4, reps: '6-8', rest_seconds: 120 },
    ],
  }]);

  // Filter equipment by category
  const equipmentByCategory = useMemo(() => {
    const categories: Record<string, EquipmentItem[]> = {};
    for (const eq of DEFAULT_EQUIPMENT) {
      if (!categories[eq.category]) categories[eq.category] = [];
      categories[eq.category].push(eq);
    }
    return categories;
  }, []);

  // Toggle equipment selection
  const toggleEquipment = (eqId: string) => {
    setContraintes(c => ({
      ...c,
      materiel: c.materiel.includes(eqId)
        ? c.materiel.filter(id => id !== eqId)
        : [...c.materiel, eqId]
    }));
  };

  const analyserProgression = useCallback(async () => {
    if (!user) return;
    try {
      const [{ data: perfs }, { data: prog }, { data: prof }, excludedRows] = await Promise.all([
        supabase.from('exercise_performances').select('exercise_name, weight_kg, training_date').eq('user_id', user.id).order('training_date', { ascending: false }).limit(50),
        supabase.from('training_programs').select('version').eq('user_id', user.id).order('version', { ascending: false }).limit(1).maybeSingle(),
        supabase.from('profiles').select('training_frequency, training_days, sport_discipline, sport_objectives, age, gender').eq('id', user.id).maybeSingle(),
        fetchExcludedExercises(user.id).catch(() => []),
      ]);

      // Requête à part : tant que la migration n'est pas lancée, la colonne
      // n'existe pas et l'erreur ne doit pas casser le reste de la page.
      const { data: faibles, error: errFaibles } = await supabase.from('profiles').select('weak_points').eq('id', user.id).maybeSingle();
      if (!errFaibles) {
        const liste = (faibles?.weak_points as string[] | null) ?? [];
        setPointsFaibles(liste);
        setPointsFaiblesDuProfil(liste);
      }

      setProfil(prof);
      setExcludedExerciseNames(excludedRows.map(e => e.exercise_name));
      if (prof?.sport_discipline) {
        setDisciplineAuto(prof.sport_discipline);
        setObjectifsAuto(prof.sport_objectives ?? []);
      }

      const grouped: Record<string, number> = {};
      (perfs ?? []).forEach((p: PerfCountRecord) => {
        if (!grouped[p.exercise_name]) grouped[p.exercise_name] = 0;
        grouped[p.exercise_name]++;
      });

      const totalExercices = Object.keys(grouped).length;
      const taux = totalExercices > 8 ? 'fort' : totalExercices > 4 ? 'modere' : 'faible';

      setAnalyse({
        totalExercices,
        totalSeances: perfs?.length ?? 0,
        taux,
        recommandation: taux === 'fort' ? 'Bonne variété. Tu peux maintenant augmenter les charges.' : 'Ajoute des exercices différents pour progresser.',
        versionActuelle: prog?.version ?? null,
        version: (prog?.version ?? 0) + 1,
      });
    } catch {
      // silencieux, l'analyse est optionnelle
    } finally {
      setChargementAnalyse(false);
    }
  }, [user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount; the lint rule flags this call site even when no setState happens synchronously before the first await
  useEffect(() => { analyserProgression(); }, [analyserProgression]);

  const highRiskCategories = useMemo(
    () => detectHealthCategories(contraintes.problemeSante).filter(c => HIGH_RISK_HEALTH_CATEGORIES.includes(c)),
    [contraintes.problemeSante]
  );
  const mobiliteReduiteActive = useMemo(
    () => detectHealthCategories(contraintes.problemeSante).includes('mobilite_reduite'),
    [contraintes.problemeSante]
  );
  const hasRedFlags = useMemo(() => detectRedFlags(contraintes.problemeSante).length > 0, [contraintes.problemeSante]);

  // Any edit to the health text invalidates a previous confirmation — the
  // user must re-confirm against whatever the text now actually says. Done
  // in the change handler (not an effect) so it can't lag one render behind.

  // Pre-fill the health-issues field from the profile's saved health notes,
  // so filling that out on the profile page actually has an effect here
  // instead of being silently ignored. Only applied if the field is still
  // empty, so it never clobbers text the user has already started typing.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    supabase.from('profiles').select('health_notes').eq('id', user.id).maybeSingle()
      .then(
        ({ data }) => {
          if (cancelled || !data?.health_notes) return;
          setContraintes(c => (c.problemeSante ? c : { ...c, problemeSante: data.health_notes as string }));
        },
        () => { /* non-critical pre-fill: the field just stays empty */ }
      );
    return () => { cancelled = true; };
  }, [user]);

  // Reprendre les réglages du programme en cours (matériel, durée, niveau) :
  // préparer le cycle suivant ne doit pas obliger à tout recocher. Ne touche
  // qu'aux champs encore à leur valeur par défaut.
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    supabase.from('training_programs').select('program_data').eq('user_id', user.id).eq('is_active', true)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data }) => {
        const c = (data?.program_data as { constraints?: { equipment?: string[]; sessionDurationMinutes?: number; fitnessLevel?: Contraintes['niveauFitness'] } } | null)?.constraints;
        if (cancelled || !c) return;
        setContraintes(x => ({
          ...x,
          materiel: x.materiel.length === 0 && Array.isArray(c.equipment) ? c.equipment : x.materiel,
          dureeSeanceMinutes: x.dureeSeanceMinutes === 60 && c.sessionDurationMinutes ? c.sessionDurationMinutes : x.dureeSeanceMinutes,
          niveauFitness: x.niveauFitness === 'intermediaire' && c.fitnessLevel ? c.fitnessLevel : x.niveauFitness,
        }));
      }, () => { /* sans programme : réglages par défaut */ });
    return () => { cancelled = true; };
  }, [user]);

  const objectifsDisponiblesAuto = useMemo(() => OBJECTIFS_PAR_DISCIPLINE[disciplineAuto] ?? OBJECTIFS_PAR_DISCIPLINE.aucun, [disciplineAuto]);
  const objectifsDisponiblesCustom = useMemo(() => OBJECTIFS_PAR_DISCIPLINE[discipline] ?? OBJECTIFS_PAR_DISCIPLINE.aucun, [discipline]);

  const toggleObjAuto = (o: string) => setObjectifsAuto(prev => prev.includes(o) ? prev.filter(x => x !== o) : [...prev, o]);
  const toggleObjCustom = (o: string) => setObjectifsCustom(prev => prev.includes(o) ? prev.filter(x => x !== o) : [...prev, o]);

  const MAX_SEANCES = 6; // toujours garder au moins un jour de repos complet

  const addSeance = () => {
    if (seances.length >= MAX_SEANCES) {
      setErreur(`Choisis ${MAX_SEANCES} séances par semaine au maximum, pour garder au moins un jour de repos complet.`);
      return;
    }
    setErreur('');
    setSeances(prev => [...prev, {
      day: 'Lundi', session_type: 'Nouvelle séance', duration_minutes: 60,
      exercises: [{ name: 'Exercice 1', sets: 3, reps: '8-10', rest_seconds: 90 }],
    }]);
  };

  const updateSeance = (idx: number, updates: Partial<Seance>) => {
    setSeances(prev => prev.map((s, i) => i === idx ? { ...s, ...updates } : s));
  };

  const removeSeance = (idx: number) => {
    if (seances.length === 1) return;
    setSeances(prev => prev.filter((_, i) => i !== idx));
  };

  const addExercice = (sIdx: number) => {
    setSeances(prev => prev.map((s, i) => i === sIdx
      ? { ...s, exercises: [...s.exercises, { name: 'Nouvel exercice', sets: 3, reps: '8-12', rest_seconds: 90 }] }
      : s
    ));
  };

  const updateExercice = (sIdx: number, eIdx: number, updates: Partial<Exercice>) => {
    setSeances(prev => prev.map((s, i) => i === sIdx
      ? { ...s, exercises: s.exercises.map((ex, j) => j === eIdx ? { ...ex, ...updates } : ex) }
      : s
    ));
  };

  const removeExercice = (sIdx: number, eIdx: number) => {
    setSeances(prev => prev.map((s, i) => i === sIdx
      ? { ...s, exercises: s.exercises.filter((_, j) => j !== eIdx) }
      : s
    ));
  };

  const genererProgramme = async () => {
    if (!user) return;
    if (mode === 'custom' && seances.length > MAX_SEANCES) {
      setErreur(`Choisis ${MAX_SEANCES} séances par semaine au maximum, pour garder au moins un jour de repos complet.`);
      return;
    }
    setSauvegarde(true);
    setErreur('');
    try {
      const discFinale = mode === 'auto' ? disciplineAuto : discipline;
      const objFinaux = mode === 'auto' ? objectifsAuto : objectifsCustom;
      const freq = profil?.training_frequency ?? 3;

      const programConstraints: ProgramConstraints = {
        sessionDurationMinutes: contraintes.dureeSeanceMinutes,
        equipment: contraintes.materiel,
        healthIssues: contraintes.problemeSante,
        fitnessLevel: contraintes.niveauFitness,
        age: profil?.age,
        preferredDays: profil?.training_days ?? undefined,
        excludedExercises: excludedExerciseNames,
        weakPoints: pointsFaibles,
        sexe: profil?.gender ?? null,
      };

      // Garde le choix dans le profil pour la prochaine génération.
      if (pointsFaiblesDuProfil !== null && pointsFaibles.join('|') !== pointsFaiblesDuProfil.join('|')) {
        const { error: errFaibles } = await supabase.from('profiles').update({ weak_points: pointsFaibles.length > 0 ? pointsFaibles : null }).eq('id', user.id);
        if (!errFaibles) setPointsFaiblesDuProfil(pointsFaibles);
      }

      let programmeData;
      if (mode === 'auto') {
        // Pass constraints to program generation
        programmeData = creerProgramme(
          discFinale || 'musculation',
          objFinaux,
          freq,
          dureeAuto,
          undefined,
          programConstraints
        );
      } else {
        // Mode custom : utiliser les séances configurées
        // Phases proportional to the chosen length (the old hardcoded 8-week
        // split left a 12-week custom plan with 6 weeks of "Décharge").
        const semaines = Array.from({ length: dureeCustom }, (_, i) => ({
          week_number: i + 1,
          theme: customWeekPhase(i, dureeCustom).theme,
          sessions: seances.map(s => {
            const { setsDelta } = customWeekPhase(i, dureeCustom);
            const exercises = s.exercises.map(ex => ({
              ...ex,
              sets: /\d+\s*min\b/i.test(ex.reps) ? ex.sets : Math.max(2, ex.sets + setsDelta),
            }));
            // Recompute the real session duration from the actual exercises
            // (sets/reps/rest), instead of the static default set when the
            // session was created — otherwise the displayed duration never
            // reflects what was actually built, however many exercises the
            // user adds or removes.
            const exSeconds = exercises.reduce((sum, ex) =>
              sum + calculateExerciseTimeSeconds(ex.sets, ex.reps, ex.rest_seconds), 0);
            const duration_minutes = Math.round((exSeconds + 8 * 60) / 60); // + warmup/cooldown
            return { ...s, exercises, duration_minutes };
          }),
        }));
        const discLabel = DISCIPLINES_SPORT.find(d => d.value === discFinale)?.label || discFinale || 'Personnalisé';
        const contraintesStr = Object.entries({
          'Durée': `${contraintes.dureeSeanceMinutes}min`,
          'Niveau': contraintes.niveauFitness,
          'Matériel': contraintes.materiel.length > 0 ? `${contraintes.materiel.length} items` : undefined,
          'Santé': contraintes.problemeSante || undefined,
        }).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(', ');

        programmeData = {
          title: nomProgramme || `Programme ${discLabel}`,
          description: description || `Programme personnalisé, ${discLabel}`,
          ai_notes: `Personnalisé | Discipline: ${discLabel} | Objectifs: ${objFinaux.join(', ') || '—'} | ${seances.length} séances | ${contraintesStr}`,
          weeks: semaines,
        };
      }

      // Compute the version number fresh, right before saving — not from
      // `analyse.version`, which was read once when this page mounted and
      // can go stale (e.g. the page was open a while, or another save
      // happened in between). We look at MAX(version) across ALL programs
      // (not just the active one), so this is never thrown off by an
      // inconsistent is_active flag.
      const { data: allVersions } = await supabase
        .from('training_programs')
        .select('version')
        .eq('user_id', user.id)
        .order('version', { ascending: false })
        .limit(1);
      const nextVersion = (allVersions?.[0]?.version ?? 0) + 1;

      // Insert the new program BEFORE deactivating the old one. If the
      // insert fails for any reason, the previous program is untouched and
      // remains correctly active — the safer failure mode. Doing it the
      // other way around (deactivate first) risks leaving the user with
      // zero active programs if the insert then fails, which is what could
      // make the display look like it's showing a stale/wrong version.
      const { error } = await supabase.from('training_programs').insert({
        user_id: user.id,
        title: programmeData.title,
        description: programmeData.description,
        version: nextVersion,
        is_active: true,
        duration_weeks: mode === 'auto' ? dureeAuto : dureeCustom,
        program_data: { weeks: programmeData.weeks, constraints: programConstraints },
        ai_notes: programmeData.ai_notes,
      });
      if (error) throw error;

      // Now that the new program is safely saved, deactivate every other
      // program for this user (anything that isn't the one we just made
      // active) — including any that might have been left active by an
      // earlier partial failure.
      await supabase.from('training_programs').update({ is_active: false })
        .eq('user_id', user.id).eq('is_active', true).neq('version', nextVersion);

      setAnalyse(prev => prev ? { ...prev, versionActuelle: nextVersion, version: nextVersion + 1 } : prev);

      setSucces(true);
      setTimeout(() => {
        setSucces(false);
        analyserProgression();
        setEtape(0);
      }, 3000);
    } catch (err) {
      // The generator throws a readable French message for medical red
      // flags — show it instead of a generic error.
      setErreur(err instanceof Error && err.message && !/fetch|network|supabase/i.test(err.message)
        ? err.message
        : 'La génération a échoué. Réessaie.');
    } finally {
      setSauvegarde(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <h1 className="font-display m-0" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>
        Créer ou générer un programme
      </h1>

      {erreur && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl text-sm" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span className="flex-1">{erreur}</span>
          <button onClick={() => setErreur('')} className="icon-btn" style={{ color: '#e0a060' }} aria-label="Fermer ce message">✕</button>
        </div>
      )}

      {succes && (
        <div role="status" aria-live="polite" className="fixed bottom-6 right-6 flex items-center gap-3 px-5 py-3 rounded-xl shadow-lg animate-slide-up"
          style={{ background: 'linear-gradient(135deg, rgba(0,200,255,0.20), rgba(0,144,192,0.15))', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }}>
          <Check className="w-5 h-5" />
          Programme créé. Il est maintenant actif.
        </div>
      )}

      {/* Sélection mode */}
      <div className="flex gap-2 p-1.5 rounded-xl" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }} role="tablist" aria-label="Mode de création du programme">
        {([['auto', 'Génération adaptée', Activity], ['custom', 'Création manuelle', Zap]] as const).map(([val, lbl, Icon]) => (
          <button key={val} role="tab" aria-selected={mode === val} onClick={() => { setMode(val); setEtape(0); }} className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-lg text-sm font-bold transition-all"
            style={mode === val
              ? { background: 'linear-gradient(135deg, rgba(0,200,255,0.20), rgba(0,144,192,0.12))', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
              : { background: 'transparent', border: '1px solid transparent', color: '#8083a9' }}>
            <Icon className="w-4 h-4" />
            {lbl}
          </button>
        ))}
      </div>

      {/* ── Mode AUTO ── */}
      {mode === 'auto' && (
        <div className="space-y-5">
          {chargementAnalyse ? (
            <div className="card animate-pulse h-32" />
          ) : analyse && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { label: 'Exercices distincts', val: analyse.totalExercices, c: '#4de8ff' },
                { label: 'Séances enregistrées', val: analyse.totalSeances, c: '#a0a2b8' },
                { label: 'Progression', val: analyse.taux === 'fort' ? 'Forte' : analyse.taux === 'modere' ? 'Moyenne' : 'Faible', c: analyse.taux === 'fort' ? '#c8a060' : analyse.taux === 'modere' ? '#e8b84b' : '#4de8ff' },
                { label: 'Version actuelle', val: analyse.versionActuelle ? `v${analyse.versionActuelle}` : 'Aucune', c: '#4de8ff' },
              ].map(s => (
                <div key={s.label} className="card">
                  <p className="stat-label text-xs mb-1">{s.label}</p>
                  <p className="text-xl font-black" style={{ color: s.c }}>{s.val}</p>
                </div>
              ))}
            </div>
          )}

          {analyse && (
            <div className="card-steel flex items-start gap-3">
              <Lightbulb className="w-5 h-5 flex-shrink-0 mt-0.5" style={{ color: '#c8a060' }} />
              <p className="text-sm" style={{ color: '#a0a2b8' }}>{analyse.recommandation}</p>
            </div>
          )}

          {/* Discipline auto */}
          <div className="card space-y-4">
            <h2 className="text-sm font-bold" id="discipline_auto_label" style={{ color: '#d8daf0' }}>Discipline sportive</h2>
            {mobiliteReduiteActive && (
              <div className="flex items-start gap-2 text-xs p-2.5 rounded-lg" style={{ background: 'rgba(0,200,255,0.06)', border: '1px solid rgba(0,200,255,0.20)', color: '#9dd8ff' }}>
                <Lightbulb className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                <span>Avec "mobilité réduite" indiqué plus bas, le programme utilisera une base de séances assises dédiée à la place de la discipline choisie ici.</span>
              </div>
            )}
            <label htmlFor="discipline_auto" className="sr-only">Discipline sportive</label>
            <select id="discipline_auto" value={disciplineAuto} onChange={e => { setDisciplineAuto(e.target.value); setObjectifsAuto([]); }} className="select">
              <option value="">Choisir une discipline</option>
              {DISCIPLINES_SPORT.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>

            {disciplineAuto && objectifsDisponiblesAuto.length > 0 && (
              <div>
                <span className="stat-label mb-2 block" id="objectifs_auto_label">Objectifs dans ce sport</span>
                <div className="flex flex-wrap gap-2" role="group" aria-labelledby="objectifs_auto_label">
                  {objectifsDisponiblesAuto.map(obj => {
                    const sel = objectifsAuto.includes(obj);
                    return (
                      <button key={obj} type="button" aria-pressed={sel} onClick={() => toggleObjAuto(obj)} className="px-3 py-1.5 rounded-xl text-sm font-medium transition-all"
                        style={sel
                          ? { background: 'rgba(160,120,64,0.14)', border: '1px solid rgba(160,120,64,0.40)', color: '#c8a060' }
                          : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
                        {sel ? '✓ ' : ''}{obj}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="duree_auto" className="stat-label mb-1 block">Durée du programme</label>
              <select id="duree_auto" value={dureeAuto} onChange={e => setDureeAuto(parseInt(e.target.value))} className="select">
                {[4,6,8,10,12].map(w => <option key={w} value={w}>{w} semaines</option>)}
              </select>
            </div>
          </div>

          {/* Contraintes personnalisées */}
          <div className="card space-y-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4" style={{ color: '#c8a060' }} />
              <h2 className="text-sm font-bold" style={{ color: '#d8daf0' }}>Contraintes à prendre en compte</h2>
            </div>

            <div>
              <label htmlFor="duree_seance" className="stat-label mb-1 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Durée maximale par séance
              </label>
              <select id="duree_seance" value={contraintes.dureeSeanceMinutes} onChange={e => setContraintes(c => ({ ...c, dureeSeanceMinutes: parseInt(e.target.value) }))} className="select">
                {[30, 45, 60, 75, 90].map(m => <option key={m} value={m}>{m} minutes</option>)}
              </select>
              <p className="text-xs mt-1" style={{ color: '#8083a9' }}>
                Une séance peut finir avant si le volume utile de la semaine est atteint : pas de séries ajoutées juste pour remplir.
              </p>
            </div>

            <div>
              <span className="stat-label mb-1 flex items-center gap-1.5" id="materiel_label">
                <Dumbbell className="w-3.5 h-3.5" /> Matériel disponible
              </span>

              {/* Equipment by category */}
              <div className="space-y-3" role="group" aria-labelledby="materiel_label">
                {Object.entries(equipmentByCategory).map(([category, items]) => (
                  <div key={category}>
                    <p className="text-xs font-semibold mb-1.5 capitalize" style={{ color: '#8083a9' }}>
                      {category.replace('_', ' ')}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {items.map(eq => {
                        const sel = contraintes.materiel.includes(eq.id);
                        return (
                          <button
                            key={eq.id}
                            type="button"
                            aria-pressed={sel}
                            onClick={() => toggleEquipment(eq.id)}
                            className="px-2.5 py-1 rounded-lg text-xs font-medium transition-all"
                            style={sel
                              ? { background: 'rgba(0,200,255,0.12)', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
                              : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}
                          >
                            {sel ? '✓ ' : ''}{eq.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <WeakPointsPicker
              value={pointsFaibles}
              onChange={setPointsFaibles}
              aide={pointsFaiblesDuProfil === null
                ? "Pris en compte pour ce programme. Pour les garder d'une fois sur l'autre, la base doit être mise à jour (migration profile_weak_points)."
                : 'Plus de séries, au moins deux séances par semaine et une place en début de séance pour ces muscles. Les autres gardent leur volume normal.'}
            />
            {user && <WeakPointsSuggestion userId={user.id} actuels={pointsFaibles} onAppliquer={setPointsFaibles} />}

            <div>
              <label htmlFor="niveau_fitness" className="stat-label mb-1 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5" /> Niveau de forme
              </label>
              <select id="niveau_fitness" value={contraintes.niveauFitness} onChange={e => setContraintes(c => ({ ...c, niveauFitness: e.target.value as Contraintes['niveauFitness'] }))} className="select">
                {NIVEAUX_FITNESS.map(n => <option key={n.value} value={n.value}>{n.label}</option>)}
              </select>
              {contraintes.niveauFitness === 'avance' && (
                <p className="text-xs mt-1 flex items-start gap-1.5" style={{ color: '#ffa03c' }}>
                  <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                  Un niveau "Avancé" suppose une expérience d'entraînement récente et régulière. En cas de doute, choisis "Intermédiaire" — tu pourras progresser vers un niveau plus exigeant une fois le rythme retrouvé.
                </p>
              )}
            </div>

            <div>
              <label htmlFor="probleme_sante" className="stat-label mb-1 flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5" /> Problèmes de santé ou limitations
              </label>
              <p className="text-xs mb-1" style={{ color: '#8083a9' }}>Repris de ton profil, tu peux le changer ici.</p>
              <textarea id="probleme_sante" value={contraintes.problemeSante} onChange={e => { setClearanceConfirmee(false); setContraintes(c => ({ ...c, problemeSante: e.target.value.slice(0, 500) })); }}
                placeholder="Ex: mal au dos, blessure épaule, genou fragile..."
                rows={2} maxLength={500} className="input resize-none text-sm" />
              <div className="mt-2">
                <HealthNotesFeedback
                  healthIssues={contraintes.problemeSante}
                  medicalClearanceConfirmed={clearanceConfirmee}
                  onMedicalClearanceChange={setClearanceConfirmee}
                />
              </div>
            </div>
          </div>

          <button
            onClick={genererProgramme}
            disabled={sauvegarde || !disciplineAuto || hasRedFlags || (highRiskCategories.length > 0 && !clearanceConfirmee)}
            className="btn-primary w-full py-3 text-base justify-center"
            style={{ opacity: !disciplineAuto || hasRedFlags || (highRiskCategories.length > 0 && !clearanceConfirmee) ? 0.5 : 1 }}>
            {sauvegarde ? (
              <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Génération...</>
            ) : (
              <><Zap className="w-5 h-5" />Générer le programme</>
            )}
          </button>
          {!disciplineAuto && <p className="text-xs text-center" style={{ color: '#8083a9' }}>Choisis une discipline pour pouvoir générer le programme</p>}
          {disciplineAuto && hasRedFlags && (
            <p className="text-xs text-center" style={{ color: '#ff8080' }}>Génération désactivée. Lis le message sur ta santé plus haut.</p>
          )}
          {disciplineAuto && !hasRedFlags && highRiskCategories.length > 0 && !clearanceConfirmee && (
            <p className="text-xs text-center" style={{ color: '#ff9a9a' }}>Coche la confirmation d'accord médical ci-dessus pour activer la génération</p>
          )}
        </div>
      )}

      {/* ── Mode CUSTOM ── */}
      {mode === 'custom' && (
        <div className="space-y-5">
          {/* Étapes */}
          <div className="flex gap-1.5 p-1.5 rounded-xl" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }} role="tablist" aria-label="Étapes de création du programme">
            {['Infos', 'Discipline', 'Séances'].map((label, idx) => (
              <button key={idx} role="tab" aria-selected={etape === idx} onClick={() => setEtape(idx)} className="flex-1 py-2 rounded-lg text-sm font-semibold transition-all"
                style={etape === idx
                  ? { background: 'rgba(0,200,255,0.10)', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
                  : { background: 'transparent', border: '1px solid transparent', color: '#8083a9' }}>
                {label}
              </button>
            ))}
          </div>

          <div className="card space-y-5 min-h-96">
            {/* ÉTAPE 1 */}
            {etape === 0 && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold" style={{ color: '#d8daf0' }}>Informations du programme</h2>
                <div>
                  <label htmlFor="nom_programme" className="stat-label mb-1 block">Nom du programme</label>
                  <input id="nom_programme" type="text" value={nomProgramme} onChange={e => setNomProgramme(e.target.value.slice(0, 100))} placeholder="Mon Programme" maxLength={100} className="input" />
                </div>
                <div>
                  <label htmlFor="description_programme" className="stat-label mb-1 block">Description (optionnel)</label>
                  <textarea id="description_programme" value={description} onChange={e => setDescription(e.target.value.slice(0, 300))} placeholder="Objectifs, contexte..." rows={3} maxLength={300} className="input resize-none" />
                </div>
                <div>
                  <label htmlFor="duree_custom" className="stat-label mb-1 block">Durée</label>
                  <select id="duree_custom" value={dureeCustom} onChange={e => setDureeCustom(parseInt(e.target.value))} className="select">
                    {[4,6,8,10,12].map(w => <option key={w} value={w}>{w} semaines</option>)}
                  </select>
                </div>
              </div>
            )}

            {/* ÉTAPE 2 */}
            {etape === 1 && (
              <div className="space-y-4">
                <h2 className="text-sm font-bold" style={{ color: '#d8daf0' }}>Discipline et objectifs</h2>
                <label htmlFor="discipline_custom" className="sr-only">Discipline sportive</label>
                <select id="discipline_custom" value={discipline} onChange={e => { setDiscipline(e.target.value); setObjectifsCustom([]); }} className="select">
                  <option value="">Choisir une discipline</option>
                  {DISCIPLINES_SPORT.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>

                {discipline && objectifsDisponiblesCustom.length > 0 && (
                  <div>
                    <span className="stat-label mb-2 block" id="objectifs_custom_label">Objectifs</span>
                    <div className="flex flex-wrap gap-2" role="group" aria-labelledby="objectifs_custom_label">
                      {objectifsDisponiblesCustom.map(obj => {
                        const sel = objectifsCustom.includes(obj);
                        return (
                          <button key={obj} type="button" aria-pressed={sel} onClick={() => toggleObjCustom(obj)} className="px-3 py-1.5 rounded-xl text-sm font-medium transition-all"
                            style={sel
                              ? { background: 'rgba(160,120,64,0.14)', border: '1px solid rgba(160,120,64,0.40)', color: '#c8a060' }
                              : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
                            {sel ? '✓ ' : ''}{obj}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ÉTAPE 3 */}
            {etape === 2 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold" style={{ color: '#d8daf0' }}>Séances et exercices</h2>
                  <button
                    onClick={addSeance}
                    disabled={seances.length >= MAX_SEANCES}
                    className="btn-secondary text-xs py-1.5 px-3"
                    style={seances.length >= MAX_SEANCES ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}
                  >
                    <Plus className="w-3.5 h-3.5" /> Séance
                  </button>
                </div>
                <p className="text-xs" style={{ color: '#8083a9' }}>
                  {MAX_SEANCES} séances par semaine au maximum, pour garder au moins un jour de repos complet.
                </p>

                {seances.map((seance, sIdx) => {
                  const liveSeconds = seance.exercises.reduce((sum, ex) =>
                    sum + calculateExerciseTimeSeconds(ex.sets, ex.reps, ex.rest_seconds), 0);
                  const liveDuration = Math.round((liveSeconds + 8 * 60) / 60);
                  return (
                  <div key={sIdx} className="rounded-xl p-4 space-y-3" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
                    <div className="grid grid-cols-2 gap-2">
                      <input type="text" value={seance.day} onChange={e => updateSeance(sIdx, { day: e.target.value })} placeholder="Jour" aria-label={`Jour de la séance ${sIdx + 1}`} className="input text-sm py-2" />
                      <input type="text" value={seance.session_type} onChange={e => updateSeance(sIdx, { session_type: e.target.value })} placeholder="Type de séance" aria-label={`Type de la séance ${sIdx + 1}`} className="input text-sm py-2" />
                    </div>
                    <p className="text-xs" style={{ color: '#8083a9' }}>
                      Durée estimée : <span style={{ color: '#4de8ff', fontWeight: 600 }}>{liveDuration} min</span> (échauffement/retour au calme inclus)
                    </p>

                    <div className="space-y-2">
                      {seance.exercises.map((ex, eIdx) => {
                        const instructionsAffichees = ex.instructions || getGenericInstructions(ex.name);
                        return (
                        <div key={eIdx} className="space-y-1">
                          <div className="flex gap-2 items-center">
                            <ExercisePictogram exerciseName={ex.name} size={40} style={{ color: '#4de8ff', flexShrink: 0 }} />
                            <input type="text" value={ex.name} onChange={e => updateExercice(sIdx, eIdx, { name: e.target.value })} placeholder="Exercice" aria-label={`Nom de l'exercice ${eIdx + 1} (séance ${sIdx + 1})`} className="input text-xs py-1.5 flex-1" maxLength={100} />
                            <input type="number" value={ex.sets} onChange={e => updateExercice(sIdx, eIdx, { sets: Math.max(1, parseInt(e.target.value) || 1) })} min="1" max="10" aria-label={`Nombre de séries pour ${ex.name || `exercice ${eIdx + 1}`}`} className="input text-xs py-1.5 w-14 text-center" />
                            <input type="text" value={ex.reps} onChange={e => updateExercice(sIdx, eIdx, { reps: e.target.value })} placeholder="Reps" aria-label={`Répétitions pour ${ex.name || `exercice ${eIdx + 1}`}`} className="input text-xs py-1.5 w-20" maxLength={20} />
                            <button type="button" onClick={() => removeExercice(sIdx, eIdx)} className="icon-btn flex-shrink-0" style={{ color: '#8d90ad' }}
                              aria-label={`Supprimer l'exercice ${ex.name || eIdx + 1}`}
                              onMouseEnter={e => (e.currentTarget.style.color = '#4de8ff')}
                              onMouseLeave={e => (e.currentTarget.style.color = '#8d90ad')}>
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {instructionsAffichees && (
                            <p className="text-xs pl-1" style={{ color: '#a07840' }}>{instructionsAffichees}</p>
                          )}
                        </div>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between">
                      <button onClick={() => addExercice(sIdx)} className="text-xs flex items-center gap-1" style={{ color: '#c8a060' }}
                        onMouseEnter={e => (e.currentTarget.style.color = '#e0c080')}
                        onMouseLeave={e => (e.currentTarget.style.color = '#c8a060')}>
                        <Plus className="w-3.5 h-3.5" /> Exercice
                      </button>
                      {seances.length > 1 && (
                        <button onClick={() => removeSeance(sIdx)} className="text-xs" style={{ color: '#8d90ad' }}
                          onMouseEnter={e => (e.currentTarget.style.color = '#4de8ff')}
                          onMouseLeave={e => (e.currentTarget.style.color = '#8d90ad')}>
                          Supprimer la séance
                        </button>
                      )}
                    </div>
                  </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Navigation */}
          <div className="flex justify-between gap-3">
            <button onClick={() => setEtape(Math.max(0, etape - 1))} disabled={etape === 0} className="btn-secondary" style={{ opacity: etape === 0 ? 0.3 : 1 }}>
              Retour
            </button>
            {etape < 2 ? (
              <button onClick={() => setEtape(etape + 1)} className="btn-primary">Continuer</button>
            ) : (
              <button onClick={genererProgramme} disabled={sauvegarde || seances.length === 0} className="btn-primary">
                {sauvegarde ? (
                  <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Création...</>
                ) : (
                  <><Zap className="w-4 h-4" />Créer le programme</>
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}