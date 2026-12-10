import { useToast } from '../context/ToastContext';
import { useEffect, useState, useMemo, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { User, Save, X, CircleAlert as AlertCircle, CircleCheck as CheckCircle, Activity } from 'lucide-react';
import { DISCIPLINES_SPORT, OBJECTIFS_PAR_DISCIPLINE } from '../lib/programTemplates';
import HealthNotesFeedback from '../components/HealthNotesFeedback';
import WeakPointsPicker from '../components/WeakPointsPicker';
import WeakPointsSuggestion from '../components/WeakPointsSuggestion';

interface Profile {
  id: string;
  full_name: string;
  age: number | null;
  weight_kg: number | null;
  target_weight_kg: number | null;
  height_cm: number | null;
  gender: string;
  physical_goal: string;
  sport_goal: string;
  sport_discipline: string;
  sport_discipline_custom: string;
  sport_objectives: string[];
  sport_level: string;
  activity_level: string;
  training_frequency: number;
  training_days: string[] | null;
  outside_training: string;
  health_notes: string;
  /** Absent tant que la migration profile_weak_points n'a pas été lancée. */
  weak_points?: string[] | null;
}

const JOURS_SEMAINE = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const MAX_JOURS_ENTRAINEMENT = 6; // toujours garder au moins un jour de repos complet

const OBJECTIFS_PHYSIQUES = [
  { value: 'perte_de_poids', label: 'Perte de poids' },
  { value: 'prise_de_masse', label: 'Prise de masse' },
  { value: 'recomposition_corporelle', label: 'Recomposition corporelle' },
  { value: 'endurance', label: 'Endurance' },
  { value: 'force', label: 'Force' },
  { value: 'sante_generale', label: 'Santé générale' },
];

const NIVEAUX_ACTIVITE = [
  { value: 'sedentaire', label: 'Sédentaire' },
  { value: 'leger', label: 'Léger' },
  { value: 'modere', label: 'Modéré' },
  { value: 'actif', label: 'Actif' },
  { value: 'tres_actif', label: 'Très actif' },
];

const NIVEAUX_SPORT = [
  { value: 'debutant', label: 'Débutant' },
  { value: 'intermediaire', label: 'Intermédiaire' },
  { value: 'avance', label: 'Avancé' },
];

function validerAge(v: string): boolean {
  const n = parseInt(v);
  return !isNaN(n) && n >= 10 && n <= 120;
}
function validerPoids(v: string): boolean {
  const n = parseFloat(v);
  return !isNaN(n) && n >= 20 && n <= 500;
}
function validerTaille(v: string): boolean {
  const n = parseInt(v);
  return !isNaN(n) && n >= 100 && n <= 250;
}

export default function ProfileEditPage() {
  const { showToast } = useToast();
  const { user } = useAuth();
  const [profil, setProfil] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [sauvegarde, setSauvegarde] = useState(false);
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState('');
  const [form, setForm] = useState<Partial<Profile>>({});

  const charger = useCallback(async () => {
    if (!user) return;
    try {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle();
      if (error) throw error;
      setProfil(data);
      setForm(data ?? {});
    } catch {
      setErreur('Impossible de charger le profil.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount; the lint rule flags this call site even when no setState happens synchronously before the first await
  useEffect(() => { charger(); }, [charger]);

  const objectifsDisponibles = useMemo(() => {
    const disc = form.sport_discipline || 'aucun';
    return OBJECTIFS_PAR_DISCIPLINE[disc] ?? OBJECTIFS_PAR_DISCIPLINE.aucun;
  }, [form.sport_discipline]);

  const toggleTrainingDay = (jour: string) => {
    const current = form.training_days ?? [];
    if (current.includes(jour)) {
      const next = current.filter(j => j !== jour);
      setForm(f => ({ ...f, training_days: next, training_frequency: next.length > 0 ? next.length : f.training_frequency }));
      setErreur('');
      return;
    }
    if (current.length >= MAX_JOURS_ENTRAINEMENT) {
      setErreur(`Choisissez au maximum ${MAX_JOURS_ENTRAINEMENT} jours — gardez au moins un jour de repos complet.`);
      return;
    }
    const next = [...current, jour];
    setForm(f => ({ ...f, training_days: next, training_frequency: next.length }));
    setErreur('');
  };

  const toggleObjectif = (obj: string) => {
    const current = form.sport_objectives ?? [];
    setForm(f => ({
      ...f,
      sport_objectives: current.includes(obj) ? current.filter(o => o !== obj) : [...current, obj],
    }));
  };

  const handleSauvegarder = async () => {
    if (!user) return;

    // Validation
    if (form.age && !validerAge(String(form.age))) { setErreur('Âge invalide (10-120 ans).'); return; }
    if (form.weight_kg && !validerPoids(String(form.weight_kg))) { setErreur('Poids invalide (20-500 kg).'); return; }
    if (form.target_weight_kg && !validerPoids(String(form.target_weight_kg))) { setErreur('Poids cible invalide.'); return; }
    if (form.height_cm && !validerTaille(String(form.height_cm))) { setErreur('Taille invalide (100-250 cm).'); return; }
    if (form.full_name && form.full_name.length > 100) { setErreur('Nom trop long.'); return; }

    setSauvegarde(true);
    setErreur('');
    setMessage('');
    try {
      // weak_points part à part : si la colonne n'existe pas encore (migration
      // pas lancée), le reste du profil s'enregistre quand même.
      const { weak_points, ...reste } = form;
      const { error } = await supabase.from('profiles').upsert({ id: user.id, ...reste });
      if (error) throw error;
      let alerte = '';
      if (weak_points !== undefined) {
        const { error: errFaibles } = await supabase.from('profiles').update({ weak_points: weak_points && weak_points.length > 0 ? weak_points : null }).eq('id', user.id);
        if (errFaibles) alerte = "Profil enregistré, mais pas les points faibles : la base n'a pas encore la colonne (migration à lancer).";
      }
      setProfil(form as Profile);
      if (alerte) setErreur(alerte);
      setMessage('Profil mis à jour avec succès !');
      // Le message en haut de page n'est pas visible quand on vient de cliquer
      // sur « Enregistrer », en bas d'un long formulaire.
      showToast('Profil enregistré', 'success');
      setTimeout(() => setMessage(''), 3000);
    } catch {
      setErreur('Erreur lors de la sauvegarde. Réessayez.');
    } finally {
      setSauvegarde(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        {[1,2,3].map(k => <div key={k} className="card animate-pulse h-32" />)}
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between">
        <h1 className="font-display m-0" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>Modifier le profil</h1>
        <User className="w-6 h-6" style={{ color: '#8d90ad' }} />
      </div>

      {erreur && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl text-sm" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {erreur}
        </div>
      )}
      {message && (
        <div role="status" aria-live="polite" className="flex items-center gap-2 p-3 rounded-xl text-sm" style={{ background: 'rgba(160,120,64,0.10)', border: '1px solid rgba(160,120,64,0.08)', color: '#c8a060' }}>
          <CheckCircle className="w-4 h-4 flex-shrink-0" />
          {message}
        </div>
      )}

      {/* Informations personnelles */}
      <div className="card space-y-4">
        <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Informations personnelles</h2>
        <div>
          <label htmlFor="full_name" className="stat-label mb-1 block">Nom complet</label>
          <input id="full_name" type="text" value={form.full_name || ''} onChange={e => setForm(f => ({ ...f, full_name: e.target.value.slice(0, 100) }))} placeholder="Nom complet" maxLength={100} className="input" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="age" className="stat-label mb-1 block">Âge</label>
            <input id="age" type="number" value={form.age || ''} onChange={e => setForm(f => ({ ...f, age: e.target.value ? parseInt(e.target.value) : null }))} placeholder="Ex: 28" min="10" max="120" className="input" />
          </div>
          <div>
            <label htmlFor="gender" className="stat-label mb-1 block">Genre</label>
            <select id="gender" value={form.gender || ''} onChange={e => setForm(f => ({ ...f, gender: e.target.value }))} className="select">
              <option value="">Choisir</option>
              <option value="homme">Homme</option>
              <option value="femme">Femme</option>
              <option value="autre">Autre</option>
            </select>
          </div>
          <div>
            <label htmlFor="height_cm" className="stat-label mb-1 block">Taille (cm)</label>
            <input id="height_cm" type="number" value={form.height_cm || ''} onChange={e => setForm(f => ({ ...f, height_cm: e.target.value ? parseInt(e.target.value) : null }))} placeholder="Ex: 175" min="100" max="250" className="input" />
          </div>
          <div>
            <label htmlFor="weight_kg" className="stat-label mb-1 block">Poids actuel (kg)</label>
            <input id="weight_kg" type="number" value={form.weight_kg || ''} onChange={e => setForm(f => ({ ...f, weight_kg: e.target.value ? parseFloat(e.target.value) : null }))} placeholder="Ex: 75.0" step="0.1" min="20" max="500" className="input" />
          </div>
        </div>
        <div>
          <label htmlFor="target_weight_kg" className="stat-label mb-1 block">Poids cible (kg, optionnel)</label>
          <input id="target_weight_kg" type="number" value={form.target_weight_kg || ''} onChange={e => setForm(f => ({ ...f, target_weight_kg: e.target.value ? parseFloat(e.target.value) : null }))} placeholder="Ex: 70.0" step="0.1" min="20" max="500" className="input" />
        </div>
      </div>

      {/* Discipline sportive */}
      <div className="card space-y-4">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4" style={{ color: '#00c8ff' }} />
          <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Discipline sportive</h2>
        </div>
        <div>
          <label htmlFor="sport_discipline" className="stat-label mb-1 block">Sport pratiqué</label>
          <select id="sport_discipline" value={form.sport_discipline || ''} onChange={e => { setForm(f => ({ ...f, sport_discipline: e.target.value, sport_objectives: [] })); }} className="select">
            <option value="">Choisir une discipline</option>
            {DISCIPLINES_SPORT.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </div>

        {form.sport_discipline === 'autre' && (
          <div>
            <label htmlFor="sport_discipline_custom" className="stat-label mb-1 block">Précisez votre discipline</label>
            <input id="sport_discipline_custom" type="text" value={form.sport_discipline_custom || ''} onChange={e => setForm(f => ({ ...f, sport_discipline_custom: e.target.value.slice(0, 100) }))} placeholder="Précisez votre discipline" maxLength={100} className="input" />
          </div>
        )}

        {form.sport_discipline && (
          <div>
            <span className="stat-label mb-2 block" id="sport_level_label">Niveau dans la discipline</span>
            <div className="flex gap-2" role="radiogroup" aria-labelledby="sport_level_label">
              {NIVEAUX_SPORT.map(n => (
                <button key={n.value} type="button" role="radio" aria-checked={form.sport_level === n.value} onClick={() => setForm(f => ({ ...f, sport_level: n.value }))} className="flex-1 py-2 px-3 rounded-xl text-sm font-semibold transition-all"
                  style={form.sport_level === n.value
                    ? { background: 'rgba(0,200,255,0.10)', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
                    : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
                  {n.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {form.sport_discipline && objectifsDisponibles.length > 0 && (
          <div>
            <span className="stat-label mb-2 block" id="sport_objectives_label">Objectifs dans ce sport</span>
            <div className="flex flex-wrap gap-2" role="group" aria-labelledby="sport_objectives_label">
              {objectifsDisponibles.map(obj => {
                const selectionne = (form.sport_objectives ?? []).includes(obj);
                return (
                  <button key={obj} type="button" aria-pressed={selectionne} onClick={() => toggleObjectif(obj)} className="px-3 py-1.5 rounded-xl text-sm font-medium transition-all"
                    style={selectionne
                      ? { background: 'rgba(160,120,64,0.14)', border: '1px solid rgba(160,120,64,0.40)', color: '#c8a060' }
                      : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
                    {selectionne ? '✓ ' : ''}{obj}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Objectifs physiques */}
      <div className="card space-y-4">
        <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Objectif physique principal</h2>
        <label htmlFor="physical_goal" className="sr-only">Objectif physique principal</label>
        <select id="physical_goal" value={form.physical_goal || ''} onChange={e => setForm(f => ({ ...f, physical_goal: e.target.value }))} className="select">
          <option value="">Choisir un objectif</option>
          {OBJECTIFS_PHYSIQUES.map(g => <option key={g.value} value={g.value}>{g.label}</option>)}
        </select>
      </div>

      {/* Activité */}
      <div className="card space-y-4">
        <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Activité &amp; Entraînement</h2>
        <div>
          <label htmlFor="activity_level" className="stat-label mb-1 block">Niveau d'activité général</label>
          <select id="activity_level" value={form.activity_level || ''} onChange={e => setForm(f => ({ ...f, activity_level: e.target.value }))} className="select">
            <option value="">Choisir</option>
            {NIVEAUX_ACTIVITE.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="training_frequency" className="stat-label mb-1 block">Séances / semaine</label>
            <select
              id="training_frequency"
              value={form.training_frequency || 3}
              onChange={e => setForm(f => ({ ...f, training_frequency: parseInt(e.target.value) }))}
              disabled={(form.training_days ?? []).length > 0}
              className="select"
              style={(form.training_days ?? []).length > 0 ? { opacity: 0.6, cursor: 'not-allowed' } : undefined}
            >
              {[1,2,3,4,5,6].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            <p className="text-xs mt-1" style={{ color: '#8083a9' }}>
              6 séances maximum par semaine — au moins un jour de repos complet est nécessaire.
            </p>
          </div>
          <div>
            <label htmlFor="outside_training" className="stat-label mb-1 block">Activité hors gym</label>
            <input id="outside_training" type="text" value={form.outside_training || ''} onChange={e => setForm(f => ({ ...f, outside_training: e.target.value.slice(0, 100) }))} placeholder="Ex: marche, vélo" maxLength={100} className="input" />
          </div>
        </div>

        <div>
          <span className="stat-label mb-2 block" id="training_days_label">Jours d'entraînement (optionnel)</span>
          <p className="text-xs mb-2" style={{ color: '#8083a9' }}>
            6 jours maximum — au moins un jour de repos complet est nécessaire.
          </p>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="training_days_label">
            {JOURS_SEMAINE.map(jour => {
              const selectionne = (form.training_days ?? []).includes(jour);
              return (
                <button
                  key={jour}
                  type="button"
                  aria-pressed={selectionne}
                  onClick={() => toggleTrainingDay(jour)}
                  className="px-3 py-1.5 rounded-xl text-sm font-medium transition-all"
                  style={selectionne
                    ? { background: 'rgba(0,200,255,0.10)', border: '1px solid rgba(0,200,255,0.35)', color: '#4de8ff' }
                    : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}
                >
                  {selectionne ? '✓ ' : ''}{jour}
                </button>
              );
            })}
            {(form.training_days ?? []).length > 0 && (
              <button
                type="button"
                onClick={() => setForm(f => ({ ...f, training_days: [] }))}
                className="px-3 py-1.5 rounded-xl text-sm font-medium transition-all"
                style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}
              >
                Effacer
              </button>
            )}
          </div>
          <p className="text-xs mt-2" style={{ color: '#8083a9' }}>
            {(form.training_days ?? []).length > 0
              ? "Votre programme sera calé exactement sur ces jours (la fréquence ci-dessus est déterminée automatiquement)."
              : "Laissez vide pour laisser l'application choisir automatiquement les jours selon la fréquence choisie."}
          </p>
        </div>

        <WeakPointsPicker
          value={form.weak_points ?? []}
          onChange={next => setForm(f => ({ ...f, weak_points: next }))}
          aide="Le générateur leur donnera plus de séries, au moins deux séances par semaine, et les placera en début de séance. Les autres muscles gardent leur volume normal."
        />
        {user && (
          <WeakPointsSuggestion
            userId={user.id}
            actuels={form.weak_points ?? []}
            onAppliquer={liste => setForm(f => ({ ...f, weak_points: liste }))}
            genre={form.gender ?? null}
            tailleCm={form.height_cm ?? null}
          />
        )}
      </div>

      {/* Santé */}
      <div className="card space-y-4">
        <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Santé &amp; Blessures</h2>
        <p className="text-xs -mt-2" style={{ color: '#8083a9' }}>Utilisé pour pré-remplir (et adapter automatiquement) le générateur de programme.</p>
        <label htmlFor="health_notes" className="sr-only">Blessures, douleurs chroniques, limitations physiques</label>
        <textarea id="health_notes" value={form.health_notes || ''} onChange={e => setForm(f => ({ ...f, health_notes: e.target.value.slice(0, 500) }))} placeholder="Blessures, douleurs chroniques, limitations physiques (optionnel)" rows={3} maxLength={500} className="input resize-none" />
        <HealthNotesFeedback healthIssues={form.health_notes || ''} />
      </div>

      {/* Actions */}
      <div className="flex gap-3">
        <button onClick={handleSauvegarder} disabled={sauvegarde} className="btn-primary flex-1 justify-center py-3">
          <Save className="w-5 h-5" />
          {sauvegarde ? 'Enregistrement...' : 'Sauvegarder'}
        </button>
        <button onClick={() => { setForm(profil ?? {}); setErreur(''); setMessage(''); }} className="btn-secondary px-5 py-3" aria-label="Annuler les modifications">
          <X className="w-5 h-5" />
          <span className="hidden sm:inline">Annuler</span>
        </button>
      </div>
      <p className="text-xs -mt-3" style={{ color: '#8083a9' }}>
        N'oubliez pas d'enregistrer vos modifications avant de quitter cette page.
      </p>

      <div className="card-steel text-sm" style={{ color: '#c8a060' }}>
        <p className="font-semibold mb-1">Conseil</p>
        <p style={{ color: '#a0a2b8' }}>Après modification de votre discipline ou de vos objectifs, régénérez votre programme pour qu'il s'adapte à votre nouvelle configuration.</p>
      </div>
    </div>
  );
}