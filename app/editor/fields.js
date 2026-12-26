// Formularios del editor: se construyen solos a partir de los campos que declara cada sección.
import { html, $, $$, render, uid, safeLink, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { photo } from '../lib/image.js';
import { SYSTEM_PAGES } from '../model/site.js';
import { allRecipes } from '../store.js';
import { editPhoto } from './photo.js';
import { sortable } from './sortable.js';

const EXTRA_LINKS = [['#comunidad/foro', 'Foro'], ['#comunidad/comparte', 'Comparte tu trabajo'], ['#comunidad/resenas', 'Reseñas'], ['#libro/leer', 'Leer el libro'], ['#tienda/carrito', 'Carrito de la Tienda'], ['#planes', 'Suscripción'], ['#canjear', 'Canjear un regalo'], ['#contacto', 'Contacto'], ['#contacto/publicar', 'Contacto para publicar']];
const linkOptions = (site) => [...Object.entries(SYSTEM_PAGES).map(([id, label]) => [`#${id}`, label]), ...site.customPages.map((page) => [`#${page.id}`, page.title]), ...EXTRA_LINKS];
const label = (field, control) => html`<label class="ed-campo">${field.label}${control}${field.hint && html`<small>${field.hint}</small>`}</label>`;

const CONTROLS = {
  text: (field, value) => label(field, html`<input data-key="${field.key}" value="${value ?? ''}" maxlength="${field.max ?? 200}">`),
  textarea: (field, value) => label(field, html`<textarea data-key="${field.key}" rows="4" maxlength="${field.max ?? 5000}">${value ?? ''}</textarea>`),
  toggle: (field, value) => html`<label class="ed-interruptor"><input type="checkbox" data-key="${field.key}" ${value && 'checked'}><span>${field.label}</span></label>`,
  range: (field, value) => label(field, html`<span class="ed-rango"><input type="range" data-key="${field.key}" data-number min="${field.min}" max="${field.max}" value="${value ?? field.min}"><output>${!Number(value) && field.zero ? field.zero : `${value} ${field.unit ?? ''}`}</output></span>`),
  choice: (field, value) => html`<fieldset class="ed-opciones"><legend>${field.label}</legend>${field.options.map(([id, text]) => html`<button type="button" data-choice="${field.key}" data-value="${JSON.stringify(id)}" aria-pressed="${id === value}">${text}</button>`)}</fieldset>`,
  image: (field, value) => html`<div class="ed-campo"><span>${field.label}</span><button type="button" class="ed-foto" data-image="${field.key}">${photo(value, { fallbackLabel: 'Agregar foto' })}<span>${icon('foto')}Cambiar o encuadrar</span></button></div>`,
  link: (field, value, site) => {
    const options = linkOptions(site); const recipe = String(value ?? '').startsWith('#recetario/') && !String(value).includes('/categoria/'); const known = options.some(([id]) => id === value); const kind = !value ? '' : recipe ? 'receta' : known ? value : 'otro';
    return html`<div class="ed-campo" data-link="${field.key}"><label>${field.label}<select data-link-kind><option value="">Sin enlace</option>${options.map(([id, text]) => html`<option value="${id}" ${id === kind && 'selected'}>${text}</option>`)}<option value="receta" ${kind === 'receta' && 'selected'}>Una receta…</option><option value="otro" ${kind === 'otro' && 'selected'}>Otra página web…</option></select></label>
      ${kind === 'receta' && html`<label><span class="oculto-visual">Receta</span><select data-link-value>${allRecipes(site).map((item) => html`<option value="#recetario/${item.id}" ${value === `#recetario/${item.id}` && 'selected'}>${item.name}</option>`)}</select></label>`}
      ${kind === 'otro' && html`<label><span class="oculto-visual">Dirección</span><input data-link-value inputmode="url" value="${value === 'https://' ? '' : value}" placeholder="https://…"></label><small data-link-error hidden>Escribe la dirección completa, por ejemplo https://ejemplo.com</small>`}</div>`;
  },
  items: (field, value) => html`<div class="ed-lista" data-items="${field.key}"><p class="ed-subtitulo">${field.label}</p><ol>${(value ?? []).map((item, index) => html`<li data-id="${item.id}"><div class="ed-fila"><button type="button" class="ed-asa" data-handle aria-label="Mover ${field.itemName}. Usa las flechas arriba y abajo.">${icon('mover')}</button><button type="button" class="ed-abrir" data-open-item aria-expanded="false">${item.image !== undefined && photo(item.image)}<span>${field.title(item) || `${field.itemName} ${index + 1}`}</span></button>${!field.listOnly && html`<button type="button" class="ed-mini" data-copy-item aria-label="Duplicar">${icon('copiar')}</button>`}<button type="button" class="ed-mini" data-delete-item aria-label="Quitar">${icon('basura')}</button></div><div class="ed-dentro" hidden></div></li>`)}</ol>${!field.listOnly && (value ?? []).length < field.max && html`<button type="button" class="ed-agregar" data-add-item>${icon('agregar')}Agregar ${field.itemName}</button>`}</div>`,
};

// Pinta los campos de `target` en `box` y llama a `changed({ typing })` después de cada modificación.
export const mountFields = (box, fields, target, { site, changed, openItem, ratioFor }) => {
  const visible = () => fields.filter((field) => !field.when || field.when(target));
  const draw = () => { render(box, visible().map((field) => CONTROLS[field.type](field, target[field.key], site))); visible().filter((field) => field.type === 'items').forEach(connectItems); if (openItem) { const opened = $(`[data-id="${openItem}"] > .ed-fila [data-open-item]`, box); openItem = null; if (opened) { opened.click(); opened.scrollIntoView({ block: 'start' }); } } };
  const update = (key, value, typing = false) => { target[key] = value; changed({ typing }); };
  const own = (node) => node && node.closest('.ed-dentro') === (box.closest('.ed-dentro') ?? null);

  const connectItems = (field) => {
    const list = $(`[data-items="${field.key}"]`, box); const items = target[field.key] ?? (target[field.key] = []); const find = (node) => items.findIndex((item) => item.id === node.closest('li').dataset.id);
    const redraw = (open) => { openItem = open; changed({}); draw(); };
    sortable($('ol', list), { onMove: (from, to) => { items.splice(to, 0, ...items.splice(from, 1)); changed({}); } });
    list.addEventListener('click', (event) => {
      const button = event.target.closest('button'); if (!button || button.closest('.ed-lista') !== list) return;
      if (button.matches('[data-add-item]')) { const item = field.create(); items.push(item); redraw(item.id); }
      if (button.matches('[data-copy-item]')) { const index = find(button); items.splice(index + 1, 0, { ...structuredClone(items[index]), id: uid('i') }); redraw(); }
      if (button.matches('[data-delete-item]')) { if (items.length === 1 && field.key === 'slides') { toast('Deja al menos una foto.', 'error'); return; } items.splice(find(button), 1); redraw(); }
      if (button.matches('[data-open-item]')) {
        const row = button.closest('li'); const inside = $('.ed-dentro', row); const open = inside.hidden;
        $$(':scope > ol > li', list).forEach((other) => { $('.ed-dentro', other).hidden = true; $('.ed-dentro', other).replaceChildren(); $('[data-open-item]', other).setAttribute('aria-expanded', 'false'); });
        if (open) { const item = items[find(button)]; inside.hidden = false; button.setAttribute('aria-expanded', 'true'); mountFields(inside, field.fields, item, { site, ratioFor: (key) => ratioFor(key, item.id), changed: (detail) => { const text = $('span', button); if (text) text.textContent = field.title(item) || field.itemName; changed({ ...detail, item: item.id }); } }); changed({ typing: true, item: item.id, onlyFocus: true }); }
      }
    });
  };
  const onInput = (event) => {
    const input = event.target; if (!own(input)) return;
    if (input.matches('[data-key]')) { const value = input.type === 'checkbox' ? input.checked : input.matches('[data-number]') ? Number(input.value) : input.value; const field = fields.find((item) => item.key === input.dataset.key); if (field.type === 'range') input.nextElementSibling.textContent = !value && field.zero ? field.zero : `${value} ${field.unit ?? ''}`; update(input.dataset.key, value, input.type !== 'checkbox'); }
    const link = input.closest('[data-link]'); if (!link) return;
    if (input.matches('[data-link-kind]')) { const kind = input.value; update(link.dataset.link, kind === 'receta' ? `#recetario/${allRecipes(site)[0]?.id}` : kind === 'otro' ? 'https://' : kind); draw(); $('[data-link-value]', $(`[data-link="${link.dataset.link}"]`, box))?.focus(); } else if (input.matches('[data-link-value]')) { const typed = input.value.trim(); const clean = safeLink(typed) || safeLink(`https://${typed}`); const valid = !typed || clean.includes('.') || clean.startsWith('#'); $('[data-link-error]', link)?.toggleAttribute('hidden', valid); if (valid) update(link.dataset.link, clean || 'https://', true); }
  };
  const onClick = (event) => {
    const choice = event.target.closest('[data-choice]'); if (choice && own(choice)) { update(choice.dataset.choice, JSON.parse(choice.dataset.value)); draw(); }
    const image = event.target.closest('[data-image]'); if (image && own(image)) editPhoto(target[image.dataset.image], { site, ...ratioFor(image.dataset.image), onChange: (next) => update(image.dataset.image, next, true) }).then(() => { changed({}); draw(); });
  };
  box.oninput = onInput; box.onclick = onClick;
  draw();
  return { draw };
};
