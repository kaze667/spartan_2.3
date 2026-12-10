import { supabase } from './supabase';
import { cheminPublic, LOGO } from './chemins';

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
    return await navigator.serviceWorker.register(cheminPublic('sw.js'));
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

// ── Fin de repos ────────────────────────────────────────────────────────────
// Notification locale (pas de serveur) quand le repos se termine alors que
// l'appli est en arrière-plan. Fonctionne tant que le navigateur garde la
// page en vie : sur Android et ordinateur, oui ; sur iPhone, Safari met la
// page en pause en arrière-plan, la notification peut alors arriver en
// retard ou pas du tout.

const CLE_NOTIF_REPOS = 'spartan_notif_repos';

export function notifReposActive(): boolean {
  try { return localStorage.getItem(CLE_NOTIF_REPOS) !== 'non'; } catch { return true; }
}

export function reglerNotifRepos(active: boolean): void {
  try { localStorage.setItem(CLE_NOTIF_REPOS, active ? 'oui' : 'non'); } catch { /* stockage indisponible */ }
}

export async function demanderPermissionNotifications(): Promise<NotificationPermission | 'indisponible'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'indisponible';
  if (Notification.permission !== 'default') return Notification.permission;
  return Notification.requestPermission();
}

/**
 * Programme côté serveur la notification de fin de repos (fonction
 * fin-repos), pour qu'elle arrive même téléphone verrouillé. Renvoie
 * l'identifiant du minuteur, à annuler si le repos se termine appli ouverte.
 * Ne fait rien sans notifications autorisées ni abonnement push.
 */
export async function programmerFinRepos(secondes: number, suite: string | null): Promise<string | null> {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted' || !notifReposActive()) return null;
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (!reg || !(await reg.pushManager.getSubscription())) return null;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return null;
    const id = crypto.randomUUID();
    const { error } = await supabase.from('rest_timers').insert({ id, user_id: user.id, fin_prevue: new Date(Date.now() + secondes * 1000).toISOString(), suite });
    if (error) return null;
    const { error: e2 } = await supabase.functions.invoke('fin-repos', { body: { id } });
    return e2 ? null : id;
  } catch {
    return null;
  }
}

export function annulerFinRepos(id: string | null): void {
  if (!id) return;
  void supabase.from('rest_timers').update({ annule: true }).eq('id', id);
}

export async function notifierFinRepos(suite: string | null): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted' || !notifReposActive()) return;
  const titre = 'Repos terminé';
  const options: NotificationOptions & { renotify?: boolean; vibrate?: number[] } = {
    body: suite ? `À toi : ${suite}` : 'Série suivante.',
    tag: 'spartan-repos',
    renotify: true,
    icon: cheminPublic(LOGO),
    vibrate: [200, 100, 200],
    data: { view: 'guided' },
  };
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) await reg.showNotification(titre, options);
    else new Notification(titre, options);
  } catch { /* notification refusée par le navigateur : le bip reste */ }
}
