import { calculerBilan, type PerfBilan } from '../lib/bilanSemaine';
import { nomExercice } from '../lib/nomExercice';

// Carte « Ta semaine » du tableau de bord : les 7 derniers jours d'un coup
// d'œil. Rien n'est affiché tant qu'il n'y a ni séance prévue ni séance faite.

const ORDRE_MUSCLES = ['Pectoraux', 'Dos', 'Épaules', 'Quadriceps', 'Ischio-jambiers', 'Fessiers', 'Biceps', 'Triceps', 'Mollets', 'Abdominaux'];

// Le nombre de séances est déjà sur le compteur « Cette semaine » : la carte
// donne le reste (séries par muscle, records, conseil), depuis lundi.
export default function BilanSemaineCarte({ perfs, seancesPrevues, aujourdhui, lundi }: { perfs: PerfBilan[]; seancesPrevues: number; aujourdhui: string; lundi: string }) {
  const b = calculerBilan(perfs, seancesPrevues, aujourdhui, lundi);
  if (b.seancesFaites === 0 && b.seancesPrevues === 0) return null;
  const muscles = ORDRE_MUSCLES
    .map(m => ({ m, n: Math.round((b.series as Record<string, number>)[m] ?? 0) }))
    .filter(x => x.n > 0);
  const date = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });

  return (
    <section className="hud flex flex-col gap-3" aria-label="Bilan des 7 derniers jours">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 className="font-display m-0" style={{ fontSize: 22, color: '#f0f2fa' }}>Ta semaine</h2>
        <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>depuis lundi {date(b.debut)}</p>
      </div>
      {muscles.length > 0 && (
        <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
          Séries : {muscles.map(x => `${x.m.toLowerCase()} ${x.n}`).join(', ')}
        </p>
      )}
      {b.records.length > 0 && (
        <p className="m-0 text-sm" style={{ color: '#c8a060' }}>
          {b.records.length === 1 ? 'Record' : `${b.records.length} records`} : {b.records.slice(0, 3).map(r => nomExercice(r.exercice)).join(', ')}
        </p>
      )}
      <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>{b.conseil}</p>
    </section>
  );
}
