import { TrendingUp } from 'lucide-react';
import { nomExercice } from '../lib/nomExercice';
import type { ProgresExercice } from '../lib/progres';

// « Tes progrès » sur l'accueil : les exercices qui ont le plus monté
// depuis le début du programme, avec leur courbe. Rien à montrer tant
// qu'un exercice n'a pas deux séances.

const kg = (n: number) => `${String(Math.round(n * 2) / 2).replace('.', ',')} kg`;

function Courbe({ points }: { points: { valeur: number }[] }) {
  const w = 96, h = 32, p = 3;
  const vals = points.map(x => x.valeur);
  const min = Math.min(...vals), max = Math.max(...vals);
  const etendue = max - min || 1;
  const xy = vals.map((v, i) => [p + (i * (w - 2 * p)) / Math.max(1, vals.length - 1), h - p - ((v - min) / etendue) * (h - 2 * p)]);
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lx, ly] = xy[xy.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="flex-shrink-0">
      <path d={d} fill="none" stroke="#4de8ff" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={lx} cy={ly} r="3" fill="#e0c080" />
    </svg>
  );
}

export default function ProgresCarte({ progres, seances, depuis, onVoirGraphiques }: { progres: ProgresExercice[]; seances: number; depuis: string; onVoirGraphiques?: () => void }) {
  if (seances === 0) return null;
  const date = new Date(depuis + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
  return (
    <section className="hud flex flex-col gap-4" aria-labelledby="t-progres">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 id="t-progres" className="font-display m-0" style={{ fontSize: 22, color: '#f0f2fa' }}>Tes progrès</h2>
        <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>depuis le {date}</p>
      </div>
      {progres.length === 0 ? (
        <p className="m-0 text-sm" style={{ color: '#a4a7c2' }}>
          Ta courbe apparaît ici dès qu'un exercice a deux séances avec une charge. Continue, la prochaine séance compte déjà.
        </p>
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-3">
          {progres.map(x => (
            <li key={x.exercice} className="flex flex-col gap-1">
              <p className="m-0 text-sm font-semibold" style={{ color: '#f0f2fa' }}>{nomExercice(x.exercice)}</p>
              <div className="flex items-center gap-3">
                <p className="m-0 text-xs flex-1 min-w-0" style={{ color: '#a4a7c2' }}>
                  max estimé {kg(x.premier)} à {kg(x.dernier)}
                </p>
                <Courbe points={x.points} />
                <p className="m-0 hud-num flex items-center gap-1 flex-shrink-0" style={{ fontSize: 18, color: '#4de8ff', minWidth: 72, justifyContent: 'flex-end' }}>
                  <TrendingUp className="w-4 h-4" aria-hidden="true" />+{String(x.gain).replace('.', ',')} %
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {onVoirGraphiques && progres.length > 0 && (
        <button onClick={onVoirGraphiques} className="self-start text-[13px]" style={{ color: '#4de8ff', minHeight: 32 }}>Voir toutes tes courbes</button>
      )}
    </section>
  );
}
