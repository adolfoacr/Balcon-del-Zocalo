// Lo que Android no resuelve por su cuenta cuando la app vive dentro del teléfono: el botón de regresar, compartir y guardar archivos.
import { $$, setFileSaver } from '../lib/dom.js';

const isInsideAndroid = () => globalThis.Capacitor?.getPlatform?.() === 'android';

// Primero cierra la ventana abierta, luego vuelve a la pantalla anterior y, desde Inicio, sale de la app sin cerrarla.
const goBack = (phone, canGoBack) => {
  const dialog = $$('dialog[open]').at(-1);
  if (dialog) { dialog.close(); return; }
  if (['', '#', '#inicio'].includes(location.hash)) { phone.minimizeApp(); return; }
  if (canGoBack) history.back(); else location.hash = '#inicio';
};
const asBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1)); reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

export const startAndroid = async () => {
  if (!isInsideAndroid()) return;
  const { registerPlugin } = await import('../../vendor/capacitor.js');
  const phone = registerPlugin('App'); const sharing = registerPlugin('Share'); const downloads = registerPlugin('Descargas');
  phone.addListener('backButton', ({ canGoBack }) => goBack(phone, canGoBack));
  navigator.share ??= (data) => sharing.share(data);
  setFileSaver(async (name, file) => {
    try { return (await downloads.save({ name, type: file.type, data: await asBase64(file) })).saved; } catch (error) { console.error(error); throw new Error('No se pudo guardar el archivo. Revisa que el teléfono tenga espacio e intenta de nuevo.'); }
  });
};
