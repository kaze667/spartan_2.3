import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { supprimerAvecCopie, restaurer } from '../lib/annulation';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import { Plus, Trash2, CircleAlert as AlertCircle, Ruler } from 'lucide-react';
import { checkAchievementsAfterUpdate, formatBadgeUnlockedMessage } from '../lib/achievements';
import { useOnlineStatus } from '../lib/useOnlineStatus';
import WeakPointsSuggestion from '../components/WeakPointsSuggestion';
import { dateLocale } from '../lib/dates';

interface Mesure {
  id: string;
  measured_at: string;
  chest_cm: number | null;
  waist_cm: number | null;
  hips_cm: number | null;
  biceps_cm: number | null;
  thighs_cm: number | null;
  calves_cm: number | null;
  notes: string | null;
}

const CHAMPS_MESURE = [
  { key: 'chest_cm', label: 'Poitrine (cm)' },
  { key: 'waist_cm', label: 'Tour de taille (cm)' },
  { key: 'hips_cm', label: 'Hanches (cm)' },
  { key: 'biceps_cm', label: 'Bras contracté (cm)' },
  { key: 'thighs_cm', label: 'Cuisses (cm)' },
  { key: 'calves_cm', label: 'Mollets (cm)' },
] as const;

function validerMesure(v: string): boolean {
  const n = parseFloat(v);
  return !isNaN(n) && n > 0 && n < 300;
}

type FormMesures = { chest_cm: string; waist_cm: string; hips_cm: string; biceps_cm: string; thighs_cm: string; calves_cm: string; notes: string };
const FORM_VIDE: FormMesures = { chest_cm: '', waist_cm: '', hips_cm: '', biceps_cm: '', thighs_cm: '', calves_cm: '', notes: '' };

// Not day-scoped (unlike the workout draft): a partial measurement entry is
// reasonable to keep around until it's either submitted or explicitly
// cleared, since there's no "one per day" expectation here.
function draftKey(userId: string): string {
  return `spartan-measurements-draft:${userId}`;
}

function hasDraftContent(form: FormMesures): boolean {
  return Object.values(form).some(v => v);
}

