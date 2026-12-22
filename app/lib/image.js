// Fotos encuadrables: cada una guarda su foco (x, y), acercamiento y ajuste, y se adapta a cualquier recuadro.
import { html, raw, escapeText } from './dom.js';

const LEGACY_PHOTOS = {
  chef: 'chef-zocalo', 'chef-jars': 'checo-laboratorio', 'chef-tasting': 'chef-probando', table: 'mesa', drying: 'deshidratado', ferment: 'fermentos', 'ferment-space': 'laboratorio',
  jars: 'frascos', notebook: 'cuaderno', shelves: 'repisa', still: 'pizarron', team: 'equipo', tests: 'pruebas', brand: 'laboratorio',
};
export const LIBRARY = ['checo-laboratorio', 'chef-probando', 'chef-zocalo', 'equipo', 'laboratorio', 'fermentos', 'cerveza-de-pan', 'deshidratado', 'frascos', 'cuaderno', 'repisa', 'pizarron', 'pruebas', 'mesa', 'portada-libro'].map((name) => `assets/fotos/${name}.webp`);

export const imageSource = (value) => {
  const source = String(value ?? '');
  if (source.startsWith('@')) return LEGACY_PHOTOS[source.slice(1)] ? `assets/fotos/${LEGACY_PHOTOS[source.slice(1)]}.webp` : '';
  if (/^assets\/[\w./-]+$/.test(source) && !source.includes('..')) return source;
  if (/^(https:\/\/|blob:|data:image\/(png|jpe?g|webp|gif);base64,)/.test(source)) return source;
  return '';
};
const clamp = (value, min, max, fallback) => (Number.isFinite(Number(value)) && value !== null && value !== '' ? Math.min(max, Math.max(min, Number(value))) : fallback);
export const normalizeImage = (value) => {
  const image = typeof value === 'string' ? { src: value } : (value ?? {});
  return { src: imageSource(image.src) ? image.src : '', alt: String(image.alt ?? '').slice(0, 200), x: clamp(image.x, 0, 100, 50), y: clamp(image.y, 0, 100, 50), zoom: clamp(image.zoom, 1, 3, 1), fit: image.fit === 'contain' ? 'contain' : 'cover' };
};
export const photoStyle = (image) => `--x:${image.x}%;--y:${image.y}%;--z:${image.zoom}`;
export const photo = (value, { className = '', eager = false, fallbackLabel = '', attributes = '' } = {}) => {
  const image = normalizeImage(value);
  const source = imageSource(image.src);
  if (!source) return html`<span class="foto foto-vacia ${className}" ${raw(attributes)}>${fallbackLabel && html`<b>${fallbackLabel}</b>`}</span>`;
  const backdrop = image.fit === 'contain' ? raw(`<i class="foto-fondo" style="background-image:url(&quot;${escapeText(encodeURI(decodeURI(source)))}&quot;)"></i>`) : '';
  return html`<span class="foto ${className}" data-fit="${image.fit}" style="${photoStyle(image)}" ${raw(attributes)}>${backdrop}<img src="${source}" alt="${image.alt}" ${raw(eager ? 'fetchpriority="high"' : 'loading="lazy"')} decoding="async"></span>`;
};

const MAX_SIDE = 1920;
const loadBitmap = async (file) => {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('No pudimos abrir esa foto. Usa JPG, PNG o WebP; si es HEIC de iPhone, compártela como JPG.'); }
};
// Reduce cualquier foto de cámara a un tamaño que carga rápido, sin que la persona tenga que prepararla.
export const compressImage = async (file) => {
  if (file.type === 'image/gif' && file.size < 6 * 1024 * 1024) return file;
  const bitmap = await loadBitmap(file);
  const ratio = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(bitmap.width * ratio), height: Math.round(bitmap.height * ratio) });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const encode = (type, quality) => new Promise((resolve) => { canvas.toBlob(resolve, type, quality); });
  let blob = await encode('image/webp', 0.84);
  if (blob?.type !== 'image/webp') blob = await encode('image/jpeg', 0.86); // Safari antiguo
  return new File([blob], `foto.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`, { type: blob.type });
};
export const blobToDataURL = (blob) => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(blob); });
