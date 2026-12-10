/* Service worker Spartan.
 * 1. Rappels : affiche les notifications push envoyées par la fonction
 *    send-reminders (Supabase), même quand l'appli est fermée.
 * 2. Hors ligne : garde une copie de l'appli pour qu'elle s'ouvre sans
 *    réseau. Les fichiers de build (/assets/, noms avec empreinte) sont
 *    servis depuis le cache ; la page elle-même passe d'abord par le réseau
 *    et ne retombe sur le cache qu'en cas de coupure.
 * Enregistré seulement en production (pas dans l'aperçu de développement),
 * pour ne pas gêner le rechargement à chaud.
 */
const CACHE = 'spartan-v4';
const CACHE_API = 'spartan-api';
// Tout est relatif à l'emplacement du service worker : il marche à la racine
// d'un domaine comme dans un sous-dossier (GitHub Pages).
const BASE = self.registration.scope;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([BASE, BASE + 'IMG_1246.png'])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== CACHE_API).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Lectures de la base (programme, profil, historique) : réseau d'abord,
  // copie gardée pour pouvoir ouvrir son programme sans réseau. Vidé à la
  // déconnexion (AuthContext).
  if (url.hostname.endsWith('.supabase.co') && url.pathname.startsWith('/rest/v1/')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copie = res.clone();
            caches.open(CACHE_API).then((c) => c.put(req, copie));
          }
          return res;
        })
        .catch(() => caches.open(CACHE_API).then((c) => c.match(req, { ignoreVary: true })).then((hit) => hit || Response.error()))
    );
    return;
  }

  if (url.origin !== self.location.origin) return; // polices, images externes : pas touchées

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copie = res.clone();
          caches.open(CACHE).then((c) => c.put(BASE, copie));
          return res;
        })
        .catch(() => caches.match(BASE))
    );
    return;
  }

  if (url.href.startsWith(BASE + 'assets/')) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        const copie = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copie));
        return res;
      }))
    );
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data && event.data.text() }; }
  const title = data.title || 'Spartan';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: BASE + 'IMG_1246.png',
      badge: BASE + 'IMG_1246.png',
      tag: data.tag || 'spartan',
      renotify: data.tag === 'spartan-repos',
      vibrate: [200, 100, 200],
      data: { view: data.view || 'dashboard' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const view = (event.notification.data && event.notification.data.view) || 'dashboard';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          client.postMessage({ type: 'spartan-open-view', view });
          return client.focus();
        }
      }
      return self.clients.openWindow(`${BASE}?view=${encodeURIComponent(view)}`);
    })
  );
});
