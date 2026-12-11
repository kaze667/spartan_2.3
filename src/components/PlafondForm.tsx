import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';
import { MATERIEL_PLAFONNABLE, materielDe, type Plafond, type RaisonPlafond } from '../lib/plafonds';
import { nomExercice } from '../lib/nomExercice';

// « Je ne peux pas monter plus » : enregistre un plafond de charge pour un
// exercice, ou pour tout un matériel, pour que l'appli arrête de proposer
// des hausses de charge à chaque séance.

const RAISONS: { v: RaisonPlafond; label: string }[] = [
  { v: 'materiel', label: 'Matériel limité' },
  { v: 'douleur', label: 'Gêne ou douleur' },
  { v: 'autre', label: 'Autre raison' },
];

export default function PlafondForm({ userId, exercice, kgActuel, onEnregistre, onAnnuler }: {
  userId: string;
  exercice: string;
  kgActuel: number | null;
  onEnregistre: (p: Plafond) => void;
  onAnnuler: () => void;
}) {
  const { showToast } = useToast();
  const materiel = materielDe(exercice);
  const [kg, setKg] = useState(kgActuel != null ? String(kgActuel).replace('.', ',') : '');
  const [raison, setRaison] = useState<RaisonPlafond>('materiel');
  const [toutMateriel, setToutMateriel] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  const enregistrer = async () => {
    const max = Number(kg.replace(',', '.'));
    if (!Number.isFinite(max) || max < 0 || max > 500) { showToast('Indique une charge entre 0 et 500 kg.', 'error'); return; }
    const p: Plafond = toutMateriel && materiel && raison === 'materiel'
      ? { scope: 'materiel', key: materiel, max_kg: max, reason: raison }
      : { scope: 'exercice', key: exercice, max_kg: max, reason: raison };
    setEnvoi(true);
    const { error } = await supabase.from('load_caps').upsert({ user_id: userId, ...p }, { onConflict: 'user_id,scope,key' });
    setEnvoi(false);
    if (error) { showToast("Le plafond n'a pas été enregistré. La base doit d'abord être mise à jour (migration des plafonds de charge).", 'error'); return; }
    onEnregistre(p);
    showToast(p.scope === 'materiel'
      ? `Plafond de ${String(max).replace('.', ',')} kg pour tous tes exercices aux ${MATERIEL_PLAFONNABLE[p.key]}.`
      : `Plafond de ${String(max).replace('.', ',')} kg pour ${nomExercice(exercice)}.`, 'success');
  };

  return (
    <div className="flex flex-col gap-3 p-3 rounded" style={{ border: '1px solid #2a3145', background: '#0c0e15' }}>
      <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>
        L'appli ne te proposera plus de monter au-dessus de cette charge. Elle te fera progresser par les répétitions, puis par le tempo.
      </p>
      <label className="flex items-center gap-3">
        <span className="hud-lbl">Charge maximale</span>
        <input value={kg} onChange={e => setKg(e.target.value)} inputMode="decimal" className="input" style={{ width: 90, minHeight: 44 }} aria-label="Charge maximale en kilos" />
        <span className="text-sm" style={{ color: '#8d90ad' }}>kg</span>
      </label>
      <div className="flex gap-2 flex-wrap" role="group" aria-label="Raison">
        {RAISONS.map(r => (
          <button key={r.v} type="button" onClick={() => setRaison(r.v)} aria-pressed={raison === r.v}
            className="px-3 rounded text-[13px] font-semibold" style={{ minHeight: 44, border: `1px solid ${raison === r.v ? '#c8a060' : '#2a3145'}`, color: raison === r.v ? '#e0c080' : '#a4a7c2', background: '#0c0e15' }}>
            {r.label}
          </button>
        ))}
      </div>
      {materiel && raison === 'materiel' && (
        <label className="flex items-center gap-2.5 text-sm" style={{ color: '#c0c2d8', minHeight: 44 }}>
          <input type="checkbox" className="w-5 h-5" checked={toutMateriel} onChange={e => setToutMateriel(e.target.checked)} />
          Pour tous mes exercices aux {MATERIEL_PLAFONNABLE[materiel]}
        </label>
      )}
      {raison === 'douleur' && (
        <p className="m-0 text-xs" style={{ color: '#e0c080' }}>Une gêne qui revient à chaque séance mérite l'avis d'un médecin ou d'un kiné.</p>
      )}
      <div className="flex gap-2">
        <button onClick={enregistrer} disabled={envoi} className="hud-btn-bronze" style={{ padding: '12px 16px', fontSize: 14, opacity: envoi ? 0.6 : 1 }}>Enregistrer le plafond</button>
        <button onClick={onAnnuler} className="hud-btn-ghost" style={{ padding: '12px 14px', fontSize: 14 }}>Annuler</button>
      </div>
    </div>
  );
}
