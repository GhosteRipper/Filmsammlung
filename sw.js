// Service Worker: Offline-Cache für Filmbilder (Cache "filmsammlung-images-v1") und App-Shell
const IMAGE_CACHE = 'filmsammlung-images-v1';
const APP_CACHE = 'filmsammlung-app-v15';
const IMAGE_MAX_ENTRIES = 600;
const APP_SHELL = [
    './',
    './filmsammlung.html',
    './css/style.css',
    './js/vendor/xlsx.full.min.js',
    './js/config.js',
    './js/i18n.js',
    './js/api.js',
    './js/xlsx-handler.js',
    './js/invite.js',
    './js/sync.js',
    './js/barcode-scan.js',
    './js/app.js'
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(APP_CACHE)
            .then(cache => Promise.all(APP_SHELL.map(url =>
                fetch(new Request(url, { cache: 'no-store' }))
                    .then(res => (res.ok ? cache.put(url, res) : null))
                    .catch(() => null)
            )))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys
                    .filter(key => key !== APP_CACHE && key !== IMAGE_CACHE)
                    .map(key => caches.delete(key))
            ))
            .then(() => caches.open(APP_CACHE))
            .then(async cache => {
                const expectedPaths = new Set(
                    APP_SHELL.map(p => new URL(p, self.registration.scope).pathname)
                );
                const cachedReqs = await cache.keys();
                await Promise.all(
                    cachedReqs
                        .filter(req => !expectedPaths.has(new URL(req.url).pathname))
                        .map(req => cache.delete(req))
                );
            })
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const req = event.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (req.destination === 'image' || url.hostname === 'image.tmdb.org') {
        event.respondWith(cacheFirstImage(req));
    } else if (url.origin === self.location.origin) {
        event.respondWith(networkFirst(req));
    }
});

// Bilder: zuerst aus dem Cache, sonst aus dem Netz und dann speichern (auch opake Antworten)
async function cacheFirstImage(req) {
    const cache = await caches.open(IMAGE_CACHE);
    const hit = await cache.match(req);
    if (hit) return hit;
    try {
        const res = await fetch(req);
        if (res.ok || res.type === 'opaque') {
            cache.put(req, res.clone());
            trimCache(cache, IMAGE_MAX_ENTRIES);
        }
        return res;
    } catch (err) {
        return Response.error();
    }
}

// App-Dateien: zuerst frisch aus dem Netz (HTTP-Cache umgehen), offline aus dem Cache
async function networkFirst(req) {
    const cache = await caches.open(APP_CACHE);
    try {
        const fetchOpts = (req.cache === 'only-if-cached' && req.mode !== 'same-origin')
            ? {}
            : { cache: 'no-store' };
        const res = await fetch(req, fetchOpts);
        if (res.ok) cache.put(req, res.clone());
        return res;
    } catch (err) {
        const hit = await cache.match(req) || (req.mode === 'navigate' ? await cache.match('./filmsammlung.html') : null);
        return hit || Response.error();
    }
}

async function trimCache(cache, max) {
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}
