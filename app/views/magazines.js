// Revistas de «En el Medio»: un carrusel por revista, con la foto arriba y la nota debajo.
import { html, $, $$, render, formatDate, timeAgo, openDialog, linkAttributes } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { photo } from '../lib/image.js';
import { carouselControls, startCarousel } from '../lib/carousel.js';
import { state, loadMedia } from '../store.js';
import { emptyState, skeleton } from './live.js';

const SECONDS = 6;
const isHealthy = (source) => source.status === 'ok';
const savedCopy = (source, url) => source.archive?.[url];
// Dirección que sí abre: la de la revista o, si está caída, su copia guardada en Internet Archive.
const openUrl = (source, url) => (isHealthy(source) ? url : savedCopy(source, url));
// Sin ninguna de las dos se abre una ficha con la nota, para no mandar a nadie a una página caída.
const articleLink = (source, item) => (openUrl(source, item.url) ? linkAttributes(openUrl(source, item.url)) : html`href="#medio" data-source="${source.id}" data-article="${item.id}"`);
const articlePhoto = (source, item) => photo({ src: item.image ?? '' }, { attributes: 'data-remote', remote: true, fallbackLabel: source.name });
// De una revista caída van primero las notas que se pueden leer completas.
const readableFirst = (source) => (isHealthy(source) ? source : { ...source, items: [...source.items].sort((a, b) => Boolean(savedCopy(source, b.url)) - Boolean(savedCopy(source, a.url))) });
// Varias revistas cortan su resumen a media frase.
const excerpt = (text) => (/[.…!?»”"]$/.test(text.trim()) ? text : `${text.trim()}…`);

const slide = (source, item, index) => {
  const canOpen = Boolean(openUrl(source, item.url)); const home = openUrl(source, source.home);
  return html`<div class="lamina ${index === 0 && 'activa'}" data-item="${item.id}" role="group" aria-roledescription="lámina" ${index > 0 && 'inert'}>
    <a class="revista-foto" ${articleLink(source, item)} tabindex="-1" aria-hidden="true">${articlePhoto(source, item)}</a>
    <div class="revista-texto"><time datetime="${item.publishedAt}">${formatDate(item.publishedAt)}</time><h3>${item.title}</h3>${item.excerpt && html`<p>${excerpt(item.excerpt)}</p>`}</div>
    <div class="revista-acciones"><a class="boton dorado" ${articleLink(source, item)}>${canOpen ? 'Leer la nota' : 'Ver resumen'}${icon(canOpen ? 'externo' : 'flecha')}</a>${home && html`<a class="boton linea" ${linkAttributes(home)}>Visita ${source.name}</a>`}</div></div>`;
};
const magazine = (source) => html`<article class="revista" data-revista="${source.name}" aria-label="${source.name}" aria-roledescription="carrusel"><p class="cinta">${source.name}</p>
  <div class="laminas">${source.items.map((item, index) => slide(source, item, index))}</div>
  <div class="revista-pie">${source.items.length > 1 && carouselControls(source.items.map((item) => item.title), { noun: 'notas' })}<span>${isHealthy(source) ? `Actualizado ${timeAgo(source.lastOkAt)}` : 'Su sitio está caído. Abrimos copias guardadas.'}</span></div></article>`;
const latestNote = ({ source, item }) => html`<a class="nota" data-revista="${source.name}" ${articleLink(source, item)}>${articlePhoto(source, item)}<p class="cinta">${source.name}</p><h3>${item.title}</h3></a>`;

const openSummary = (source, item) => {
  const search = `https://www.google.com/search?q=${encodeURIComponent(`${item.title} ${source.name}`)}`; const blog = savedCopy(source, source.home);
  openDialog(html`<p class="cinta">${source.name}</p><h2>${item.title}</h2>${item.excerpt && html`<p>${excerpt(item.excerpt)}</p>`}
  <p class="suave">El sitio de ${source.name} no respondió cuando lo revisamos, por eso no te mandamos directo. Puede que ya haya vuelto.</p>
  <div class="acciones"><a class="boton dorado" href="${search}" target="_blank" rel="noopener">Buscar la nota${icon('externo')}</a><a class="boton linea" href="${blog ?? source.home}" target="_blank" rel="noopener">${blog ? 'Ver el blog guardado' : `Intentar abrir ${source.name}`}</a></div>`);
};

const draw = async (box, props) => {
  render(box, skeleton(3));
  const media = await loadMedia();
  const sources = media.sources.filter((source) => source.items.length && !state.site.hiddenSources.includes(source.id)).sort((a, b) => isHealthy(b) - isHealthy(a)).map(readableFirst); // la que no responde, al final
  if (!sources.length) render(box, emptyState('Sin notas por ahora', 'Las revistas se revisan varias veces al día.'));
  else if (props.layout === 'completo') render(box, html`<div class="revistas">${sources.map(magazine)}</div>`);
  else render(box, html`<div class="fila-notas">${sources.map((source) => latestNote({ source, item: source.items[0] }))}</div><p class="ver-mas"><a href="#medio" class="ir">Ver las ${sources.length} revistas${icon('flecha')}</a></p>`);
  // Una foto que la revista bloquea o borra deja su lugar a la marca de la revista, nunca a un icono roto.
  $$('[data-remote] img', box).forEach((image) => image.addEventListener('error', () => { const frame = image.parentElement; frame.classList.add('foto-vacia'); render(frame, html`<b>${image.closest('[data-revista]').dataset.revista}</b>`); }));
  box.addEventListener('click', (event) => { const link = event.target.closest('[data-source]'); if (!link) return; event.preventDefault(); const source = sources.find((entry) => entry.id === link.dataset.source); openSummary(source, source.items.find((item) => item.id === link.dataset.article)); });
};
export const mountMedia = (root, props, context) => {
  let stops = []; let isGone = false;
  draw($('[data-live]', root), props).then(() => {
    if (isGone) return;
    // Cada revista lleva su propio ritmo para que no cambien todas al mismo tiempo.
    stops = $$('.revista', root).map((card, index) => startCarousel(card, { seconds: context.editing ? 0 : SECONDS + (index % 3) * 0.8, visible: 0.4, noun: 'notas' }));
  });
  return () => { isGone = true; stops.forEach((stop) => stop?.()); };
};