function readDraft(userId: string): FormMesures | null {
  try {
    const raw = localStorage.getItem(draftKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return { ...FORM_VIDE, ...parsed };
  } catch {
    return null;
  }
}

function clearDraft(userId: string): void {
  try {
    localStorage.removeItem(draftKey(userId));
  } catch {
    // non-critical
  }
}

export default function MeasurementsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isOnline = useOnlineStatus();
  const [mesures, setMesures] = useState<Mesure[]>([]);
  const [loading, setLoading] = useState(true);
  const [afficherForm, setAfficherForm] = useState(false);
  const [erreur, setErreur] = useState('');
  const [succes, setSucces] = useState('');
  const [enregistrement, setEnregistrement] = useState(false);
  const [form, setForm] = useState<FormMesures>(FORM_VIDE);

  // Restore a draft on mount, if there's one worth restoring, and open the
  // form right away so it isn't hidden behind a closed accordion.
  useEffect(() => {
    if (!user) return;
    const draft = readDraft(user.id);
    if (draft && hasDraftContent(draft)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time draft restore from localStorage on mount
      setForm(draft);
      setAfficherForm(true);
    }
  }, [user]);

  // Debounced draft auto-save — only writes when there's actual input.
  useEffect(() => {
    if (!user) return;
    const timeout = window.setTimeout(() => {
      try {
        if (hasDraftContent(form)) {
          localStorage.setItem(draftKey(user.id), JSON.stringify(form));
        } else {
          clearDraft(user.id);
        }
      } catch {
        // non-critical: e.g. storage quota/private-browsing restrictions
      }
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [form, user]);

  const charger = useCallback(async () => {
    if (!user) return;
    setErreur('');
    try {
      const { data, error } = await supabase
        .from('body_measurements')
        .select('*')
        .eq('user_id', user.id)
        .order('measured_at', { ascending: false });
      if (error) throw error;
      setMesures(data ?? []);
    } catch {
      setErreur('Impossible de charger les mesures.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount; the lint rule flags this call site even when no setState happens synchronously before the first await
  useEffect(() => { charger(); }, [charger]);

  const handleAjouter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    // Valider qu'au moins un champ est renseigné
    const champsRenseignes = CHAMPS_MESURE.filter(c => form[c.key]);
    if (champsRenseignes.length === 0) {
      setErreur('Renseignez au moins une mesure.');
      return;
    }
    // Valider les valeurs numériques
    for (const c of champsRenseignes) {
      if (!validerMesure(form[c.key])) {
        setErreur(`Valeur invalide pour ${c.label} (entre 1 et 300 cm).`);
        return;
      }
    }

    setEnregistrement(true);
    setErreur('');
    try {
      const payload: Record<string, string | number | null> = {
        user_id: user.id,
        measured_at: dateLocale(),
        notes: form.notes.trim().slice(0, 300) || null,
      };
      CHAMPS_MESURE.forEach(c => {
        payload[c.key] = form[c.key] ? parseFloat(form[c.key]) : null;
      });

      // One entry per day: if today's already been logged (e.g. the person
      // is correcting an earlier submission, or double-tapped "Enregistrer"),
      // update that row instead of inserting a second one for the same date
      // — otherwise the history list shows duplicate "today" cards and the
      // "Évolution totale" comparison can end up comparing today against
      // itself.
      const aujourdHui = payload.measured_at as string;
      const entreeExistante = mesures.find(m => m.measured_at === aujourdHui);

      const { error } = entreeExistante
        ? await supabase.from('body_measurements').update(payload).eq('id', entreeExistante.id).eq('user_id', user.id)
        : await supabase.from('body_measurements').insert(payload);
      if (error) throw error;

      checkAchievementsAfterUpdate(user.id).then(unlocked => {
        unlocked.forEach(badge => showToast(formatBadgeUnlockedMessage(badge), 'success'));
      }); // fire-and-forget, non-critical

      setForm(FORM_VIDE);
      clearDraft(user.id);
      setAfficherForm(false);
      setSucces(entreeExistante ? 'Mesures du jour mises à jour !' : 'Mesures enregistrées !');
      setTimeout(() => setSucces(''), 2500);
      await charger();
    } catch {
      setErreur('Erreur lors de l\'enregistrement.');
    } finally {
      setEnregistrement(false);
    }
  };

  const handleSupprimer = async (id: string) => {
    if (!user) return;
    try {
      const copie = await supprimerAvecCopie('body_measurements', id, user.id);
      setMesures(prev => prev.filter(m => m.id !== id));
      if (copie) {
        showToast('Mesures supprimées.', 'info', {
          label: 'Annuler',
          onClick: () => { void restaurer('body_measurements', copie).then(charger).catch(() => setErreur('Impossible de restaurer les mesures.')); },
        });
      }
    } catch {
      setErreur('Suppression échouée.');
    }
  };

  const derniere = mesures[0];
  const premiere = mesures[mesures.length - 1];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="font-display m-0" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>Mesures corporelles</h1>
        <button onClick={() => setAfficherForm(v => !v)} className="btn-primary">
          <Plus className="w-4 h-4" />
          Ajouter
        </button>
      </div>

      {erreur && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl text-sm" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {erreur}
        </div>
      )}
      {succes && (
        <div role="status" aria-live="polite" className="p-3 rounded-xl text-sm font-semibold" style={{ background: 'rgba(160,120,64,0.10)', border: '1px solid rgba(160,120,64,0.28)', color: '#c8a060' }}>
          {succes}
        </div>
      )}

      {/* Formulaire */}
      {afficherForm && (
        <form onSubmit={handleAjouter} className="card space-y-4">
          <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Nouvelle prise de mesures</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {CHAMPS_MESURE.map(c => (
              <div key={c.key}>
                <label className="stat-label mb-1 block">{c.label}</label>
                <input
                  type="number"
                  value={form[c.key]}
                  onChange={e => setForm(f => ({ ...f, [c.key]: e.target.value }))}
                  placeholder="—"
                  step="0.1"
                  min="1"
                  max="300"
                  className="input"
                />
              </div>
            ))}
          </div>
          <input type="text" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Notes (optionnel)" maxLength={300} className="input" />
          <div className="flex gap-3">
            <button type="submit" disabled={enregistrement || !isOnline} className="btn-primary flex-1 justify-center" style={{ opacity: !isOnline ? 0.5 : 1 }}>
              {enregistrement ? 'Enregistrement...' : !isOnline ? 'Hors ligne' : 'Enregistrer'}
            </button>
            <button type="button" onClick={() => setAfficherForm(false)} className="btn-secondary">Annuler</button>
          </div>
          {!isOnline && (
            <p className="text-xs" style={{ color: '#8083a9' }}>
              Pas de connexion — ce que tu as déjà rempli reste enregistré localement et ne sera pas perdu.
            </p>
          )}
        </form>
      )}

      {/* Évolution comparée */}
      {mesures.length > 1 && derniere && premiere && (
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <Ruler className="w-4 h-4" style={{ color: '#4de8ff' }} />
            <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Évolution totale</h2>
            <span className="badge text-xs">{mesures.length} entrées</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {CHAMPS_MESURE.map(c => {
              const derVal = derniere[c.key] as number | null;
              const premVal = premiere[c.key] as number | null;
              if (!derVal || !premVal) return null;
              const diff = derVal - premVal;
              // Only waist circumference gets a directional "good/bad" read
              // (smaller is a fairly universal health signal regardless of
              // physical_goal). Every other measurement is goal-dependent —
              // bigger biceps/thighs/chest is exactly the point for someone
              // in "prise de masse", so judging growth as bad here would be
              // actively backwards for them. Shown neutrally instead.
              const couleur = c.key === 'waist_cm'
                ? (diff === 0 ? '#8083a9' : diff < 0 ? '#4de8ff' : '#c8a060')
                : '#d8daf0';
              return (
                <div key={c.key} className="text-center p-3 rounded-xl" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' }}>
                  <p className="stat-label mb-1">{c.label.replace(' (cm)', '')}</p>
                  <p className="font-bold text-lg" style={{ color: couleur }}>
                    {diff > 0 ? '+' : ''}{diff.toFixed(1)} cm
                  </p>
                  <p className="text-xs" style={{ color: '#8d90ad' }}>{derVal} cm actuel</p>
                </div>
              );
            }).filter(Boolean)}
          </div>
        </div>
      )}

      {/* Points faibles suggérés */}
      {user && derniere && (
        <div className="card space-y-2">
          <h2 className="text-base font-bold m-0" style={{ color: '#d8daf0' }}>Points faibles</h2>
          <WeakPointsSuggestion
            key={derniere.id}
            userId={user.id}
            actuels={[]}
            libelleBouton="Enregistrer comme points faibles"
            onAppliquer={async liste => {
              const { error } = await supabase.from('profiles').update({ weak_points: liste }).eq('id', user.id);
              showToast(error
                ? "Impossible d'enregistrer : la base n'a pas encore la colonne des points faibles (migration à lancer)."
                : 'Points faibles enregistrés, le générateur de programme en tiendra compte.', error ? 'error' : 'success');
            }}
          />
        </div>
      )}

      {/* Historique */}
      <div className="space-y-2">
        <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Historique</h2>
        {loading ? (
          [1,2,3].map(k => <div key={k} className="card animate-pulse h-20" />)
        ) : mesures.length > 0 ? mesures.map(m => (
          <div key={m.id} className="card">
            <div className="flex items-start justify-between mb-3">
              <p className="text-sm font-semibold" style={{ color: '#c0c2d8' }}>
                {new Date(m.measured_at).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
              <button onClick={() => handleSupprimer(m.id)} className="icon-btn" style={{ color: '#8d90ad' }}
                aria-label={`Supprimer les mesures du ${new Date(m.measured_at).toLocaleDateString('fr-FR')}`}
                onMouseEnter={e => (e.currentTarget.style.color = '#4de8ff')}
                onMouseLeave={e => (e.currentTarget.style.color = '#8d90ad')}>
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {CHAMPS_MESURE.map(c => {
                const val = m[c.key] as number | null;
                if (!val) return null;
                return (
                  <div key={c.key} className="flex justify-between px-2 py-1 rounded" style={{ background: 'rgba(255,255,255,0.03)' }}>
                    <span style={{ color: '#8083a9' }}>{c.label.replace(' (cm)', '')}</span>
                    <span className="font-semibold" style={{ color: '#c0c2d8' }}>{val} cm</span>
                  </div>
                );
              })}
            </div>
            {m.notes && <p className="text-xs mt-2 italic" style={{ color: '#8083a9' }}>{m.notes}</p>}
          </div>
        )) : (
          <div className="flex items-center gap-3 p-4 rounded-xl text-sm" style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9' }}>
            <AlertCircle className="w-4 h-4" />
            Aucune mesure enregistrée. Commencez par ajouter une prise de mesures !
          </div>
        )}
      </div>
    </div>
  );
}