import { useEffect, useState } from 'react';
import { Ruler, X } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { dateLocale } from '../lib/dates';

// Rappel de reprendre ses mensurations toutes les 4 semaines : c'est ce qui
// garde à jour les suggestions de points faibles et le suivi de progression.
// « Plus tard » masque le rappel 7 jours sur cet appareil.

const INTERVALLE_JOURS = 28;
const CLE_MASQUE = 'spartan_rappel_mesures_masque';

function joursDepuis(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

export default function RappelMensurations({ userId, onOuvrir }: { userId: string; onOuvrir: () => void }) {
  const [derniere, setDerniere] = useState<string | null | undefined>(undefined);
  const [masque, setMasque] = useState(() => {
    try {
      const jusqua = localStorage.getItem(CLE_MASQUE);
      return !!jusqua && jusqua >= dateLocale();
    } catch { return false; }
  });

  useEffect(() => {
    let annule = false;
    supabase.from('body_measurements').select('measured_at').eq('user_id', userId)
      .order('measured_at', { ascending: false }).limit(1).maybeSingle()
      .then(({ data, error }) => { if (!annule) setDerniere(error ? undefined : (data?.measured_at ?? null)); });
    return () => { annule = true; };
  }, [userId]);

  if (masque || derniere === undefined) return null;
  const jours = derniere ? joursDepuis(derniere) : null;
  if (jours !== null && jours < INTERVALLE_JOURS) return null;

  const plusTard = () => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    try { localStorage.setItem(CLE_MASQUE, dateLocale(d)); } catch { /* stockage indisponible */ }
    setMasque(true);
  };

  return (
    <section className="hud flex items-center gap-3 flex-wrap" aria-label="Rappel de mensurations" style={{ padding: '14px 18px' }}>
      <Ruler className="w-5 h-5 flex-shrink-0" style={{ color: '#c8a060' }} aria-hidden="true" />
      <p className="m-0 text-sm flex-1" style={{ color: '#c0c2d8', minWidth: 200 }}>
        {jours === null
          ? 'Prends tes premières mensurations (poitrine, bras, cuisse, mollet) : l\'appli pourra repérer tes points faibles.'
          : `Tes dernières mensurations datent de ${jours} jours. Un nouveau relevé garde tes points faibles et ton suivi à jour.`}
      </p>
      <button onClick={onOuvrir} className="hud-btn-bronze">Mesurer</button>
      <button onClick={plusTard} className="hud-icon-btn" aria-label="Me le rappeler dans une semaine" title="Plus tard"><X className="w-4 h-4" /></button>
    </section>
  );
}
