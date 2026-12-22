// Carrusel: láminas que pasan solas, se deslizan con el dedo y se pueden detener. Lo usan los banners y las revistas.
import { html, $, $$, render } from './dom.js';
import { icon } from './icons.js';

const SWIPE = 45; // píxeles que debe recorrer el dedo para cambiar de lámina

export const carouselControls = (titles, { noun = 'fotos', turnsAlone = true } = {}) => html`<div class="puntos"><button type="button" class="flecha" data-move="-1" aria-label="Anterior">${icon('atras')}</button>${titles.map((title, index) => html`<button type="button" class="punto" data-slide="${index}" aria-current="${index === 0}" aria-label="Lámina ${index + 1}: ${title}"></button>`)}<button type="button" class="flecha" data-move="1" aria-label="Siguiente">${icon('flecha')}</button>${turnsAlone && html`<button type="button" class="flecha" data-pause aria-label="Detener el cambio de ${noun}">${icon('pausa')}</button>`}</div>`;

// `seconds` en 0 no avanza sola. `visible` es la parte del carrusel que debe verse para que avance.
export const startCarousel = (root, { stage = root, seconds = 0, visible = 0, noun = 'fotos' } = {}) => {
  const slides = $$('.lamina', root);
  if (slides.length < 2) return undefined;
  const pause = $('[data-pause]', root);
  let current = 0; let timer = null; let inView = false; let hovered = false; let paused = false;
  // Las fotos esperan fuera del recuadro: la que sigue se pide antes de que le toque.
  const preload = () => { const image = $('img', slides[(current + 1) % slides.length]); if (image) image.loading = 'eager'; };
  const show = (next, direction = 1) => {
    const previous = current; current = (next + slides.length) % slides.length;
    if (previous === current) return;
    stage.style.setProperty('--sentido', direction);
    slides.forEach((slide) => slide.classList.toggle('sale', false)); void stage.offsetWidth; // coloca la lámina nueva de su lado antes de moverla
    slides.forEach((slide, index) => { slide.classList.toggle('activa', index === current); slide.classList.toggle('sale', index === previous); slide.toggleAttribute('inert', index !== current); });
    $$('[data-slide]', root).forEach((dot, index) => dot.setAttribute('aria-current', index === current));
    preload();
  };
  // No avanza mientras alguien recorre la lámina con el teclado: perdería el enlace en el que está.
  const advance = () => { if (!document.hidden && !$('.lamina.activa :focus-visible', root)) show(current + 1); };
  const schedule = () => { clearInterval(timer); if (seconds > 0 && inView && !hovered && !paused) timer = setInterval(advance, seconds * 1000); };
  // Al moverla a mano se queda el tiempo completo en la lámina elegida y después sigue sola.
  const goTo = (next, direction) => { show(next, direction); schedule(); };
  const togglePause = () => { paused = !paused; pause.setAttribute('aria-label', `${paused ? 'Seguir cambiando las' : 'Detener el cambio de'} ${noun}`); render(pause, icon(paused ? 'reproducir' : 'pausa')); schedule(); };
  root.addEventListener('click', (event) => {
    const dot = event.target.closest('[data-slide]'); const arrow = event.target.closest('[data-move]');
    if (dot) goTo(Number(dot.dataset.slide), Number(dot.dataset.slide) < current ? -1 : 1);
    else if (arrow) goTo(current + Number(arrow.dataset.move), Number(arrow.dataset.move));
    else if (event.target.closest('[data-pause]')) togglePause();
  });
  let startX = null;
  root.addEventListener('pointerdown', (event) => { startX = event.pointerType === 'touch' ? event.clientX : null; });
  root.addEventListener('pointerup', (event) => { if (startX !== null && Math.abs(event.clientX - startX) > SWIPE) { const direction = event.clientX < startX ? 1 : -1; goTo(current + direction, direction); } startX = null; });
  root.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') { hovered = true; schedule(); } });
  root.addEventListener('pointerleave', () => { hovered = false; schedule(); });
  const watcher = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting && entry.intersectionRatio >= visible; if (inView) preload(); schedule(); }, { threshold: visible }); watcher.observe(root);
  root.showSlide = (id) => show(Math.max(0, slides.findIndex((slide) => slide.dataset.item === id)));
  return () => { clearInterval(timer); watcher.disconnect(); };
};
