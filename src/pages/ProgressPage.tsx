import CalendrierRegularite from '../components/CalendrierRegularite';
import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { supprimerAvecCopie, restaurer } from '../lib/annulation';
import { useToast } from '../context/ToastContext';
import { supabase } from '../lib/supabase';
import { TrendingUp, TrendingDown, Plus, Trash2, CircleAlert as AlertCircle, Weight, Activity } from 'lucide-react';
import { checkAchievementsAfterUpdate, formatBadgeUnlockedMessage } from '../lib/achievements';
import { dateLocale } from '../lib/dates';
import { nomExercice } from '../lib/nomExercice';

interface JournalPoids {
  id: string;
  logged_at: string;
  weight_kg: number | null;
  body_fat_pct: number | null;
  notes: string | null;
}

interface Performance {
  exercise_name: string;
  max_weight: number;
  count: number;
}

interface PerfRecord {
  exercise_name: string;
  weight_kg: number | null;
}


export default function ProgressPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [journaux, setJournaux] = useState<JournalPoids[]>([]);
  const [premierPoids, setPremierPoids] = useState<JournalPoids | null>(null);
  const [performances, setPerformances] = useState<Performance[]>([]);
  const [loading, setLoading] = useState(true);
  const [erreur, setErreur] = useState('');
  const [afficherFormulaire, setAfficherFormulaire] = useState(false);
  const [form, setForm] = useState({ weight_kg: '', body_fat_pct: '', notes: '' });
  const [enregistrement, setEnregistrement] = useState(false);
  const [messageSucces, setMessageSucces] = useState('');

  const charger = useCallback(async () => {
    if (!user) return;
    try {
      const [{ data: logs, error: e1 }, { data: perfs, error: e2 }, { data: premierLog, error: e3 }] = await Promise.all([
        supabase.from('progress_logs').select('*').eq('user_id', user.id).order('logged_at', { ascending: false }).limit(30),
        supabase.from('exercise_performances').select('exercise_name, weight_kg').eq('user_id', user.id),
        // Fetch the true first-ever weight entry directly, rather than
        // relying on the oldest entry within the last-30 page above — for
        // a user with more than 30 entries, that oldest-of-30 is NOT their
        // actual starting weight, and 'Évolution totale' would be computed
        // over the wrong (much shorter) window.
        supabase.from('progress_logs').select('*').eq('user_id', user.id).not('weight_kg', 'is', null)
          .order('logged_at', { ascending: true }).limit(1).maybeSingle(),
      ]);

      if (e1 || e2 || e3) throw new Error();
      setErreur('');
      setJournaux(logs ?? []);
      setPremierPoids(premierLog ?? null);

      if (perfs) {
        const grouped: Record<string, { max: number; count: number }> = {};
        perfs.forEach((p: PerfRecord) => {
          if (!grouped[p.exercise_name]) grouped[p.exercise_name] = { max: 0, count: 0 };
          grouped[p.exercise_name].max = Math.max(grouped[p.exercise_name].max, p.weight_kg ?? 0);
          grouped[p.exercise_name].count += 1;
        });
        const sorted = Object.entries(grouped)
          .map(([name, v]) => ({ exercise_name: name, max_weight: v.max, count: v.count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10);
        setPerformances(sorted);
      }
    } catch {
      setErreur('Impossible de charger la progression.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional fetch-on-mount; the lint rule flags this call site even when no setState happens synchronously before the first await
  useEffect(() => { charger(); }, [charger]);

  const handleAjouter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const poids = parseFloat(form.weight_kg);
    if (!form.weight_kg || isNaN(poids) || poids < 20 || poids > 500) {
      setErreur('Poids invalide (entre 20 et 500 kg).');
      return;
    }
    setEnregistrement(true);
    setErreur('');
    try {
      const { error } = await supabase.from('progress_logs').insert({
        user_id: user.id,
        logged_at: dateLocale(),
        weight_kg: poids,
        body_fat_pct: form.body_fat_pct ? parseFloat(form.body_fat_pct) : null,
        notes: form.notes.trim().slice(0, 300) || null,
      });
      if (error) throw error;
      checkAchievementsAfterUpdate(user.id).then(unlocked => {
        unlocked.forEach(badge => showToast(formatBadgeUnlockedMessage(badge), 'success'));
      }); // fire-and-forget, non-critical
      setForm({ weight_kg: '', body_fat_pct: '', notes: '' });
      setAfficherFormulaire(false);
      setMessageSucces('Pesée enregistrée.');
      setTimeout(() => setMessageSucces(''), 2500);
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
      const copie = await supprimerAvecCopie('progress_logs', id, user.id);
      setJournaux(prev => prev.filter(j => j.id !== id));
      if (copie) {
        showToast('Pesée supprimée.', 'info', {
          label: 'Annuler',
          onClick: () => { void restaurer('progress_logs', copie).then(charger).catch(() => setErreur('Impossible de restaurer la pesée.')); },
        });
      }
    } catch {
      setErreur('Suppression échouée.');
    }
  };

  const dernier = journaux.find(j => j.weight_kg != null) ?? journaux[0];
  const premier = premierPoids;
  const evolution = dernier?.weight_kg && premier?.weight_kg && dernier.id !== premier.id
    ? (dernier.weight_kg - premier.weight_kg).toFixed(1)
    : null;

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="font-display m-0" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>Ma progression</h1>
        <button onClick={() => setAfficherFormulaire(v => !v)} className="btn-primary">
          <Plus className="w-4 h-4" />
          Ajouter une entrée
        </button>
      </div>

      {erreur && (
        <div role="alert" className="flex items-center gap-2 p-3 rounded-xl text-sm" style={{ background: 'rgba(200,100,0,0.10)', border: '1px solid rgba(200,100,0,0.25)', color: '#e0a060' }}>
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {erreur}
        </div>
      )}
      {messageSucces && (
        <div role="status" aria-live="polite" className="p-3 rounded-xl text-sm font-semibold" style={{ background: 'rgba(0,200,255,0.08)', border: '1px solid rgba(0,200,255,0.25)', color: '#4de8ff' }}>
          {messageSucces}
        </div>
      )}

      <CalendrierRegularite />

      {afficherFormulaire && (
        <form onSubmit={handleAjouter} className="card space-y-4">
          <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Nouvelle entrée de poids</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="stat-label mb-1 block">Poids (kg) *</label>
              <input type="number" value={form.weight_kg} onChange={e => setForm(f => ({ ...f, weight_kg: e.target.value }))} placeholder="Ex: 80.5" step="0.1" min="20" max="500" required className="input" />
            </div>
            <div>
              <label className="stat-label mb-1 block">Taux de graisse (%) optionnel</label>
              <input type="number" value={form.body_fat_pct} onChange={e => setForm(f => ({ ...f, body_fat_pct: e.target.value }))} placeholder="Ex: 15.0" step="0.1" min="3" max="60" className="input" />
            </div>
          </div>
          <input type="text" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Notes (optionnel)" maxLength={300} className="input" />
          <div className="flex gap-3">
            <button type="submit" disabled={enregistrement} className="btn-primary flex-1 justify-center">
              {enregistrement ? 'Enregistrement...' : 'Enregistrer'}
            </button>
            <button type="button" onClick={() => setAfficherFormulaire(false)} className="btn-secondary">
              Annuler
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="grid grid-cols-3 gap-4">
          {[1,2,3].map(k => <div key={k} className="card animate-pulse h-24" />)}
        </div>
      ) : journaux.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="card">
            <div className="flex items-center gap-2 mb-2">
              <Weight className="w-4 h-4" style={{ color: '#8083a9' }} />
              <p className="stat-label">Poids initial</p>
            </div>
            <p className="stat-value">{premier?.weight_kg ?? '—'} kg</p>
          </div>
          <div className="card-volt">
            <div className="flex items-center gap-2 mb-2">
              <Weight className="w-4 h-4" style={{ color: '#4de8ff' }} />
              <p className="stat-label">Poids actuel</p>
            </div>
            <p className="stat-value" style={{ color: '#4de8ff' }}>{dernier?.weight_kg ?? '—'} kg</p>
          </div>
          <div className="card-bronze">
            <div className="flex items-center gap-2 mb-2">
              {evolution && parseFloat(evolution) < 0
                ? <TrendingDown className="w-4 h-4" style={{ color: '#c8a060' }} />
                : <TrendingUp className="w-4 h-4" style={{ color: '#c8a060' }} />}
              <p className="stat-label">Évolution totale</p>
            </div>
            <p className="stat-value" style={{ color: '#c8a060' }}>
              {evolution !== null ? `${parseFloat(evolution) > 0 ? '+' : ''}${evolution} kg` : '—'}
            </p>
          </div>
        </div>
      ) : null}

      {performances.length > 0 && (
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <Activity className="w-4 h-4" style={{ color: '#00c8ff' }} />
            <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Exercices les plus pratiqués</h2>
          </div>
          <div className="space-y-2">
            {performances.map((p, i) => (
              <div key={p.exercise_name} className="flex items-center gap-3 py-2 border-b" style={{ borderColor: 'rgba(255,255,255,0.05)' }}>
                <span className="text-xs font-bold w-5 text-center" style={{ color: '#8083a9' }}>{i + 1}</span>
                <span className="flex-1 text-sm" style={{ color: '#c0c2d8' }}>{nomExercice(p.exercise_name)}</span>
                <span className="badge-steel text-xs">{p.count} séances</span>
                {p.max_weight > 0 && <span className="badge text-xs">{p.max_weight} kg max</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <h2 className="text-base font-bold" style={{ color: '#d8daf0' }}>Historique ({journaux.length} entrées)</h2>
        {loading ? (
          [1,2,3].map(k => <div key={k} className="card animate-pulse h-16" />)
        ) : journaux.length > 0 ? (
          journaux.map(j => (
            <div key={j.id} className="card flex items-center gap-3 py-3">
              <div className="flex-1">
                <p className="text-sm font-semibold" style={{ color: '#c0c2d8' }}>
                  {new Date(j.logged_at).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
                <div className="flex flex-wrap gap-3 mt-1">
                  {j.weight_kg && <span className="text-sm" style={{ color: '#4de8ff' }}>{j.weight_kg} kg</span>}
                  {j.body_fat_pct && <span className="text-xs" style={{ color: '#8083a9' }}>{j.body_fat_pct}% MG</span>}
                  {j.notes && <span className="text-xs italic" style={{ color: '#8083a9' }}>{j.notes}</span>}
                </div>
              </div>
              <button onClick={() => handleSupprimer(j.id)} className="icon-btn" style={{ color: '#8083a9' }}
                aria-label={`Supprimer l'entrée du ${new Date(j.logged_at).toLocaleDateString('fr-FR')}`}
                onMouseEnter={e => (e.currentTarget.style.color = '#c8a060')}
                onMouseLeave={e => (e.currentTarget.style.color = '#8083a9')}>
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))
        ) : (
          <div className="flex items-center gap-3 p-4 rounded-xl text-sm" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)', color: '#8083a9' }}>
            <AlertCircle className="w-4 h-4" />
            Aucune pesée pour l'instant. Ajoute la première avec le formulaire au-dessus.
          </div>
        )}
      </div>
    </div>
  );
}