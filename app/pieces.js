// Todo lo que se ve se puede cambiar. Aquí se aplica, para cualquier visitante, lo que el equipo reescribió,
// movió u ocultó con el editor. Cada parte de la pantalla recibe un nombre (`data-pieza`) y cada texto fijo
// se reconoce por lo que dice de fábrica, así que una pantalla nueva también se puede editar sin tocar nada aquí.
import { state } from './store.js';

export const PHONE_QUERY = '(max-width:940px)'; // el mismo corte que separa el diseño de teléfono del de computadora
const FRAMES = ['encabezado', 'contenido', 'pie'];
const PARTS = 'h1,h2,h3,p,a,button,input,textarea,select,img,label,li,dt,dd,blockquote,figure,aside,ul,ol,dl,form,header,nav,fieldset,.cartel,.subtitulo,.bajada,.foto,.acciones,.chips,.titulo,.lamina-texto,.cifras,.tarjetas,.galeria,.barra-filtros,.libro-portada,.rejilla-recetas,.rejilla-piezas,.trabajos,.temas,.fila-recetas,.fila-notas,.mapa,.mapa-marco,.invitacion,.linea-correo,.dos-columnas,.resenas';
// Controles del editor, fondos y adornos que no tiene sentido mover.
const NOT_A_PART = '.ed-ancla,.ed-insertar,.ed-cambiar-foto,.oculto-visual,.lamina-foto,.controles-teclado,.barra-carrito,dialog';
// Las demás cajas solo se eligen con «Todo el bloque», para no moverlas sin querer al arrastrar el fondo.
const WRAPPERS = '.ancho,.pagina-secciones,.vista,.laminas,[data-live],[data-module],[data-tab]';
// Tarjetas que se llenan solas (recetas, productos, notas, temas…): se cambian en su pantalla del panel y cambian de orden solas.
export const CARDS = '.receta,.pieza,.nota,.trabajo,.tema,.mensaje,.revista';
// Pasos, ingredientes y párrafos de una ficha: todas las recetas (o notas) comparten acomodo, así que ocultar «el quinto» lo ocultaría en todas.
const PER_ITEM = '.ingredientes,.pasos,.cuidado,[data-contenido] .prosa';
// Lo que escribió una persona o sale de la base no es un texto fijo de la app.
export const NOT_FIXED = `${CARDS},.foto,[data-nav],.por-confirmar,[data-edit],[data-campo],[data-texto],[data-copia],.ed-ancla,.ed-insertar,.ed-cambiar-foto,dialog,select,textarea,svg,output,[data-count],.ficha h1,.ficha .bajada,.ficha .tipo,.ficha .tiempo,.ingredientes,.pasos,.cuidado p,.ficha-pieza h1,.ficha-pieza .tipo,.ficha-pieza .precio,.descripcion,.entregas p,[data-contenido],.cercania,.lugares,.mis-trabajos,.filas,.lista-resenas,.resumen,.panel-tarea`;

// La pantalla abierta, sin lo que cambia de una visita a otra: todas las fichas de receta comparten acomodo y textos.
export const routeScope = (hash = location.hash) => {
  const [page = 'inicio', first, second] = hash.slice(1).split('/').filter(Boolean);
  if (!first || first === 'categoria') return page;
  if (page === 'recetario') return 'recetario/ficha';
  if (page === 'nota') return 'nota';
  if (page === 'tienda') return ['carrito', 'gracias', 'pedidos'].includes(first) ? `tienda/${first}` : 'tienda/pieza';
  if (page === 'comunidad' && second) return `comunidad/${first}/${second === 'nuevo' ? 'nuevo' : 'tema'}`;
  return `${page}/${first}`;
};
const frameScope = (frame) => (frame.id === 'contenido' ? routeScope() : 'marco');
export const textKey = (frame, original) => `${frameScope(frame)}|${original}`;

