import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../lib/useOnlineStatus';

// Shown as a thin persistent bar whenever the browser reports being offline.
// Not dismissible on purpose — it should stay visible for as long as it's
// true, since the whole point is to explain why actions might be failing
// right now, not to be a one-off toast that disappears while still offline.
export default function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold"
      style={{ background: 'rgba(255,160,60,0.15)', borderBottom: '1px solid rgba(255,160,60,0.35)', color: '#ffa03c' }}
    >
      <WifiOff className="w-3.5 h-3.5 flex-shrink-0" />
      Pas de connexion. Les séances sont gardées sur le téléphone et envoyées au retour du réseau. Repas et mesures attendront aussi le réseau.
    </div>
  );
}