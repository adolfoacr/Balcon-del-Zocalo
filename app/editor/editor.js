// Editor visual: se edita sobre la misma página que ven los visitantes.
import { html, $, $$, render, element, openDialog, confirmDialog, withBusy, toast, uid, timeAgo } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { SECTIONS, ADDABLE } from '../sections.js';
import { SYSTEM_PAGES, pageSections } from '../model/site.js';
import { state, allRecipes } from '../store.js';
import { Draft, readDraft } from './draft.js';
import { mountFields } from './fields.js';
import { editPhoto, uploadPhoto } from './photo.js';
import { openPages } from './pages.js';
import { startPieces, makeEditable } from './pieces.js';
import { routeScope } from '../pieces.js';

const PHONE = { width: 390, height: 780 };
// Pantallas que no se arman con secciones: también se editan sus textos y se mueven sus partes.
const SCREENS = { 'libro/leer': 'Leer el libro', 'comunidad/foro': 'Comunidad · Foro', 'comunidad/comparte': 'Comunidad · Comparte tu trabajo', 'comunidad/resenas': 'Comunidad · Reseñas', 'tienda/carrito': 'Carrito', contacto: 'Contacto', cuenta: 'Mi cuenta', canjear: 'Canjear', normas: 'Normas de la comunidad', privacidad: 'Privacidad', terminos: 'Términos', 'borrar-cuenta': 'Borrar la cuenta' };
const loadStyles = () => new Promise((resolve) => { if ($('#estilos-editor')) { resolve(); return; } const link = Object.assign(document.createElement('link'), { id: 'estilos-editor', rel: 'stylesheet', href: 'app/styles/editor.css', onload: resolve, onerror: resolve }); document.head.append(link); });

