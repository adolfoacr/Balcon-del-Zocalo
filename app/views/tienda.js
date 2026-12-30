// Tienda: catálogo con filtros, ficha de cada pieza, carrito, regreso del pago y pedidos.
// Solo productos físicos, que Apple y Google piden cobrar fuera de sus tiendas: por eso se paga con Stripe en todas las versiones.
import { html, $, $$, render, lines, money, formatDate, debounce, withBusy, toast, copyText } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { photo } from '../lib/image.js';
import { service, state } from '../store.js';
import { appURL } from '../config.js';
import { cart, MAX_PER_PIECE } from '../cart.js';
import { emptyState, loadInto, requireAccount } from './live.js';
import { shortNotice } from './legal.js';

// ───── Catálogo ─────
const FRESH_FOR = 60_000;
let catalog = null; let loadedAt = 0;
// Entre una pantalla y otra se reutiliza un minuto; el carrito siempre pide el más reciente.
const loadCatalog = async ({ latest = false } = {}) => {
  if (latest || !catalog || Date.now() - loadedAt > FRESH_FOR) { catalog = await service.rpc('shop_catalog'); loadedAt = Date.now(); }
  return catalog;
};
// Lo leído se conserva para la pantalla abierta; la siguiente pide uno nuevo.
export const forgetCatalog = () => { loadedAt = 0; };
addEventListener('sesion', forgetCatalog); // un administrador también recibe piezas ocultas: al salir no deben seguir a la vista

const isSoldOut = (product) => product.available === 0;
const limitOf = (product) => Math.min(product.available ?? MAX_PER_PIECE, MAX_PER_PIECE);
const FEW = 3;
const availability = (product) => (isSoldOut(product) ? 'Agotado' : product.available !== null && product.available <= FEW ? `${product.available === 1 ? 'Queda 1 pieza' : `Quedan ${product.available} piezas`}` : '');
const pieces = (count) => `${count} ${count === 1 ? 'pieza' : 'piezas'}`;
const NO_PHOTO = icon('tienda');
const linkButton = (href, label) => html`<a class="boton dorado" href="${href}">${label}</a>`;

const productCard = (product) => html`<article class="pieza ${isSoldOut(product) && 'agotada'}"><a href="#tienda/${product.id}">${photo(product.photos[0], { fallbackLabel: NO_PHOTO })}<h3 class="cartel">${product.name}</h3><p class="precio">${money(product.price_cents, product.currency)}</p>${availability(product) && html`<p class="aviso-pieza">${availability(product)}</p>`}</a></article>`;

