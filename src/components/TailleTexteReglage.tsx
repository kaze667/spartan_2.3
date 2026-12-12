import { useState } from 'react';
import { Type } from 'lucide-react';
import { TAILLES, changerTailleTexte, lireTailleTexte, type TailleTexte } from '../lib/tailleTexte';

export default function TailleTexteReglage() {
  const [taille, setTaille] = useState<TailleTexte>(lireTailleTexte);
  return (
    <section className="card space-y-3" aria-labelledby="t-taille">
      <h2 id="t-taille" className="text-base font-bold flex items-center gap-2 m-0" style={{ color: '#d8daf0' }}>
        <Type className="w-4 h-4" aria-hidden="true" /> Taille du texte
      </h2>
      <p className="text-sm m-0" style={{ color: '#a0a2b8' }}>Pour lire l'écran de loin, téléphone posé pendant une série. Réglage gardé sur cet appareil.</p>
      <div role="radiogroup" aria-labelledby="t-taille" className="flex gap-2 flex-wrap">
        {TAILLES.map(t => (
          <button key={t.v} role="radio" aria-checked={taille === t.v}
            onClick={() => { setTaille(t.v); changerTailleTexte(t.v); }}
            className="rounded" style={{ minHeight: 44, padding: '0 16px', fontSize: Math.round(14 * t.zoom), border: `1px solid ${taille === t.v ? '#00586f' : '#1f2535'}`, background: taille === t.v ? '#062a36' : 'transparent', color: taille === t.v ? '#4de8ff' : '#a4a7c2' }}>
            {t.label}
          </button>
        ))}
      </div>
    </section>
  );
}
