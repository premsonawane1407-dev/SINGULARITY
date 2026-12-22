/*
 * Offline support for THE SINGULARITY.
 * After the first visit the application's own files are kept in the browser cache so it starts and runs without a
 * network. It only ever touches files from its own origin; nothing is sent anywhere. The build replaces the two
 * placeholders below with the version and the list of files.
 */
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = 'singularity-' + VERSION;
// These are our own static files, so a server's `Vary` header must not hide a cached copy when there is no network.
const MATCH = { ignoreVary: true };

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('singularity-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    // The page itself: the network first (so a new release is picked up), the cached copy when offline.
    event.respondWith(
      fetch(request).catch(() => caches.match('index.html', MATCH).then((hit) => hit || caches.match('./', MATCH))),
    );
    return;
  }
  // Everything else is a fingerprinted build file: the cache first.
  event.respondWith(
    caches.match(request, MATCH).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        }),
    ),
  );
});
