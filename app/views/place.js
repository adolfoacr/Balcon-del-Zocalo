// La localidad de cada persona: cómo la elige y la sección «Cerca de ti».
// Se guarda solo en su dispositivo. La posición del teléfono se compara aquí mismo con la lista de municipios y se olvida: no se envía ni se guarda.
import { html, $, render, debounce, openDialog, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { photo } from '../lib/image.js';
import { state, home, setHome, allRecipes, loadPlaces } from '../store.js';
import { CAPITAL, OUTSIDE, STATES, closeness, isPlace, nearestPlaces, noteCloseness, placeLabel, recipeCloseness, searchPlaces, stateOf } from '../model/places.js';
import { emptyState, noteCard, recipeCard } from './live.js';
import { articleCard, connectArticles, visibleSources } from './magazines.js';

// ───── Elegir ─────
const POSITION = { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 };
const DENIED = 1; // código del navegador cuando la persona no da permiso
const currentPosition = () => new Promise((resolve, reject) => { if (navigator.geolocation) navigator.geolocation.getCurrentPosition(resolve, reject, POSITION); else reject(new Error('sin ubicación')); });
const option = (place) => html`<li><button type="button" data-place="${place.id}" data-name="${place.name}">${icon('lugar')}<span>${placeLabel(place)}${place.id.length === 2 && place.id !== CAPITAL && html`<small>Todo el estado</small>`}</span></button></li>`;
// Devuelve la localidad elegida, OUTSIDE si vive fuera de México, null si la quita o undefined si cierra sin elegir.
const pickPlace = ({ title, text, personal = false }) => openDialog(html`<h2>${title}</h2><p class="suave">${text}</p>
  ${personal && html`<div class="acciones"><button type="button" class="boton dorado" data-locate>${icon('lugar')}Usar mi ubicación</button></div><p class="suave">Solo la usamos para encontrar tu municipio. No la guardamos ni la enviamos.</p>`}
  <div class="formulario"><label>${personal ? 'O escribe tu ciudad, municipio o estado' : 'Ciudad, municipio o estado'}<input type="search" autocomplete="off" maxlength="60" placeholder="Ensenada"></label></div>
  <p class="suave" data-status role="status"></p><ul class="lugares"></ul>
  ${personal && html`<div class="acciones"><button type="button" class="enlace" data-outside>Vivo fuera de México</button>${home() && html`<button type="button" class="enlace" data-forget>Quitar mi localidad</button>`}</div>`}`,
{ className: 'chica', onOpen: (dialog, close) => {
  const list = $('.lugares', dialog); const status = $('[data-status]', dialog); const input = $('input', dialog);
  const show = (places, message) => { render(list, places.map(option)); status.textContent = message; };
  const search = async () => {
    const query = input.value; if (query.trim().length < 2) { show([], ''); return; }
    try { const found = searchPlaces(await loadPlaces(), query); if (query === input.value) show(found, found.length ? '' : 'No encontramos ese lugar en México. Prueba con el nombre del municipio o del estado.'); } catch { show([], 'No pudimos cargar la lista de lugares. Revisa tu internet e intenta de nuevo.'); }
  };
  const locate = async (button) => {
    button.disabled = true; show([], 'Buscando tu municipio…');
    try {
      const [rows, { coords }] = await Promise.all([loadPlaces(), currentPosition()]); const found = nearestPlaces(rows, coords.latitude, coords.longitude);
      show(found, found.length ? 'Estos son los más cercanos. Toca el tuyo.' : 'Parece que estás fuera de México. Si tu ciudad está en México, escríbela.');
      $('button', list)?.focus();
    } catch (error) { show([], error.code === DENIED ? 'No tenemos permiso para ver tu ubicación. Escribe tu ciudad y listo.' : 'No pudimos encontrar tu ubicación. Escribe tu ciudad y listo.'); input.focus(); }
    button.disabled = false;
  };
  input.addEventListener('input', debounce(search, 120));
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); const first = $('button', list); if (first) first.focus(); } });
  dialog.addEventListener('click', (event) => {
    const chosen = event.target.closest('[data-place]'); if (chosen) close({ id: chosen.dataset.place, name: chosen.dataset.name });
    const button = event.target.closest('[data-locate]'); if (button) locate(button);
    if (event.target.closest('[data-outside]')) close(OUTSIDE);
    if (event.target.closest('[data-forget]')) close(null);
  });
  if (!personal) input.focus();
} });
const chooseHome = async () => {
  const chosen = await pickPlace({ personal: true, title: '¿De dónde eres?', text: 'Te mostramos primero las recetas y notas de tu localidad. Lo demás sigue ahí.' }); if (chosen === undefined) return;
  setHome(chosen); toast(isPlace(chosen) ? `Listo. Primero verás lo de ${chosen.name}` : chosen === OUTSIDE ? 'Listo. Verás todo en el orden de siempre' : 'Quitamos tu localidad');
};
// En Mi cuenta. Se actualiza aparte porque la página no se redibuja si alguien está escribiendo.
export const homeBlock = () => html`<h3>Mi localidad</h3><p class="suave">${home() ? `${placeLabel(home())}.` : 'Elígela para ver primero lo de tu tierra.'} Se guarda solo en este dispositivo.</p>${placeButton()}`;
// Un solo punto escucha todos los botones para elegir localidad.
export const listenPlace = () => {
  addEventListener('localidad', () => { const box = $('.mi-localidad'); if (box) render(box, homeBlock()); });
  document.addEventListener('click', (event) => {
    if (state.editing) return;
    if (event.target.closest('[data-choose-place]')) chooseHome();
    if (event.target.closest('[data-skip-place]')) { setHome('luego'); toast('Puedes elegirla después, al final de la página'); }
  });
};
export const placeButton = (className = 'enlace') => html`<button type="button" class="${className}" data-choose-place>${home() ? 'Cambiar localidad' : 'Elegir mi localidad'}</button>`;

