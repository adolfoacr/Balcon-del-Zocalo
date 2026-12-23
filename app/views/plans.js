// Planes, para la web (Stripe) y para el iPhone (compra de Apple). El canje de regalos solo existe en la web.
import { html, $, render, money, withBusy, formatDate, formValues, openDialog, toast } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { service, state, loadAccount } from '../store.js';
import { REDEEM_REASONS } from '../services/errors.js';
import { applePrices, alreadyOwns, buyWithApple, paidSubscription, restoreApple, redeemAppleCode } from '../services/apple.js';
import { config } from '../config.js';
import { loadInto, requireAccount } from './live.js';

export const buy = async (productId) => {
  if (!await requireAccount('Tu compra queda guardada en tu cuenta.')) return;
  if (config.features.apple) {
    const product = (await service.rpc('list_products')).find((item) => item.id === productId);
    if (await buyWithApple(product, toast)) { toast('Listo. Tu compra ya está en tu cuenta.'); dispatchEvent(new Event('sesion')); }
    return;
  }
  const { url } = await service.pay('checkout', productId);
  if (service.isDemo) { await loadAccount(); toast('Pago simulado: en la app real aquí se abre Stripe'); location.href = url; } else location.assign(url);
};
// La ley pide decir junto al botón cuánto, cada cuándo y en qué fecha se cobra (art. 76 Bis, fracción VIII).
const RENEWAL = { year: 'Se cobra hoy y cada año en esta fecha, hasta que la canceles.', month: 'Se cobra hoy y cada mes en esta fecha, hasta que la canceles.' };
const PERIOD = { year: 'al año', month: 'al mes', item: 'un solo pago' };
const planCard = (product) => html`<article class="plan" data-tipo="${product.kind}"><h3 class="cartel">${product.name}</h3><p class="precio">${product.price_cents ? html`<strong>${money(product.price_cents, product.currency)}</strong> ${PERIOD[product.kind]}` : html`<strong>Muy pronto</strong>`}</p><p>${product.description}</p>${product.price_cents && RENEWAL[product.kind] && html`<p>${RENEWAL[product.kind]}</p>`}<button type="button" class="boton ${product.kind === 'year' ? 'dorado' : 'linea'}" data-buy="${product.id}" ${!product.price_cents && 'disabled'}>${product.price_cents ? (product.kind === 'item' ? 'Comprar' : 'Suscribirme') : 'Todavía sin precio'}</button></article>`;

// En el iPhone el precio lo dice la App Store, en la moneda de cada país. Sin él, el producto todavía no está a la venta.
const APPLE_PERIOD = { year: 'cada año', month: 'cada mes', item: 'un solo pago' };
const appleCard = (product, price) => { const owned = alreadyOwns(product); return html`<article class="plan" data-tipo="${product.kind}"><h3 class="cartel">${product.name}</h3><p class="precio">${price ? html`<strong>${price}</strong> ${APPLE_PERIOD[product.kind]}` : html`<strong>Muy pronto</strong>`}</p><p>${product.description}</p><button type="button" class="boton ${product.kind === 'year' ? 'dorado' : 'linea'}" data-buy="${product.id}" ${(owned || !price) && 'disabled'}>${owned ? 'Ya lo tienes' : !price ? 'Todavía no disponible' : product.kind === 'item' ? 'Comprar' : 'Suscribirme'}</button></article>`; };
const APPLE_TERMS = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const applePlansPage = {
  title: () => 'Suscripción',
  render: () => html`<div class="ancho pagina"><header class="titulo"><h1>Suscripción</h1><div class="bajada"><p>La mayor parte de la app es gratis. La suscripción abre las recetas reservadas y la descarga del libro, aquí y en la web.</p></div></header><div data-plans></div>
    <div class="acciones"><button type="button" class="boton linea" data-restore>Restaurar compras</button><button type="button" class="boton linea" data-apple-code>Usar código de App Store</button></div>
    <p class="suave">El cobro se hace a tu cuenta de Apple al confirmar. La suscripción se renueva sola al mismo precio, salvo que la canceles al menos 24 horas antes de que termine el periodo. Se cancela en Ajustes, tu nombre, Suscripciones. Consulta los <a href="#terminos">términos</a>, el <a href="#privacidad">aviso de privacidad</a> y el <a href="${APPLE_TERMS}" target="_blank" rel="noopener">contrato de licencia de Apple</a>.</p></div>`,
  mount: (root) => {
    const box = $('[data-plans]', root);
    loadInto(box, async () => { const products = (await service.rpc('list_products')).filter((product) => product.active && product.apple_product_id); return { products, prices: await applePrices(products) }; },
      ({ products, prices }) => html`${paidSubscription() && html`<p class="listo">${icon('listo')}<span>Tu suscripción está activa. La administras desde <a href="#cuenta">Mi cuenta</a>.</span></p>`}<div class="planes">${products.map((product) => appleCard(product, prices.get(product.apple_product_id)))}</div>`);
    root.addEventListener('click', (event) => {
      const button = event.target.closest('button'); if (!button) return;
      if (button.dataset.buy) withBusy(button, () => buy(button.dataset.buy));
      if ('restore' in button.dataset) withBusy(button, restorePurchases);
      if ('appleCode' in button.dataset) withBusy(button, async () => { if (await requireAccount('Lo que abra el código queda guardado en tu cuenta.')) await redeemAppleCode(); });
    });
  },
};
export const restorePurchases = async () => { if (!await requireAccount('Entra con tu cuenta para guardar en ella tus compras.')) return; const message = await restoreApple(); if (message) toast(message); };

