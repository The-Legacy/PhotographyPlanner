// Minimal offline support: the app shell and recently viewed map tiles are
// cached so the app opens (and shows saved spots + light times) without signal.
const SHELL = 'shell-v1'
const TILES = 'tiles-v1'
const PHOTOS = 'photos-v1'
const MAX_TILES = 1500
const MAX_PHOTOS = 150

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icon-192.png'])))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![SHELL, TILES, PHOTOS].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)

  // Page loads: network first so new versions show up, cached copy offline.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(SHELL).then((c) => c.put('/', copy))
          return res
        })
        .catch(() => caches.match('/')),
    )
    return
  }

  // Map tiles, styles, fonts, sprites: serve from cache, refresh in background.
  if (url.hostname.endsWith('openfreemap.org')) {
    e.respondWith(
      caches.open(TILES).then(async (cache) => {
        const hit = await cache.match(req)
        const net = fetch(req)
          .then((res) => {
            if (res.ok) {
              cache.put(req, res.clone())
              trim(cache, MAX_TILES)
            }
            return res
          })
          .catch(() => hit)
        return hit || net
      }),
    )
    return
  }

  // Area photos never change at a given address: cache first, so bucket list covers work offline.
  if (url.hostname.endsWith('.wikimedia.org') && req.destination === 'image') {
    e.respondWith(
      caches.open(PHOTOS).then(async (cache) => {
        const hit = await cache.match(req)
        if (hit) return hit
        const res = await fetch(req)
        if (res.ok) {
          await cache.put(req, res.clone())
          trim(cache, MAX_PHOTOS)
        }
        return res
      }),
    )
    return
  }

  // Our own built assets (hashed filenames): cache first.
  if (url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone()
              caches.open(SHELL).then((c) => c.put(req, copy))
            }
            return res
          }),
      ),
    )
  }
})

async function trim(cache, max) {
  const keys = await cache.keys()
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i])
}
