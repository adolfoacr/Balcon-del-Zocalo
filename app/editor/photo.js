// Encuadre de fotos: arrastrar para mover, pellizcar o deslizar para acercar, y ver el resultado en su recuadro real.
import { html, $, $$, render, openDialog, withBusy, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { photo, photoStyle, normalizeImage, compressImage, imageSource, LIBRARY } from '../lib/image.js';
import { service } from '../store.js';

export const uploadPhoto = async (file) => {
  if (!file?.type.startsWith('image/') && !/\.(heic|heif)$/i.test(file?.name ?? '')) throw new Error('Elige una foto en JPG, PNG o WebP.');
  return service.upload(await compressImage(file));
};
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const usedPhotos = (site) => { const found = new Set(); const walk = (value) => { if (Array.isArray(value)) value.forEach(walk); else if (value && typeof value === 'object') { if (typeof value.src === 'string' && value.src) found.add(value.src); Object.values(value).forEach(walk); } }; walk(site); return [...found]; };

// `ratio` es la proporción del lugar donde se ve la foto; así lo que se encuadra aquí es lo que se publica.
export const editPhoto = (initial, { ratio = 1.5, phoneRatio = 0, site, onChange }) => {
  const image = normalizeImage(initial); const original = { ...image };
  const library = [...new Set([...usedPhotos(site), ...LIBRARY])].filter(imageSource);
  return openDialog(html`<h2>Foto</h2><div class="encuadre"><div class="encuadre-zona"><div class="encuadre-marco ${ratio < 1 && 'vertical'}" style="aspect-ratio:${ratio}" tabindex="0" role="application" aria-label="Encuadre. Usa las flechas para mover la foto."></div><p class="suave" data-help></p>${phoneRatio > 0 && html`<div class="chips"><button type="button" class="chip" data-ratio="${ratio}" aria-pressed="true">${icon('computadora')}Computadora</button><button type="button" class="chip" data-ratio="${phoneRatio}" aria-pressed="false">${icon('telefono')}Teléfono</button></div>`}</div>
    <div class="encuadre-control"><label class="boton dorado subir">${icon('foto')}<span>Subir una foto</span><input type="file" accept="image/*" class="oculto-visual"></label>
      <fieldset class="interruptor"><legend>Ajuste</legend><label><input type="radio" name="fit" value="cover">Llenar el recuadro</label><label><input type="radio" name="fit" value="contain">Foto completa</label></fieldset>
      <label class="ed-campo" data-zoom>Acercar<input type="range" min="1" max="3" step="0.01"></label>
      <label class="ed-campo">Descripción para quien no puede verla<input name="alt" maxlength="200" placeholder="Qué se ve en la foto"></label>
      <div class="acciones"><button type="button" class="boton dorado" data-done>Usar esta foto</button><button type="button" class="enlace" data-center>Centrar</button>${original.src && html`<button type="button" class="enlace peligro" data-remove>Quitar foto</button>`}</div></div></div>
    <details class="biblioteca"><summary>Elegir de la biblioteca (${library.length})</summary><div>${library.map((source) => html`<button type="button" data-pick="${source}" aria-label="Usar esta foto">${photo({ src: source })}</button>`)}</div></details>`,
  { className: 'grande', onOpen: (dialog, close) => {
    const frame = $('.encuadre-marco', dialog); const zoom = $('input[type=range]', dialog); const alt = $('[name=alt]', dialog); alt.value = image.alt;
    let accepted = false;
    const draw = (rebuild = true) => {
      if (rebuild || !$('.foto', frame)) render(frame, photo(image, { eager: true, fallbackLabel: 'Sube una foto o elige una de la biblioteca' })); else $('.foto', frame).style.cssText = photoStyle(image);
      zoom.value = image.zoom; $('[data-zoom]', dialog).hidden = image.fit === 'contain' || !image.src; $(`[value=${image.fit}]`, dialog).checked = true;
      $('[data-help]', dialog).textContent = !image.src ? '' : image.fit === 'contain' ? 'La foto se ve entera y el espacio que sobra se llena con ella misma, desenfocada.' : 'Arrastra la foto para moverla. En la computadora también puedes acercar con la rueda.';
      onChange({ ...image });
    };
    // Cuánto sobra de foto en cada eje: sin sobrante no hay nada que mover, y arrastrar sigue el dedo a la misma velocidad.
    const slack = () => { const picture = $('img', frame); if (!picture?.naturalWidth) return null; const box = frame.getBoundingClientRect(); const scale = Math.max(box.width / picture.naturalWidth, box.height / picture.naturalHeight); return { x: picture.naturalWidth * scale * image.zoom - box.width, y: picture.naturalHeight * scale * image.zoom - box.height }; };
    const move = (dx, dy) => { const room = slack(); if (!room || image.fit === 'contain') return; if (room.x > 1) image.x = clamp(image.x - (dx / room.x) * 100, 0, 100); if (room.y > 1) image.y = clamp(image.y - (dy / room.y) * 100, 0, 100); draw(false); };
    const pointers = new Map(); let pinch = 0;
    frame.addEventListener('pointerdown', (event) => { if (!image.src) return; event.preventDefault(); frame.setPointerCapture(event.pointerId); pointers.set(event.pointerId, { x: event.clientX, y: event.clientY }); pinch = 0; frame.classList.add('moviendo'); });
    frame.addEventListener('pointermove', (event) => {
      const last = pointers.get(event.pointerId); if (!last) return; const now = { x: event.clientX, y: event.clientY }; pointers.set(event.pointerId, now);
      if (pointers.size === 1) { move(now.x - last.x, now.y - last.y); return; }
      const [a, b] = [...pointers.values()]; const distance = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) { image.zoom = clamp(image.zoom * (distance / pinch), 1, 3); draw(false); } pinch = distance;
    });
    const release = (event) => { pointers.delete(event.pointerId); pinch = 0; if (!pointers.size) frame.classList.remove('moviendo'); };
    frame.addEventListener('pointerup', release); frame.addEventListener('pointercancel', release);
    frame.addEventListener('wheel', (event) => { if (!image.src || image.fit === 'contain') return; event.preventDefault(); image.zoom = clamp(image.zoom * (event.deltaY < 0 ? 1.06 : 0.94), 1, 3); draw(false); }, { passive: false });
    frame.addEventListener('keydown', (event) => { const step = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }[event.key]; if (step) { event.preventDefault(); move(...step); } });
    zoom.addEventListener('input', () => { image.zoom = Number(zoom.value); draw(false); });
    alt.addEventListener('input', () => { image.alt = alt.value; onChange({ ...image }); });
    const place = (source) => { Object.assign(image, { src: source, x: 50, y: 50, zoom: 1 }); draw(); };
    const receive = (file) => file && withBusy($('.subir', dialog), async () => { const label = $('.subir span', dialog); label.textContent = 'Subiendo…'; try { place(await uploadPhoto(file)); toast('Foto lista. Ahora encuádrala.'); } finally { label.textContent = 'Subir otra foto'; } });
    $('input[type=file]', dialog).addEventListener('change', (event) => { receive(event.target.files[0]); event.target.value = ''; });
    dialog.addEventListener('dragover', (event) => event.preventDefault()); dialog.addEventListener('drop', (event) => { event.preventDefault(); receive(event.dataTransfer.files[0]); });
    $$('[name=fit]', dialog).forEach((input) => input.addEventListener('change', () => { image.fit = input.value; draw(); }));
    $$('[data-pick]', dialog).forEach((button) => button.addEventListener('click', () => { place(button.dataset.pick); dialog.scrollTo({ top: 0, behavior: 'smooth' }); }));
    $$('[data-ratio]', dialog).forEach((button) => button.addEventListener('click', () => { frame.style.aspectRatio = button.dataset.ratio; frame.classList.toggle('vertical', Number(button.dataset.ratio) < 1); $$('[data-ratio]', dialog).forEach((item) => item.setAttribute('aria-pressed', item === button)); }));
    $('[data-center]', dialog).addEventListener('click', () => { Object.assign(image, { x: 50, y: 50, zoom: 1 }); draw(); });
    $('[data-remove]', dialog)?.addEventListener('click', () => { image.src = ''; accepted = true; onChange({ ...image }); close(image); });
    $('[data-done]', dialog).addEventListener('click', () => { accepted = true; close(image); });
    dialog.addEventListener('close', () => { if (!accepted) onChange(original); });
    draw();
  } });
};