const webPlansPage = {
  title: () => 'Suscripción',
  render: () => html`<div class="ancho pagina"><header class="titulo"><h1>Suscripción</h1><div class="bajada"><p>La mayor parte de la app es gratis. La suscripción abre las recetas reservadas y la descarga del libro.</p></div></header><div data-plans></div>
    <p class="regalo-linea">${icon('regalo')}<span>¿Tienes un código de regalo?</span> <a href="#canjear">Canjéalo aquí</a></p><p class="suave">Los precios son totales, con impuestos. Al tocar «Suscribirme» aceptas los cobros automáticos y los <a href="#terminos">términos</a>. Te avisamos por correo al menos cinco días antes de cada renovación. Puedes cancelar cuando quieras desde Mi cuenta, sin costo, y conservas el acceso hasta el final del periodo. Consulta también el <a href="#privacidad">aviso de privacidad</a>.</p></div>`,
  mount: (root) => {
    const box = $('[data-plans]', root);
    loadInto(box, () => service.rpc('list_products'), (products) => html`<div class="planes">${products.filter((product) => product.active).map(planCard)}</div>`);
    box.addEventListener('click', (event) => { const button = event.target.closest('[data-buy]'); if (button) withBusy(button, () => buy(button.dataset.buy)); });
  },
};

export const plansPage = config.features.apple ? applePlansPage : webPlansPage;

const benefitText = (gift) => ({
  suscripcion: `Tienes suscripción gratis hasta el ${formatDate(gift.expires_at)}.`, porcentaje: `Tienes ${gift.amount} % de descuento. Se aplica automáticamente al pagar.`,
  monto: `Tienes ${money(gift.amount)} de descuento. Se aplica automáticamente al pagar.`, articulo: 'El artículo ya está en tu cuenta.',
}[gift.benefit]);
const typedCode = (code = '') => { try { return decodeURIComponent(code); } catch { return code; } };
export const redeemPage = {
  title: () => 'Canjear regalo',
  render: ([code]) => html`<div class="ancho pagina angosta"><header class="titulo"><h1>Canjear un regalo</h1><div class="bajada"><p>Escanea tu QR o escribe el código. Cada código funciona una sola vez y queda ligado a tu cuenta.</p></div></header>
    <form class="formulario tarjeta-suelta"><label>Código<input name="code" value="${typedCode(code)}" required minlength="16" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXX-XXXXX-XXXXX-XXXXX" class="codigo"></label><div class="acciones"><button class="boton dorado">Canjear</button><button type="button" class="boton linea" data-scan>${icon('qr')}Escanear QR</button></div><div data-result aria-live="polite"></div></form></div>`,
  mount: (root) => {
    const form = $('form', root); const result = $('[data-result]', root);
    form.addEventListener('submit', (event) => { event.preventDefault(); withBusy($('.boton', form), async () => {
      history.replaceState(null, '', `#canjear/${encodeURIComponent(formValues(form).code.trim())}`); // al volver de crear la cuenta, el código sigue aquí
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