// ───── Marcar de dónde es algo, en el panel ─────
const MAX_PLACES = 6;
export const placesField = () => html`<fieldset class="de-donde"><legend>¿De dónde es? (opcional)</legend><div data-places></div><small>Quien viva ahí lo verá primero. Puedes marcar un estado completo o un municipio.</small></fieldset>`;
export const connectPlaces = (form, initial = []) => {
  const box = $('[data-places]', form); let places = initial.filter(isPlace);
  const draw = () => render(box, html`${places.map((place) => html`<button type="button" class="chip" data-remove="${place.id}" aria-label="Quitar ${placeLabel(place)}">${placeLabel(place)}${icon('cerrar')}</button>`)}${places.length < MAX_PLACES && html`<button type="button" class="chip" data-add>${icon('agregar')}Agregar lugar</button>`}`);
  const change = (next) => { places = next; draw(); form.dispatchEvent(new Event('input')); };
  box.addEventListener('click', async (event) => {
    const remove = event.target.closest('[data-remove]'); if (remove) change(places.filter((place) => place.id !== remove.dataset.remove));
    if (!event.target.closest('[data-add]')) return;
    const chosen = await pickPlace({ title: '¿De dónde es?', text: 'Elige el lugar de donde viene o con el que se relaciona.' }); if (isPlace(chosen)) change([...places.filter((place) => place.id !== chosen.id), chosen]);
  });
  draw(); return () => places;
};

// ───── Sección «Cerca de ti» ─────
const heading = (title, text) => html`<header class="titulo"><h2>${title}</h2><p class="subtitulo">${text}</p></header>`;
export const localSection = (props, context, invitation) => {
  const place = home(); if (context.editing || !state.home) return invitation(html`<div class="acciones"><button type="button" class="boton dorado" data-choose-place>${icon('lugar')}Elegir mi localidad</button><button type="button" class="enlace" data-skip-place>Ahora no</button></div>`);
  return place && html`<div class="cerca">${heading(props.near, placeLabel(place))}<div data-live></div><p class="ver-mas">${placeButton()}</p></div>`;
};
const visitCard = html`<a class="nota" href="#visitanos">${photo({ src: 'assets/fotos/chef-zocalo.webp', x: 38, y: 45 })}<h3 class="cartel">Visítanos</h3><p class="cercania">${icon('lugar')}En tu ciudad</p><p>Lo que sale del laboratorio se prueba en nuestras mesas del Centro Histórico.</p></a>`;
// Lo más cercano primero, con un platillo al frente si hay alguno.
const dishFirst = (items) => { const dish = items.find((item) => item.isDish); return dish ? [dish, ...items.filter((item) => item !== dish)] : items; };
const nearby = (place, sources) => dishFirst([
  ...(stateOf(place) === CAPITAL ? [{ ...closeness(place, { places: [{ id: CAPITAL, name: STATES[CAPITAL] }] }), card: visitCard }] : []),
  ...state.site.notes.filter((note) => !note.hidden).map((note) => ({ ...noteCloseness(place, note), card: noteCard(note) })),
  ...allRecipes().map((recipe) => ({ ...recipeCloseness(place, recipe), card: recipeCard(recipe), isDish: true })),
  ...sources.flatMap((source) => source.items.map((item) => ({ ...noteCloseness(place, item), card: articleCard({ source, item }) }))),
].filter((item) => item.score > 0).sort((a, b) => b.score - a.score));
export const mountLocalSection = async (root, props) => {
  const box = $('[data-live]', root); const place = home(); if (!box || !place) return;
  const sources = await visibleSources(); const found = nearby(place, sources).slice(0, props.amount);
  render(box, found.length ? html`<div class="fila-notas">${found.map((item) => item.card)}</div>` : emptyState(`Todavía no tenemos nada de ${place.name}`, 'Lo tuyo puede ser lo primero: comparte una receta o una investigación de tu tierra.', html`<a class="boton dorado" href="#comunidad/comparte">Compartir mi trabajo</a>`));
  connectArticles(box, sources);
};
