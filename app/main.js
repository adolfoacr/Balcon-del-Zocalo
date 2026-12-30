// Arranque, navegación y estructura común de la app.
import { html, $, $$, render, toast, isTyping } from './lib/dom.js';
import { icon } from './lib/icons.js';
import { config } from './config.js';
import { service, state, home, loadContent, loadAccount } from './store.js';
import { placeLabel } from './model/places.js';
import { MENU, SYSTEM_PAGES, pageSections, readSite } from './model/site.js';
import { renderSection, mountSection } from './sections.js';
import { mountRecipeBook, listenFavorites, recipePage, notePage } from './views/recipes.js';
import { mountBook, readerPage } from './views/book.js';
import { mountCommunity } from './views/community.js';
import { mountShop, shopPage } from './views/tienda.js';
import { accountPage } from './views/account.js';
import { redeemPage } from './views/redeem.js';
import { listenPlace, placeButton } from './views/place.js';
import { contactPage } from './views/info.js';
import { rulesPage, privacyPage, termsPage, deletionPage } from './views/legal.js';
import { emptyState } from './views/live.js';
import { PEOPLE } from './services/demo.js';
import { drawPhoneBar, markCurrent } from './phone-bar.js';
import { keepUpdated } from './updates.js';
import { startAndroid } from './services/android.js';
import { startDownloads } from './services/descargas.js';
import { openEntry, rememberHeight, scrollToHeight, startHeights } from './scroll.js';
import { watchPieces } from './pieces.js';

// Lo que se ve en estas páginas no depende de quién entró.
const SAME_FOR_ALL = ['medio', 'visitanos', 'conocer', 'nota', 'canjear', 'normas', 'privacidad', 'terminos', 'borrar-cuenta'];
const LEGACY_ROUTES = { noticias: 'inicio', novedades: 'medio', planes: 'recetario', comparte: 'comunidad', 'section-fbc97490-7ba': 'visitanos', recuperar: 'cuenta/recuperar', 'nueva-clave': 'cuenta/nueva-clave' };
const modules = { recetario: mountRecipeBook, libro: mountBook, comunidad: mountCommunity, tienda: mountShop };
const adminPage = { title: () => 'Panel', render: () => html`<div class="ancho pagina" data-admin></div>`, mount: async (root, params) => (await import('./admin/panel.js')).mountPanel($('[data-admin]', root), params) };
const PAGES = { cuenta: accountPage, contacto: contactPage, normas: rulesPage, privacidad: privacyPage, terminos: termsPage, 'borrar-cuenta': deletionPage, canjear: redeemPage, admin: adminPage, nota: notePage };

const main = $('#contenido');
let cleanups = []; let currentRoute = '';
export const routeParts = () => { const [page = 'inicio', ...params] = (location.hash.slice(1) || 'inicio').split('/').filter(Boolean); return { page, params }; };
const stopPage = () => { cleanups.forEach((cleanup) => cleanup?.()); cleanups = []; };

// Páginas hechas de secciones: las mismas que se ven son las que se editan.
export const drawSections = (pageId, sections, params = []) => {
  const context = { editing: state.editing, params, modules, page: pageId };
  render(main, html`${pageId === 'inicio' && html`<h1 class="oculto-visual">${config.appName}</h1>`}<div class="pagina-secciones" data-page="${pageId}">${sections.map((section) => renderSection(section, context))}</div>`);
  for (const section of sections) { const root = document.getElementById(section.id); if (root) cleanups.push(mountSection(root, section, context)); }
};
export const redrawSection = (section, pageId, params = []) => {
  const old = document.getElementById(section.id); const context = { editing: state.editing, params, modules, page: pageId };
  const holder = document.createElement('div'); render(holder, renderSection(section, context)); const next = holder.firstElementChild;
  if (!old || !next) return null;
  old.replaceWith(next); cleanups.push(mountSection(next, section, context)); return next;
};
const drawView = (view, params) => { render(main, html`<div class="vista">${view.render(params)}</div>`); Promise.resolve(view.mount?.(main.firstElementChild, params)).then((cleanup) => { if (typeof cleanup === 'function') cleanups.push(cleanup); }); };

