/*
 * Service worker for the installed admin app.
 *
 * Caches nothing. Payments, seats and enrollments must always be read
 * fresh — a stale number in an admin is worse than no offline mode. Its
 * only jobs are to make the admin installable and to show a plain
 * "no connection" page instead of the browser's error when offline.
 *
 * Registered with scope /<locale>/admin, which also covers /<locale>/admin-login.
 */
const OFFLINE_PAGE = `<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Нет соединения</title>
<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;
background:#F0EFE3;color:#16281F;font-family:system-ui,sans-serif;text-align:center;padding:24px}
button{margin-top:20px;background:#2A4A3A;color:#F0EFE3;border:0;border-radius:999px;padding:12px 24px;font-size:16px}</style>
</head><body><div><h1 style="font-size:22px">Нет соединения</h1>
<p style="color:#3D6552">Админка работает только онлайн. Проверьте интернет и попробуйте снова.</p>
<button onclick="location.reload()">Обновить</button></div></body></html>`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    fetch(event.request).catch(
      () => new Response(OFFLINE_PAGE, { headers: { 'content-type': 'text/html; charset=utf-8' } })
    )
  );
});
