import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';

// Fenêtre de confirmation dans le style de l'appli, à la place de
// window.confirm : la boîte grise du navigateur cassait le style et, sur
// iPhone en appli installée, pouvait ne pas s'afficher du tout.
//
//   const confirmer = useConfirm();
//   if (await confirmer({ message: 'Supprimer ces mesures ?', danger: true })) ...

export interface OptionsConfirmation {
  message: string;
  titre?: string;
  confirmer?: string;
  annuler?: string;
  /** Action destructrice : bouton rouge. */
  danger?: boolean;
}

type Demande = OptionsConfirmation & { resoudre: (ok: boolean) => void };

const ConfirmContext = createContext<((o: OptionsConfirmation) => Promise<boolean>) | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [demande, setDemande] = useState<Demande | null>(null);
  const boutonAnnuler = useRef<HTMLButtonElement>(null);
  const focusAvant = useRef<HTMLElement | null>(null);

  const confirmer = useCallback((o: OptionsConfirmation) => new Promise<boolean>(resoudre => {
    focusAvant.current = document.activeElement as HTMLElement | null;
    setDemande({ ...o, resoudre });
  }), []);

  const fermer = useCallback((ok: boolean) => {
    setDemande(d => { d?.resoudre(ok); return null; });
    focusAvant.current?.focus?.();
  }, []);

  useEffect(() => {
    if (!demande) return;
    // Le focus va sur « Annuler » : Entrée par réflexe ne supprime rien.
    boutonAnnuler.current?.focus();
    const touche = (e: KeyboardEvent) => { if (e.key === 'Escape') fermer(false); };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [demande, fermer]);

  return (
    <ConfirmContext.Provider value={confirmer}>
      {children}
      {demande && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4"
          style={{ background: 'rgba(4, 5, 9, 0.72)', paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          onClick={() => fermer(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-titre"
            aria-describedby="confirm-message"
            className="w-full max-w-sm rounded p-5"
            style={{ background: '#0f1119', border: `1px solid ${demande.danger ? 'rgba(255, 106, 106, 0.45)' : '#3a3220'}` }}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5">
              {demande.danger && <AlertTriangle className="w-5 h-5 flex-shrink-0" style={{ color: '#ff6a6a' }} aria-hidden="true" />}
              <h2 id="confirm-titre" className="m-0 text-base font-bold" style={{ color: '#f0f2fa' }}>
                {demande.titre ?? (demande.danger ? 'Confirmer la suppression' : 'Confirmer')}
              </h2>
            </div>
            <p id="confirm-message" className="mt-2.5 mb-0 text-sm" style={{ color: '#c0c2d8' }}>{demande.message}</p>
            <div className="mt-5 flex gap-2.5 justify-end">
              <button ref={boutonAnnuler} type="button" className="hud-btn-ghost" style={{ minHeight: 44, padding: '0 16px' }} onClick={() => fermer(false)}>
                {demande.annuler ?? 'Annuler'}
              </button>
              <button
                type="button"
                className={demande.danger ? '' : 'hud-btn-bronze'}
                style={demande.danger
                  ? { minHeight: 44, padding: '0 16px', background: '#d94c4c', color: '#fff', borderRadius: 4, fontWeight: 700 }
                  : { minHeight: 44, padding: '0 16px' }}
                onClick={() => fermer(true)}
              >
                {demande.confirmer ?? (demande.danger ? 'Supprimer' : 'Confirmer')}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) throw new Error('useConfirm doit être utilisé dans ConfirmProvider');
  return ctx;
}
