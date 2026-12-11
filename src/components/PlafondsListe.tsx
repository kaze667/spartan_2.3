import { useEffect, useState } from 'react';
import { Gauge, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { MATERIEL_PLAFONNABLE, type Plafond } from '../lib/plafonds';
import { nomExercice } from '../lib/nomExercice';

// Paramètres : les plafonds de charge enregistrés depuis la séance guidée,
// avec la possibilité de les retirer quand le matériel ou la gêne change.

const RAISON: Record<string, string> = { materiel: 'matériel limité', douleur: 'gêne ou douleur', autre: 'autre raison' };

export default function PlafondsListe() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [liste, setListe] = useState<Plafond[] | null>(null);

  useEffect(() => {
    if (!user) return;
    let annule = false;
    supabase.from('load_caps').select('scope, key, max_kg, reason').eq('user_id', user.id).order('created_at')
      .then(({ data, error }) => { if (!annule) setListe(error ? null : (data ?? []) as Plafond[]); });
    return () => { annule = true; };
  }, [user]);

  if (!liste) return null;

  const retirer = async (p: Plafond) => {
    if (!user) return;
    const { error } = await supabase.from('load_caps').delete().eq('user_id', user.id).eq('scope', p.scope).eq('key', p.key);
    if (error) { showToast("Le plafond n'a pas pu être retiré. Réessaie.", 'error'); return; }
    setListe(l => (l ?? []).filter(x => !(x.scope === p.scope && x.key === p.key)));
    showToast('Plafond retiré : les hausses de charge reprennent.', 'success');
  };

  return (
    <div className="card space-y-3">
      <div className="flex items-center gap-2">
        <Gauge className="w-4 h-4" style={{ color: '#c8a060' }} aria-hidden="true" />
        <h2 className="text-base font-bold m-0" style={{ color: '#d8daf0' }}>Charges plafonnées</h2>
      </div>
      {liste.length === 0 ? (
        <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
          Aucun plafond. Si ton matériel ou une gêne t'empêche de monter plus lourd, touche « Je ne peux pas monter plus » sous la charge pendant la séance guidée.
        </p>
      ) : (
        <ul className="list-none m-0 p-0 flex flex-col gap-2">
          {liste.map(p => (
            <li key={p.scope + p.key} className="flex items-center justify-between gap-3">
              <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>
                {p.scope === 'materiel' ? `Tous les exercices aux ${MATERIEL_PLAFONNABLE[p.key] ?? p.key}` : nomExercice(p.key)} : {String(Number(p.max_kg)).replace('.', ',')} kg, {RAISON[p.reason] ?? p.reason}
              </p>
              <button onClick={() => void retirer(p)} className="icon-btn" style={{ width: 44, height: 44 }} aria-label={`Retirer le plafond de ${p.scope === 'materiel' ? MATERIEL_PLAFONNABLE[p.key] : nomExercice(p.key)}`}>
                <X className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
