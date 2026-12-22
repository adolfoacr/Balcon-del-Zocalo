// Planes y canje de regalos. Solo existe en la web: en iPhone se usa la compra de Apple.
import { html, $, render, money, withBusy, formatDate, formValues, openDialog, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { service, state, loadAccount } from '../store.js';
import { REDEEM_REASONS } from '../services/errors.js';
import { loadInto, requireAccount } from './live.js';

export const buy = async (productId) => {
  if (!await requireAccount('Tu compra queda guardada en tu cuenta.')) return;
  const { url } = await service.pay('checkout', productId);
  if (service.isDemo) { await loadAccount(); toast('Pago simulado: en la app real aquí se abre Stripe'); location.href = url; } else location.assign(url);
};
const PERIOD = { year: 'al año', month: 'al mes', item: 'un solo pago' };
const planCard = (product) => html`<article class="plan" data-tipo="${product.kind}"><h3>${product.name}</h3><p class="precio">${product.price_cents ? html`<strong>${money(product.price_cents, product.currency)}</strong> ${PERIOD[product.kind]}` : html`<strong>Muy pronto</strong>`}</p><p>${product.description}</p><button type="button" class="boton ${product.kind === 'year' ? 'dorado' : 'linea'}" data-buy="${product.id}" ${!product.price_cents && 'disabled'}>${product.price_cents ? (product.kind === 'item' ? 'Comprar' : 'Suscribirme') : 'Todavía sin precio'}</button></article>`;

export const plansPage = {
  title: () => 'Suscripción',
  render: () => html`<div class="ancho pagina"><header class="titulo"><h1>Suscripción</h1><div class="bajada"><p>La mayor parte de la app es gratis. La suscripción abre las recetas reservadas y la descarga del libro.</p></div></header><div data-plans></div>
    <p class="regalo-linea">${icon('regalo')}<span>¿Tienes un código de regalo?</span> <a href="#canjear">Canjéalo aquí</a></p><p class="suave">Puedes cancelar cuando quieras desde Mi cuenta y conservas el acceso hasta el final del periodo. Consulta los <a href="#terminos">términos</a>.</p></div>`,
  mount: (root) => {
    const box = $('[data-plans]', root);
    loadInto(box, () => service.rpc('list_products'), (products) => html`<div class="planes">${products.filter((product) => product.active).map(planCard)}</div>`);
    box.addEventListener('click', (event) => { const button = event.target.closest('[data-buy]'); if (button) withBusy(button, () => buy(button.dataset.buy)); });
  },
};

const benefitText = (gift) => ({
  suscripcion: `Tienes suscripción gratis hasta el ${formatDate(gift.expires_at)}.`, porcentaje: `Tienes ${gift.amount} % de descuento. Se aplica solo cuando pagues.`,
  monto: `Tienes ${money(gift.amount)} de descuento. Se aplica solo cuando pagues.`, articulo: 'El artículo ya está en tu cuenta.',
}[gift.benefit]);
export const redeemPage = {
  title: () => 'Canjear regalo',
  render: ([code]) => html`<div class="ancho pagina angosta"><header class="titulo"><h1>Canjear un regalo</h1><div class="bajada"><p>Escanea tu QR o escribe el código. Cada código funciona una sola vez y queda ligado a tu cuenta.</p></div></header>
    <form class="formulario tarjeta-suelta"><label>Código<input name="code" value="${decodeURIComponent(code ?? '')}" required minlength="16" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX" class="codigo"></label><div class="acciones"><button class="boton dorado">Canjear</button><button type="button" class="boton linea" data-scan>${icon('qr')}Escanear QR</button></div><div data-result aria-live="polite"></div></form></div>`,
  mount: (root) => {
    const form = $('form', root); const result = $('[data-result]', root);
    form.addEventListener('submit', (event) => { event.preventDefault(); withBusy($('.boton', form), async () => {
      if (!await requireAccount('El regalo se guarda en tu cuenta. Crea una o entra y volverás a este código.')) return;
      const gift = await service.rpc('redeem_offer', { p_code: formValues(form).code });
      if (!gift.ok) { render(result, html`<p class="error">${REDEEM_REASONS[gift.reason] ?? 'No pudimos canjear este código.'}</p>`); return; }
      await loadAccount(); form.reset();
      render(result, html`<div class="exito">${icon('regalo')}<h2>${gift.name}</h2><p>${benefitText(gift)}</p>${gift.message && html`<p>${gift.message}</p>`}<a class="boton dorado" href="${['suscripcion', 'articulo'].includes(gift.benefit) ? '#recetario' : '#planes'}">${['suscripcion', 'articulo'].includes(gift.benefit) ? 'Ir al recetario' : 'Ver planes'}</a></div>`);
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
export const hasSubscription = () => Boolean(state.account?.subscribed);
