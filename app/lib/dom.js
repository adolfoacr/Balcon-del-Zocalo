// Plantillas HTML con escape automático y utilidades de interfaz.
class Safe { constructor(text) { this.text = text; } toString() { return this.text; } }

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapeText = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPES[char]);

const toMarkup = (value) => {
  if (value instanceof Safe) return value.text;
  if (Array.isArray(value)) return value.map(toMarkup).join('');
  return value === false || value === null || value === undefined || value === true ? '' : escapeText(value);
};
// Dentro de un atributo (aria-pressed="${activo}") un booleano se escribe; fuera, no pinta nada.
const place = (value, before) => (typeof value === 'boolean' && before.endsWith('="') ? String(value) : toMarkup(value));
export const html = (strings, ...values) => new Safe(strings.reduce((out, part, index) => out + place(values[index - 1], strings[index - 1]) + part));
export const raw = (text) => new Safe(text);
export const lines = (text) => String(text ?? '').split('\n').map((line, index) => html`${index > 0 && raw('<br>')}${line}`);
export const paragraphs = (text) => String(text ?? '').split(/\n{2,}/).filter(Boolean).map((part) => html`<p>${lines(part)}</p>`);

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
export const render = (element, content) => { element.innerHTML = toMarkup(content); return element; };
export const element = (content) => { const box = document.createElement('template'); box.innerHTML = toMarkup(content).trim(); return box.content.firstElementChild; };

export const uid = (prefix = 's') => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
export const debounce = (fn, wait = 250) => { let timer; return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), wait); }; };
export const isExternal = (link) => /^https?:/i.test(link ?? '');

// Solo se aceptan destinos conocidos: secciones de la app, https, correo y teléfono.
export const safeLink = (value, fallback = '') => {
  const link = String(value ?? '').trim();
  if (/^#[a-z][a-z0-9/_-]*$/i.test(link) || /^mailto:[^\s<>]+@[^\s<>]+$/.test(link) || /^tel:\+?[\d ()-]+$/.test(link)) return link;
  try { const url = new URL(link); if (url.protocol === 'https:' && !url.username) return url.href; } catch { /* dirección incompleta */ }
  return fallback;
};
export const linkAttributes = (link) => raw(isExternal(link) ? `href="${escapeText(link)}" target="_blank" rel="noopener"` : `href="${escapeText(link || '#inicio')}"`);

const dateFormat = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', year: 'numeric' });
export const formatDate = (value) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date); };
export const timeAgo = (value) => {
  const minutes = Math.round((Date.now() - new Date(value).getTime()) / 60000);
  if (minutes < 1) return 'ahora';
  if (minutes < 60) return `hace ${minutes} min`;
  if (minutes < 1440) return `hace ${Math.floor(minutes / 60)} h`;
  if (minutes < 10080) return `hace ${Math.floor(minutes / 1440)} d`;
  return formatDate(value);
};
export const money = (cents, currency = 'mxn') => new Intl.NumberFormat('es-MX', { style: 'currency', currency: currency.toUpperCase(), minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);

export const toast = (message, kind = 'ok') => {
  const box = $('#avisos');
  const note = element(html`<div class="aviso-flotante" data-kind="${kind}" role="${kind === 'error' ? 'alert' : 'status'}">${message}</div>`);
  box.append(note);
  setTimeout(() => { note.classList.add('sale'); setTimeout(() => note.remove(), 250); }, kind === 'error' ? 6000 : 3200);
};

// Ventana accesible sobre <dialog>. Devuelve una promesa con el valor pasado a close().
export const openDialog = (content, { className = '', onOpen } = {}) => new Promise((resolve) => {
  const dialog = element(html`<dialog class="ventana ${className}"><button class="ventana-cerrar" type="button" data-close aria-label="Cerrar">✕</button><div class="ventana-cuerpo">${content}</div></dialog>`);
  let result;
  const close = (value) => { result = value; dialog.close(); };
  // Cierra al tocar fuera, pero no si el gesto empezó dentro (seleccionar texto, arrastrar una foto).
  let pressedOutside = false; dialog.addEventListener('pointerdown', (event) => { pressedOutside = event.target === dialog; });
  dialog.addEventListener('click', (event) => { if ((event.target === dialog && pressedOutside) || event.target.closest('[data-close]')) close(); });
  dialog.addEventListener('close', () => { dialog.remove(); resolve(result); });
  document.body.append(dialog);
  dialog.showModal();
  onOpen?.(dialog, close);
});
export const confirmDialog = (title, text, action, { danger = true } = {}) => openDialog(html`
  <h2>${title}</h2><p class="suave">${text}</p>
  <div class="acciones"><button class="boton ${danger ? 'peligro' : 'dorado'}" data-yes>${action}</button><button class="boton linea" data-close>Cancelar</button></div>`,
{ className: 'chica', onOpen: (dialog, close) => $('[data-yes]', dialog).addEventListener('click', () => close(true)) });

// Bloquea el botón mientras trabaja y convierte cualquier fallo en un aviso legible.
export const withBusy = async (button, task) => {
  if (button?.disabled) return undefined;
  if (button) { button.disabled = true; button.setAttribute('aria-busy', 'true'); }
  try { return await task(); } catch (error) { console.error(error); toast(error.message || 'No pudimos completar la acción. Intenta de nuevo.', 'error'); return undefined; } finally {
    if (button) { button.disabled = false; button.removeAttribute('aria-busy'); }
  }
};
// Hay algo escrito sin enviar, o alguien está escribiendo: volver a dibujar la página se lo borraría.
export const isTyping = () => Boolean(document.activeElement?.matches('input:not([type=radio],[type=checkbox],[type=range]), textarea')) || $$('form input:not([type=radio],[type=checkbox]), form textarea').some((field) => field.value !== field.defaultValue);
export const formValues = (form) => Object.fromEntries(new FormData(form));
export const copyText = async (text, message = 'Copiado') => { try { await navigator.clipboard.writeText(text); toast(message); } catch { toast('No pudimos copiarlo. Selecciónalo y cópialo a mano.', 'error'); } };
let saveFile = async (name, file) => {
  const url = URL.createObjectURL(file);
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
};
export const setFileSaver = (saver) => { saveFile = saver; };
// Devuelve false si la persona decidió no guardarlo.
export const downloadFile = (name, content, type = 'text/plain') => saveFile(name, content instanceof Blob ? content : new Blob([content], { type }));