export const drawPage = ({ keepScroll = false } = {}) => {
  const { page: requested, params } = routeParts();
  if (LEGACY_ROUTES[requested]) { location.replace(`#${[LEGACY_ROUTES[requested], ...params].join('/')}`); return; }
  const height = keepScroll ? scrollY : openEntry(); stopPage();
  let title = '';
  if (requested === 'recetario' && params[0] && params[0] !== 'categoria') { title = recipePage.title(params); drawView(recipePage, params); } else if (requested === 'libro' && params[0] === 'leer') { title = readerPage.title(); drawView(readerPage, params); } else if (requested === 'tienda' && params[0] && params[0] !== 'categoria') { title = shopPage.title(params); drawView(shopPage, params); } else if (PAGES[requested]) { title = PAGES[requested].title(params); drawView(PAGES[requested], params); } else {
    const sections = pageSections(state.site, requested);
    if (sections) { title = SYSTEM_PAGES[requested] ?? state.site.customPages.find((item) => item.id === requested)?.title; drawSections(requested, sections, params); } else { title = 'Página no encontrada'; render(main, html`<div class="ancho pagina">${emptyState('Esta página no existe', 'Puede que el enlace sea antiguo.', html`<a class="boton dorado" href="#inicio">Ir al inicio</a>`)}</div>`); }
  }
  document.title = requested === 'inicio' ? `${config.appName} · Investigación y desarrollo` : `${title} · ${config.appName}`;
  document.body.dataset.ruta = requested; document.body.classList.toggle('leyendo', requested === 'libro' && params[0] === 'leer');
  markCurrent(requested); cleanups.push(scrollToHeight(height));
  if (currentRoute && currentRoute !== location.hash) { main.focus({ preventScroll: true }); }
  currentRoute = location.hash; dispatchEvent(new CustomEvent('pagina', { detail: { page: requested, params } }));
};

// ───── Encabezado, menú y pie ─────
const visibleMenu = () => state.site.menu.filter((item) => !item.hidden).map((item) => ({ ...item, icon: MENU.find((entry) => entry.id === item.id)?.icon ?? 'mas' }));
const phoneItems = (menu) => [
  ...menu, !menu.some((item) => item.id === 'conocer') && { id: 'conocer', label: 'Conocer más', icon: 'estrella' },
  { id: 'cuenta', label: service.user ? 'Mi cuenta' : 'Entrar', icon: 'cuenta' },
  service.isAdmin && { id: 'admin', label: 'Panel', icon: 'ajustes' },
].filter(Boolean);
export const drawFrame = () => {
  const menu = visibleMenu(); const { brand } = state.site;
  render($('#encabezado'), html`<a class="logo" href="#inicio" aria-label="${brand.name}, inicio"><img src="${brand.logo || 'assets/marca/logo.svg'}" alt="${brand.name}"></a>
    <nav class="menu" aria-label="Principal">${menu.map((item) => html`<a href="#${item.id}" data-nav="${item.id}">${item.label}</a>`)}</nav>
    <div class="menu-derecha">${service.isAdmin && html`<a class="redondo" href="#admin" data-nav="admin" aria-label="Panel de administración">${icon('ajustes')}</a>`}<a class="redondo" href="#cuenta" data-nav="cuenta" aria-label="${service.user ? 'Mi cuenta' : 'Entrar'}">${icon('cuenta')}</a></div>`);
  drawPhoneBar(phoneItems(menu)); markCurrent(routeParts().page);
  render($('#pie'), html`<div class="ancho"><div><img src="assets/marca/logo.svg" alt="${brand.name}" loading="lazy"><p data-campo="brand.footer">${brand.footer}</p><p class="suave">${config.address}</p><a href="#visitanos">Reservar y cómo llegar</a><p class="tu-localidad">${home() && html`${icon('lugar')}<span>${placeLabel(home())}</span>`}${placeButton()}</p></div><nav aria-label="Secciones">${menu.map((item) => html`<a href="#${item.id}" data-campo="menu.${item.id}">${item.label}</a>`)}</nav><nav aria-label="Ayuda"><a href="#contacto">Contacto</a><a href="#normas">Normas de la comunidad</a><a href="#privacidad">Privacidad</a><a href="#terminos">Términos</a></nav></div>`);
};
const listenFrame = () => {
  let last = 0; addEventListener('scroll', () => { const header = $('#encabezado'); header.classList.toggle('despegado', scrollY > 24); header.classList.toggle('escondido', scrollY > last && scrollY > 400 && !state.editing); last = scrollY; }, { passive: true });
};
const drawDemoBar = () => {
  const names = { visitante: 'Visitante', cuenta: 'Con cuenta', otra: 'Otra cuenta', admin: 'Administrador' };
  render($('#demo'), html`<p><b>Demostración</b> <span>Nada de lo que hagas aquí toca la app real.</span></p><label>Ver como <select>${Object.keys(PEOPLE).map((id) => html`<option value="${id}" ${id === service.data.person && 'selected'}>${names[id]}</option>`)}</select></label><button type="button" class="enlace">Empezar de cero</button>`);
  $('#demo').hidden = false; document.body.classList.add('con-demo');
  $('#demo select').addEventListener('change', (event) => { service.become(event.target.value); location.reload(); });
  $('#demo button').addEventListener('click', () => { service.reset(); localStorage.removeItem('balcon-favoritos'); localStorage.removeItem('balcon-carrito-demo'); localStorage.removeItem('balcon-localidad'); location.reload(); });
};