const nameOf = (node, frame) => {
  if (node.dataset.nav) return `nav-${node.dataset.nav}`;
  if (node.dataset.campo) return `campo-${node.dataset.campo}`;
  const kind = [...node.classList].find((name) => !name.startsWith('ed-'));
  const name = `${node.localName}${kind ? `.${kind}` : ''}`;
  return frame.id !== 'contenido' && node.localName === 'a' ? `${name}@${node.getAttribute('href')}` : name; // el administrador ve un enlace más arriba
};
const tagParts = (frame) => {
  const counts = new Map(); const route = routeScope(); const tab = route.startsWith('comunidad/') ? route.slice(route.indexOf('/')) : '';
  for (const node of frame.querySelectorAll(`${PARTS},div`)) {
    if (node.matches(WRAPPERS) || node.closest(NOT_A_PART) || node.parentElement.closest(`${CARDS},${PER_ITEM}`) || (node.localName === 'img' && node.closest('.foto'))) continue;
    const section = node.closest('[data-section]'); const item = node.closest('[data-item]')?.dataset.item ?? '';
    const group = node.closest('[data-grupo]')?.dataset.grupo; // lo que cambia según quién entró no comparte nombre con lo que ven los demás
    const scope = section ? `${section.dataset.section}${section.classList.contains('s-modulo') ? tab : ''}` : frame.id !== 'contenido' ? frame.id : group ? `${route}/${group}` : route;
    const kind = `${scope}:${item}:${nameOf(node, frame)}`; const number = counts.get(kind) ?? 0; counts.set(kind, number + 1);
    node.dataset.pieza = `${kind}:${number}`; node.toggleAttribute('data-bloque', !node.matches(PARTS));
  }
};

// Solo cambia el texto que de verdad es distinto: así no se vuelve a avisar de cambios sin fin.
const write = (node, value) => { if (node.data !== value) node.data = value; };
const applyTexts = (frame, texts) => {
  const walker = document.createTreeWalker(frame, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const original = node.original ?? node.data; const said = original.trim();
    if (!said || node.parentElement.closest(NOT_FIXED)) continue;
    const next = texts[textKey(frame, said)];
    if (next !== undefined) { node.original = original; write(node, original.replace(said, () => next)); } else if (node.original !== undefined) write(node, node.original);
  }
  for (const field of frame.querySelectorAll('[placeholder]')) {
    const original = field.dataset.placeholder ?? field.placeholder; const next = texts[textKey(frame, `@${original}`)];
    if (next !== undefined) { field.dataset.placeholder = original; field.placeholder = next; } else if (field.dataset.placeholder !== undefined) field.placeholder = original;
  }
};

// Lo oculto tampoco ocupa lugar en el editor: si lo ocupara, lo demás se acomodaría contando con un hueco que al publicar ya no está.
// Por lo mismo se quita el campo entero cuando su único párrafo está oculto: vacío y editable, seguiría midiendo un renglón.
// Lo movido se guarda en centésimas del ancho de la pantalla (tope 1280 px), aparte para computadora y para teléfono.
const offset = (pair) => (Array.isArray(pair) && pair.every(Number.isFinite) ? `translate:calc(${pair[0]} * var(--u)) calc(${pair[1]} * var(--u))` : '');
const layoutRules = (layout) => Object.entries(layout).map(([key, { pc, tel, hidden }]) => {
  const part = `[data-pieza="${CSS.escape(key)}"]`;
  return [offset(pc) && `@media not all and ${PHONE_QUERY}{${part}{${offset(pc)}}a${part}:not([class]){display:inline-block}}`,
    offset(tel) && `@media ${PHONE_QUERY}{${part}{${offset(tel)}}a${part}:not([class]){display:inline-block}}`,
    hidden && `${part}{display:none!important}[data-edit]:has(>${part}:only-child){display:none!important}`].filter(Boolean).join('');
}).join('\n');
let drawn = '';
const drawLayout = (layout) => {
  const css = `:root{--u:min(1vw,12.8px)}\n${layoutRules(layout)}`; if (css === drawn) return; drawn = css;
  let style = document.getElementById('piezas'); if (!style) { style = Object.assign(document.createElement('style'), { id: 'piezas' }); document.head.append(style); }
  style.textContent = css;
};

const listeners = new Set();
export const onPiecesApplied = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
export const applyPieces = () => {
  if (!state.site) return;
  const layout = state.site.layout ?? {}; const texts = state.site.texts ?? {};
  drawLayout(layout);
  if (!state.editing && !Object.keys(layout).length && !Object.keys(texts).length) return; // nadie ha cambiado nada: no hay que recorrer la pantalla
  for (const id of FRAMES) { const frame = document.getElementById(id); if (frame) { tagParts(frame); applyTexts(frame, texts); } }
  listeners.forEach((listener) => listener());
};
// Las pantallas se dibujan (y algunas se llenan después) por su cuenta: cada vez que cambian se vuelve a aplicar, antes de pintar.
export const watchPieces = () => {
  const observer = new MutationObserver(applyPieces);
  for (const id of FRAMES) observer.observe(document.getElementById(id), { childList: true, subtree: true });
};
