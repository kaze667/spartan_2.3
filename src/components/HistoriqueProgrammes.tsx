import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { dateLocale } from '../lib/dates';
import { construireHistorique, type CycleProgramme } from '../lib/historiqueProgrammes';
import { nomExercice } from '../lib/nomExercice';

// Programmes précédents, du plus récent au plus ancien, pour comparer les
// cycles entre eux. Rien n'est affiché tant qu'il n'y a qu'un seul cycle.

const virgule = (n: number) => String(n).replace('.', ',');
const date = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

export default function HistoriqueProgrammes({ userId }: { userId: string }) {
  const [cycles, setCycles] = useState<CycleProgramme[] | null>(null);

  useEffect(() => {
    let annule = false;
    (async () => {
      const [{ data: versions }, { data: perfs }] = await Promise.all([
        // Seulement les séances de la première semaine, pas tout le programme.
        supabase.from('training_programs').select('version, title, created_at, duration_weeks, is_active, semaine1:program_data->weeks->0->sessions').eq('user_id', userId),
        supabase.from('exercise_performances').select('exercise_name, training_date, weight_kg, sets_reps, sets_data').eq('user_id', userId),
      ]);
      if (!annule) setCycles(construireHistorique(versions ?? [], perfs ?? [], dateLocale()));
    })();
    return () => { annule = true; };
  }, [userId]);

  if (!cycles || cycles.length < 2) return null;

  return (
    <section className="hud flex flex-col gap-4" aria-labelledby="titre-historique">
      <h2 id="titre-historique" className="font-display m-0 flex items-center gap-2" style={{ fontSize: 22, color: '#f0f2fa' }}>
        <History className="w-5 h-5" style={{ color: '#c8a060' }} aria-hidden="true" /> Tes programmes
      </h2>
      <ol className="list-none m-0 p-0 flex flex-col">
        {cycles.map((c, i) => (
          <li key={c.debut} className="py-3.5 flex flex-col gap-1.5" style={{ borderTop: i ? '1px solid #1a1f2d' : 'none' }}>
            <div className="flex items-baseline justify-between gap-3 flex-wrap">
              <p className="m-0 font-semibold" style={{ color: '#f0f2fa' }}>
                {c.titre}{c.actif && <span className="ml-2 text-xs font-semibold" style={{ color: '#4de8ff' }}>en cours</span>}
              </p>
              <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>du {date(c.debut)} au {date(c.fin)}</p>
            </div>
            <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
              {c.semaines} semaine{c.semaines > 1 ? 's' : ''}, {c.seancesFaites} séance{c.seancesFaites > 1 ? 's' : ''} faite{c.seancesFaites > 1 ? 's' : ''}
              {c.seancesPrevues > 0 && ` sur ${c.seancesPrevues} prévue${c.seancesPrevues > 1 ? 's' : ''} (${Math.round(Math.min(1, c.seancesFaites / c.seancesPrevues) * 100)} %)`}
            </p>
            {c.progres.length > 0 && (
              <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>
                Max estimé : {c.progres.map(p => {
                  const pct = Math.round((p.apres / p.avant - 1) * 100);
                  return `${nomExercice(p.exercice)} de ${virgule(p.avant)} à ${virgule(p.apres)} kg${pct > 0 ? `, soit +${pct} %` : ''}`;
                }).join(', ')}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
