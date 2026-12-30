// Libro: portada, lectura en línea y descarga del PDF.
import { html, $, render, withBusy, toast, downloadFile } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { photo } from '../lib/image.js';
import { state, allRecipes } from '../store.js';

export const mountBook = (box) => {
  const { book } = state.site;
  render(box, html`<div class="libro"><div class="libro-portada" data-campo-foto="book.cover">${photo(book.cover, { eager: true })}</div><div><h1>El libro</h1><p class="subtitulo" data-campo="book.title">${book.title}</p><p class="bajada" data-campo="book.text">${book.text}</p><div class="acciones">
    ${book.readOnline && html`<a class="boton dorado" href="#libro/leer">${icon('libro')}Leer en línea</a>`}<button type="button" class="boton linea" data-download>${icon('descargar')}Descargar PDF</button></div><p class="suave">Es gratis y no necesitas cuenta.</p></div></div>`);
  $('[data-download]', box).addEventListener('click', (event) => withBusy(event.currentTarget, async () => {
    const file = await fetch(book.pdf).catch(() => null); if (!file?.ok) throw new Error('No pudimos descargar el libro. Revisa tu conexión y vuelve a intentar.');
    if (await downloadFile('Del descarte al descubrimiento.pdf', await file.blob())) toast('Descarga lista');
  }));
};

const RENDER_SCALE_LIMIT = 2;
const exitOf = (sheet) => { const recipe = sheet && allRecipes().find((item) => item.bookPage === Number(sheet)); return recipe ? `#recetario/${recipe.id}` : '#libro'; };
export const readerPage = {
  title: () => 'Leer el libro',
  // Con número de página (#libro/leer/157) abre ahí, y al cerrar vuelve a la receta de esa página.
  render: ([, sheet]) => html`<div class="lector"><h1 class="oculto-visual">El libro</h1><header><a class="redondo" href="${exitOf(sheet)}" aria-label="Cerrar el lector">${icon('cerrar')}</a><p data-count aria-live="polite">Abriendo el libro…</p><label><span class="oculto-visual">Ir a la página</span><input type="range" min="1" max="1" value="1" disabled></label></header><div class="lector-hoja"><button type="button" class="redondo" data-step="-1" aria-label="Página anterior">${icon('atras')}</button><canvas aria-label="Página del libro"></canvas><button type="button" class="redondo" data-step="1" aria-label="Página siguiente">${icon('flecha')}</button></div></div>`,
  mount: (root, [, sheetAsked]) => {
    const canvas = $('canvas', root); const slider = $('input', root); const count = $('[data-count]', root); const sheet = $('.lector-hoja', root);
    let book = null; let page = Number(sheetAsked) || Number(sessionStorage.getItem('balcon-pagina')) || 1; let drawing = null; let draws = 0; let closed = false;
    const draw = async () => {
      if (!book || closed) return;
      const turn = draws += 1; drawing?.cancel(); const current = await book.getPage(page); if (turn !== draws || closed) return; // ya se pidió otra página
      const base = current.getViewport({ scale: 1 });
      const fit = Math.min((sheet.clientWidth - 16) / base.width, (sheet.clientHeight - 16) / base.height); const density = Math.min(devicePixelRatio, RENDER_SCALE_LIMIT);
      const view = current.getViewport({ scale: fit * density }); canvas.width = view.width; canvas.height = view.height; canvas.style.width = `${view.width / density}px`; canvas.style.height = `${view.height / density}px`;
      count.textContent = `Página ${page} de ${book.numPages}`; slider.value = page; if (!sheetAsked) sessionStorage.setItem('balcon-pagina', page); // asomarse desde una receta no pierde la página en la que iba
      drawing = current.render({ canvasContext: canvas.getContext('2d'), viewport: view }); await drawing.promise.catch(() => null);
    };
    const go = (next) => { if (!book) return; page = Math.min(book.numPages, Math.max(1, next)); draw(); };
    const onKey = (event) => { if (event.key === 'ArrowRight') go(page + 1); if (event.key === 'ArrowLeft') go(page - 1); if (event.key === 'Escape') location.hash = exitOf(sheetAsked); };
    root.addEventListener('click', (event) => { const step = event.target.closest('[data-step]'); if (step) go(page + Number(step.dataset.step)); });
    slider.addEventListener('input', () => go(Number(slider.value)));
    let startX = 0; sheet.addEventListener('touchstart', (event) => { startX = event.touches.length > 1 || visualViewport?.scale > 1.1 ? null : event.touches[0].clientX; }, { passive: true }); // con la hoja ampliada, el dedo la mueve
    sheet.addEventListener('touchend', (event) => { if (startX === null) return; const move = event.changedTouches[0].clientX - startX; if (Math.abs(move) > 50) go(page + (move < 0 ? 1 : -1)); });
    document.addEventListener('keydown', onKey); addEventListener('resize', draw);
    (async () => {
      try {
        const pdf = await import('../../vendor/pdfjs/pdf.min.mjs'); const base = new URL('../../vendor/pdfjs/', import.meta.url).href;
        pdf.GlobalWorkerOptions.workerSrc = `${base}pdf.worker.min.mjs`;
        book = await pdf.getDocument({ url: state.site.book.pdf, standardFontDataUrl: `${base}standard_fonts/` }).promise;
        slider.max = book.numPages; slider.disabled = false; page = Math.min(Math.max(1, Math.trunc(page)), book.numPages); await draw();
      } catch (error) { console.error(error); count.textContent = 'No pudimos abrir el libro. Revisa tu conexión y vuelve a intentar.'; }
    })();
    return () => { closed = true; document.removeEventListener('keydown', onKey); removeEventListener('resize', draw); book?.destroy(); };
  },
};