// ───── Filtros ─────
const ORDERS = {
  destacados: ['Destacados primero', (a, b) => b.featured - a.featured || b.created_at.localeCompare(a.created_at)], nuevos: ['Lo más nuevo', (a, b) => b.created_at.localeCompare(a.created_at)],
  baratos: ['Precio: de menor a mayor', (a, b) => a.price_cents - b.price_cents], caros: ['Precio: de mayor a menor', (a, b) => b.price_cents - a.price_cents],
};
const NO_FILTERS = { category: '', query: '', order: 'destacados', min: '', max: '', available: false, ships: false };
const memory = { ...NO_FILTERS, open: false }; // lo elegido sigue ahí al volver de una pieza
const plain = (text) => String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const slug = (text) => plain(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cents = (pesos) => (pesos === '' ? null : Number(pesos) * 100);
const matches = (product) => {
  const min = cents(memory.min); const max = cents(memory.max); const text = plain(`${product.name} ${product.category} ${product.description}`);
  return (!memory.category || product.category === memory.category) && (min === null || product.price_cents >= min) && (max === null || product.price_cents <= max)
    && (!memory.available || !isSoldOut(product)) && (!memory.ships || product.ships) && plain(memory.query).split(/\s+/).every((word) => text.includes(word));
};
const activeFilters = () => [memory.order !== 'destacados', memory.min !== '' || memory.max !== '', memory.available, memory.ships].filter(Boolean).length;
const keepAddress = () => { if (!state.editing) history.replaceState(history.state, '', `#tienda${memory.category ? `/categoria/${slug(memory.category)}` : ''}`); };

const filterPanel = (settings) => html`<div class="panel-filtros" id="filtros-tienda" ${!memory.open && 'hidden'}>
  <label>Ordenar<select name="order">${Object.entries(ORDERS).map(([id, [label]]) => html`<option value="${id}" ${id === memory.order && 'selected'}>${label}</option>`)}</select></label>
  <fieldset><legend>Precio en pesos</legend><div class="rango"><label><span class="oculto-visual">Precio mínimo</span><input name="min" type="number" min="0" inputmode="numeric" placeholder="Desde" value="${memory.min}"></label><label><span class="oculto-visual">Precio máximo</span><input name="max" type="number" min="0" inputmode="numeric" placeholder="Hasta" value="${memory.max}"></label></div></fieldset>
  <div class="casillas"><label class="casilla"><input type="checkbox" name="available" ${memory.available && 'checked'}><span>Solo disponibles</span></label>${settings.shipping && html`<label class="casilla"><input type="checkbox" name="ships" ${memory.ships && 'checked'}><span>Con envío a domicilio</span></label>`}</div></div>`;

export const mountShop = (box, context) => {
  let stop;
  const show = ({ products, settings }) => {
    const listed = products.filter((product) => product.active); // el administrador también recibe lo oculto
    if (!listed.length) return emptyState('Pronto abrimos la Tienda', 'Estamos preparando las primeras piezas.', service.isAdmin && linkButton('#admin/tienda/nuevo', 'Agregar un producto'));
    const categories = [...new Set(listed.map((product) => product.category))].sort((a, b) => a.localeCompare(b, 'es'));
    const [route, wanted] = context.params;
    if (route === 'categoria') memory.category = categories.find((name) => slug(name) === wanted) ?? '';
    if (!categories.includes(memory.category)) memory.category = '';
    if (!settings.shipping) memory.ships = false;
    return html`<div class="barra-filtros"><label class="buscador">${icon('buscar')}<span class="oculto-visual">Buscar en la Tienda</span><input type="search" name="query" value="${memory.query}" placeholder="Busca una pieza"></label><button type="button" class="boton linea abrir-filtros" data-filters aria-expanded="${memory.open}" aria-controls="filtros-tienda">${icon('ajustes')}<span></span></button>
      ${categories.length > 1 && html`<div class="chips" role="group" aria-label="Categorías">${['', ...categories].map((name) => html`<button type="button" class="chip" data-category="${name}" aria-pressed="${name === memory.category}">${name || 'Todo'}</button>`)}</div>`}</div>
      ${filterPanel(settings)}<p class="suave cuantas-piezas" role="status"></p><div class="rejilla-piezas"></div>${cartBar()}`;
  };
  const connect = () => {
    const grid = $('.rejilla-piezas', box); if (!grid) return;
    const listed = catalog.products.filter((product) => product.active);
    const draw = () => {
      const found = listed.filter(matches).sort(ORDERS[memory.order][1]); const count = activeFilters();
      $('[data-filters] span', box).textContent = count ? `Filtros (${count})` : 'Filtros'; $('.cuantas-piezas', box).textContent = found.length ? pieces(found.length) : '';
      render(grid, found.length ? found.map(productCard) : emptyState('No encontramos piezas', 'Prueba con otra palabra o quita algún filtro.', html`<button type="button" class="boton linea" data-clear>Quitar filtros</button>`));
    };
    const pressChips = () => $$('[data-category]', box).forEach((chip) => chip.setAttribute('aria-pressed', chip.dataset.category === memory.category));
    const change = ({ target }) => { if (!(target.name in NO_FILTERS)) return; memory[target.name] = target.type === 'checkbox' ? target.checked : target.value.trim(); draw(); };
    const typed = debounce(change, 120);
    box.oninput = (event) => (['query', 'min', 'max'].includes(event.target.name) ? typed(event) : change(event));
    box.onclick = (event) => {
      const chip = event.target.closest('[data-category]'); if (chip) { memory.category = chip.dataset.category; keepAddress(); pressChips(); draw(); }
      const toggle = event.target.closest('[data-filters]'); if (toggle) { memory.open = !memory.open; $('.panel-filtros', box).hidden = !memory.open; toggle.setAttribute('aria-expanded', memory.open); }
      if (event.target.closest('[data-clear]')) { Object.assign(memory, NO_FILTERS); keepAddress(); $$('input, select', box).forEach((field) => { if (field.type === 'checkbox') field.checked = false; else field.value = memory[field.name]; }); pressChips(); draw(); $('.buscador input', box).focus(); }
    };
    draw(); stop = keepCartBar(box);
  };
  loadInto(box, loadCatalog, show).then((loaded) => { if (loaded && box.isConnected) connect(); });
  return () => stop?.();
};

// ───── Barra «Ver carrito» ─────
const cartBar = () => html`<a class="barra-carrito" href="#tienda/carrito" hidden>${icon('carrito')}<span></span><b></b></a>`;
const cartLines = ({ products }) => cart.items.map((item) => ({ ...item, product: products.find((product) => product.id === item.id && product.active) }));
const subtotalOf = (rows) => rows.reduce((sum, { product, quantity }) => sum + (product && !isSoldOut(product) ? product.price_cents * Math.min(quantity, limitOf(product)) : 0), 0);
const keepCartBar = (box) => {
  const draw = () => { const bar = $('.barra-carrito', box); const rows = cartLines(catalog).filter((row) => row.product); const count = rows.reduce((sum, row) => sum + row.quantity, 0); bar.hidden = !count; $('span', bar).textContent = `Ver carrito (${count})`; $('b', bar).textContent = money(subtotalOf(rows)); };
  draw(); addEventListener('carrito', draw); return () => removeEventListener('carrito', draw);
};

// ───── Una pieza ─────
const stepper = (quantity, limit, name) => html`<div class="cantidad" role="group" aria-label="Cantidad de ${name}"><button type="button" data-step="-1" aria-label="Quitar una">−</button><output>${quantity}</output><button type="button" data-step="1" aria-label="Agregar una" ${quantity >= limit && 'disabled'}>+</button></div>`;
// Terrestre es «envio» en la base. El express solo se ofrece si tiene precio.
const DELIVERY = { envio: 'Envío terrestre', express: 'Envío express', recoger: 'Recoger en el restaurante' };
export const deliveryName = (order) => DELIVERY[order.express ? 'express' : order.delivery];
const hasExpress = (settings) => settings.shipping && Number.isInteger(settings.express_cents);
const priceOrFree = (cents) => (cents ? money(cents) : 'sin costo');
const freeFrom = (settings) => settings.shipping_cents > 0 && settings.free_from_cents !== null && html` Gratis desde ${money(settings.free_from_cents)}.`;
const deliveryNotes = (product, settings) => html`<ul class="entregas">${settings.shipping && product.ships && html`<li>${icon('enviar')}<p><b>Envío terrestre en México:</b> ${priceOrFree(settings.shipping_cents)}.${freeFrom(settings)} ${settings.shipping_text}</p></li>`}${hasExpress(settings) && product.ships && html`<li>${icon('enviar')}<p><b>Envío express en México:</b> ${priceOrFree(settings.express_cents)}. ${settings.express_text}</p></li>`}${settings.pickup && html`<li>${icon('lugar')}<p><b>Recoger sin costo:</b> ${settings.pickup_text}</p></li>`}</ul>`;
const gallery = (product) => html`<div class="galeria-pieza"><div class="fotos-pieza" role="group" ${product.photos.length > 1 && 'tabindex=0'} aria-label="Fotos de ${product.name}">${product.photos.length ? product.photos.map((image, index) => photo({ alt: product.name, ...image }, { eager: index === 0 })) : photo(null, { fallbackLabel: NO_PHOTO })}</div>${product.photos.length > 1 && html`<div class="miniaturas">${product.photos.map((image, index) => html`<button type="button" data-photo="${index}" aria-label="Ver foto ${index + 1}" aria-pressed="${index === 0}">${photo({ ...image, alt: '' })}</button>`)}</div>`}</div>`;
const productView = (id) => ({ products, settings }) => {
  const product = products.find((item) => item.id === id);
  if (!product) return emptyState('Esta pieza ya no está en la Tienda', 'Mira las que tenemos ahora.', linkButton('#tienda', 'Ir a la Tienda'));
  return html`<div class="ficha-pieza">${gallery(product)}<div><h1>${product.name}</h1><p class="tipo">${product.category}</p><p class="precio">${money(product.price_cents, product.currency)}</p>${availability(product) && html`<p class="aviso-pieza">${availability(product)}</p>`}${!product.active && html`<p class="aviso-pieza">Oculta: solo la ven los administradores</p>`}
    <div class="acciones">${isSoldOut(product) || !product.active ? html`<button type="button" class="boton dorado" disabled>${product.active ? 'Agotado' : 'No está a la venta'}</button>` : html`${stepper(1, limitOf(product), product.name)}<button type="button" class="boton dorado" data-add>${icon('carrito')}Agregar al carrito</button>`}<button type="button" class="boton linea" data-share>${icon('enviar')}Compartir</button></div>
    ${product.description && html`<p class="descripcion">${lines(product.description)}</p>`}${deliveryNotes(product, settings)}</div></div>${cartBar()}`;
};
const mountProduct = async (box, id) => {
  if (!await loadInto(box, loadCatalog, productView(id), 2) || !box.isConnected) return undefined;
  const product = catalog.products.find((item) => item.id === id); if (!product) return undefined;
  document.title = document.title.replace(/^[^·]+/, `${product.name} `);
  const limit = limitOf(product); let quantity = 1;
  const strip = $('.fotos-pieza', box); const thumbs = $$('[data-photo]', box);
  strip.addEventListener('scroll', debounce(() => { const shown = Math.round(strip.scrollLeft / strip.clientWidth); thumbs.forEach((thumb, index) => thumb.setAttribute('aria-pressed', index === shown)); }, 80), { passive: true });
  box.addEventListener('click', async (event) => {
    const thumb = event.target.closest('[data-photo]'); if (thumb) strip.scrollTo({ left: strip.clientWidth * Number(thumb.dataset.photo), behavior: 'smooth' });
    const step = event.target.closest('[data-step]');
    if (step) { quantity = Math.max(1, Math.min(limit, quantity + Number(step.dataset.step))); $('.cantidad output', box).textContent = quantity; $('[data-step="1"]', box).disabled = quantity >= limit; }
    if (event.target.closest('[data-add]')) {
      const wanted = cart.quantityOf(id) + quantity; cart.set(id, Math.min(wanted, limit));
      toast(wanted > limit ? `Ya tienes en el carrito todas las que puedes comprar: ${limit}` : 'Agregado al carrito', wanted > limit ? 'error' : 'ok');
    }
    if (event.target.closest('[data-share]')) { const data = { title: product.name, url: `${appURL()}#tienda/${id}` }; if (navigator.share) await navigator.share(data).catch(() => null); else await copyText(data.url, 'Enlace copiado'); }
  });
  return keepCartBar(box);
};

// ───── Carrito ─────
const WAIT = 3000; const COME_BACK_TRIES = 5;
const shippingOf = (settings, subtotal, delivery) => {
  if (delivery === 'recoger') return 0;
  if (delivery === 'express') return settings.express_cents;
  return settings.free_from_cents !== null && subtotal >= settings.free_from_cents ? 0 : settings.shipping_cents;
};
const problemOf = ({ product, quantity }, delivery) => {
  if (!product) return 'Ya no está a la venta. Quítala para continuar.';
  if (isSoldOut(product)) return 'Se agotó. Quítala para continuar.';
  if (quantity > limitOf(product)) return `Solo hay ${limitOf(product)} a la venta. Baja la cantidad para continuar.`;
  return delivery !== 'recoger' && !product.ships ? 'Esta pieza no se envía. Elige recoger o quítala.' : '';
};
const cartRow = (row, delivery) => {
  const { id, product, quantity } = row; const problem = problemOf(row, delivery); const name = product?.name ?? 'Pieza retirada';
  return html`<li data-id="${id}">${photo(product?.photos[0], { fallbackLabel: NO_PHOTO })}<div class="nombre-pieza">${product ? html`<a href="#tienda/${id}"><b>${name}</b></a><span>${money(product.price_cents)} cada una</span>` : html`<b>${name}</b>`}${problem && html`<span class="problema">${problem}</span>`}</div>
    ${product && !isSoldOut(product) && stepper(quantity, limitOf(product), name)}<b class="importe">${product && money(product.price_cents * quantity)}</b><button type="button" class="redondo chico" data-remove aria-label="Quitar ${name}">${icon('basura')}</button></li>`;
};
// Los descuentos para «cualquier compra» también valen aquí; el servidor aplica el mejor y el total exacto se ve al pagar.
const discountNote = () => state.account?.discounts?.filter((item) => !item.product_id).slice(0, 1).map((item) => html`<p class="regalo-linea">${icon('regalo')}<span>${item.name}: ${item.benefit === 'porcentaje' ? `${item.amount} %` : money(item.amount)} de descuento. Se resta al pagar.</span></p>`);
const cartView = ({ settings, products }) => {
  const rows = cartLines({ products });
  if (!rows.length) return html`<h1>Tu carrito</h1>${emptyState('Tu carrito está vacío', 'Lo que agregues en la Tienda aparece aquí.', linkButton('#tienda', 'Ver la Tienda'))}`;
  const options = Object.keys(DELIVERY).filter((id) => ({ envio: settings.shipping, express: hasExpress(settings), recoger: settings.pickup })[id]);
  const delivery = options.includes(cart.delivery) ? cart.delivery : options.find((id) => id === 'recoger' || rows.every((row) => !row.product || row.product.ships));
  const subtotal = subtotalOf(rows); const ships = Boolean(delivery) && delivery !== 'recoger'; const shipping = ships ? shippingOf(settings, subtotal, delivery) : 0; const blocked = !delivery || rows.some((row) => problemOf(row, delivery));
  return html`<h1>Tu carrito</h1><div class="carrito"><ul class="lineas-carrito">${rows.map((row) => cartRow(row, delivery))}</ul>
    <section class="tarjeta-suelta resumen"><h2>Resumen</h2>${options.length ? html`<fieldset class="opciones"><legend>¿Cómo lo recibes?</legend>${options.map((id) => html`<label><input type="radio" name="delivery" value="${id}" ${id === delivery && 'checked'}><span><b>${DELIVERY[id]}: ${priceOrFree(shippingOf(settings, subtotal, id))}</b><small>${{ envio: html`Solo en México. ${settings.shipping_text}${freeFrom(settings)}`, express: html`Solo en México. ${settings.express_text}`, recoger: settings.pickup_text }[id]}</small></span></label>`)}</fieldset>` : html`<p class="error">Por ahora no estamos entregando pedidos. Vuelve pronto.</p>`}
      <dl class="cuentas"><div><dt>Piezas</dt><dd>${money(subtotal)}</dd></div>${ships && html`<div><dt>${DELIVERY[delivery]}</dt><dd>${shipping ? money(shipping) : 'Gratis'}</dd></div>`}<div class="total"><dt>Total</dt><dd>${money(subtotal + shipping)}</dd></div></dl>${discountNote()}
      <button type="button" class="boton dorado" data-pay data-delivery="${delivery}" ${blocked && 'disabled'}>Pagar con tarjeta</button><p class="suave">El pago se hace en la página segura de Stripe${ships && ', donde también escribes tu dirección'}. Precios con IVA. Lee las <a href="#terminos">condiciones de compra y devolución</a>.</p>${shortNotice(ships ? 'tu nombre, tu correo, tu teléfono y tu dirección para cobrar y enviar tu pedido' : 'tu nombre, tu correo y tu teléfono para cobrar y entregar tu pedido')}</section></div>`;
};
// Quien paga desde la app del teléfono lo hace en el navegador: al volver se pregunta si el pedido ya quedó.
const finishPaying = async () => {
  if (!cart.paying || !service.user) return false;
  const orders = await service.rpc('my_shop_orders').catch(() => []); const paid = orders.find((order) => order.id === cart.paying);
  if (paid) { cart.clear(); forgetCatalog(); location.hash = `#tienda/gracias/${paid.id}`; }
  return Boolean(paid);
};
const mountCart = (box) => {
  const draw = () => render(box, cartView(catalog));
  const open = async ({ quiet = false } = {}) => { if (await finishPaying()) return; if (quiet) { await loadCatalog({ latest: true }).then(() => box.isConnected && draw()).catch(() => null); } else await loadInto(box, () => loadCatalog({ latest: true }), cartView, 2); };
  // El aviso de Stripe puede llegar después que la persona: se pregunta unas veces más antes de dejarlo.
  const comeBack = async (left = COME_BACK_TRIES) => {
    if (document.visibilityState !== 'visible' || !cart.paying || !box.isConnected || await finishPaying() || left < 2) return;
    setTimeout(() => comeBack(left - 1), WAIT);
  };
  const whenVisible = () => comeBack();
  box.addEventListener('click', (event) => {
    const row = event.target.closest('[data-id]'); const step = event.target.closest('[data-step]'); const { id } = row?.dataset ?? {};
    if (step) { cart.set(id, cart.quantityOf(id) + Number(step.dataset.step)); draw(); $(`[data-id="${id}"] [data-step="${step.dataset.step}"]`, box)?.focus(); }
    if (event.target.closest('[data-remove]')) { cart.set(id, 0); draw(); toast('Quitado del carrito'); }
    const pay = event.target.closest('[data-pay]'); if (pay) startPayment(pay, open);
  });
  box.addEventListener('change', (event) => { if (event.target.name === 'delivery') { cart.choose(event.target.value); draw(); $('[name=delivery]:checked', box).focus(); } });
  document.addEventListener('visibilitychange', whenVisible); open();
  return () => document.removeEventListener('visibilitychange', whenVisible);
};
// Si alguien se adelantó con una pieza, el carrito se vuelve a leer para enseñar qué cambió.
const STALE = ['out_of_stock', 'product_not_found', 'delivery_unavailable', 'pickup_only'];
const startPayment = async (button, reload) => {
  if (!await requireAccount('Con tu cuenta puedes seguir tu pedido y te avisamos cuando esté listo. Tu carrito te espera.')) return;
  await withBusy(button, async () => {
    try { const { url, order } = await service.payCart(cart.items, button.dataset.delivery); cart.startPaying(order); location.assign(url); } catch (error) { if (STALE.includes(error.code)) await reload({ quiet: true }); throw error; }
  });
};

// ───── Pedidos ─────
export const ORDER_STATUS = { pagado: 'Recibido', preparando: 'En preparación', listo: 'Listo para recoger', enviado: 'En camino', entregado: 'Entregado', reembolsado: 'Reembolsado' };
export const orderLines = (order) => html`<ul class="lineas-pedido">${order.items.map((item) => html`<li><span>${item.quantity} × ${item.name}</span><span>${money(item.unit_cents * item.quantity, order.currency)}</span></li>`)}${order.delivery === 'envio' && html`<li><span>${deliveryName(order)}</span><span>${order.shipping_cents ? money(order.shipping_cents, order.currency) : 'Gratis'}</span></li>`}${order.total_cents < order.subtotal_cents + order.shipping_cents && html`<li><span>Descuento</span><span>−${money(order.subtotal_cents + order.shipping_cents - order.total_cents, order.currency)}</span></li>`}<li class="total"><b>Total</b><b>${money(order.total_cents, order.currency)}</b></li></ul>`;
const orderItem = (order) => html`<li class="pedido"><p><b>Pedido ${order.number}</b><span class="etiqueta-pedido">${ORDER_STATUS[order.status]}</span></p><p class="suave">${formatDate(order.paid_at)} · ${deliveryName(order)}${order.test && ' · Compra de prueba'}</p>${orderLines(order)}${order.tracking && html`<p class="suave">Guía: ${order.tracking}</p>`}</li>`;
// Solo aparece en Mi cuenta de quien ya compró algo.
export const mountMyOrders = async (section) => {
  const orders = await service.rpc('my_shop_orders').catch(() => []); if (!orders.length) return;
  render(section, html`<h2>Mis pedidos</h2><ul class="pedidos">${orders.map(orderItem)}</ul><p class="suave">¿Algo no llegó bien? <a href="#contacto/cuenta">Escríbenos</a> con el número de tu pedido.</p>`); section.hidden = false;
};

const TRIES = 7; // el aviso de Stripe suele tardar unos segundos
const mountThanks = (box, id) => {
  let stopped = false;
  const later = html`<h1>Gracias</h1><p class="bajada">Si terminaste de pagar, tu pedido aparece en Mi cuenta en unos minutos. Si compraste desde la app del teléfono, ya puedes volver a ella.</p><div class="acciones">${linkButton('#cuenta', 'Ir a Mi cuenta')}<a class="boton linea" href="#tienda">Volver a la Tienda</a></div>`;
  const thanks = (order) => html`<h1>Gracias por tu compra</h1><p class="bajada">Tu pedido es el ${order.number}. Te avisaremos en la app cuando ${order.delivery === 'envio' ? 'vaya en camino' : 'esté listo para recoger'}.</p>${order.test && html`<p class="listo">${icon('alerta')}Es una compra de prueba: no se cobró nada ni se entregará.</p>`}<section class="tarjeta-suelta"><h2>Tu pedido</h2>${orderLines(order)}</section><div class="acciones">${linkButton('#cuenta', 'Ver mis pedidos')}<a class="boton linea" href="#tienda">Volver a la Tienda</a></div>`;
  const look = async (left) => {
    const order = (await service.rpc('my_shop_orders').catch(() => [])).find((item) => item.id === id); if (stopped) return;
    if (order) { if (cart.paying === id) cart.clear(); forgetCatalog(); render(box, thanks(order)); } else if (left) setTimeout(() => { if (!stopped) look(left - 1); }, WAIT); else render(box, later);
  };
  if (service.user) { render(box, html`<h1>Confirmando tu pago</h1><p class="bajada" role="status">Tarda unos segundos. No cierres esta pantalla.</p>`); look(TRIES); } else render(box, later);
  return () => { stopped = true; };
};

export const shopPage = {
  title: ([view]) => ({ carrito: 'Carrito', gracias: 'Tu pedido' }[view] ?? 'Tienda'),
  render: ([view]) => html`<div class="ancho pagina ${view === 'gracias' && 'angosta'}"><a class="volver" href="#tienda">${icon('atras')}Tienda</a><div data-shop></div></div>`,
  mount: (root, [view, id]) => { const box = $('[data-shop]', root); return view === 'carrito' ? mountCart(box) : view === 'gracias' ? mountThanks(box, id) : mountProduct(box, view); },
};
