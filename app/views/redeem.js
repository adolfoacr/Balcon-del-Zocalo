// Canje de códigos de descuento. Mientras no haya dónde usarlos, la página explica que todo el contenido ya es gratis.
import { html, $, render, money, withBusy, formValues, openDialog, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { service, loadAccount } from '../store.js';
import { REDEEM_REASONS } from '../services/errors.js';
import { config } from '../config.js';
import { requireAccount } from './live.js';

const ALL_FREE = 'Las recetas y el libro ya son gratis para todos.';
const freeNotice = () => html`<div class="ancho pagina angosta"><header class="titulo"><h1>Ya no necesitas un código</h1><div class="bajada"><p>${ALL_FREE} No hace falta canjear nada.</p></div></header><div class="acciones"><a class="boton dorado" href="#recetario">Ir al recetario</a><a class="boton linea" href="#libro">Ver el libro</a></div></div>`;
// Quedan códigos repartidos que regalaban una suscripción o el libro.
const benefitText = (gift) => ({ porcentaje: `Tienes ${gift.amount} % de descuento. Se aplica automáticamente al pagar.`, monto: `Tienes ${money(gift.amount)} de descuento. Se aplica automáticamente al pagar.` }[gift.benefit] ?? ALL_FREE);
const typedCode = (code = '') => { try { return decodeURIComponent(code); } catch { return code; } };
export const redeemPage = {
  title: () => 'Canjear un código',
  render: ([code]) => (!config.features.offers ? freeNotice() : html`<div class="ancho pagina angosta"><header class="titulo"><h1>Canjear un código</h1><div class="bajada"><p>Escanea tu QR o escribe el código. Cada código funciona una sola vez y queda ligado a tu cuenta.</p></div></header>
    <form class="formulario tarjeta-suelta"><label>Código<input name="code" value="${typedCode(code)}" required minlength="16" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX" class="codigo"></label><div class="acciones"><button class="boton dorado">Canjear</button><button type="button" class="boton linea" data-scan>${icon('qr')}Escanear QR</button></div><div data-result aria-live="polite"></div></form></div>`),
  mount: (root) => {
    if (!config.features.offers) return;
    const form = $('form', root); const result = $('[data-result]', root);
    form.addEventListener('submit', (event) => { event.preventDefault(); withBusy($('.boton', form), async () => {
      history.replaceState(null, '', `#canjear/${encodeURIComponent(formValues(form).code.trim())}`); // al volver de crear la cuenta, el código sigue aquí
      if (!await requireAccount('El descuento se guarda en tu cuenta. Crea una o entra y volverás a este código.')) return;
      const gift = await service.rpc('redeem_offer', { p_code: formValues(form).code });
      if (!gift.ok) { render(result, html`<p class="error">${REDEEM_REASONS[gift.reason] ?? 'No pudimos canjear este código.'}</p>`); return; }
      await loadAccount(); form.reset();
      render(result, html`<div class="exito">${icon('regalo')}<h2>${gift.name}</h2><p>${benefitText(gift)}</p>${gift.message && html`<p>${gift.message}</p>`}<a class="boton dorado" href="#cuenta">Ver mis descuentos</a></div>`);
    }); });
    $('[data-scan]', root).addEventListener('click', async () => { const text = await scanCode(); if (text) { form.elements.code.value = text; form.requestSubmit(); } });
  },
};
const readCode = (text) => { const match = String(text).match(/canjear\/([A-Z0-9-]{16,40})/i); return match?.[1] ?? (/^[A-Z0-9-]{16,40}$/i.test(text) ? text : null); };
const scanCode = async () => {
  let stream; try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch { toast('No pudimos abrir la cámara. Permite su uso o escribe el código.', 'error'); return null; }
  const decode = 'BarcodeDetector' in globalThis ? await (async () => { const detector = new BarcodeDetector({ formats: ['qr_code'] }); return async (canvas) => (await detector.detect(canvas))[0]?.rawValue; })() : await (async () => { await new Promise((resolve, reject) => { if (globalThis.jsQR) return resolve(); const script = Object.assign(document.createElement('script'), { src: 'vendor/jsqr.js', onload: resolve, onerror: reject }); document.head.append(script); }); return async (canvas) => { const { width, height } = canvas; return globalThis.jsQR(canvas.getContext('2d').getImageData(0, 0, width, height).data, width, height)?.data; }; })();
  let timer; const result = await openDialog(html`<h2>Apunta al QR</h2><video class="visor" playsinline muted></video>`, { className: 'chica', onOpen: async (dialog, close) => {
    const video = $('video', dialog); video.srcObject = stream; await video.play(); const canvas = document.createElement('canvas');
    timer = setInterval(async () => { if (!video.videoWidth) return; const scale = Math.min(1, 640 / video.videoWidth); canvas.width = video.videoWidth * scale; canvas.height = video.videoHeight * scale; canvas.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0, canvas.width, canvas.height); const code = readCode(await decode(canvas).catch(() => null) ?? ''); if (code) close(code); }, 250);
  } });
  clearInterval(timer); stream.getTracks().forEach((track) => track.stop()); return result;
};
