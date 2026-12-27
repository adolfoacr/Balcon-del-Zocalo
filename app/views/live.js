// Bloques que se llenan solos: recetas, revistas, notas, reseñas, foro y boletín.
import { html, $, $$, render, timeAgo, paragraphs, openDialog, confirmDialog, withBusy, toast, formValues } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { photo } from '../lib/image.js';
import { service, state, home, allRecipes, favorites, canOpen } from '../store.js';
import { localFirst, noteCloseness, recipeCloseness } from '../model/places.js';
import { PENDING_ACTIVATION } from '../services/errors.js';
import { forbiddenWord } from '../services/filter.js';
import { shortNotice } from './legal.js';

// ───── Piezas compartidas ─────
export const emptyState = (title, text, action = '') => html`<div class="vacio"><h3>${title}</h3><p>${text}</p>${action}</div>`;
export const failure = (error) => (error.code === PENDING_ACTIVATION ? emptyState('Muy pronto', 'Estamos preparando este espacio. Vuelve en unos días.') : emptyState('No pudimos cargar esto', error.message, html`<button class="boton linea" type="button" data-retry>Intentar de nuevo</button>`));
export const skeleton = (count = 3) => html`<div class="esqueleto" aria-hidden="true">${Array.from({ length: count }, () => html`<i></i>`)}</div>`;
// Carga un bloque remoto con su espera, su error y su reintento. Si se pide otra vez antes de terminar, manda lo último que se pidió.
const turns = new WeakMap();
export const loadInto = async (box, task, view, count) => {
  const turn = Symbol('carga'); turns.set(box, turn); const isLate = () => turns.get(box) !== turn;
  render(box, skeleton(count));
  try { const result = await task(); if (isLate()) return false; render(box, view(result)); return true; } catch (error) {
    if (isLate()) return false;
    if (error.code !== PENDING_ACTIVATION) console.error(error);
    render(box, failure(error)); $('[data-retry]', box)?.addEventListener('click', () => loadInto(box, task, view, count));
    return false;
  }
};
// Listas largas, por partes. Se pide uno de más para saber si queda otra parte, y lo que ya estaba no se repite.
const PAGE = 20;
export const EMPTY_LIST = { items: [], asked: 0, hasMore: false };
export const nextPage = async (list, fetchPage) => {
  const found = await fetchPage({ take: PAGE + 1, skip: list.asked }); const shown = new Set(list.items.map((item) => item.id));
  return { items: [...list.items, ...found.slice(0, PAGE).filter((item) => !shown.has(item.id))], asked: list.asked + PAGE, hasMore: found.length > PAGE };
};
export const requireAccount = async (reason) => {
  if (service.user) return true;
  const go = await openDialog(html`<h2>Entra con tu cuenta</h2><p class="suave">${reason}</p><div class="acciones"><button class="boton dorado" data-go="crear">Crear cuenta gratis</button><button class="boton linea" data-go="entrar">Ya tengo cuenta</button></div>`, { className: 'chica', onOpen: (dialog, close) => $$('[data-go]', dialog).forEach((item) => item.addEventListener('click', () => close(item.dataset.go))) });
  if (go) { sessionStorage.setItem('balcon-volver', location.hash); location.hash = go === 'crear' ? '#cuenta/crear' : '#cuenta'; }
  return false;
};
export const checkLanguage = (text) => { const word = forbiddenWord(text); if (word) { toast('Tu texto incluye una palabra que no permitimos. Cámbiala para poder publicarlo.', 'error'); return false; } return true; };
export const stars = (value) => html`<span class="estrellas" role="img" aria-label="${value} de 5 estrellas">${[1, 2, 3, 4, 5].map((step) => icon('estrella', step <= Math.round(value) ? 'llena' : ''))}</span>`;

