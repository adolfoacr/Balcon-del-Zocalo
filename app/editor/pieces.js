// Editar y mover cualquier parte de la pantalla: textos fijos, textos sueltos, fotos, botones, carteles y bloques.
// Con el ratón se arrastra directamente; en pantallas táctiles, con el asa de la barra, para no estorbar al desplazarse.
import { html, $, $$, element, openDialog, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { state } from '../store.js';
import { CARDS, NOT_FIXED, PHONE_QUERY, applyPieces, onPiecesApplied, routeScope, textKey } from '../pieces.js';
import { editPhoto } from './photo.js';

const FRAMES = '#encabezado, #contenido, #pie';
const PART = '[data-pieza]:not([data-bloque])'; // lo que se elige y se arrastra directamente
const EDITOR = '.ed-superior,.ed-panel,.ed-pieza,.ed-ancla,.ed-insertar,dialog,#avisos';
const EDITABLE = '[contenteditable]:not([contenteditable=false])';
const WORKS_WHILE_EDITING = '.chip,.pregunta button[aria-expanded],[data-step],[data-move]'; // sirven para llegar a lo que se quiere cambiar
const SLOP = 8; // píxeles que hay que arrastrar para que un toque se vuelva movimiento
const unit = () => Math.min(innerWidth / 100, 12.8); // la misma medida que `--u` en app/pieces.js
const device = () => (matchMedia(PHONE_QUERY).matches ? 'tel' : 'pc');
const round = (value) => Math.round(value * 100) / 100;
const partNode = (key) => (key ? document.querySelector(`[data-pieza="${CSS.escape(key)}"]`) : null);
export const makeEditable = (node) => { node.contentEditable = 'plaintext-only'; if (node.contentEditable !== 'plaintext-only') node.contentEditable = 'true'; node.spellcheck = true; };

const readField = (site, path) => { const [group, key] = path.split('.'); return group === 'menu' ? site.menu.find((item) => item.id === key)?.label : site[group]?.[key]; };
const writeField = (site, path, value) => {
  const [group, key] = path.split('.');
  if (group !== 'menu') { site[group][key] = value; return; }
  const item = site.menu.find((entry) => entry.id === key); const page = site.customPages.find((entry) => entry.id === key);
  if (item) item.label = value; if (page) page.title = value;
};

// Dónde se cambia lo que se llena solo: cada cosa tiene su pantalla en el panel.
const panelFor = (target) => {
  const recipe = target.closest('[data-recipe]')?.dataset.recipe; if (recipe) return `#admin/recetas/${recipe}`;
  const product = target.closest('.pieza')?.querySelector('a[href^="#tienda/"]'); if (product) return `#admin/tienda/${product.hash.split('/')[1]}`;
  const note = target.closest('a.nota[href^="#nota/"]'); if (note) return `#admin/notas/${note.hash.split('/')[1]}`;
  if (target.closest('.revista')) return '#admin/revistas';
  if (target.closest('.trabajo,.tema,.mensaje')) return '#admin/moderacion';
  const [, id] = location.hash.split('/');
  if (target.closest('.ficha')) return `#admin/recetas/${id}`;
  return target.closest('.ficha-pieza') ? `#admin/tienda/${id}` : '';
};

// Estas pantallas son una sola para todas las recetas, piezas, notas o temas.
const SHARED = { 'recetario/ficha': 'todas las recetas', 'tienda/pieza': 'todas las piezas de la Tienda', nota: 'todas las notas', 'comunidad/foro/tema': 'todos los temas' };
const describe = (node) => (node.placeholder || node.textContent.replace(/\s+/g, ' ').trim() || node.getAttribute('aria-label') || node.alt || 'Foto o recuadro').slice(0, 80);
// Un título encima de un botón lo deja sin poder tocarse: se avisa al soltarlo, no cuando alguien quiera reservar.
const coveredBy = (node) => {
  const box = node.getBoundingClientRect();
  return $$('a.boton, button.boton', node.closest(FRAMES)).find((button) => {
    if (node.contains(button) || button.contains(node)) return false;
    const { left, right, top, bottom, width } = button.getBoundingClientRect(); const x = (left + right) / 2; const y = (top + bottom) / 2;
    return width > 0 && x > box.left && x < box.right && y > box.top && y < box.bottom && node.contains(document.elementFromPoint(x, y));
  });
};

// `onChange` avisa cuando pudo cambiar lo que está oculto en la pantalla.
export const startPieces = (draft, onChange = () => {}) => {
  const site = () => draft.site;
  const listeners = []; const on = (target, type, listener, options) => { target.addEventListener(type, listener, options); listeners.push(() => target.removeEventListener(type, listener, options)); };
  let selected = ''; let panelLink = ''; let card = null; let dragged = false; // `card`: algo que se llena solo y solo se cambia en el panel

  const bar = element(html`<div class="ed-pieza" role="toolbar" aria-label="Parte elegida" hidden><button type="button" class="ed-mini" data-tool="move" data-handle aria-label="Mover. Arrástrala o usa las flechas.">${icon('mover')}Mover</button><button type="button" class="ed-mini" data-tool="block">${icon('arriba')}Todo el bloque</button><button type="button" class="ed-mini" data-tool="text">${icon('lapiz')}Texto</button><button type="button" class="ed-mini fuerte" data-tool="panel">${icon('ajustes')}Editar en el panel</button><button type="button" class="ed-mini" data-tool="reset">${icon('deshacer')}A su lugar</button><button type="button" class="ed-mini" data-tool="hide">${icon('oculto')}Ocultar</button></div>`);
  document.body.append(bar);

  // ───── Barra de la parte elegida ─────
  const parentPart = (node) => node?.parentElement.closest('[data-pieza]');
  const renameable = (node) => node?.dataset.nav ? site().menu.some((item) => item.id === node.dataset.nav) : Boolean(node?.matches('[placeholder]'));
  const place = () => {
    $$('.ed-elegida').forEach((node) => { if (node !== card && node.dataset.pieza !== selected) node.classList.remove('ed-elegida'); });
    const node = card ?? partNode(selected); const box = node?.getBoundingClientRect();
    bar.hidden = !box?.width || box.bottom < 58 || box.top > innerHeight; if (bar.hidden) return;
    node.classList.add('ed-elegida'); const entry = card ? undefined : site().layout?.[selected];
    for (const tool of ['move', 'hide']) $(`[data-tool=${tool}]`, bar).hidden = Boolean(card);
    $('[data-tool=block]', bar).hidden = Boolean(card) || !parentPart(node); $('[data-tool=text]', bar).hidden = Boolean(card) || !renameable(node); $('[data-tool=panel]', bar).hidden = !panelLink;
    $('[data-tool=reset]', bar).hidden = !entry?.[device()];
    const above = box.top - bar.offsetHeight - 10; const top = above >= 62 ? above : Math.min(box.bottom + 10, innerHeight - bar.offsetHeight - 8);
    bar.style.top = `${Math.max(62, top)}px`; bar.style.left = `${Math.max(8, Math.min(box.left, innerWidth - bar.offsetWidth - 8))}px`;
  };
  const select = (node, link = '') => { card = null; selected = node?.dataset.pieza ?? ''; panelLink = link; place(); };
  const selectCard = (node, link) => { selected = ''; card = node; panelLink = link; place(); };

  const change = (key, apply) => {
    const layout = (site().layout ??= {}); const entry = { ...layout[key] }; apply(entry);
    if (entry.pc || entry.tel || entry.hidden) layout[key] = entry; else delete layout[key];
    applyPieces(); draft.commit(); place();
  };
  const moveBy = (key, x, y) => change(key, (entry) => { const [fromX, fromY] = entry[device()] ?? [0, 0]; const next = [round(fromX + x), round(fromY + y)]; if (next[0] || next[1]) entry[device()] = next; else delete entry[device()]; });
  const warnIfCovering = (key) => { const node = partNode(key); const button = node && coveredBy(node); if (button) toast(`Ojo: así tapa el botón «${button.textContent.trim()}» y nadie podrá tocarlo.`, 'error'); };
  const hiddenHere = () => Object.entries(site().layout ?? {}).filter(([, entry]) => entry.hidden).map(([key]) => [key, partNode(key)]).filter(([, node]) => node);
  const show = (key) => change(key, (entry) => { delete entry.hidden; });

  // ───── Arrastrar ─────
  const drag = (node, down) => {
    const key = node.dataset.pieza; const [baseX, baseY] = site().layout?.[key]?.[device()] ?? [0, 0];
    const box = node.getBoundingClientRect(); const startX = down.clientX; const startY = down.clientY + scrollY; let pointer = down; let moved = false; let dx = 0; let dy = 0; let running = true;
    const follow = () => {
      if (!running) return;
      if (moved) {
        if (pointer.clientY < 110) scrollBy(0, -10); else if (pointer.clientY > innerHeight - 60) scrollBy(0, 10);
        dx = Math.max(Math.min(0, -box.left), Math.min(pointer.clientX - startX, Math.max(0, innerWidth - box.right))); dy = pointer.clientY + scrollY - startY; // no se sale por los lados
        node.style.translate = `calc(${baseX + dx / unit()} * var(--u)) calc(${baseY + dy / unit()} * var(--u))`; place();
      }
      requestAnimationFrame(follow);
    };
    const move = (event) => { if (event.pointerId !== down.pointerId) return; pointer = event; if (!moved && Math.hypot(event.clientX - startX, event.clientY + scrollY - startY) > SLOP) { moved = true; document.body.classList.add('moviendo-pieza'); document.activeElement?.blur(); select(node); } };
    const end = (event) => {
      if (event.pointerId !== down.pointerId) return;
      running = false; removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      if (!moved) return;
      document.body.classList.remove('moviendo-pieza'); node.style.translate = ''; dragged = true; setTimeout(() => { dragged = false; }, 50); // el clic que sigue es el final del arrastre
      if (event.type === 'pointerup') { moveBy(key, dx / unit(), dy / unit()); warnIfCovering(key); } else place();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end); requestAnimationFrame(follow);
  };
  on(document, 'pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    if (event.target.closest('.ed-pieza [data-tool=move]')) { const node = partNode(selected); if (node) { event.preventDefault(); drag(node, event); } return; }
    if (event.pointerType === 'touch' || event.target.closest(`${EDITOR},.ed-cambiar-foto`)) return;
    const node = event.target.closest(PART); if (!node?.closest(FRAMES)) return;
    if (document.activeElement?.matches(EDITABLE) && document.activeElement.contains(event.target)) return; // ya se está escribiendo: arrastrar selecciona letras
    event.preventDefault(); event.stopPropagation(); drag(node, event);
  }, true);

  // ───── Toques ─────
  const caretAt = (node, x, y) => {
    node.focus({ preventScroll: true });
    const position = document.caretPositionFromPoint?.(x, y); const range = position ? document.createRange() : document.caretRangeFromPoint?.(x, y);
    if (position) range.setStart(position.offsetNode, position.offset);
    if (!range || !node.contains(range.startContainer)) return;
    range.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(range);
  };
  on(document, 'click', (event) => {
    if (dragged) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    const photoButton = event.target.closest('[data-campo-photo]');
    if (photoButton) {
      event.preventDefault(); event.stopPropagation(); const [group, key] = photoButton.dataset.campoPhoto.split('.'); const holder = photoButton.parentElement; const box = holder.getBoundingClientRect();
      editPhoto(site()[group][key], { ratio: box.height ? box.width / box.height : 0.75, site: site(), onChange: (image) => { site()[group][key] = image; const picture = $('img', holder); if (picture && image.src) picture.src = image.src; } }).then(() => { draft.commit(); state.site = site(); dispatchEvent(new Event('redibujar')); });
      return;
    }
    if (event.target.closest(EDITOR)) return;
    const frame = event.target.closest(FRAMES); if (!frame) return;
    const filled = event.target.closest(CARDS);
    if (filled) selectCard(filled, panelFor(event.target)); else select(event.target.closest(PART), panelFor(event.target));
    const editable = event.target.closest(EDITABLE);
    if (editable && document.activeElement !== editable) caretAt(editable, event.clientX, event.clientY);
    if (frame.id === 'encabezado') return; // el menú sigue llevando a cada página
    if (event.target.closest('a,label')) event.preventDefault();
    if (event.target.closest('button,input,select,summary') && !event.target.closest(`${WORKS_WHILE_EDITING},[data-act]`)) { event.preventDefault(); event.stopPropagation(); }
  }, true);
  on(document, 'submit', (event) => { if (event.target.closest(FRAMES)) { event.preventDefault(); event.stopPropagation(); } }, true);

  on(bar, 'click', (event) => {
    const tool = event.target.closest('[data-tool]')?.dataset.tool; const node = partNode(selected);
    if (tool === 'panel') { location.hash = panelLink; return; }
    if (!node) return;
    if (tool === 'block') select(parentPart(node), panelLink);
    if (tool === 'reset') change(selected, (entry) => { delete entry[device()]; });
    if (tool === 'hide') { const shared = node.closest('#contenido') && SHARED[routeScope()]; change(selected, (entry) => { entry.hidden = true; }); select(null); toast(`Oculta${shared ? ` en ${shared}` : ''}. Para volver a mostrarla, toca «Ocultas» arriba.`); }
    if (tool === 'text') rename(node);
  });
  on(bar, 'keydown', (event) => {
    if (!event.target.closest('[data-tool=move]')) return;
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]; if (!step) return;
    event.preventDefault(); const size = event.shiftKey ? 3 : 0.5; moveBy(selected, step[0] * size, step[1] * size);
  });
  // Nombres del menú y textos grises de los recuadros para escribir: no se pueden teclear encima.
  const rename = (node) => {
    const menu = node.dataset.nav; const original = node.dataset.placeholder ?? node.placeholder; const key = menu ? '' : textKey(node.closest(FRAMES), `@${original}`);
    const current = menu ? readField(site(), `menu.${menu}`) : node.placeholder;
    openDialog(html`<h2>Cambiar el texto</h2><form class="formulario"><label>Texto<input name="value" required maxlength="${menu ? 30 : 120}" value="${current}"></label><div class="acciones"><button class="boton dorado">Usar</button></div></form>`, { className: 'chica', onOpen: (dialog, close) => $('form', dialog).addEventListener('submit', (event) => {
      event.preventDefault(); const value = new FormData(event.target).get('value').trim(); if (!value) return;
      if (menu) writeField(site(), `menu.${menu}`, value); else { const texts = (site().texts ??= {}); if (value === original) delete texts[key]; else texts[key] = value; }
      draft.commit(); state.site = site(); close(); dispatchEvent(new Event('redibujar'));
    }) });
  };

  // ───── Textos ─────
  // Cada texto fijo se envuelve para escribir encima; los que vienen de un campo (título del libro, pie…) ya traen el suyo.
  const decorate = () => {
    for (const frame of $$('#contenido, #pie')) {
      const walker = document.createTreeWalker(frame, NodeFilter.SHOW_TEXT); const found = [];
      for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.data.trim() && !node.parentElement.closest(NOT_FIXED)) found.push(node);
      for (const node of found) {
        const original = (node.original ?? node.data).trim(); const shown = node.data.trim(); const [before, after] = [node.data.slice(0, node.data.indexOf(shown)), node.data.slice(node.data.indexOf(shown) + shown.length)];
        const text = Object.assign(document.createElement('ed-t'), { textContent: shown }); Object.assign(text.dataset, { texto: textKey(frame, original), original }); makeEditable(text);
        node.replaceWith(before, text, after);
      }
    }
    $$('[data-campo]').forEach((node) => { if (!node.isContentEditable) makeEditable(node); });
    $$('[data-campo-foto]').forEach((node) => { if (!$(':scope > .ed-cambiar-foto', node)) node.append(element(html`<button type="button" class="ed-cambiar-foto" data-campo-photo="${node.dataset.campoFoto}">${icon('foto')}Foto</button>`)); });
    place(); onChange();
  };
  // Lo oculto ya no se ve ni se puede tocar: aquí se encuentra y se regresa.
  const openHidden = () => openDialog(html`<h2>Partes ocultas</h2><p class="suave">Están en esta pantalla y nadie las ve.</p><ul class="accesos">${hiddenHere().map(([key, node]) => html`<li><b>${describe(node)}</b><button type="button" class="boton linea" data-show="${key}">Mostrar</button></li>`)}</ul>`, { onOpen: (dialog, close) => dialog.addEventListener('click', (event) => {
    const button = event.target.closest('[data-show]'); if (!button) return;
    show(button.dataset.show); button.closest('li').remove(); if (!$('[data-show]', dialog)) close();
  }) });
  const fieldOf = (target) => target.closest?.('ed-t, [data-campo]');
  let before = '';
  on(document, 'focusin', (event) => { const node = fieldOf(event.target); if (node) before = node.textContent; });
  on(document, 'input', (event) => {
    const node = fieldOf(event.target); if (!node) return; const value = node.innerText.replace(/\u00a0/g, ' ').trim(); if (!value) return;
    if (node.dataset.campo) writeField(site(), node.dataset.campo, value);
    else { const texts = (site().texts ??= {}); if (value === node.dataset.original) delete texts[node.dataset.texto]; else texts[node.dataset.texto] = value; }
    draft.commitSoon();
  });
  on(document, 'focusout', (event) => {
    const node = fieldOf(event.target); if (!node) return;
    if (!node.innerText.trim()) { node.textContent = before; node.dispatchEvent(new Event('input', { bubbles: true })); toast('No puede quedar vacío. Para quitarlo, usa «Ocultar».'); }
    // Lo mismo escrito en varios lugares de la pantalla cambia en todos.
    const value = node.innerText.trim(); const same = node.dataset.campo ? `[data-campo="${node.dataset.campo}"]` : `ed-t[data-texto="${CSS.escape(node.dataset.texto)}"]`;
    $$(same).forEach((other) => { if (other !== node) other.textContent = value; });
    draft.commit(); place();
  });
  on(document, 'keydown', (event) => {
    const node = event.target.closest?.(EDITABLE); if (!node?.closest(FRAMES)) return;
    const short = fieldOf(node);
    if (short && (event.key === 'Enter' || event.key === 'Escape')) { event.preventDefault(); node.blur(); }
    // Dentro de un botón, el espacio lo «aprieta» en lugar de escribirse.
    if (event.key === ' ' && node.closest('button,summary')) { event.preventDefault(); document.execCommand('insertText', false, ' '); }
    if (short) event.stopPropagation();
  }, true);
  on(document, 'paste', (event) => { if (!fieldOf(event.target)) return; event.preventDefault(); document.execCommand('insertText', false, event.clipboardData.getData('text/plain').replace(/\s+/g, ' ')); });
  on(window, 'scroll', place, { passive: true }); on(window, 'resize', place);
  listeners.push(onPiecesApplied(decorate));

  return {
    refresh: () => { applyPieces(); }, openHidden, countHidden: () => hiddenHere().length,
    clear: () => { if (!selected.startsWith('encabezado:')) select(null); }, // el menú sigue elegido al cambiar de página
    stop: () => { listeners.forEach((stop) => stop()); bar.remove(); $$('.ed-elegida').forEach((node) => node.classList.remove('ed-elegida')); },
  };
};
