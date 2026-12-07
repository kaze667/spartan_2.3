import { supabase } from './supabase';

// ─────────────────────────────────────────────────────────────────────────────
// RAPPELS PUSH
//
// Côté navigateur : enregistre le service worker, abonne l'appareil aux
// notifications push avec la clé publique VAPID et range l'abonnement dans
// la table push_subscriptions. L'envoi se fait côté serveur par la fonction
// Supabase send-reminders, appelée toutes les 15 minutes : c'est ce qui
// permet de recevoir un rappel même appli fermée.
// La clé publique vient de VITE_VAPID_PUBLIC_KEY (fichier .env). Sans elle,
// les rappels push sont simplement indisponibles et l'appli le dit.
// ─────────────────────────────────────────────────────────────────────────────

const VAPID_PUBLIC = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;

export type EtatPush = 'indisponible' | 'non-configure' | 'refuse' | 'inactif' | 'actif';

export function pushSupporte(): boolean {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

export async function enregistrerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  // Pas de service worker dans l'aperçu de développement : il gênerait le
  // rechargement à chaud et la mise en cache brouillerait les tests.
  if (!import.meta.env.PROD) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js');
  } catch {
    return null;
  }
}

function cleEnOctets(base64: string): Uint8Array {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + pad).replace(/-/g, '+').replace(/_/g, '/');
  const brut = atob(b64);
  return Uint8Array.from(brut, c => c.charCodeAt(0));
}

export async function etatPush(): Promise<EtatPush> {
  if (!pushSupporte() || !import.meta.env.PROD) return 'indisponible';
  if (!VAPID_PUBLIC) return 'non-configure';
  if (Notification.permission === 'denied') return 'refuse';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'actif' : 'inactif';
}

export async function activerPush(userId: string): Promise<EtatPush> {
  if (!pushSupporte() || !import.meta.env.PROD) return 'indisponible';
  if (!VAPID_PUBLIC) return 'non-configure';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'refuse';
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await enregistrerServiceWorker());
  if (!reg) return 'indisponible';
  const sub = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: cleEnOctets(VAPID_PUBLIC) as BufferSource }));
  const json = sub.toJSON();
  const { error } = await supabase.from('push_subscriptions').upsert({
    user_id: userId,
    endpoint: sub.endpoint,
    p256dh: json.keys?.p256dh ?? '',
    auth: json.keys?.auth ?? '',
  }, { onConflict: 'endpoint' });
  if (error) throw error;
  return 'actif';
}

export async function desactiverPush(): Promise<EtatPush> {
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
  return 'inactif';
}