const REASONS = [['ofensivo', 'Lenguaje ofensivo'], ['acoso', 'Acoso o ataque a una persona'], ['spam', 'Publicidad o engaño'], ['peligroso', 'Consejo peligroso para la salud'], ['otro', 'Otro motivo']];
// Menú «⋯» de cualquier contenido escrito por personas: borrar lo propio, reportar y bloquear lo ajeno.
export const openContentMenu = async (kind, item, afterChange) => {
  const admin = service.isAdmin;
  const action = await openDialog(html`<h2>${item.mine ? 'Tu publicación' : `Publicación de ${item.author_name}`}</h2><div class="lista-acciones">
    ${(item.mine || admin) && html`<button data-action="delete">${icon('basura')}Borrar</button>`}
    ${admin && html`<button data-action="${item.hidden ? 'show' : 'hide'}">${icon(item.hidden ? 'ojo' : 'oculto')}${item.hidden ? 'Volver a mostrar' : 'Ocultar'}</button>`}
    ${admin && kind === 'topic' && html`<button data-action="${item.pinned ? 'unpin' : 'pin'}">${icon('bandera')}${item.pinned ? 'Dejar de fijar' : 'Fijar arriba'}</button><button data-action="${item.locked ? 'unlock' : 'lock'}">${icon('candado')}${item.locked ? 'Abrir a respuestas' : 'Cerrar a respuestas'}</button>`}
    ${!item.mine && html`<button data-action="report">${icon('alerta')}Reportar</button><button data-action="block">${icon('oculto')}Bloquear a esta persona</button>`}</div>`,
  { className: 'chica', onOpen: (dialog, close) => $$('[data-action]', dialog).forEach((button) => button.addEventListener('click', () => close(button.dataset.action))) });
  if (!action) return;
  if (action === 'report') { await reportContent(kind, item); return; }
  if (action === 'block') {
    if (!await requireAccount('Necesitas una cuenta para bloquear a alguien.')) return;
    if (!await confirmDialog(`¿Bloquear a ${item.author_name}?`, 'Dejarás de ver todo lo que publique. Puedes deshacerlo en Mi cuenta.', 'Bloquear')) return;
    await withBusy(null, async () => { await service.rpc('block_author', { p_kind: kind, p_id: item.id }); toast('Ya no verás sus publicaciones'); afterChange(action); });
    return;
  }
  if (action === 'delete' && !await confirmDialog('¿Borrar esta publicación?', kind === 'topic' ? 'También se borran sus respuestas. No se puede recuperar.' : 'No se puede recuperar.', 'Borrar')) return;
  await withBusy(null, async () => {
    if (action === 'delete') await service.rpc('delete_content', { p_kind: kind, p_id: item.id }); else await service.rpc('admin_moderate', { p_kind: kind, p_id: item.id, p_action: action });
    toast(action === 'delete' ? 'Publicación borrada' : 'Listo'); afterChange(action);
  });
};
const reportContent = async (kind, item) => {
  if (!await requireAccount('Necesitas una cuenta para reportar. Así evitamos reportes falsos.')) return;
  await openDialog(html`<h2>¿Qué pasa con esta publicación?</h2><form class="formulario"><fieldset class="opciones"><legend class="oculto-visual">Motivo</legend>${REASONS.map(([value, label], index) => html`<label><input type="radio" name="reason" value="${value}" ${index === 0 && 'checked'}>${label}</label>`)}</fieldset><label>Detalle (opcional)<textarea name="detail" maxlength="500" rows="2"></textarea></label><div class="acciones"><button class="boton dorado">Enviar reporte</button></div></form>`,
    { className: 'chica', onOpen: (dialog, close) => $('form', dialog).addEventListener('submit', (event) => { event.preventDefault(); const values = formValues(event.target); withBusy($('.boton', event.target), async () => { await service.rpc('report_content', { p_kind: kind, p_id: item.id, p_reason: values.reason, p_detail: values.detail }); close(); toast('Gracias. El equipo revisará esta publicación.'); }); }) });
};

// Por qué algo va primero para quien eligió su localidad: «De Ensenada», «Con atún, producto de Baja California».
export const nearNote = ({ note }) => note && html`<p class="cercania">${icon('lugar')}${note}</p>`;

// ───── Recetas ─────
export const recipeCard = (recipe) => html`<article class="receta ${recipe.cutout && 'recortada'}" data-recipe="${recipe.id}"><a href="#recetario/${recipe.id}">
  ${photo(recipe.image, { fallbackLabel: recipe.name, attributes: '' })}<h3 class="cartel">${recipe.name}</h3><p>${recipe.categories.join(' · ')}</p>${nearNote(recipeCloseness(home(), recipe))}</a>
  ${recipe.access === 'suscripcion' && html`<span class="sello">${icon(canOpen(recipe) ? 'listo' : 'candado')}Suscripción</span>`}
  <button type="button" class="redondo favorito" data-favorite="${recipe.id}" aria-pressed="${favorites().has(recipe.id)}" aria-label="Guardar ${recipe.name} en favoritos">${icon('corazon')}</button></article>`;
export const recipeRow = ({ category, amount }) => { const list = localFirst(allRecipes().filter((recipe) => category === 'Todos' || recipe.categories.includes(category)), (recipe) => recipeCloseness(home(), recipe)).slice(0, amount); return list.length ? html`<div class="fila-recetas">${list.map(recipeCard)}</div>` : emptyState('Todavía no hay recetas aquí', 'Elige otra categoría o agrega una receta desde el panel.'); };

// ───── Nuestra selección ─────
export const noteCard = (note) => html`<a class="nota" href="#nota/${note.id}">${photo(note.image, { fallbackLabel: note.kind || 'Nota' })}<h3 class="cartel">${note.title}</h3>${note.kind && html`<p class="tipo">${note.kind}</p>`}${nearNote(noteCloseness(home(), note))}<p>${note.excerpt}</p></a>`;
export const notesGrid = (context) => {
  const notes = localFirst(state.site.notes.filter((note) => !note.hidden), (note) => noteCloseness(home(), note));
  if (!notes.length) return context.editing || service.isAdmin ? emptyState('Todavía no hay notas', 'Lo que publiques en «Notas» aparece aquí.', html`<a class="boton linea" href="#admin/notas">Escribir una nota</a>`) : emptyState('Pronto habrá notas', 'Aquí publicaremos lo que el laboratorio va encontrando.');
  return html`<div class="fila-notas">${notes.map(noteCard)}</div>`;
};

