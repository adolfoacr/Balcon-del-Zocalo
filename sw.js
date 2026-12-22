// Pide siempre la versión publicada más reciente. El alojamiento le dice al navegador que guarde cada archivo diez minutos;
// aquí se le pregunta al servidor en cada apertura y, si nada cambió, contesta sin volver a enviarlo.
// La última copia se guarda solo para abrir sin conexión.
const COPY = 'balcon-codigo-1';
const CODE = /\.(?:html|js|mjs|css|json|webmanifest)$/;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Sin esto, al recargar, la página reutiliza los archivos que tiene en memoria y ni siquiera pregunta aquí.
const withoutMemory = (response) => { const headers = new Headers(response.headers); headers.set('cache-control', 'no-cache'); return new Response(response.body, { status: response.status, statusText: response.statusText, headers }); };
const latest = async (request) => {
  const copies = await caches.open(COPY); const address = new URL(request.url); address.search = '';
  try {
    const response = await fetch(request, { cache: 'no-cache' });
    if (!response.ok) return response;
    await copies.put(address.href, response.clone());
    return withoutMemory(response);
  } catch (error) {
    const saved = await copies.match(address.href); if (saved) return withoutMemory(saved);
    throw error;
  }
};
self.addEventListener('fetch', (event) => {
  const { request } = event; const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== location.origin) return;
  if (request.mode === 'navigate' || CODE.test(pathname)) event.respondWith(latest(request));
});
