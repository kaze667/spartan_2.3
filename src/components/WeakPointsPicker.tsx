import { POINTS_FAIBLES, MAX_POINTS_FAIBLES } from '../lib/programCoaching';

interface Props {
  value: string[];
  onChange: (next: string[]) => void;
  /** Texte d'aide sous les choix ; masqué si absent. */
  aide?: string;
}

/**
 * Choix des points faibles (3 au plus). Le générateur leur donne plus de
 * volume, deux séances par semaine minimum et les place tôt dans la séance.
 */
export default function WeakPointsPicker({ value, onChange, aide }: Props) {
  const plein = value.length >= MAX_POINTS_FAIBLES;
  const basculer = (m: string) => {
    if (value.includes(m)) onChange(value.filter(x => x !== m));
    else if (!plein) onChange([...value, m]);
  };

  return (
    <div>
      <span className="stat-label mb-2 block" id="points_faibles_label">
        Points faibles à rattraper ({value.length}/{MAX_POINTS_FAIBLES})
      </span>
      <div className="flex flex-wrap gap-1.5" role="group" aria-labelledby="points_faibles_label">
        {POINTS_FAIBLES.map(m => {
          const sel = value.includes(m);
          const bloque = !sel && plein;
          return (
            <button
              key={m}
              type="button"
              aria-pressed={sel}
              disabled={bloque}
              onClick={() => basculer(m)}
              className="px-2.5 py-1 rounded-lg text-xs font-medium transition-all"
              style={sel
                ? { background: 'rgba(200,160,96,0.14)', border: '1px solid rgba(200,160,96,0.45)', color: '#e0bc80' }
                : { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', color: '#8083a9', opacity: bloque ? 0.4 : 1, cursor: bloque ? 'not-allowed' : 'pointer' }}
            >
              {sel ? '✓ ' : ''}{m}
            </button>
          );
        })}
      </div>
      {aide && <p className="text-xs mt-2" style={{ color: '#8083a9' }}>{aide}</p>}
    </div>
  );
}
