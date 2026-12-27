// Recetario: buscador, categorías, favoritos y ficha de receta.
import { html, $, render, debounce, formatDate, paragraphs, toast, linkAttributes, lines, withBusy, copyText } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { photo } from '../lib/image.js';
import { service, state, home, allRecipes, findRecipe, favorites, toggleFavorite, canOpen } from '../store.js';
import { CATEGORIES, FORMER_CATEGORIES, GROUPS, KINDS } from '../model/site.js';
import { localFirst, recipeCloseness } from '../model/places.js';
import { config, appURL } from '../config.js';
import { recipeCard, emptyState, loadInto } from './live.js';
import { placeButton } from './place.js';

const slug = (text) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const FILTERS = ['Todos', ...CATEGORIES, 'Favoritos'];
// `kind` separa bebidas de alimentos dentro de Aprovechamientos y de Conservas.
const memory = { filter: 'Todos', kind: '', query: '' };
const named = (names, wanted) => names.find((name) => slug(name) === wanted);
const isIn = (recipe, saved) => (memory.filter === 'Todos' || (memory.filter === 'Favoritos' ? saved.has(recipe.id) : recipe.categories.includes(memory.filter))) && (!memory.kind || recipe.categories.includes(memory.kind));
// Lo elegido queda en la dirección: al volver de una receta, o al compartirla, se abre igual.
const keepAddress = () => { if (!state.editing) history.replaceState(history.state, '', `#${['recetario', ...(memory.filter === 'Todos' ? [] : ['categoria', memory.filter, memory.kind])].filter(Boolean).map(slug).join('/')}`); };
const kindChips = () => (GROUPS.includes(memory.filter) ? html`<div class="chips dentro" role="group" aria-label="Dentro de ${memory.filter}">${['', ...KINDS].map((kind) => html`<button type="button" class="chip" data-kind="${kind}" aria-pressed="${kind === memory.kind}">${kind || 'Todo'}</button>`)}</div>` : '');

// Dice por qué el orden cambió, o invita a elegir localidad a quien todavía no lo hace.
const placeLine = () => { const place = home(); if (place) return allRecipes().some((recipe) => recipeCloseness(place, recipe).score) && html`<p class="orden-local">${icon('lugar')}<span>Primero, lo relacionado con ${place.name}.</span>${placeButton()}</p>`; return !state.home && html`<p class="orden-local">${icon('lugar')}<span>¿Quieres ver primero lo de tu tierra?</span>${placeButton()}</p>`; };

export const mountRecipeBook = (box, context) => {
  const [route, category, kind] = context.params; const former = named(Object.keys(FORMER_CATEGORIES), category);
  const requested = route === 'categoria' && category ? FORMER_CATEGORIES[former] ?? named(FILTERS, category) : null;
  if (requested) { memory.filter = requested; memory.kind = (GROUPS.includes(requested) && kind && named(KINDS, kind)) || ''; }
  render(box, html`<div class="barra-filtros"><label class="buscador">${icon('buscar')}<span class="oculto-visual">Buscar receta o ingrediente</span><input type="search" value="${memory.query}" placeholder="Busca receta o ingrediente"></label><div class="chips categorias" role="group" aria-label="Categorías">${FILTERS.map((name) => html`<button type="button" class="chip" data-filter="${name}" aria-pressed="${name === memory.filter}">${name === 'Favoritos' ? html`${icon('corazon')}<span>${name}</span>` : name}</button>`)}</div><div class="filtro-dentro"></div></div>${placeLine()}<div class="rejilla-recetas" aria-live="polite"></div>`);
  const grid = $('.rejilla-recetas', box); const inside = $('.filtro-dentro', box);
  const drawKinds = () => render(inside, kindChips());
  const draw = () => {
    const words = slug(memory.query).split(/\s+/).filter(Boolean); const saved = favorites();
    const found = localFirst(allRecipes().filter((recipe) => isIn(recipe, saved)
      && words.every((word) => slug([recipe.name, recipe.description, ...recipe.categories, ...(recipe.tags ?? []), ...recipe.ingredients].join(' ')).includes(word))), (recipe) => recipeCloseness(home(), recipe));
    render(grid, found.length ? found.map(recipeCard) : memory.filter === 'Favoritos' && !memory.query ? emptyState('Aún no guardas recetas', 'Toca el corazón de una receta para encontrarla aquí.') : emptyState('No encontramos recetas', 'Prueba con otro ingrediente o quita el filtro.', html`<button type="button" class="boton linea" data-clear>Quitar filtros</button>`));
  };
  box.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-filter]');
    if (chip || event.target.closest('[data-clear]')) { memory.filter = chip?.dataset.filter ?? 'Todos'; memory.kind = ''; keepAddress(); drawKinds(); if (!chip) { memory.query = ''; $('input', box).value = ''; } box.querySelectorAll('[data-filter]').forEach((item) => item.setAttribute('aria-pressed', item.dataset.filter === memory.filter)); draw(); }
    const kind = event.target.closest('[data-kind]');
    if (kind) { memory.kind = kind.dataset.kind; keepAddress(); box.querySelectorAll('[data-kind]').forEach((item) => item.setAttribute('aria-pressed', item === kind)); draw(); }
  });
  $('input', box).addEventListener('input', debounce((event) => { memory.query = event.target.value; draw(); }, 120));
  drawKinds(); draw();
  const redrawSaved = () => { if (memory.filter === 'Favoritos') draw(); };
  addEventListener('favoritos', redrawSaved); return () => removeEventListener('favoritos', redrawSaved);
};
// Un solo punto escucha todos los corazones de la app.
export const listenFavorites = () => document.addEventListener('click', async (event) => {
  const heart = event.target.closest('[data-favorite]'); if (!heart || state.editing) return;
  event.preventDefault(); const on = heart.getAttribute('aria-pressed') !== 'true'; heart.setAttribute('aria-pressed', on);
  await withBusy(heart, async () => { try { await toggleFavorite(heart.dataset.favorite, on); } catch (error) { heart.setAttribute('aria-pressed', !on); throw error; } toast(on ? 'Guardada en Favoritos' : 'Quitada de Favoritos'); dispatchEvent(new Event('favoritos')); });
});