// `app` trae las funciones de dibujo de main.js; así el editor no depende de cómo arranca la app.
export const openEditor = async (app) => {
  await loadStyles();
  const saved = await readDraft(); let source = state.site; let resumed = false;
  if (saved && saved.revision === state.revision) { source = saved.site; resumed = true; } else if (saved) {
    const keep = await openDialog(html`<h2>Tienes un borrador anterior</h2><p>Lo guardaste ${timeAgo(saved.savedAt)} y después se publicaron otros cambios. Si lo usas y publicas, reemplazará esos cambios.</p><div class="acciones"><button class="boton dorado" data-new>Empezar con lo publicado</button><button class="boton linea" data-keep>Usar mi borrador</button></div>`, { className: 'chica', onOpen: (dialog, close) => { $('[data-new]', dialog).addEventListener('click', () => close(false)); $('[data-keep]', dialog).addEventListener('click', () => close(true)); } });
    if (keep) { source = saved.site; resumed = true; }
  }
  const draft = new Draft(source, { saved: resumed });
  draft.site.texts ??= {}; draft.site.layout ??= {};
  let page = app.routeParts().page; if (page === 'admin') { page = 'inicio'; location.hash = '#inicio'; }
  const pieces = startPieces(draft, () => refreshHidden());
  let selected = null; let panelFields = null;

  const bar = element(html`<div class="ed-superior" role="toolbar" aria-label="Editor"><button type="button" class="ed-boton" data-do="exit">${icon('cerrar')}<span>Salir</span></button><label class="ed-pagina"><span class="oculto-visual">Página que editas</span><select></select></label><button type="button" class="ed-boton" data-do="pages">${icon('ajustes')}<span>Menú y páginas</span></button><span class="ed-estado" role="status"></span><button type="button" class="ed-boton" data-do="undo" aria-label="Deshacer">${icon('deshacer')}</button><button type="button" class="ed-boton" data-do="redo" aria-label="Rehacer">${icon('rehacer')}</button><button type="button" class="ed-boton" data-do="hidden" hidden>${icon('oculto')}<span>Ocultas</span><b></b></button><button type="button" class="ed-boton" data-do="phone">${icon('telefono')}<span>Ver en teléfono</span></button><button type="button" class="boton dorado" data-do="publish">Publicar</button></div>`);
  const panel = element(html`<aside class="ed-panel" aria-label="Opciones de la sección" hidden><header><h2></h2><button type="button" class="redondo" data-do="close-panel" aria-label="Cerrar opciones">${icon('cerrar')}</button></header><div class="ed-panel-cuerpo" data-scroll></div></aside>`);
  document.body.append(bar, panel); document.body.classList.add('editando');

  const sections = () => pageSections(draft.site, page) ?? [];
  const find = (id) => sections().find((section) => section.id === id);
  const status = (text) => { $('.ed-estado', bar).textContent = text; };
  const refreshHidden = () => { const button = $('[data-do=hidden]', bar); const count = pieces.countHidden(); button.hidden = !count; $('b', button).textContent = count; button.setAttribute('aria-label', `Partes ocultas en esta pantalla: ${count}`); };
  const refreshBar = () => {
    const pagesList = [...Object.entries(SYSTEM_PAGES), ...draft.site.customPages.map((item) => [item.id, item.title])];
    const [recipe] = allRecipes(draft.site); const screens = Object.entries(recipe ? { [`recetario/${recipe.id}`]: 'Ficha de receta', ...SCREENS } : SCREENS);
    const current = routeScope(); const options = (list) => list.map(([id, label]) => html`<option value="${id}" ${routeScope(`#${id}`) === current && 'selected'}>${label}</option>`);
    render($('select', bar), html`${options(pagesList)}<optgroup label="Otras pantallas">${options(screens)}</optgroup>`);
    $('[data-do=undo]', bar).disabled = !draft.past.length; $('[data-do=redo]', bar).disabled = !draft.future.length; $('[data-do=publish]', bar).disabled = !draft.hasChanges;
  };
  draft.onChange = (event) => { if (event === 'guardado') status('Borrador guardado'); else if (event === 'sin-guardar') status('No se pudo guardar el borrador en este equipo'); else { status(''); refreshBar(); } };

  // ───── Controles sobre cada sección ─────
  const decorate = (root, section) => {
    const type = SECTIONS[section.type]; const position = sections().indexOf(section); const last = position === sections().length - 1;
    root.append(element(html`<div class="ed-ancla"><div class="ed-barra"><button type="button" class="ed-mini" data-handle aria-label="Mover ${type.label}. Usa las flechas arriba y abajo.">${icon('mover')}</button><b>${type.label}${section.hidden && ' · oculta'}</b><button type="button" class="ed-mini" data-act="up" aria-label="Subir" ${position === 0 && 'disabled'}>${icon('arriba')}</button><button type="button" class="ed-mini" data-act="down" aria-label="Bajar" ${last && 'disabled'}>${icon('abajo')}</button>${!type.fixed && html`<button type="button" class="ed-mini fuerte" data-act="edit">${icon('lapiz')}Editar</button><button type="button" class="ed-mini" data-act="copy" aria-label="Duplicar">${icon('copiar')}</button><button type="button" class="ed-mini" data-act="hide" aria-label="${section.hidden ? 'Mostrar' : 'Ocultar'}">${icon(section.hidden ? 'oculto' : 'ojo')}</button><button type="button" class="ed-mini" data-act="delete" aria-label="Eliminar">${icon('basura')}</button>`}</div></div>`));
    root.append(element(html`<button type="button" class="ed-insertar" data-act="add">${icon('agregar')}Agregar aquí</button>`));
    $$('[data-edit]', root).forEach(makeEditable);
    $$('[data-photo]', root).forEach((node) => node.append(element(html`<button type="button" class="ed-cambiar-foto" data-act="photo">${icon('foto')}Foto</button>`)));
    root.classList.toggle('seleccionada', section.id === selected);
  };
  const drawAll = () => { state.site = draft.site; app.drawFrame(); app.drawPage({ keepScroll: true }); pieces.refresh(); };
  const onPage = (event) => {
    if (event.detail.page === 'admin') { leave(); return; }
    if (event.detail.page !== page) pieces.clear();
    page = event.detail.page; selected = find(selected)?.id ?? null; if (!selected) closePanel();
    sections().forEach((section) => { const root = document.getElementById(section.id); if (root) decorate(root, section); });
    if (pageSections(draft.site, page)?.length === 0) { const empty = element(html`<div class="ancho pagina"><button type="button" class="boton dorado" data-act="add">${icon('agregar')}Agregar la primera sección</button></div>`); $('.pagina-secciones').append(empty); }
    refreshBar();
  };
  const redraw = (section, focusItem) => {
    const root = app.redrawSection(section, page); if (!root) return; decorate(root, section); pieces.refresh();
    if (focusItem) { root.showSlide?.(focusItem); $(`.pregunta[data-item="${focusItem}"] button[aria-expanded]`, root)?.click(); }
  };
  let pending = 0;
  const redrawSoon = (section, focusItem) => { cancelAnimationFrame(pending); pending = requestAnimationFrame(() => redraw(section, focusItem)); };

  // ───── Panel lateral ─────
  // Mide el recuadro real donde se ve la foto para que el encuadre coincida con lo publicado.
  const ratioOf = (section, itemId) => {
    const root = document.getElementById(section.id); const place = $(itemId ? `[data-item="${itemId}"] [data-photo]` : '[data-photo]', root); const box = place?.getBoundingClientRect();
    const phoneHeight = { baja: 260, media: 360, alta: 530, completa: 660 }[section.height];
    return { ratio: box?.height ? box.width / box.height : 1.5, phoneRatio: innerWidth > 940 && section.type === 'banner' && section.layout === 'encima' ? 366 / phoneHeight : 0 };
  };
  const openPanel = (id, itemId = null) => {
    const section = find(id); const type = SECTIONS[section?.type]; if (!section || type.fixed) return;
    select(id); $('h2', panel).textContent = type.label; panel.hidden = false; document.body.classList.add('con-panel');
    panelFields = mountFields($('.ed-panel-cuerpo', panel), type.fields, section, { site: draft.site, openItem: itemId, ratioFor: (key, item) => ratioOf(section, item), changed: ({ typing, item, onlyFocus }) => { if (onlyFocus) { document.getElementById(id)?.showSlide?.(item); return; } redrawSoon(section, item); if (typing) draft.commitSoon(); else draft.commit(); } });
  };
  const closePanel = () => { panel.hidden = true; panelFields = null; document.body.classList.remove('con-panel'); };
  const select = (id) => { selected = id; $$('[data-section]').forEach((root) => root.classList.toggle('seleccionada', root.dataset.section === id)); };

  // ───── Acciones ─────
  const change = (action) => { action(); draft.commit(); drawAll(); };
  const reveal = (id) => { const root = document.getElementById(id); root?.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  const moveSection = (from, to) => { const list = sections(); if (to < 0 || to >= list.length) return; change(() => list.splice(to, 0, ...list.splice(from, 1))); reveal(sections()[to].id); };
  const addSection = async (index) => {
    const type = await openDialog(html`<h2>¿Qué quieres agregar?</h2><div class="ed-catalogo">${ADDABLE.map((id) => html`<button type="button" data-type="${id}"><i class="ed-muestra" data-muestra="${id}"><u></u><u></u><u></u></i><b>${SECTIONS[id].label}</b><span>${SECTIONS[id].hint}</span></button>`)}</div>`, { className: 'grande', onOpen: (dialog, close) => $('.ed-catalogo', dialog).addEventListener('click', (event) => { const choice = event.target.closest('[data-type]'); if (choice) close(choice.dataset.type); }) });
    if (!type) return; const section = { id: uid('s'), type, hidden: false, tone: 'oscuro', ...SECTIONS[type].create() };
    change(() => sections().splice(index, 0, section)); reveal(section.id); openPanel(section.id);
  };
  const ACTIONS = {
    up: (section, index) => moveSection(index, index - 1), down: (section, index) => moveSection(index, index + 1), edit: (section) => openPanel(section.id), add: (section, index) => addSection(index + 1),
    copy: (section, index) => { const copy = structuredClone(section); copy.id = uid('s'); ['slides', 'items', 'images', 'facts'].forEach((key) => copy[key]?.forEach((item) => { item.id = uid('i'); })); change(() => sections().splice(index + 1, 0, copy)); reveal(copy.id); },
    hide: (section) => change(() => { section.hidden = !section.hidden; }),
    delete: (section, index) => { change(() => sections().splice(index, 1)); toast('Sección eliminada. Puedes deshacerlo.'); },
    photo: (section, index, node) => { const holder = node.closest('[data-photo]'); const itemId = holder.closest('[data-item]')?.dataset.item; const target = itemTarget(section, itemId); editPhoto(target[holder.dataset.photo], { ...ratioOf(section, itemId), site: draft.site, onChange: (image) => { target[holder.dataset.photo] = image; redrawSoon(section, itemId); } }).then(() => { draft.commit(); panelFields?.draw(); }); },
  };
  const itemTarget = (section, itemId) => (itemId ? ['slides', 'items', 'images', 'facts'].flatMap((key) => section[key] ?? []).find((item) => item.id === itemId) : section);

  const main = $('#contenido');
  const onMainClick = (event) => {
    if (event.target.closest('a')) event.preventDefault();
    const action = event.target.closest('[data-act]'); const root = event.target.closest('[data-section]');
    if (action && !root) { addSection(0); return; }
    if (!root) return; const section = find(root.dataset.section); if (!section) return;
    if (action) { event.preventDefault(); event.stopPropagation(); ACTIONS[action.dataset.act](section, sections().indexOf(section), action); return; }
    if (selected !== section.id) { select(section.id); if (!panel.hidden) openPanel(section.id); }
  };
  const onText = (event) => {
    const node = event.target.closest?.('[data-edit]'); const section = find(event.target.closest?.('[data-section]')?.dataset.section); if (!node || !section) return;
    const target = itemTarget(section, node.closest('[data-item]')?.dataset.item); target[node.dataset.edit] = node.innerText.replace(/\u00a0/g, ' ').replace(/\n{3,}/g, '\n\n').replace(/\n+$/, ''); draft.commitSoon();
  };
  const onTextKey = (event) => { const node = event.target.closest?.('[data-edit]'); if (!node) return; if (event.key === 'Escape' || (event.key === 'Enter' && !('multiline' in node.dataset) && !event.shiftKey)) { event.preventDefault(); node.blur(); } event.stopPropagation(); };
  const onTextEnd = (event) => { const node = event.target.closest?.('[data-edit]'); if (!node) return; draft.commit(); if (!node.innerText.trim()) { const section = find(node.closest('[data-section]')?.dataset.section); if (section) redrawSoon(section, node.closest('[data-item]')?.dataset.item); } panelFields?.draw(); };
  const onPaste = (event) => { if (!event.target.closest('[data-edit]')) return; event.preventDefault(); document.execCommand('insertText', false, event.clipboardData.getData('text/plain')); };
  const onDrop = (event) => { const holder = event.target.closest('[data-photo]'); const file = event.dataTransfer?.files?.[0]; if (!file) return; event.preventDefault(); if (!holder) return; const section = find(holder.closest('[data-section]').dataset.section); const target = itemTarget(section, holder.closest('[data-item]')?.dataset.item); toast('Subiendo la foto…'); withBusy(null, async () => { target[holder.dataset.photo] = { src: await uploadPhoto(file), x: 50, y: 50, zoom: 1, fit: 'cover', alt: '' }; draft.commit(); redraw(section, holder.closest('[data-item]')?.dataset.item); }); };
  const onDragOver = (event) => { if (event.dataTransfer?.types.includes('Files')) event.preventDefault(); };

  // Arrastrar secciones: mientras se mueven se encogen para ver a dónde van.
  const onHandle = (event) => {
    const handle = event.target.closest('.ed-barra [data-handle]'); if (!handle) return; const root = handle.closest('[data-section]');
    if (event.type === 'keydown') { const step = { ArrowUp: -1, ArrowDown: 1 }[event.key]; if (step) { event.preventDefault(); const index = sections().indexOf(find(root.dataset.section)); moveSection(index, index + step); $(`#${CSS.escape(root.dataset.section)} .ed-barra [data-handle]`)?.focus(); } return; }
    event.preventDefault(); const container = root.parentElement; document.body.classList.add('ordenando'); root.classList.add('arrastrando'); root.scrollIntoView({ block: 'center' }); let pointer = event.clientY; let running = true;
    const tick = () => { if (!running) return; if (pointer < 130) scrollBy(0, -14); else if (pointer > innerHeight - 90) scrollBy(0, 14); const over = [...container.children].find((other) => other !== root && pointer > other.getBoundingClientRect().top && pointer < other.getBoundingClientRect().bottom); if (over) { const box = over.getBoundingClientRect(); if (pointer < box.top + box.height / 2) over.before(root); else over.after(root); } requestAnimationFrame(tick); };
    const move = (moved) => { pointer = moved.clientY; };
    const end = () => { running = false; removeEventListener('pointermove', move); document.body.classList.remove('ordenando'); const order = [...container.children].map((child) => child.dataset.section); change(() => { const list = sections(); list.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); }); reveal(root.dataset.section); };
    addEventListener('pointermove', move); addEventListener('pointerup', end, { once: true }); addEventListener('pointercancel', end, { once: true }); requestAnimationFrame(tick);
  };

  const travel = (moved) => { if (moved) { closePanel(); drawAll(); } };
  const showPhone = async () => { draft.commit(); await new Promise((resolve) => { setTimeout(resolve, 650); }); const url = new URL(location.href); url.searchParams.set('borrador', '1'); url.hash = page; openDialog(html`<h2 class="oculto-visual">Vista de teléfono</h2><div class="ed-telefono"><iframe title="Vista de teléfono" src="${url.href}" width="${PHONE.width}" height="${PHONE.height}"></iframe></div>`, { className: 'telefono' }); };
  const leave = async () => { draft.commit(); [[main, 'click', onMainClick, true], [main, 'input', onText], [main, 'keydown', onTextKey], [main, 'focusout', onTextEnd], [main, 'paste', onPaste], [main, 'drop', onDrop], [main, 'dragover', onDragOver], [main, 'pointerdown', onHandle], [main, 'keydown', onHandle], [window, 'pagina', onPage], [document, 'keydown', onShortcut]].forEach(([target, type, listener, capture]) => target.removeEventListener(type, listener, capture)); bar.remove(); panel.remove(); removeEventListener('redibujar', drawAll); pieces.stop(); document.body.classList.remove('editando', 'con-panel'); state.editing = false; app.showPublished(); };
  const publish = async (button) => {
    if (!await confirmDialog('¿Publicar los cambios?', 'Todos los visitantes los verán de inmediato. La versión anterior queda guardada en el historial.', 'Publicar', { danger: false })) return;
    await withBusy(button, async () => { await draft.publish(); toast('Publicado. Ya lo ven todos.'); status('Todo está publicado'); state.site = draft.site; refreshBar(); });
    refreshBar();
  };
  const COMMANDS = { exit: () => { if (draft.hasChanges) toast('Tu borrador queda guardado en este equipo'); leave(); }, undo: () => travel(draft.undo()), redo: () => travel(draft.redo()), hidden: pieces.openHidden, phone: showPhone, publish, 'close-panel': closePanel, pages: () => openPages(draft, { changed: () => { draft.commit(); drawAll(); }, goTo: (id) => { location.hash = `#${id}`; } }) };
  const onCommand = (event) => { const button = event.target.closest('[data-do]'); if (button) COMMANDS[button.dataset.do](button); };
  const onShortcut = (event) => { if (!(event.metaKey || event.ctrlKey) || event.target.closest?.('input,textarea,[contenteditable]:not([contenteditable=false])')) return; if (event.key.toLowerCase() === 'z') { event.preventDefault(); travel(event.shiftKey ? draft.redo() : draft.undo()); } };
  bar.addEventListener('click', onCommand); panel.addEventListener('click', onCommand); $('select', bar).addEventListener('change', (event) => { location.hash = `#${event.target.value}`; });
  main.addEventListener('click', onMainClick, true); main.addEventListener('input', onText); main.addEventListener('keydown', onTextKey); main.addEventListener('focusout', onTextEnd); main.addEventListener('paste', onPaste); main.addEventListener('drop', onDrop); main.addEventListener('dragover', onDragOver); main.addEventListener('pointerdown', onHandle); main.addEventListener('keydown', onHandle); addEventListener('pagina', onPage); addEventListener('redibujar', drawAll); document.addEventListener('keydown', onShortcut);

  state.editing = true; status(resumed ? 'Sigues con tu borrador' : ''); drawAll();
  toast(matchMedia('(hover:none)').matches ? 'Toca cualquier texto para cambiarlo. Para mover algo, tócalo y arrastra «Mover».' : 'Toca cualquier texto para cambiarlo y arrastra cualquier parte para moverla.');
};
