/* Service worker de la V2 : l’application reste utilisable hors connexion après un premier chargement.
   La V1 est publiée sur le même domaine (menads.github.io) : ce service worker ne touche qu’à SES caches
   (préfixe « prepa-civique-collab- »), pour ne jamais effacer ceux de la V1. */
const PREFIX = 'prepa-civique-collab-';
const CACHE = PREFIX + '1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './apple-touch-icon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const fromCache = (req) => caches.open(CACHE).then((c) => c.match(req));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // Page : réseau d’abord (pour recevoir les mises à jour), cache en secours.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
          return res;
        })
        .catch(() => fromCache('./index.html')),
    );
    return;
  }
  // Fichiers (JS, CSS, images) : cache d’abord, puis réseau.
  event.respondWith(
    fromCache(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});

// Notification d’invitation affichée par l’application quand elle est ouverte en arrière-plan.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const target = event.notification.data && event.notification.data.url;
      for (const c of list) {
        if ('focus' in c) {
          if (target && 'navigate' in c) c.navigate(target).catch(() => undefined);
          return c.focus();
        }
      }
      return self.clients.openWindow(target || './');
    }),
  );
});
