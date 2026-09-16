import { useState, useMemo, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { Dumbbell, CircleAlert as AlertCircle, Activity } from 'lucide-react';
import { creerProgramme, DISCIPLINES_SPORT, OBJECTIFS_PAR_DISCIPLINE, detectHealthCategories, detectRedFlags, HIGH_RISK_HEALTH_CATEGORIES } from '../lib/programTemplates';
import type { ProgramConstraints } from '../lib/programTemplates';
import { genererRoutineMobilite } from '../lib/mobilityTemplates';
import HealthNotesFeedback from '../components/HealthNotesFeedback';

const JOURS_SEMAINE = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const MAX_JOURS_ENTRAINEMENT = 6; // toujours garder au moins un jour de repos complet

// ── Color tokens ──
const V = {
  bg:      '#08090e',
  bgGrad:  'radial-gradient(ellipse at 20% 60%, rgba(0,200,255,0.07) 0%, transparent 55%), radial-gradient(ellipse at 80% 20%, rgba(160,120,64,0.07) 0%, transparent 55%)',
  text:    '#f0f2fa',
  muted:   '#8083a9',
  sub:     '#a0a2b8',
  // volt
  voltBg:  'rgba(0,200,255,0.10)',
  voltBd:  'rgba(0,200,255,0.28)',
  voltTxt: '#4de8ff',
  voltAct: 'linear-gradient(135deg, rgba(0,200,255,0.14), rgba(0,144,192,0.08))',
  voltActBd: 'rgba(0,200,255,0.30)',
  // bronze
  bronzeBg:  'rgba(160,120,64,0.12)',
  bronzeBd:  'rgba(160,120,64,0.28)',
  bronzeTxt: '#c8a060',
  bronzeAct: 'linear-gradient(135deg, rgba(160,120,64,0.14), rgba(120,88,40,0.10))',
  bronzeActBd: 'rgba(160,120,64,0.35)',
  // neutral
  surfBg:  'rgba(255,255,255,0.025)',
  surfBd:  'rgba(255,255,255,0.07)',
  // error
  errBg:   'rgba(200,100,0,0.10)',
  errBd:   'rgba(200,100,0,0.28)',
  errTxt:  '#e0a060',
} as const;

// ──────────────────────────────────────────────────────────────────────────────
// AUTH PAGE
// ──────────────────────────────────────────────────────────────────────────────
export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [consentGiven, setConsentGiven] = useState(false);
  const [emailNotConfirmed, setEmailNotConfirmed] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    if (mode === 'register' && !fullName.trim()) { setError('Le nom est requis.'); return; }
    if (mode === 'register' && !consentGiven) { setError('Merci de confirmer avoir lu les informations de sécurité ci-dessous avant de créer un compte.'); return; }
    if (password.length < 6) { setError('Mot de passe minimum 6 caractères.'); return; }

    setError('');
    setInfo('');
    setEmailNotConfirmed(false);
    setLoading(true);
    try {
      if (mode === 'register') {
        const { error: err, data } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() } },
        });
        if (err) throw err;
        // The profiles insert needs an authenticated session for auth.uid()
        // to satisfy the RLS policy. When the Supabase project requires
        // email confirmation, signUp() returns a user but NO session yet —
        // attempting the insert here would be sent unauthenticated and
        // always get rejected by RLS, which is exactly what produced the
        // "compte créé, mais erreur de configuration du profil" message.
        // In that case we skip it entirely here; the profile is created
        // automatically on the user's first real login instead (see
        // App.tsx's checkOnboarding), once an actual session exists.
        if (data.user && data.session) {
          const { error: profileError } = await supabase.from('profiles').insert({
            id: data.user.id,
            full_name: fullName.trim().slice(0, 100),
            onboarding_completed: false,
          });
          if (profileError) {
            setError("Compte créé, mais une erreur est survenue lors de la configuration du profil. Reconnectez-vous pour réessayer.");
            setLoading(false);
            return;
          }
        }
        // Si le projet Supabase exige une confirmation d'email, l'inscription
        // ne crée AUCUNE session (data.session est null) même si data.user
        // existe. Sans ce message, l'utilisateur reste silencieusement sur
        // cet écran sans comprendre pourquoi "rien ne se passe" après avoir
        // créé son compte.
        if (data.user && !data.session) {
          setInfo("Compte créé ! Vérifiez votre boîte mail (et vos spams) et cliquez sur le lien de confirmation avant de vous connecter.");
          setMode('login');
        }
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (err) throw err;
      }
    } catch (err: unknown) {
      if (err instanceof Error) {
        if (err.message === 'Email not confirmed') {
          setEmailNotConfirmed(true);
          setError("Cette adresse n'a pas encore été confirmée. Vérifiez votre boîte mail (et vos spams), ou renvoyez l'email ci-dessous.");
        } else {
          setError(err.message === 'Invalid login credentials' ? 'Email ou mot de passe incorrect.' : err.message);
        }
      } else {
        setError('Une erreur est survenue.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendConfirmation = async () => {
    if (!email.trim()) return;
    setResendLoading(true);
    setError('');
    try {
      const { error: err } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
      if (err) throw err;
      setInfo('Email de confirmation renvoyé ! Vérifiez votre boîte mail (et vos spams).');
      setEmailNotConfirmed(false);
    } catch {
      setError("Impossible de renvoyer l'email pour le moment. Réessayez dans quelques instants.");
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: V.bg, backgroundImage: V.bgGrad }}>
      <div className="w-full max-w-md animate-fade-in">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-5 overflow-hidden"
            style={{ boxShadow: '0 0 35px rgba(0,200,255,0.30), 0 0 15px rgba(160,120,64,0.20)' }}>
            <img src="/IMG_1246.png" alt="Spartan" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-4xl font-black" style={{ color: V.text, letterSpacing: '-0.03em' }}>Spartan</h1>
          <p className="mt-2 text-sm" style={{ color: V.muted }}>Tout le monde a un potentiel à exploiter</p>
        </div>

        <div className="card">
          <div className="flex gap-1 mb-6 p-1 rounded-xl" style={{ background: 'rgba(255,255,255,0.03)', border: `1px solid ${V.surfBd}` }}>
            {(['login', 'register'] as const).map((m, i) => (
              <button key={m} onClick={() => { setMode(m); setError(''); setInfo(''); setEmailNotConfirmed(false); }} className="flex-1 py-2 rounded-lg text-sm font-bold transition-all"
                style={mode === m
                  ? { background: V.voltAct, border: `1px solid ${V.voltActBd}`, color: V.voltTxt }
                  : { background: 'transparent', border: '1px solid transparent', color: V.muted }}>
                {i === 0 ? 'Connexion' : 'Inscription'}
              </button>
            ))}
          </div>

          {error && (
            <div role="alert" className="flex items-center gap-2 p-3 rounded-xl mb-4 text-sm" style={{ background: V.errBg, border: `1px solid ${V.errBd}`, color: V.errTxt }}>
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {error}
            </div>
          )}
          {info && (
            <div role="status" aria-live="polite" className="flex items-center gap-2 p-3 rounded-xl mb-4 text-sm" style={{ background: 'rgba(160,120,64,0.10)', border: '1px solid rgba(160,120,64,0.28)', color: V.bronzeTxt }}>
              {info}
            </div>
          )}
          {emailNotConfirmed && (
            <button type="button" onClick={handleResendConfirmation} disabled={resendLoading} className="w-full mb-4 py-2 rounded-xl text-sm font-semibold transition-all"
              style={{ background: 'transparent', border: `1px solid ${V.voltBd}`, color: V.voltTxt, opacity: resendLoading ? 0.6 : 1 }}>
              {resendLoading ? 'Envoi...' : "Renvoyer l'email de confirmation"}
            </button>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'register' && (
              <input type="text" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Nom complet" required maxLength={100} className="input" />
            )}
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Adresse email" required className="input" />
            <div className="relative">
              <input type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required minLength={6} placeholder="Mot de passe (min. 6 caractères)" className="input pr-12" />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-sm" style={{ color: V.muted }}>
                {showPassword ? 'Cacher' : 'Voir'}
              </button>
            </div>
            {mode === 'register' && (
              <label className="flex items-start gap-2 text-xs p-2.5 rounded-lg cursor-pointer" style={{ background: V.surfBg, border: `1px solid ${V.surfBd}`, color: V.sub }}>
                <input type="checkbox" checked={consentGiven} onChange={e => setConsentGiven(e.target.checked)} className="mt-0.5 flex-shrink-0" />
                <span>
                  Je comprends que Spartan génère des programmes d'entraînement automatiquement à partir des informations que je fournis,
                  que ces programmes ne remplacent pas un avis médical, et qu'il m'appartient de consulter un professionnel de santé
                  avant de commencer une activité physique, en particulier en cas de doute sur mon état de santé.
                </span>
              </label>
            )}
            <button type="submit" disabled={loading} className="btn-primary w-full py-3 text-base justify-center mt-2"
              style={{ opacity: loading ? 0.7 : 1 }}>
              {loading ? (
                <><div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />{mode === 'login' ? 'Connexion...' : 'Création...'}</>
              ) : (
                mode === 'login' ? 'Se connecter' : 'Créer mon compte'
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────────
// ONBOARDING PAGE
// ──────────────────────────────────────────────────────────────────────────────
export function OnboardingPage({ onComplete }: { onComplete: () => void }) {
  const { user } = useAuth();
  const [etape, setEtape] = useState(0);
  const [form, setForm] = useState({
    full_name: '', age: '', weight_kg: '', target_weight_kg: '',
    height_cm: '', gender: '', physical_goal: '', activity_level: '',
    training_frequency: '3', training_days: [] as string[], outside_training: '', health_notes: '',
    sport_discipline: '', sport_discipline_custom: '',
    sport_objectives: [] as string[], sport_level: 'debutant',
    mobility_enabled: true, mobility_duration: '15', mobility_equipment: [] as string[],
  });
  const [loading, setLoading] = useState(false);
  const [erreur, setErreur] = useState('');
  const [clearanceConfirmee, setClearanceConfirmee] = useState(false);

  const highRiskCategories = useMemo(
    () => detectHealthCategories(form.health_notes).filter(c => HIGH_RISK_HEALTH_CATEGORIES.includes(c)),
    [form.health_notes]
  );
  const hasRedFlags = useMemo(() => detectRedFlags(form.health_notes).length > 0, [form.health_notes]);
  const mobiliteReduiteActive = useMemo(() => detectHealthCategories(form.health_notes).includes('mobilite_reduite'), [form.health_notes]);

  // Any edit to the health text invalidates a previous confirmation.
  useEffect(() => {
    setClearanceConfirmee(false);
  }, [form.health_notes]);

  const ETAPES = ['Profil', 'Sport', 'Objectifs', 'Activité', 'Mobilité', 'Récap'];
  const progres = (etape / (ETAPES.length - 1)) * 100;

  const OBJECTIFS_PHYSIQUES = [
    { value: 'perte_de_poids', label: 'Perte de poids' },
    { value: 'prise_de_masse', label: 'Prise de masse' },
    { value: 'recomposition_corporelle', label: 'Recomposition corporelle' },
    { value: 'endurance', label: 'Endurance' },
    { value: 'force', label: 'Force' },
    { value: 'sante_generale', label: 'Santé générale' },
  ];

  const NIVEAUX_ACTIVITE = [
    { value: 'sedentaire', label: 'Sédentaire', desc: 'Travail de bureau, peu de mouvement' },
    { value: 'leger', label: 'Léger', desc: '1-2 séances par semaine' },
    { value: 'modere', label: 'Modéré', desc: '3-4 séances par semaine' },
    { value: 'actif', label: 'Actif', desc: '5-6 séances par semaine' },
    { value: 'tres_actif', label: 'Très actif', desc: '7+ séances ou sport quotidien' },
  ];

  const NIVEAUX_SPORT = [
    { value: 'debutant', label: 'Débutant' },
    { value: 'intermediaire', label: 'Intermédiaire' },
    { value: 'avance', label: 'Avancé' },
  ];

  const EQUIPEMENT_MOBILITE = [
    { value: 'sangle_etirement', label: 'Sangle d\'étirement' },
    { value: 'bloc_yoga', label: 'Bloc de yoga' },
    { value: 'balle_massage', label: 'Balle de massage' },
  ];

  const toggleEquipementMobilite = (value: string) => setForm(f => ({
    ...f,
    mobility_equipment: f.mobility_equipment.includes(value)
      ? f.mobility_equipment.filter(v => v !== value)
      : [...f.mobility_equipment, value],
  }));

  const objectifsDisponibles = OBJECTIFS_PAR_DISCIPLINE[form.sport_discipline] ?? OBJECTIFS_PAR_DISCIPLINE.aucun;

  const toggleObjSport = (obj: string) => setForm(f => ({ ...f, sport_objectives: f.sport_objectives.includes(obj) ? f.sport_objectives.filter(o => o !== obj) : [...f.sport_objectives, obj] }));

  const validerEtape = (): string | null => {
    if (ETAPES[etape] === 'Profil') {
      if (form.age && (parseInt(form.age) < 10 || parseInt(form.age) > 120)) return 'Âge invalide (10-120 ans).';
      if (form.weight_kg && (parseFloat(form.weight_kg) < 20 || parseFloat(form.weight_kg) > 500)) return 'Poids invalide.';
      if (form.height_cm && (parseInt(form.height_cm) < 100 || parseInt(form.height_cm) > 250)) return 'Taille invalide.';
    }
    return null;
  };

  const avancer = () => {
    const err = validerEtape();
    if (err) { setErreur(err); return; }
    setErreur('');
    setEtape(e => e + 1);
  };

  const handleTerminer = async () => {
    if (!user) return;
    setLoading(true);
    setErreur('');
    try {
      await supabase.from('profiles').upsert({
        id: user.id,
        full_name: form.full_name.trim().slice(0, 100),
        age: parseInt(form.age) || null,
        weight_kg: parseFloat(form.weight_kg) || null,
        target_weight_kg: form.target_weight_kg ? parseFloat(form.target_weight_kg) : parseFloat(form.weight_kg) || null,
        height_cm: parseInt(form.height_cm) || null,
        gender: form.gender,
        physical_goal: form.physical_goal,
        activity_level: form.activity_level,
        training_frequency: parseInt(form.training_frequency) || 3,
        training_days: form.training_days.length > 0 ? form.training_days : null,
        outside_training: form.outside_training.slice(0, 100),
        health_notes: form.health_notes.slice(0, 500),
        sport_discipline: form.sport_discipline,
        sport_discipline_custom: form.sport_discipline_custom.slice(0, 100),
        sport_objectives: form.sport_objectives,
        sport_level: form.sport_level,
        onboarding_completed: true,
      });

      const freq = parseInt(form.training_frequency) || 3;
      const disc = form.sport_discipline || 'musculation';
      const onboardingConstraints: ProgramConstraints = {
        sessionDurationMinutes: 60,
        equipment: [],
        healthIssues: form.health_notes,
        fitnessLevel: form.sport_level as ProgramConstraints['fitnessLevel'],
        age: form.age ? parseInt(form.age) : undefined,
        preferredDays: form.training_days.length > 0 ? form.training_days : undefined,
      };
      const programme = creerProgramme(disc, form.sport_objectives, freq, 8, undefined, onboardingConstraints);

      const { data: allVersions } = await supabase
        .from('training_programs')
        .select('version')
        .eq('user_id', user.id)
        .order('version', { ascending: false })
        .limit(1);
      const nextVersion = (allVersions?.[0]?.version ?? 0) + 1;

      const { error: insertError } = await supabase.from('training_programs').insert({
        user_id: user.id,
        title: programme.title,
        description: programme.description,
        version: nextVersion,
        is_active: true,
        duration_weeks: 8,
        program_data: { weeks: programme.weeks },
        ai_notes: programme.ai_notes,
      });
      if (insertError) throw insertError;

      await supabase.from('training_programs').update({ is_active: false })
        .eq('user_id', user.id).eq('is_active', true).neq('version', nextVersion);

      if (form.mobility_enabled) {
        const dureeMobilite = parseInt(form.mobility_duration) || 15;
        const routine = genererRoutineMobilite({
          dureeMinutes: dureeMobilite,
          equipment: form.mobility_equipment,
          healthIssues: form.health_notes,
          age: form.age ? parseInt(form.age) : undefined,
        });
        await supabase.from('mobility_routines').upsert({
          user_id: user.id,
          enabled: true,
          duration_minutes: dureeMobilite,
          equipment: form.mobility_equipment,
          health_issues: form.health_notes.slice(0, 500),
          routine_data: routine,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id' });
      }

      onComplete();
    } catch {
      setErreur('Erreur lors de l\'enregistrement. Réessayez.');
    } finally {
      setLoading(false);
    }
  };

  const toggleTrainingDay = (jour: string) => {
    if (form.training_days.includes(jour)) {
      const next = form.training_days.filter(j => j !== jour);
      setForm(f => ({ ...f, training_days: next, training_frequency: next.length > 0 ? String(next.length) : f.training_frequency }));
      setErreur('');
      return;
    }
    if (form.training_days.length >= MAX_JOURS_ENTRAINEMENT) {
      setErreur(`Choisissez au maximum ${MAX_JOURS_ENTRAINEMENT} jours — gardez au moins un jour de repos complet.`);
      return;
    }
    const next = [...form.training_days, jour];
    setForm(f => ({ ...f, training_days: next, training_frequency: String(next.length) }));
    setErreur('');
  };

  const selStyle = (on: boolean, variant: 'volt' | 'bronze' = 'volt') => on
    ? variant === 'volt'
      ? { background: V.voltAct, border: `1px solid ${V.voltActBd}`, color: V.voltTxt }
      : { background: V.bronzeAct, border: `1px solid ${V.bronzeActBd}`, color: V.bronzeTxt }
    : { background: V.surfBg, border: `1px solid ${V.surfBd}`, color: V.muted };

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: V.bg, backgroundImage: V.bgGrad }}>
      <div className="w-full max-w-2xl animate-fade-in">
        <div className="text-center mb-6">
          <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl mb-3 overflow-hidden"
            style={{ boxShadow: '0 0 20px rgba(0,200,255,0.25)' }}>
            <img src="/IMG_1246.png" alt="Spartan" className="w-full h-full object-cover" />
          </div>
          <p className="text-sm font-semibold" style={{ color: V.muted }}>
            Étape {etape + 1} sur {ETAPES.length} — {ETAPES[etape]}
          </p>
        </div>

        {/* Barre de progression */}
        <div className="h-1.5 rounded-full mb-8 overflow-hidden" style={{ background: 'rgba(255,255,255,0.05)' }}>
          <div className="h-full rounded-full transition-all duration-500"
            style={{ width: `${progres}%`, background: 'linear-gradient(90deg, #00c8ff, #c8a060)' }} />
        </div>

        <div className="card min-h-96 flex flex-col">
          {erreur && (
            <div role="alert" className="flex items-center gap-2 p-3 rounded-xl mb-4 text-sm" style={{ background: V.errBg, border: `1px solid ${V.errBd}`, color: V.errTxt }}>
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {erreur}
            </div>
          )}

          <div className="flex-1 space-y-4">

            {ETAPES[etape] === 'Profil' && (
              <div className="space-y-4 animate-fade-in">
                <h2 className="text-xl font-bold" style={{ color: V.text }}>Votre profil</h2>
                <p className="text-sm" style={{ color: V.muted }}>Ces informations personnalisent votre programme.</p>
                <input value={form.full_name} onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))} placeholder="Nom complet" maxLength={100} className="input" />
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" value={form.age} onChange={e => setForm(f => ({ ...f, age: e.target.value }))} placeholder="Âge" min="10" max="120" className="input" />
                  <select value={form.gender} onChange={e => setForm(f => ({ ...f, gender: e.target.value }))} className="select">
                    <option value="">Genre</option>
                    <option value="homme">Homme</option>
                    <option value="femme">Femme</option>
                    <option value="autre">Autre</option>
                  </select>
                  <input type="number" value={form.height_cm} onChange={e => setForm(f => ({ ...f, height_cm: e.target.value }))} placeholder="Taille (cm)" min="100" max="250" className="input" />
                  <input type="number" value={form.weight_kg} onChange={e => setForm(f => ({ ...f, weight_kg: e.target.value }))} placeholder="Poids (kg)" step="0.1" min="20" max="500" className="input" />
                </div>
                <input type="number" value={form.target_weight_kg} onChange={e => setForm(f => ({ ...f, target_weight_kg: e.target.value }))} placeholder="Poids cible (kg, optionnel)" step="0.1" min="20" max="500" className="input" />
              </div>
            )}

            {ETAPES[etape] === 'Sport' && (
              <div className="space-y-4 animate-fade-in">
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5" style={{ color: '#00c8ff' }} />
                  <h2 className="text-xl font-bold" style={{ color: V.text }}>Votre discipline sportive</h2>
                </div>
                <p className="text-sm" style={{ color: V.muted }}>
                  Votre programme sera entièrement adapté à votre sport et vos objectifs dans ce sport.
                </p>

                <div>
                  <label className="stat-label mb-2 block">Sport pratiqué</label>
                  {mobiliteReduiteActive && (
                    <div className="flex items-start gap-2 text-xs p-2.5 rounded-lg mb-2" style={{ background: 'rgba(0,200,255,0.06)', border: '1px solid rgba(0,200,255,0.20)', color: '#9dd8ff' }}>
                      <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                      <span>Avec "mobilité réduite" indiqué à l'étape Activité, le programme utilisera une base de séances assises dédiée à la place de la discipline choisie ici.</span>
                    </div>
                  )}
                  <select value={form.sport_discipline} onChange={e => setForm(f => ({ ...f, sport_discipline: e.target.value, sport_objectives: [] }))} className="select">
                    <option value="">Choisir une discipline</option>
                    {DISCIPLINES_SPORT.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                  </select>
                </div>

                {form.sport_discipline === 'autre' && (
                  <input value={form.sport_discipline_custom} onChange={e => setForm(f => ({ ...f, sport_discipline_custom: e.target.value }))} placeholder="Précisez votre discipline" maxLength={100} className="input" />
                )}

                {form.sport_discipline && (
                  <>
                    <div>
                      <span className="stat-label mb-2 block" id="sport_level_onboarding_label">Votre niveau</span>
                      <div className="flex gap-2" role="radiogroup" aria-labelledby="sport_level_onboarding_label">
                        {NIVEAUX_SPORT.map(n => (
                          <button key={n.value} type="button" role="radio" aria-checked={form.sport_level === n.value} onClick={() => setForm(f => ({ ...f, sport_level: n.value }))} className="flex-1 py-2 rounded-xl text-sm font-semibold transition-all"
                            style={selStyle(form.sport_level === n.value, 'volt')}>
                            {n.label}
                          </button>
                        ))}
                      </div>
                      {form.sport_level === 'avance' && (
                        <p className="text-xs mt-1.5 flex items-start gap-1.5" style={{ color: '#ffa03c' }}>
                          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                          Un niveau "Avancé" suppose une expérience d'entraînement récente et régulière. En cas de doute, choisis "Intermédiaire" pour commencer.
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="stat-label mb-2 block">Objectifs dans ce sport (plusieurs possibles)</label>
                      <div className="flex flex-wrap gap-2">
                        {objectifsDisponibles.map(obj => {
                          const sel = form.sport_objectives.includes(obj);
                          return (
                            <button key={obj} onClick={() => toggleObjSport(obj)} className="px-3 py-2 rounded-xl text-sm font-medium transition-all"
                              style={selStyle(sel, 'bronze')}>
                              {sel ? '✓ ' : ''}{obj}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {ETAPES[etape] === 'Objectifs' && (
              <div className="space-y-4 animate-fade-in">
                <h2 className="text-xl font-bold" style={{ color: V.text }}>Objectif physique principal</h2>
                <p className="text-sm" style={{ color: V.muted }}>En complément de votre sport, quel est votre objectif physique ?</p>
                <div className="grid grid-cols-2 gap-3">
                  {OBJECTIFS_PHYSIQUES.map(g => (
                    <button key={g.value} onClick={() => setForm(f => ({ ...f, physical_goal: g.value }))} className="p-4 rounded-xl text-left transition-all"
                      style={selStyle(form.physical_goal === g.value, 'volt')}>
                      <p className="text-sm font-semibold">{g.label}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {ETAPES[etape] === 'Activité' && (
              <div className="space-y-4 animate-fade-in">
                <h2 className="text-xl font-bold" style={{ color: V.text }}>Niveau d'activité</h2>
                <div className="space-y-2">
                  {NIVEAUX_ACTIVITE.map(a => (
                    <button key={a.value} onClick={() => setForm(f => ({ ...f, activity_level: a.value }))} className="w-full p-4 rounded-xl text-left transition-all"
                      style={selStyle(form.activity_level === a.value, 'volt')}>
                      <p className="text-sm font-semibold">{a.label}</p>
                      <p className="text-xs mt-0.5" style={{ color: V.muted }}>{a.desc}</p>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="stat-label mb-1 block">Séances / semaine</label>
                    <select
                      value={form.training_frequency}
                      onChange={e => setForm(f => ({ ...f, training_frequency: e.target.value }))}
                      disabled={form.training_days.length > 0}
                      className="select"
                      style={form.training_days.length > 0 ? { opacity: 0.6, cursor: 'not-allowed' } : undefined}
                    >
                      {[1,2,3,4,5,6].map(n => <option key={n} value={n}>{n}</option>)}
                    </select>
                    <p className="text-xs mt-1" style={{ color: V.muted }}>
                      6 séances maximum — au moins un jour de repos complet est nécessaire.
                    </p>
                  </div>
                  <div>
                    <label className="stat-label mb-1 block">Activité hors gym</label>
                    <input value={form.outside_training} onChange={e => setForm(f => ({ ...f, outside_training: e.target.value }))} placeholder="Ex: marche, vélo" maxLength={100} className="input" />
                  </div>
                </div>
                <div>
                  <span className="stat-label mb-2 block">Jours d'entraînement (optionnel)</span>
                  <div className="flex flex-wrap gap-2">
                    {JOURS_SEMAINE.map(jour => (
                      <button key={jour} type="button" onClick={() => toggleTrainingDay(jour)} className="px-3 py-1.5 rounded-xl text-sm font-medium transition-all"
                        style={selStyle(form.training_days.includes(jour), 'volt')}>
                        {form.training_days.includes(jour) ? '✓ ' : ''}{jour}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs mt-2" style={{ color: V.muted }}>
                    {form.training_days.length > 0
                      ? "Votre programme sera calé exactement sur ces jours."
                      : "Laissez vide pour laisser l'application choisir automatiquement les jours."}
                  </p>
                </div>
                <label htmlFor="onboarding_health_notes" className="sr-only">Blessures ou limitations physiques</label>
                <textarea id="onboarding_health_notes" value={form.health_notes} onChange={e => setForm(f => ({ ...f, health_notes: e.target.value }))} placeholder="Blessures ou limitations physiques (optionnel)" rows={3} maxLength={500} className="input resize-none" />
                <div className="mt-2">
                  <HealthNotesFeedback
                    healthIssues={form.health_notes}
                    medicalClearanceConfirmed={clearanceConfirmee}
                    onMedicalClearanceChange={setClearanceConfirmee}
                  />
                </div>
              </div>
            )}

            {ETAPES[etape] === 'Mobilité' && (
              <div className="space-y-4 animate-fade-in">
                <h2 className="text-xl font-bold" style={{ color: V.text }}>Routine quotidienne de mobilité</h2>
                <p className="text-sm" style={{ color: V.muted }}>
                  Une courte routine d'étirements/mobilité à faire chaque jour, entraînement ou non. Modifiable à tout moment depuis l'onglet dédié.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button onClick={() => setForm(f => ({ ...f, mobility_enabled: true }))} className="p-4 rounded-xl text-left transition-all" style={selStyle(form.mobility_enabled, 'volt')}>
                    <p className="text-sm font-semibold">Oui, activer</p>
                  </button>
                  <button onClick={() => setForm(f => ({ ...f, mobility_enabled: false }))} className="p-4 rounded-xl text-left transition-all" style={selStyle(!form.mobility_enabled, 'volt')}>
                    <p className="text-sm font-semibold">Non, pas pour l'instant</p>
                  </button>
                </div>
                {form.mobility_enabled && (
                  <>
                    <div>
                      <label className="stat-label mb-1 block">Durée de la routine</label>
                      <select value={form.mobility_duration} onChange={e => setForm(f => ({ ...f, mobility_duration: e.target.value }))} className="select">
                        <option value="10">10 minutes</option>
                        <option value="15">15 minutes</option>
                        <option value="20">20 minutes</option>
                      </select>
                    </div>
                    <div>
                      <label className="stat-label mb-1 block">Matériel disponible (optionnel)</label>
                      <div className="grid grid-cols-1 gap-2">
                        {EQUIPEMENT_MOBILITE.map(eq => (
                          <button key={eq.value} onClick={() => toggleEquipementMobilite(eq.value)} className="w-full p-3 rounded-xl text-left transition-all"
                            style={selStyle(form.mobility_equipment.includes(eq.value), 'volt')}>
                            <p className="text-sm font-semibold">{eq.label}</p>
                          </button>
                        ))}
                      </div>
                      <p className="text-xs mt-2" style={{ color: V.muted }}>
                        Sans rien cocher, la routine reste 100% au poids du corps.
                      </p>
                    </div>
                  </>
                )}
              </div>
            )}

            {ETAPES[etape] === 'Récap' && (
              <div className="space-y-4 animate-fade-in">
                <h2 className="text-xl font-bold" style={{ color: V.text }}>Récapitulatif</h2>
                <p className="text-sm" style={{ color: V.muted }}>Vérifiez vos informations avant de générer votre programme.</p>
                {[
                  { titre: 'Profil', contenu: `${form.full_name || '—'} • ${form.age || '—'} ans • ${form.gender || '—'} • ${form.height_cm || '—'} cm • ${form.weight_kg || '—'} kg` },
                  { titre: 'Discipline sportive', contenu: DISCIPLINES_SPORT.find(d => d.value === form.sport_discipline)?.label || '—', badge: mobiliteReduiteActive ? 'Remplacée par la base de séances assises (mobilité réduite)' : (form.sport_objectives.length > 0 ? form.sport_objectives.join(', ') : undefined) },
                  { titre: 'Objectif physique', contenu: form.physical_goal?.replace(/_/g, ' ') || '—' },
                  { titre: 'Activité', contenu: `${form.activity_level?.replace(/_/g, ' ') || '—'} • ${form.training_frequency} séances / sem` },
                  { titre: 'Mobilité quotidienne', contenu: form.mobility_enabled ? `Activée • ${form.mobility_duration} min/jour` : 'Désactivée' },
                ].map(item => (
                  <div key={item.titre} className="p-4 rounded-xl" style={{ background: V.surfBg, border: `1px solid ${V.surfBd}` }}>
                    <p className="stat-label mb-1">{item.titre}</p>
                    <p className="text-sm" style={{ color: '#c0c2d8' }}>{item.contenu}</p>
                    {item.badge && <p className="text-xs mt-1" style={{ color: V.bronzeTxt }}>{item.badge}</p>}
                  </div>
                ))}
                {form.health_notes.trim() && (
                  <div className="p-4 rounded-xl" style={{ background: V.surfBg, border: `1px solid ${V.surfBd}` }}>
                    <p className="stat-label mb-1">Santé &amp; limitations</p>
                    <p className="text-sm mb-2" style={{ color: '#c0c2d8' }}>{form.health_notes}</p>
                    <HealthNotesFeedback
                      healthIssues={form.health_notes}
                      medicalClearanceConfirmed={clearanceConfirmee}
                      onMedicalClearanceChange={setClearanceConfirmee}
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-between pt-5 mt-5" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
            <button onClick={() => { setEtape(e => e - 1); setErreur(''); }} disabled={etape === 0} className="btn-secondary" style={{ opacity: etape === 0 ? 0.3 : 1 }}>
              Retour
            </button>
            {etape < ETAPES.length - 1 ? (
              <button onClick={avancer} className="btn-primary">Continuer</button>
            ) : (
              <button
                onClick={handleTerminer}
                disabled={loading || hasRedFlags || (highRiskCategories.length > 0 && !clearanceConfirmee)}
                className="btn-primary"
              >
                {loading ? (
                  <><div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />Génération...</>
                ) : (
                  <><Dumbbell className="w-4 h-4" />Générer mon programme</>
                )}
              </button>
            )}
          </div>
          {hasRedFlags && (
            <p className="text-xs text-right mt-2" style={{ color: '#ff8080' }}>Génération désactivée — voir le message concernant ta santé (étape Activité)</p>
          )}
          {!hasRedFlags && highRiskCategories.length > 0 && !clearanceConfirmee && (
            <p className="text-xs text-right mt-2" style={{ color: '#ff9a9a' }}>Coche la confirmation d'accord médical (étape Activité ou ci-dessus) pour activer la génération</p>
          )}
        </div>
      </div>
    </div>
  );
}