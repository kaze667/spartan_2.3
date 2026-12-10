import { useState } from 'react';
import { Moon, Minus, Plus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useToast } from '../context/ToastContext';
import { QUALITES, derniersJours, heures, moyenneSommeil, type NuitSommeil } from '../lib/sommeil';

// Carte « Sommeil » de l'accueil : noter la nuit en deux gestes (durée au
// demi-heure, qualité), voir la moyenne et les 7 dernières nuits.

const BARRE_MAX = 10;

export default function SommeilCarte({ userId, nuits, aujourdhui, onEnregistre }: {
  userId: string;
  nuits: NuitSommeil[];
  aujourdhui: string;
  onEnregistre: (n: NuitSommeil) => void;
}) {
  const { showToast } = useToast();
  const cetteNuit = nuits.find(n => n.log_date === aujourdhui) ?? null;
  const [h, setH] = useState(cetteNuit?.hours ?? 7.5);
  const [q, setQ] = useState<number | null>(cetteNuit?.quality ?? null);
  const [envoi, setEnvoi] = useState(false);
  const moyenne = moyenneSommeil(nuits, aujourdhui);
  const jours = derniersJours(nuits, aujourdhui);
  const change = !cetteNuit || cetteNuit.hours !== h || cetteNuit.quality !== q;

  const enregistrer = async () => {
    setEnvoi(true);
    const ligne = { user_id: userId, log_date: aujourdhui, hours: h, quality: q, updated_at: new Date().toISOString() };
    const { error } = await supabase.from('sleep_log').upsert(ligne, { onConflict: 'user_id,log_date' });
    setEnvoi(false);
    if (error) { showToast("La nuit n'a pas été enregistrée. Vérifie ta connexion et réessaie.", 'error'); return; }
    onEnregistre({ log_date: aujourdhui, hours: h, quality: q });
    showToast('Nuit enregistrée.', 'success');
  };

  const pas = (d: number) => setH(v => Math.min(14, Math.max(0, Math.round((v + d) * 2) / 2)));
  const jourCourt = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'narrow' });

  return (
    <section className="hud flex flex-col gap-4" aria-label="Sommeil">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 className="font-display m-0 flex items-center gap-2" style={{ fontSize: 22, color: '#f0f2fa' }}>
          <Moon className="w-5 h-5" style={{ color: '#8da2ff' }} aria-hidden="true" /> Sommeil
        </h2>
        <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>
          {moyenne !== null ? `${heures(moyenne)} en moyenne sur 7 jours` : 'aucune nuit notée cette semaine'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div>
          <p className="hud-lbl mb-2">Cette nuit</p>
          <div className="flex items-center gap-2">
            <button onClick={() => pas(-0.5)} className="hud-btn-ghost" style={{ padding: 10 }} aria-label="Une demi-heure de moins"><Minus className="w-4 h-4" /></button>
            <output className="hud-num text-center" style={{ fontSize: 28, minWidth: 84, color: h < 6 ? '#e0a060' : '#f0f2fa' }} aria-live="polite">{heures(h)}</output>
            <button onClick={() => pas(0.5)} className="hud-btn-ghost" style={{ padding: 10 }} aria-label="Une demi-heure de plus"><Plus className="w-4 h-4" /></button>
          </div>
        </div>
        <div>
          <p className="hud-lbl mb-2">Qualité</p>
          <div className="flex gap-2" role="group" aria-label="Qualité du sommeil">
            {QUALITES.map(x => (
              <button key={x.v} onClick={() => setQ(q === x.v ? null : x.v)} aria-pressed={q === x.v}
                className="px-3 py-2 rounded text-[13px] font-semibold"
                style={{ border: `1px solid ${q === x.v ? '#8da2ff' : '#2a3145'}`, color: q === x.v ? '#b8c4ff' : '#a4a7c2', background: '#0c0e15' }}>
                {x.label}
              </button>
            ))}
          </div>
        </div>
        <button onClick={enregistrer} disabled={envoi || !change} className="hud-btn-bronze" style={{ padding: '12px 18px', fontSize: 14, opacity: envoi || !change ? 0.5 : 1 }}>
          {cetteNuit && !change ? 'Enregistré' : cetteNuit ? 'Mettre à jour' : 'Enregistrer'}
        </button>
      </div>

      <div className="flex items-end gap-2" style={{ height: 64 }} role="img"
        aria-label={`Sommeil des 7 derniers jours : ${jours.map(j => j.nuit ? heures(j.nuit.hours) : 'non noté').join(', ')}`}>
        {jours.map(j => (
          <div key={j.date} className="flex-1 flex flex-col items-center gap-1" style={{ height: '100%' }}>
            <div className="w-full flex-1 flex items-end">
              <div className="w-full rounded-sm" style={{
                height: j.nuit ? `${Math.max(6, Math.min(1, j.nuit.hours / BARRE_MAX) * 100)}%` : 3,
                background: !j.nuit ? '#1f2535' : j.nuit.hours < 6 ? '#e0a060' : j.nuit.hours < 7 ? '#8d90ad' : '#8da2ff',
              }} />
            </div>
            <span className="text-[11px]" style={{ color: j.date === aujourdhui ? '#f0f2fa' : '#8d90ad' }}>{jourCourt(j.date)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
