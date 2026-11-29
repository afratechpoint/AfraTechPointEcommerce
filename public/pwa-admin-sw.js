const CACHE_NAME = "afra-admin-assets-v2";
const STATIC_ASSETS = [
  "/icons/admin-icon-192.png?v=2",
  "/icons/admin-icon-512.png?v=2",
];

const OFFLINE_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Offline | Afra Tech Admin</title>
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0f1115; color: #f9fafb; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px; }
    .card { max-width: 360px; width: 100%; background: #181b22; border: 1px solid #2b303b; border-radius: 24px; padding: 32px 24px; text-align: center; }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 13px; color: #9ca3af; margin: 0 0 20px; line-height: 1.5; }
    button { background: #ccff00; color: #0f1115; border: 0; border-radius: 12px; padding: 11px 22px; font-size: 13px; font-weight: 800; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Admin Panel Offline</h1>
    <p>Reconnect to the internet to manage orders, inventory, and customers.</p>
    <button onclick="window.location.reload()">Reconnect</button>
  </div>
</body>
</html>`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("afra-admin-") && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (STATIC_ASSETS.includes(url.pathname + url.search)) {
    event.respondWith(
      caches.match(req).then((cached) => cached || fetch(req))
    );
    return;
  }

  // Strictly network-only for all admin pages & APIs (never cache private admin HTML/data)
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(
        () =>
          new Response(OFFLINE_HTML, {
            status: 503,
            headers: { "Content-Type": "text/html; charset=utf-8" },
          })
      )
    );
  }
});
