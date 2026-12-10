import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';
import { getNutrient } from '../lib/nutrientInfo';

interface NutrientInfoBadgeProps {
  nutrientKey: string;
  /** Kept for backward compatibility with existing call sites; no longer
   * affects layout now that the info opens as a centered modal instead of
   * an anchored popover (which used to get clipped or trap the page). */
  align?: 'left' | 'right';
}

// Rendered as a centered modal (via portal) rather than a popover anchored
// to the "i" icon. An anchored popover could open partially off-screen on
// mobile (unreadable without scrolling the page) while also sitting on top
// of the page with no way to dismiss/scroll past it. A modal with its own
// internal scroll avoids both problems: content is always fully reachable,
// and closing it (backdrop tap, X, or Escape) immediately restores normal
// page scrolling.
export default function NutrientInfoBadge({ nutrientKey }: NutrientInfoBadgeProps) {
  const [open, setOpen] = useState(false);
  const nutrient = getNutrient(nutrientKey);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  if (!nutrient) return null;
  const Icon = nutrient.icon;

  return (
    <>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        aria-label={`En savoir plus sur : ${nutrient.label}`}
        aria-expanded={open}
        className="inline-flex items-center justify-center rounded-full flex-shrink-0"
        style={{ width: 14, height: 14, color: '#8083a9' }}
      >
        <Info className="w-3.5 h-3.5" />
      </button>

      {open && createPortal(
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center p-4"
          style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(2px)' }}
          onClick={() => setOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[75vh] overflow-y-auto p-4 rounded-xl animate-fade-in text-left"
            style={{
              background: '#15172a',
              border: '1px solid rgba(255,255,255,0.1)',
              boxShadow: '0 8px 24px rgba(0,0,0,0.4)',
            }}
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="flex items-center gap-1.5">
                <Icon className="w-4 h-4 flex-shrink-0" style={{ color: nutrient.couleur }} />
                <span className="text-sm font-bold" style={{ color: nutrient.couleur }}>{nutrient.label}</span>
                {nutrient.kcalParG !== null && (
                  <span className="text-xs" style={{ color: '#8083a9' }}>{nutrient.kcalParG} kcal par gramme</span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Fermer"
                className="flex-shrink-0 rounded-full p-1 -m-1"
                style={{ color: '#8083a9' }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm mb-2 leading-relaxed" style={{ color: '#a0a2b8' }}>{nutrient.role}</p>
            <p className="text-xs" style={{ color: '#8083a9' }}><span className="font-semibold">Sources : </span>{nutrient.sources}</p>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}