const wall = () => html`<div class="muro">${icon('candado')}<h2>Receta para suscriptores</h2><p>Con la suscripción ves los ingredientes, la preparación y los cuidados de todas las recetas.</p>${config.features.plans && html`<a class="boton dorado" href="#planes">Ver planes</a>`}${!service.user && html`<a class="boton linea" href="#cuenta">Ya tengo cuenta</a>`}</div>`;
const preparation = (recipe) => html`<div class="receta-cuerpo"><section><h2 class="subtitulo">Ingredientes</h2><ul class="ingredientes">${recipe.ingredients.map((item) => html`<li><label><input type="checkbox"><span>${item}</span></label></li>`)}</ul></section>
  <section><h2 class="subtitulo">Preparación</h2><ol class="pasos">${recipe.steps.map((step) => html`<li><div>${step.title && html`<b>${step.title}</b>`}<p>${lines(step.text)}</p></div></li>`)}</ol>${recipe.safety && html`<aside class="cuidado">${icon('alerta')}<div><b>Qué cuidar</b><p>${recipe.safety}</p></div></aside>`}</section></div>`;

export const recipePage = {
  title: (params) => findRecipe(params[0])?.name ?? 'Receta',
  render: ([id]) => {
    const recipe = findRecipe(id);
    if (!recipe) return html`<div class="ancho pagina">${emptyState('No encontramos esta receta', 'Puede que haya cambiado de nombre.', html`<a class="boton dorado" href="#recetario">Volver al recetario</a>`)}</div>`;
    return html`<article class="ficha ancho"><a class="volver" href="#recetario">${icon('atras')}Recetario</a><header class="ficha-cabeza ${recipe.cutout && 'recortada'}">${photo(recipe.image, { eager: true, fallbackLabel: recipe.name })}<div><h1>${recipe.name}</h1><p class="tipo">${recipe.categories.join(' · ')}</p><p class="bajada">${recipe.description}</p>${recipe.time && html`<p class="tiempo">${icon('reloj')}${recipe.time}</p>`}
      <div class="acciones"><button type="button" class="boton linea" data-favorite="${recipe.id}" aria-pressed="${favorites().has(recipe.id)}">${icon('corazon')}Guardar</button><button type="button" class="boton linea" data-share>${icon('enviar')}Compartir</button></div>${recipe.bookPage && html`<p class="suave">Página ${recipe.bookPage} del libro.</p>`}</div></header><div data-body></div></article>`;
  },
  mount: (root, [id]) => {
    const recipe = findRecipe(id); const body = $('[data-body]', root); if (!recipe) return;
    if (recipe.access !== 'suscripcion') render(body, preparation(recipe));
    else if (!canOpen(recipe)) render(body, wall());
    else loadInto(body, () => service.rpc('get_premium', { p_id: recipe.id }), (content) => preparation({ ...recipe, ...content, ingredients: content?.ingredients ?? recipe.ingredients, steps: content?.steps ?? recipe.steps }));
    $('[data-share]', root)?.addEventListener('click', async () => { const data = { title: recipe.name, url: appURL() + location.hash }; if (navigator.share) await navigator.share(data).catch(() => null); else await copyText(data.url, 'Enlace copiado'); });
  },
};

export const notePage = {
  title: ([id]) => state.site.notes.find((note) => note.id === id)?.title ?? 'Nota',
  render: ([id]) => {
    const note = state.site.notes.find((item) => item.id === id && (!item.hidden || service.isAdmin));
    if (!note) return html`<div class="ancho pagina">${emptyState('Esta nota ya no está', 'Mira lo más reciente en «En el medio».', html`<a class="boton dorado" href="#medio">Ir a «En el medio»</a>`)}</div>`;
    return html`<article class="ancho articulo"><a class="volver" href="#medio">${icon('atras')}En el medio</a><h1>${note.title}</h1>${note.kind && html`<p class="tipo">${note.kind}</p>`}${note.date && html`<p class="suave">${formatDate(note.date)}</p>`}${note.image?.src && photo(note.image, { eager: true })}<div class="prosa">${paragraphs(note.body || note.excerpt)}</div>${note.link && html`<a class="boton linea" ${linkAttributes(note.link)}>Ver la fuente${icon('externo')}</a>`}</article>`;
  },
};
