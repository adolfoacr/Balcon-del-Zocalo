// Barra inferior del teléfono: todas las secciones en una tira que se desliza a los lados.
import { html, $, $$, render } from './lib/dom.js';
import { icon } from './lib/icons.js';

const EDGE = 4; // píxeles de margen para considerar que la tira llegó a la orilla
const strip = () => $('#barra-telefono > div');

// El borde se desvanece solo del lado donde hay más secciones.
const showEdges = () => {
  const { scrollLeft, scrollWidth, clientWidth, classList } = strip();
  classList.toggle('sigue-izquierda', scrollLeft > EDGE);
  classList.toggle('sigue-derecha', scrollWidth - clientWidth - scrollLeft > EDGE);
};
const createStrip = () => {
  render($('#barra-telefono'), html`<div></div>`);
  strip().addEventListener('scroll', showEdges, { passive: true }); addEventListener('resize', showEdges);
};

export const drawPhoneBar = (items) => {
  if (!strip()) createStrip();
  const position = strip().scrollLeft;
  render(strip(), html`${items.map((item) => html`<a href="#${item.id}" data-nav="${item.id}">${icon(item.icon)}<span>${item.label}</span></a>`)}`);
  strip().scrollLeft = position; showEdges();
};

// Marca la sección abierta en todos los menús y desliza la barra hasta dejarla a la vista.
export const markCurrent = (page) => {
  $$('[data-nav]').forEach((link) => { if (link.dataset.nav === page) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); });
  const bar = strip(); const current = bar && $('[aria-current]', bar); if (!current) return;
  const isFirstTime = !('lista' in bar.dataset); bar.dataset.lista = '';
  const isStill = isFirstTime || matchMedia('(prefers-reduced-motion: reduce)').matches;
  bar.scrollTo({ left: current.offsetLeft - (bar.clientWidth - current.offsetWidth) / 2, behavior: isStill ? 'instant' : 'smooth' });
};
