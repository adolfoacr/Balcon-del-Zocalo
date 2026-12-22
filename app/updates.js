// Mantiene la app al día: al abrirla (sw.js) y al volver a ella si se quedó abierta en segundo plano.
import { $, $$ } from './lib/dom.js';
import { config } from './config.js';
import { state } from './store.js';

const openedVersion = Math.floor(new Date(document.lastModified).getTime() / 1000);
const publishedVersion = async () => {
  const response = await fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }); const date = response.headers.get('last-modified');
  return response.ok && date ? Math.floor(new Date(date).getTime() / 1000) : null;
};
// Recargar no debe borrar lo que alguien está escribiendo ni cerrar lo que está leyendo.
const isBusy = () => state.editing || Boolean($('dialog[open]')) || document.body.classList.contains('leyendo') || Boolean($('[data-pendiente]')) || $$('form input:not([type=radio],[type=checkbox]), form textarea').some((field) => field.value !== field.defaultValue);
const refreshOnReturn = async () => {
  if (document.hidden) return;
  const published = await publishedVersion().catch(() => null);
  // Una sola vez por versión: si un servidor intermedio todavía entrega la anterior, no se queda recargando.
  if (!published || published <= openedVersion || isBusy() || sessionStorage.getItem('balcon-version') === String(published)) return;
  sessionStorage.setItem('balcon-version', published); location.reload();
};

export const keepUpdated = () => {
  if (config.channel !== 'web' || config.demo || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(refreshOnReturn).catch((error) => { console.error(error); });
  document.addEventListener('visibilitychange', refreshOnReturn);
};
