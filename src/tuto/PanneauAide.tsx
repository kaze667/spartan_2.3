import { useEffect, useRef } from 'react';
import { X, PlayCircle } from 'lucide-react';
import type { View } from '../components/Sidebar';
import { TUTOS, tutosDeLaVue, type Tuto } from './tutos';

// Panneau ouvert par le bouton « ? » : les tutos de la page en cours en
// premier, puis toutes les fonctionnalités, chacune avec son propre tuto.

export default function PanneauAide({ vue, onFermer, onTuto, onVisite }: {
  vue: View;
  onFermer: () => void;
  onTuto: (t: Tuto) => void;
  onVisite: () => void;
}) {
  const fermerRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    fermerRef.current?.focus();
    const echap = (e: KeyboardEvent) => { if (e.key === 'Escape') onFermer(); };
    window.addEventListener('keydown', echap);
    return () => window.removeEventListener('keydown', echap);
  }, [onFermer]);

  const ici = tutosDeLaVue(vue);
  const autres = TUTOS.filter(t => t.id !== 'fin' && !ici.includes(t));

  const ligne = (t: Tuto) => (
    <li key={t.id}>
      <button onClick={() => onTuto(t)} className="w-full text-left flex items-start gap-3 px-3 py-3 rounded"
        style={{ background: '#0c0e15', border: '1px solid #1f2535', minHeight: 44 }}>
        <PlayCircle className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: '#4de8ff' }} aria-hidden="true" />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold" style={{ color: '#f0f2fa' }}>{t.titre}</span>
          <span className="text-xs" style={{ color: '#8d90ad' }}>{t.resume} {t.etapes.length} étape{t.etapes.length > 1 ? 's' : ''}.</span>
        </span>
      </button>
    </li>
  );

  return (
    <div className="fixed inset-0 flex justify-end" style={{ zIndex: 90 }}>
      <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.7)' }} onClick={onFermer} aria-hidden="true" />
      <div role="dialog" aria-modal="true" aria-labelledby="aide-titre"
        className="relative h-full w-full max-w-md overflow-y-auto flex flex-col gap-5 p-5"
        style={{ background: '#0f121a', borderLeft: '1px solid #1f2535', paddingTop: 'max(1.25rem, env(safe-area-inset-top))', paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>
        <div className="flex items-center justify-between gap-3">
          <h2 id="aide-titre" className="font-display m-0" style={{ fontSize: 24, color: '#f0f2fa' }}>Tutoriels</h2>
          <button ref={fermerRef} onClick={onFermer} className="hud-icon-btn" style={{ width: 40, height: 40 }} aria-label="Fermer les tutoriels">
            <X className="w-5 h-5" />
          </button>
        </div>

        {ici.length > 0 && (
          <section className="flex flex-col gap-2" aria-labelledby="aide-ici">
            <h3 id="aide-ici" className="hud-lbl m-0" style={{ color: '#a07840' }}>Sur cette page</h3>
            <ul className="m-0 p-0 list-none flex flex-col gap-2">{ici.map(ligne)}</ul>
          </section>
        )}

        <section className="flex flex-col gap-2" aria-labelledby="aide-tout">
          <h3 id="aide-tout" className="hud-lbl m-0" style={{ color: '#a07840' }}>Toutes les fonctionnalités</h3>
          <ul className="m-0 p-0 list-none flex flex-col gap-2">{autres.map(ligne)}</ul>
        </section>

        <button onClick={onVisite} className="hud-btn-ghost self-start" style={{ padding: '12px 16px', fontSize: 14 }}>
          Revoir la visite complète
        </button>
      </div>
    </div>
  );
}
