// Carrusel: láminas que pasan solas y siguen al dedo o al ratón hacia los lados. Lo usan los banners y las revistas.
import { html, $, $$ } from './dom.js';

const SWIPE = 45; // píxeles que hay que arrastrar para cambiar de lámina
const SLOP = 8; // antes de esto todavía puede ser un toque o un desplazamiento de la página
const CLICK_AFTER_DRAG = 300; // milisegundos en los que un clic es el final del arrastre

// No se ven: son para quien usa teclado o lector de pantalla, que no puede deslizar. Aparecen solo al enfocarlos con el teclado.
export const carouselControls = (noun = 'foto') => html`<div class="controles-teclado"><button type="button" data-move="-1">Ver la ${noun} anterior</button><button type="button" data-move="1">Ver la ${noun} siguiente</button></div>`;

// `seconds` en 0 no avanza sola. `visible` es la parte del carrusel que debe verse para que avance.
export const startCarousel = (root, { stage = root, seconds = 0, visible = 0 } = {}) => {
  const slides = $$('.lamina', root);
  if (slides.length < 2) return undefined;
  let current = 0; let timer = null; let inView = false; let hovered = false;
  let drag = null; let draggedAt = -Infinity;
  const at = (index) => (index + slides.length) % slides.length;
  // Las fotos esperan fuera del recuadro: las de los lados se piden antes de que les toque.
  const preload = () => [1, -1].forEach((side) => { const image = $('img', slides[at(current + side)]); if (image) image.loading = 'eager'; });
  const show = (next, direction = 1) => {
    const previous = current; current = at(next);
    if (previous === current) return;
    stage.style.setProperty('--sentido', direction);
    slides.forEach((slide) => slide.classList.toggle('sale', false)); void stage.offsetWidth; // coloca la lámina nueva de su lado antes de moverla
    slides.forEach((slide, index) => { slide.classList.toggle('asoma', false); slide.classList.toggle('activa', index === current); slide.classList.toggle('sale', index === previous); slide.toggleAttribute('inert', index !== current); });
    preload();
  };
  // Espera mientras el dedo o el ratón están encima, y mientras alguien la recorre con el teclado: perdería el enlace en el que está.
  const advance = () => { if (!document.hidden && !$(':focus-visible', root)) show(current + 1); };
  const schedule = () => { clearInterval(timer); if (seconds > 0 && inView && !hovered && !drag) timer = setInterval(advance, seconds * 1000); };

  const follow = (distance) => {
    const direction = distance < 0 ? 1 : -1;
    stage.classList.add('arrastra'); stage.style.setProperty('--sentido', direction); stage.style.setProperty('--arrastre', `${distance}px`);
    slides.forEach((slide, index) => { slide.classList.toggle('sale', false); slide.classList.toggle('asoma', index === at(current + direction)); });
  };
  const release = (distance) => {
    if (Math.abs(distance) > SWIPE) { const direction = distance < 0 ? 1 : -1; show(current + direction, direction); }
    stage.classList.toggle('arrastra', false); stage.style.setProperty('--arrastre', '0px');
  };
  root.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('[contenteditable]')) return;
    drag = { x: event.clientX, y: event.clientY, moving: false }; schedule();
  });
  root.addEventListener('pointermove', (event) => {
    if (!drag || !event.isPrimary) return;
    const distance = event.clientX - drag.x;
    if (!drag.moving && Math.abs(distance) > SLOP && Math.abs(distance) > Math.abs(event.clientY - drag.y)) { drag.moving = true; root.setPointerCapture(event.pointerId); }
    if (drag.moving) follow(distance);
  });
  const end = (event) => {
    if (!drag || !event.isPrimary) return;
    if (drag.moving) { release(event.type === 'pointerup' ? event.clientX - drag.x : 0); draggedAt = event.timeStamp; }
    drag = null; schedule(); // la lámina elegida se queda su tiempo completo
  };
  ['pointerup', 'pointercancel'].forEach((type) => root.addEventListener(type, end));
  root.addEventListener('dragstart', (event) => event.preventDefault()); // el navegador se llevaría la foto o el enlace
  root.addEventListener('click', (event) => { if (event.timeStamp - draggedAt < CLICK_AFTER_DRAG) { event.preventDefault(); event.stopPropagation(); } }, true);
  root.addEventListener('click', (event) => { const move = event.target.closest('[data-move]'); if (move) { show(current + Number(move.dataset.move), Number(move.dataset.move)); schedule(); } });
  root.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') { hovered = true; schedule(); } });
  root.addEventListener('pointerleave', (event) => { hovered = false; if (drag && !drag.moving) end(event); else schedule(); });
  const watcher = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting && entry.intersectionRatio >= visible; if (inView) preload(); schedule(); }, { threshold: visible }); watcher.observe(root);
  root.showSlide = (id) => show(Math.max(0, slides.findIndex((slide) => slide.dataset.item === id)));
  return () => { clearInterval(timer); watcher.disconnect(); };
};