// ───── Editor ─────
const showPublished = () => { state.site = readSite(state.document); drawFrame(); drawPage({ keepScroll: true }); };
export const startEditor = async () => { if (state.editing || !service.isAdmin) return; const { openEditor } = await import('./editor/editor.js'); await openEditor({ drawPage, drawFrame, redrawSection, routeParts, showPublished }); };
// Vista de teléfono del editor: la misma app, leyendo el borrador guardado en este equipo.
const showDraft = async () => { const { readDraft, onDraftSaved } = await import('./editor/draft.js'); const use = async () => { const draft = await readDraft(); if (draft) { state.site = draft.site; drawFrame(); drawPage({ keepScroll: true }); } }; await use(); onDraftSaved(use); };

// Cuando llegan los datos de la cuenta se dibuja de nuevo, sin borrar lo que alguien ya empezó a escribir ni recargar el libro que está leyendo.
const showAccount = () => {
  drawFrame(); const { page } = routeParts();
  if (document.body.classList.contains('leyendo') || (isTyping() && !(service.user && ['cuenta', 'admin'].includes(page)))) return;
  if (service.notice || service.issue || service.isAdmin || !SAME_FOR_ALL.includes(page)) drawPage({ keepScroll: true });
};
// Al cambiar de localidad se reordena la página, salvo que eso borre algo a medio escribir o recargue el libro.
const showPlace = () => { drawFrame(); if (!document.body.classList.contains('leyendo') && !isTyping()) drawPage({ keepScroll: true }); };
// Quien abrió la app sin internet vuelve a su cuenta en cuanto regresa la conexión.
const reconnect = async () => { if (!service.session || service.user) return; await service.restore().catch(console.error); await loadAccount(); if (service.user) showAccount(); };

const start = async () => {
  document.body.dataset.canal = config.channel;
  if (config.demo && !new URLSearchParams(location.search).has('borrador')) drawDemoBar();
  const content = loadContent(); const session = service.restore().catch((error) => { console.error(error); });
  const { fresh, hasCopy } = await content;
  // Sin copia guardada se espera a la versión publicada para no mostrar contenido que cambia enseguida.
  if (!hasCopy) await Promise.race([fresh, new Promise((resolve) => { setTimeout(resolve, 2500); })]);
  startHeights(); watchPieces(); drawFrame(); listenFrame(); listenFavorites(); listenPlace(); drawPage(); document.body.classList.remove('cargando');
  const previewing = new URLSearchParams(location.search).has('borrador'); if (previewing) { document.body.classList.add('vista-previa'); await showDraft(); return; }
  addEventListener('editar', startEditor);
  addEventListener('hashchange', () => { rememberHeight(); if (!state.editing) $$('dialog[open]').forEach((dialog) => dialog.close()); service.notice = ''; service.issue = ''; drawPage(); }); addEventListener('online', reconnect); addEventListener('localidad', showPlace); addEventListener('sesion', () => { drawFrame(); drawPage({ keepScroll: true }); });
  fresh.then((changed) => { if (changed && !state.editing) { drawFrame(); if (!isTyping()) drawPage({ keepScroll: true }); } if (state.offline) toast('Sin conexión con el servicio: ves la última copia guardada.', 'error'); });
  await session; await loadAccount();
  if (service.user || service.issue) showAccount();
};
start(); startAndroid(); startDownloads(); keepUpdated();
