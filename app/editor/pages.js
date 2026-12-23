// Menú y páginas: nombres, orden, visibilidad y páginas nuevas.
import { html, $, render, openDialog, confirmDialog, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { SYSTEM_PAGES } from '../model/site.js';
import { sortable } from './sortable.js';

const RESERVED = [...Object.keys(SYSTEM_PAGES), 'admin', 'cuenta', 'planes', 'canjear', 'contacto', 'normas', 'privacidad', 'terminos', 'nota', 'noticias', 'novedades', 'comparte'];
const pageId = (title, site) => { const base = title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'pagina'; const taken = new Set([...RESERVED, ...site.customPages.map((page) => page.id)]); const first = /^[a-z]/.test(base) ? base : `p-${base}`; let id = first; for (let number = 2; taken.has(id); number += 1) id = `${first}-${number}`; return id; };

export const openPages = (draft, { changed, goTo }) => openDialog(html`<h2>Menú y páginas</h2><p class="suave">Arrastra para ordenar. El ojo muestra u oculta la página en el menú.</p><ol class="ed-menu"></ol><form class="linea-correo"><label><span class="oculto-visual">Nombre de la página nueva</span><input name="title" required maxlength="40" placeholder="Nombre de la página nueva"></label><button class="boton dorado">Crear página</button></form>`, { onOpen: (dialog, close) => {
  const list = $('ol', dialog); const { site } = draft; const isCustom = (id) => site.customPages.some((page) => page.id === id);
  const draw = () => render(list, site.menu.map((item) => html`<li data-id="${item.id}"><button type="button" class="ed-asa" data-handle aria-label="Mover ${item.label}">${icon('mover')}</button><input value="${item.label}" maxlength="30" aria-label="Nombre en el menú"><button type="button" class="ed-mini" data-eye aria-label="${item.hidden ? 'Mostrar en el menú' : 'Ocultar del menú'}">${icon(item.hidden ? 'oculto' : 'ojo')}</button>${isCustom(item.id) ? html`<button type="button" class="ed-mini" data-delete aria-label="Eliminar página">${icon('basura')}</button>` : html`<i></i>`}</li>`));
  const entry = (node) => site.menu.find((item) => item.id === node.closest('li').dataset.id);
  sortable(list, { onMove: (from, to) => { site.menu.splice(to, 0, ...site.menu.splice(from, 1)); changed(); } });
  list.addEventListener('change', (event) => { const item = entry(event.target); const name = event.target.value.trim(); if (!name) { event.target.value = item.label; return; } item.label = name; const page = site.customPages.find((custom) => custom.id === item.id); if (page) page.title = name; changed(); });
  list.addEventListener('click', async (event) => {
    if (event.target.closest('[data-eye]')) { const item = entry(event.target); item.hidden = !item.hidden; changed(); draw(); }
    if (event.target.closest('[data-delete]')) { const item = entry(event.target); if (!await confirmDialog(`¿Eliminar «${item.label}»?`, 'Se quita la página con todas sus secciones. Puedes deshacerlo mientras no salgas del editor.', 'Eliminar')) return; site.customPages = site.customPages.filter((page) => page.id !== item.id); site.menu = site.menu.filter((other) => other !== item); draw(); goTo('inicio'); changed(); }
  });
  $('form', dialog).addEventListener('submit', (event) => { event.preventDefault(); const title = new FormData(event.target).get('title').trim(); if (!title) return; const id = pageId(title, site); site.customPages.push({ id, title, sections: [{ id: `${id}-titulo`, type: 'encabezado', hidden: false, tone: 'oscuro', eyebrow: '', title, text: '' }] }); site.menu.push({ id, label: title, hidden: false }); changed(); close(); goTo(id); toast('Página creada. Agrega sus secciones.'); });
  draw();
} });
