import { useEffect, useState } from 'react';

// Tracks navigator.onLine, updated via the browser's native online/offline
// events. No polling, no new dependency — just what the browser already
// knows. Not a full offline-sync solution (that would need a service worker
// and a request queue), but enough to stop actions from failing silently
// and to warn the person before they lose in-progress input.
export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}