// ───── Reseñas: solo estrellas ─────
const reviewItem = (review) => html`<li class="autor" data-id="${review.id}"><b>${review.author_name}</b>${stars(review.rating)}<span>${timeAgo(review.created_at)}</span><button type="button" class="redondo chico" data-menu aria-label="Opciones de la reseña de ${review.author_name}">${icon('mas')}</button></li>`;
const starPicker = (rating = 0) => html`<div class="califica" role="group" aria-label="Tu calificación"><p>${rating ? 'Tu calificación' : '¿Cuántas estrellas nos das?'}</p>${[1, 2, 3, 4, 5].map((star) => html`<button type="button" data-rate="${star}" aria-pressed="${star === rating}" aria-label="${star} ${star === 1 ? 'estrella' : 'estrellas'}">${icon('estrella', star <= rating ? 'llena' : '')}</button>`)}</div>`;
export const mountReviews = (root, props, context) => {
  const box = $('[data-live]', root); let data;
  const view = ({ count, average, stars: byStar, items, mine }) => html`<div class="resenas"><div class="resumen">${count ? html`<strong>${average}</strong>${stars(average)}<span>${count} ${count === 1 ? 'reseña' : 'reseñas'}</span><ul class="barras">${[5, 4, 3, 2, 1].map((star) => html`<li><span>${star}</span><i style="--parte:${(byStar[star] ?? 0) / count}"></i></li>`)}</ul>` : html`<p>Todavía no hay reseñas. La primera puede ser la tuya.</p>`}</div><div>${starPicker(mine?.rating)}${items.length > 0 && html`<ul class="lista-resenas">${items.map(reviewItem)}</ul>`}</div></div>`;
  const load = () => loadInto(box, async () => { data = await service.rpc('reviews_overview', { p_take: 9 }); return data; }, view, 2);
  const rate = async (button) => {
    if (!await requireAccount('Las reseñas son de personas registradas. Crear tu cuenta es gratis.')) return;
    await withBusy(button, async () => { await service.rpc('save_review', { p_rating: Number(button.dataset.rate) }); data = await service.rpc('reviews_overview', { p_take: 9 }); toast('Gracias por tus estrellas'); });
    render(box, view(data));
  };
  box.addEventListener('click', (event) => {
    if (context.editing) return;
    const button = event.target.closest('[data-rate]'); if (button) rate(button);
    const menu = event.target.closest('[data-menu]'); if (menu) openContentMenu('review', data.items.find((item) => item.id === menu.closest('li').dataset.id), load);
  });
  load();
};

// ───── Foro ─────
export const TOPIC_CATEGORIES = { general: 'General', tecnicas: 'Técnicas', ingredientes: 'Ingredientes', aprovechamiento: 'Aprovechamiento', presentaciones: 'Preséntate' };
export const topicRow = (topic) => html`<a class="tema" href="#comunidad/foro/${topic.id}"><div><p class="tema-datos">${topic.pinned && html`<span class="fijo">Fijado</span>`}${topic.hidden && html`<span class="por-confirmar">Oculto</span>`}${TOPIC_CATEGORIES[topic.category]} · ${topic.author_name} · ${timeAgo(topic.last_activity ?? topic.created_at)}</p><h3 class="cartel">${topic.title}</h3><p>${topic.body}</p></div><span class="respuestas"><b>${topic.reply_count}</b>${topic.reply_count === 1 ? 'respuesta' : 'respuestas'}</span></a>`;
export const mountForumPreview = (root, props) => {
  loadInto($('[data-live]', root), () => service.rpc('forum_list', { p_take: props.amount ?? 4 }), (topics) => html`${topics.length ? html`<div class="temas">${topics.map(topicRow)}</div>` : emptyState('El foro está por empezar', 'Abre el primer tema: una duda, una técnica o una prueba que salió mal.')}<p class="acciones"><a class="boton dorado" href="#comunidad/foro/nuevo">Abrir un tema</a><a class="boton linea" href="#comunidad/foro">Ver todo el foro</a></p>`);
};

// ───── Boletín ─────
export const newsletterForm = () => html`<form class="linea-correo" data-newsletter><label><span class="oculto-visual">Tu correo</span><input type="email" name="email" required maxlength="254" autocomplete="email" placeholder="tu@correo.com"></label><button class="boton dorado">Suscribirme al boletín</button>${shortNotice('tu correo solo para mandarte el boletín')}</form>`;
export const mountNewsletter = (root) => { $('[data-newsletter]', root)?.addEventListener('submit', (event) => { event.preventDefault(); const form = event.target; withBusy($('button', form), async () => { await service.rpc('join_newsletter', { p_email: formValues(form).email, p_source: location.hash.slice(1, 40) }); render(form, html`<p class="listo">${icon('listo')}Listo. Te escribiremos cuando haya algo nuevo.</p>`); }); }); };
export { paragraphs };
