// Guardar archivos cuando la app vive dentro de un teléfono: ahí la página no puede descargarlos y los entrega al sistema.
import { setFileSaver } from '../lib/dom.js';

const asBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1)); reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

export const startDownloads = async () => {
  if (!globalThis.Capacitor?.isNativePlatform?.()) return;
  const { registerPlugin } = await import('../../vendor/capacitor.js'); const downloads = registerPlugin('Descargas');
  setFileSaver(async (name, file) => {
    try { return (await downloads.save({ name, type: file.type, data: await asBase64(file) })).saved; } catch (error) { console.error(error); throw new Error('No se pudo guardar el archivo. Revisa que el teléfono tenga espacio e intenta de nuevo.'); }
  });
};
