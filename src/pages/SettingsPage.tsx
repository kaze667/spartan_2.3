import TailleTexteReglage from '../components/TailleTexteReglage';
import { useEffect, useState, useMemo } from 'react';
import { LogOut, User, Ban, X, Plus, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfirm } from '../context/ConfirmContext';
import { useToast } from '../context/ToastContext';
import { fetchExcludedExercises, removeExcludedExercise, addExcludedExercise, type ExcludedExercise } from '../lib/exerciseFeedback';
import { ALL_KNOWN_EXERCISE_NAMES } from '../lib/equipment';
import ReminderSettings from '../components/ReminderSettings';
import PlafondsListe from '../components/PlafondsListe';
import SanteConnexion from '../components/SanteConnexion';
import { nomExercice } from '../lib/nomExercice';

export default function SettingsPage() {
  const { user, signOut } = useAuth();
  const { showToast } = useToast();
  const demanderConfirmation = useConfirm();
  const [excluded, setExcluded] = useState<ExcludedExercise[]>([]);
  const [loadingExcluded, setLoadingExcluded] = useState(true);
  const [removingName, setRemovingName] = useState<string | null>(null);
  const [addQuery, setAddQuery] = useState('');
  const [addSelected, setAddSelected] = useState<string | null>(null);
  const [addReason, setAddReason] = useState('');
  const [addingName, setAddingName] = useState(false);

  const excludedNames = useMemo(() => new Set(excluded.map(e => e.exercise_name)), [excluded]);
  const suggestions = useMemo(() => {
    const q = addQuery.trim().toLowerCase();
    if (!q) return [];
    return ALL_KNOWN_EXERCISE_NAMES
      .filter(name => !excludedNames.has(name) && name.toLowerCase().includes(q))
      .slice(0, 8);
  }, [addQuery, excludedNames]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchExcludedExercises(user.id);
        if (!cancelled) setExcluded(data);
      } catch {
        // Non-critical: the section just stays empty/shows nothing to manage.
      } finally {
        if (!cancelled) setLoadingExcluded(false);
      }
    })();
    return () => { cancelled = true; };
  }, [user]);

  const handleRemove = async (exerciseName: string) => {
    if (!user) return;
    setRemovingName(exerciseName);
    try {
      await removeExcludedExercise(user.id, exerciseName);
      setExcluded(prev => prev.filter(e => e.exercise_name !== exerciseName));
      showToast(`"${exerciseName}" pourra réapparaître dans tes prochains programmes.`, 'success');
    } catch {
      showToast("Impossible de retirer cet exercice de la liste. Réessaie dans un instant.", 'error');
    } finally {
      setRemovingName(null);
    }
  };

  const handleAdd = async () => {
    if (!user || !addSelected) return;
    setAddingName(true);
    try {
      await addExcludedExercise(user.id, addSelected, addReason);
      setExcluded(prev => [{ exercise_name: addSelected, reason: addReason.trim() || null }, ...prev]);
      showToast(`"${addSelected}" sera évité dans tes prochains programmes.`, 'success');
      setAddQuery('');
      setAddSelected(null);
      setAddReason('');
    } catch {
      showToast("Impossible d'ajouter cet exercice à la liste. Réessaie dans un instant.", 'error');
    } finally {
      setAddingName(false);
    }
  };

  const handleSignOut = async () => {
    if (await demanderConfirmation({ message: 'Se déconnecter de Spartan ?', titre: 'Déconnexion', confirmer: 'Se déconnecter' })) {
      signOut();
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display m-0" style={{ fontSize: 32, fontWeight: 700, lineHeight: 1.1, color: '#f0f2fa' }}>Paramètres</h1>
        <p className="mt-2" style={{ color: '#8083a9' }}>
          Ton compte et les réglages de l'appli.
        </p>
      </div>

      <div className="card space-y-5">

        <div className="flex items-center gap-3">
          <User style={{ color: '#4de8ff' }} size={22} />
          <div>
            <p className="text-sm" style={{ color: '#8083a9' }}>Compte connecté</p>
            <p className="font-medium" style={{ color: '#f0f2fa' }}>
              {user?.email ?? "Utilisateur"}
            </p>
          </div>
        </div>

        <hr style={{ borderColor: 'rgba(255,255,255,0.10)' }} />

        <button
          onClick={handleSignOut}
          className="w-full rounded-xl transition p-4 flex items-center justify-center gap-2 font-semibold"
          style={{ background: 'rgba(255,90,90,0.12)', border: '1px solid rgba(255,90,90,0.30)', color: '#ff9a9a' }}
          onMouseEnter={e => { e.currentTarget.style.background = 'rgba(255,90,90,0.20)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,90,90,0.12)'; }}
          aria-label="Se déconnecter"
        >
          <LogOut size={20} />
          Se déconnecter
        </button>

      </div>

      <TailleTexteReglage />

      <ReminderSettings />

      <SanteConnexion />

      <PlafondsListe />

      <div className="card space-y-4">
        <div className="flex items-center gap-3">
          <Ban style={{ color: '#ff9a9a' }} size={22} />
          <div>
            <p className="font-medium" style={{ color: '#f0f2fa' }}>Exercices évités</p>
            <p className="text-sm" style={{ color: '#8083a9' }}>
              Exercices remplacés automatiquement dans tes prochains programmes générés.
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: '#8083a9' }} />
            <input
              type="text"
              value={addSelected ?? addQuery}
              onChange={e => { setAddSelected(null); setAddQuery(e.target.value); }}
              placeholder="Chercher un exercice à éviter (ex: Développé Couché)"
              aria-label="Chercher un exercice à éviter"
              className="input w-full"
              style={{ paddingLeft: '2.25rem' }}
            />
            {addSelected && (
              <button
                type="button"
                onClick={() => { setAddSelected(null); setAddQuery(''); }}
                className="absolute right-3 top-1/2 -translate-y-1/2"
                style={{ color: '#8083a9' }}
                aria-label="Effacer la sélection"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            {!addSelected && suggestions.length > 0 && (
              <ul
                className="absolute z-10 mt-1 w-full rounded-xl overflow-hidden max-h-56 overflow-y-auto"
                style={{ background: '#14151f', border: '1px solid rgba(255,255,255,0.10)' }}
              >
                {suggestions.map(name => (
                  <li key={name}>
                    <button
                      type="button"
                      onClick={() => { setAddSelected(name); setAddQuery(''); }}
                      className="w-full text-left px-3 py-2 text-sm transition-all hover:opacity-80"
                      style={{ color: '#f0f2fa' }}
                    >
                      {name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {addSelected && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={addReason}
                onChange={e => setAddReason(e.target.value.slice(0, 300))}
                placeholder="Raison (optionnel) : douleur, pas de matériel, tu n'aimes pas..."
                aria-label="Raison de l'exclusion (optionnel)"
                className="input flex-1"
                maxLength={300}
              />
              <button
                type="button"
                onClick={handleAdd}
                disabled={addingName}
                className="btn-primary flex items-center gap-1.5 flex-shrink-0 px-3 py-2"
                style={{ opacity: addingName ? 0.6 : 1 }}
              >
                <Plus className="w-4 h-4" />
                Ajouter
              </button>
            </div>
          )}
        </div>

        {loadingExcluded ? (
          <div className="space-y-2">
            {[1, 2].map(k => <div key={k} className="animate-pulse h-10 rounded-lg" style={{ background: 'rgba(255,255,255,0.04)' }} />)}
          </div>
        ) : excluded.length === 0 ? (
          <p className="text-sm" style={{ color: '#8083a9' }}>
            Aucun exercice évité pour l'instant.
          </p>
        ) : (
          <ul className="space-y-2">
            {excluded.map(ex => (
              <li
                key={ex.exercise_name}
                className="flex items-center justify-between gap-3 rounded-lg p-3"
                style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: '#f0f2fa' }}>{nomExercice(ex.exercise_name)}</p>
                  {ex.reason && (
                    <p className="text-xs truncate" style={{ color: '#8083a9' }}>{ex.reason}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleRemove(ex.exercise_name)}
                  disabled={removingName === ex.exercise_name}
                  className="flex items-center gap-1 text-xs px-2 py-1 rounded-lg flex-shrink-0"
                  style={{ color: '#8083a9', opacity: removingName === ex.exercise_name ? 0.5 : 1 }}
                  aria-label={`Retirer ${nomExercice(ex.exercise_name)} de la liste des exercices évités`}
                >
                  <X className="w-3.5 h-3.5" />
                  Retirer
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
