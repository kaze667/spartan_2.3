import { useState } from 'react';
import { Check, X } from 'lucide-react';

// « Tes premiers pas » : quatre gestes qui rendent l'appli utile dès la
// première semaine. Affiché sur l'accueil d'un nouveau compte tant que
// tout n'est pas fait, masquable.

export interface EtapePremiersPas { id: string; titre: string; detail: string; fait: boolean; action?: { libelle: string; onClick: () => void } }

const cle = (userId: string) => `spartan_premiers_pas_masques_${userId}`;

export default function PremiersPas({ userId, etapes }: { userId: string; etapes: EtapePremiersPas[] }) {
  const [masque, setMasque] = useState(() => { try { return !!localStorage.getItem(cle(userId)); } catch { return false; } });
  const faits = etapes.filter(e => e.fait).length;
  if (masque || faits === etapes.length) return null;
  const masquer = () => { try { localStorage.setItem(cle(userId), '1'); } catch { /* navigation privée */ } setMasque(true); };
  return (
    <section className="hud flex flex-col gap-4" aria-labelledby="t-premiers-pas" style={{ borderColor: '#00586f' }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="t-premiers-pas" className="font-display m-0" style={{ fontSize: 22, color: '#f0f2fa' }}>Tes premiers pas</h2>
          <p className="m-0 mt-1 text-sm" style={{ color: '#a4a7c2' }}>{faits} sur {etapes.length} : de quoi rendre l'appli vraiment utile dès cette semaine.</p>
        </div>
        <button onClick={masquer} className="hud-icon-btn flex-shrink-0" style={{ width: 40, height: 40 }} aria-label="Masquer les premiers pas"><X className="w-4 h-4" /></button>
      </div>
      <div className="flex gap-1" aria-hidden="true">
        {etapes.map(e => <div key={e.id} className="flex-1" style={{ height: 4, borderRadius: 2, background: e.fait ? '#4de8ff' : '#1c2233' }} />)}
      </div>
      <ol className="m-0 p-0 list-none flex flex-col gap-2.5">
        {etapes.map(e => (
          <li key={e.id} className="flex items-center gap-3">
            <span className="flex items-center justify-center flex-shrink-0 rounded-full" style={{ width: 26, height: 26, border: `1px solid ${e.fait ? '#4de8ff' : '#2a3145'}`, background: e.fait ? '#062a36' : 'transparent' }}>
              {e.fait && <Check className="w-4 h-4" style={{ color: '#4de8ff' }} aria-hidden="true" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="m-0 text-sm font-semibold" style={{ color: e.fait ? '#8d90ad' : '#f0f2fa', textDecoration: e.fait ? 'line-through' : 'none' }}>
                {e.titre}<span className="sr-only">{e.fait ? ', fait' : ', à faire'}</span>
              </p>
              {!e.fait && <p className="m-0 text-xs" style={{ color: '#8d90ad' }}>{e.detail}</p>}
            </div>
            {!e.fait && e.action && (
              <button onClick={e.action.onClick} className="hud-btn-ghost flex-shrink-0" style={{ padding: '8px 12px', fontSize: 13 }}>{e.action.libelle}</button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
