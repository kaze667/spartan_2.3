import type { ReactNode } from 'react';
import { calculerBilan, type PerfBilan } from '../lib/bilanSemaine';
import { nomExercice } from '../lib/nomExercice';

// Carte « Ta semaine » de l'accueil. Elle regroupe ce qui était éparpillé en
// quatre cartes : séances faites sur prévues, série de jours, totaux,
// séries par muscle, records, conseil, et (repliées) les séries prévues par
// muscle du programme.

const ORDRE_MUSCLES = ['Pectoraux', 'Dos', 'Épaules', 'Quadriceps', 'Ischio-jambiers', 'Fessiers', 'Biceps', 'Triceps', 'Mollets', 'Abdominaux'];

export interface CompteursSemaine {
  cetteSemaine: number;
  prevues: number;
  serieJours: number;
  totalSeances: number;
  exercices: number;
}

export default function BilanSemaineCarte({ perfs, seancesPrevues, aujourdhui, lundi, compteurs, prevuParMuscle }: {
  perfs: PerfBilan[];
  seancesPrevues: number;
  aujourdhui: string;
  lundi: string;
  compteurs: CompteursSemaine;
  prevuParMuscle?: ReactNode;
}) {
  const b = calculerBilan(perfs, seancesPrevues, aujourdhui, lundi);
  const muscles = ORDRE_MUSCLES
    .map(m => ({ m, n: Math.round((b.series as Record<string, number>)[m] ?? 0) }))
    .filter(x => x.n > 0);
  const date = (iso: string) => new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const c = compteurs;

  return (
    <section className="hud flex flex-col gap-4" aria-labelledby="t-semaine">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 id="t-semaine" className="font-display m-0" style={{ fontSize: 22, color: '#f0f2fa' }}>Ta semaine</h2>
        <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>depuis lundi {date(b.debut)}</p>
      </div>

      <dl className="m-0 grid gap-4" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))' }}>
        <div>
          <dt className="hud-lbl">Séances</dt>
          <dd className="hud-num m-0 mt-1.5" style={{ fontSize: 28, color: '#4de8ff' }}>
            {c.cetteSemaine}{c.prevues > 0 && <span style={{ fontSize: 17, color: '#8d90ad' }}> / {c.prevues}</span>}
          </dd>
        </div>
        {c.serieJours > 0 && (
          <div>
            <dt className="hud-lbl">Série</dt>
            <dd className="hud-num m-0 mt-1.5" style={{ fontSize: 28, color: '#e0c080' }}>{c.serieJours} j</dd>
          </div>
        )}
        <div>
          <dt className="hud-lbl">Depuis le début</dt>
          <dd className="hud-num m-0 mt-1.5" style={{ fontSize: 28, color: '#f0f2fa' }}>{c.totalSeances}<span style={{ fontSize: 14, color: '#8d90ad' }}> séances</span></dd>
        </div>
        <div>
          <dt className="hud-lbl">Exercices</dt>
          <dd className="hud-num m-0 mt-1.5" style={{ fontSize: 28, color: '#f0f2fa' }}>{c.exercices}</dd>
        </div>
      </dl>

      {muscles.length > 0 && (
        <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
          Séries faites : {muscles.map(x => `${x.m.toLowerCase()} ${x.n}`).join(', ')}
        </p>
      )}
      {b.records.length > 0 && (
        <p className="m-0 text-sm" style={{ color: '#c8a060' }}>
          {b.records.length === 1 ? 'Record' : `${b.records.length} records`} : {b.records.slice(0, 3).map(r => nomExercice(r.exercice)).join(', ')}
        </p>
      )}
      {(b.seancesFaites > 0 || b.seancesPrevues > 0) && <p className="m-0 text-sm" style={{ color: '#c0c2d8' }}>{b.conseil}</p>}

      {prevuParMuscle && (
        <details>
          <summary className="text-sm cursor-pointer" style={{ color: '#a4a7c2', minHeight: 32 }}>Séries prévues par muscle cette semaine</summary>
          <div className="mt-3">{prevuParMuscle}</div>
        </details>
      )}
    </section>
  );
}
