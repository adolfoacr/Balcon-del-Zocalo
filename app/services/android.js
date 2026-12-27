// Lo que Android no resuelve por su cuenta cuando la app vive dentro del teléfono: el botón de regresar y compartir.
import { $$ } from '../lib/dom.js';

const isInsideAndroid = () => globalThis.Capacitor?.getPlatform?.() === 'android';

// Primero cierra la ventana abierta, luego vuelve a la pantalla anterior y, desde Inicio, sale de la app sin cerrarla.
const goBack = (phone, canGoBack) => {
  const dialog = $$('dialog[open]').at(-1);
  if (dialog) { dialog.close(); return; }
  if (['', '#', '#inicio'].includes(location.hash)) { phone.minimizeApp(); return; }
  if (canGoBack) history.back(); else location.hash = '#inicio';
};

export const startAndroid = async () => {
  if (!isInsideAndroid()) return;
  const { registerPlugin } = await import('../../vendor/capacitor.js');
  const phone = registerPlugin('App'); const sharing = registerPlugin('Share');
  phone.addListener('backButton', ({ canGoBack }) => goBack(phone, canGoBack));
  navigator.share ??= (data) => sharing.share(data);
};
