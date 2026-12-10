import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { CheckCircle2, AlertTriangle, XCircle, Info, X } from 'lucide-react';

type ToastType = 'success' | 'error' | 'info' | 'warning';

interface ActionToast {
  label: string;
  onClick: () => void;
}

interface Toast {
  id: number;
  type: ToastType;
  message: string;
  action?: ActionToast;
}

interface ToastContextType {
  showToast: (message: string, type?: ToastType, action?: ActionToast) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

const STYLES: Record<ToastType, { border: string; icon: typeof CheckCircle2; iconColor: string }> = {
  success: { border: 'rgba(0, 200, 255, 0.35)', icon: CheckCircle2, iconColor: '#4de8ff' },
  error: { border: 'rgba(255, 90, 90, 0.4)', icon: XCircle, iconColor: '#ff6a6a' },
  warning: { border: 'rgba(200, 160, 96, 0.4)', icon: AlertTriangle, iconColor: '#c8a060' },
  info: { border: 'rgba(216, 218, 240, 0.25)', icon: Info, iconColor: '#d8daf0' },
};

const DEFAULT_DURATION = 4000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // Avec une action (« Annuler »), le message reste plus longtemps : il faut
  // le temps de lire et de toucher le bouton.
  const showToast = useCallback((message: string, type: ToastType = 'info', action?: ActionToast) => {
    const id = nextId.current++;
    setToasts(prev => [...prev, { id, type, message, action }]);
    window.setTimeout(() => dismiss(id), action ? 7000 : DEFAULT_DURATION);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="toasts fixed right-4 z-[9999] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm"
      >
        {toasts.map(t => {
          const style = STYLES[t.type];
          const Icon = style.icon;
          return (
            <div
              key={t.id}
              role="status"
              className="flex items-start gap-3 rounded-xl px-4 py-3 shadow-lg backdrop-blur-md animate-[toast-in_0.2s_ease-out]"
              style={{
                background: 'rgba(12, 14, 22, 0.92)',
                border: `1px solid ${style.border}`,
              }}
            >
              <Icon className="shrink-0 mt-0.5" size={18} style={{ color: style.iconColor }} />
              <p className="text-sm flex-1" style={{ color: '#d8daf0' }}>{t.message}</p>
              {t.action && (
                <button
                  onClick={() => { t.action!.onClick(); dismiss(t.id); }}
                  className="shrink-0 text-sm font-bold px-2 -my-1 rounded"
                  style={{ color: '#4de8ff', minHeight: 32 }}
                >
                  {t.action.label}
                </button>
              )}
              <button
                onClick={() => dismiss(t.id)}
                aria-label="Fermer la notification"
                className="shrink-0 opacity-60 hover:opacity-100 transition-opacity"
                style={{ color: '#d8daf0' }}
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}