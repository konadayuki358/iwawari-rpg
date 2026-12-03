// Assets are pinned together for one release. Change the release identifier when updating game files.
const PREFIX = 'iwawari-shell:' + self.registration.scope + ':';
const CACHE = PREFIX + '141e6b0000c50c6e';
const FILES = [
  "./art/arm.png",
  "./art/contours.png",
  "./art/golem-0.png",
  "./art/golem-1.png",
  "./art/golem-2.png",
  "./art/golem-3.png",
  "./art/grain.png",
  "./art/hero.png",
  "./art/house.png",
  "./art/training.webp",
  "./art/valley.webp",
  "./game.js",
  "./icons/apple-touch-icon.png",
  "./icons/rock-192.png",
  "./icons/rock-512.png",
  "./icons/rock-64.png",
  "./icons/rock-maskable.png",
  "./icons/ui-close.png",
  "./icons/ui-copy.png",
  "./icons/ui-fist.png",
  "./icons/ui-gear.png",
  "./icons/ui-golem.png",
  "./icons/ui-hand.png",
  "./icons/ui-moon.png",
  "./icons/ui-transfer.png",
  "./icons/ui-volume.png",
  "./index.html",
  "./js/effects.js",
  "./js/engine.js",
  "./js/sound.js",
  "./js/storage.js",
  "./manifest.json",
  "./sounds/golem.wav",
  "./sounds/hit.wav",
  "./sounds/ui.wav",
  "./sounds/wake.wav",
  "./style.css"
];
const entry = new URL('./index.html', self.registration.scope).href;
const scope = new URL(self.registration.scope);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map(url => new Request(new URL(url, scope), {cache:'reload'})));
  })());
  // An update waits until all windows using the old release have closed.
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const home = request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === new URL(entry).pathname);
    const cached = await cache.match(home ? entry : request, {ignoreSearch:true});
    return cached || fetch(request);
  })());
});
