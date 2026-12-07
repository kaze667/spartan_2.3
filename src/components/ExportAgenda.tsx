import { useEffect, useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { genererIcs } from '../lib/agenda';
import type { Semaine } from '../lib/programTemplates';

interface Props {
  userId: string;
  programmeId: string;
  weeks: Semaine[];
  durationWeeks: number;
  createdAt: string;
}

/** Télécharge les séances restantes du programme en .ics, à importer dans
 * Google Agenda (ou tout autre agenda). */
export default function ExportAgenda({ userId, programmeId, weeks, durationWeeks, createdAt }: Props) {
  const [ouvert, setOuvert] = useState(false);
  const [heure, setHeure] = useState('18:00');
  const [message, setMessage] = useState('');

  // L'heure du rappel de séance, si elle est réglée, sert d'heure par défaut.
  useEffect(() => {
    let annule = false;
    supabase.from('reminder_settings').select('workout_time').eq('user_id', userId).maybeSingle()
      .then(({ data }) => { if (!annule && data?.workout_time) setHeure(String(data.workout_time).slice(0, 5)); });
    return () => { annule = true; };
  }, [userId]);

  const telecharger = () => {
    const { ics, nombre } = genererIcs({ weeks, durationWeeks, createdAt, heure, programmeId });
    if (nombre === 0) { setMessage('Plus aucune séance à venir dans ce programme.'); return; }
    const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'spartan-seances.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage(`${nombre} séance${nombre > 1 ? 's' : ''} exportée${nombre > 1 ? 's' : ''}. Dans Google Agenda sur ordinateur : roue crantée, Paramètres, Importer et exporter, puis choisis le fichier.`);
  };

  return (
    <div>
      <button onClick={() => setOuvert(v => !v)} className="hud-btn-ghost" aria-expanded={ouvert}>
        <CalendarPlus className="w-4 h-4" /> Ajouter à mon agenda
      </button>
      {ouvert && (
        <div className="mt-2 p-3 rounded flex flex-col gap-2" style={{ background: '#0c0e15', border: '1px solid #2a3145', maxWidth: 360 }}>
          <label className="flex items-center justify-between gap-3 text-sm" style={{ color: '#c0c2d8' }}>
            Heure des séances
            <input type="time" value={heure} onChange={e => setHeure(e.target.value)} className="input" style={{ width: 120 }} />
          </label>
          <button onClick={telecharger} className="hud-btn-bronze">Télécharger le fichier agenda</button>
          {message && <p className="m-0 text-xs" style={{ color: '#a4a7c2' }}>{message}</p>}
          <p className="m-0 text-xs" style={{ color: '#8083a9' }}>
            Une photo du programme à l'instant T : si tu le régénères, réimporte le fichier. Les séances gardent le même identifiant, l'agenda les met à jour au lieu de les doubler (Google Agenda le fait ; d'autres agendas peuvent créer des doublons).
          </p>
        </div>
      )}
    </div>
  );
}
