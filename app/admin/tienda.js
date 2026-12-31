// Tienda en el panel: productos, formas de entrega y pedidos.
import { html, $, $$, render, debounce, withBusy, toast, formatDate, money, uid, confirmDialog, copyText, lines } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { photo, normalizeImage } from '../lib/image.js';
import { service, state } from '../store.js';
import { mountFields } from '../editor/fields.js';
import { uploadPhoto } from '../editor/photo.js';
import { emptyState, loadInto, nextPage, EMPTY_LIST } from '../views/live.js';
import { deliveryName, forgetCatalog, orderLines, ORDER_STATUS } from '../views/tienda.js';
import { loadEditorStyles } from './content.js';

const pesos = (cents) => (cents === null || cents === undefined ? '' : cents / 100);
const toCents = (value) => (value === '' ? null : Math.round(Number(value) * 100));
const readCatalog = () => service.rpc('shop_catalog');
const saved = (message) => { forgetCatalog(); toast(message); };

// ───── Productos ─────
export const mountShopProducts = (box, [id]) => { if (id === 'entregas') return mountDelivery(box); return id ? mountProductForm(box, id) : mountProductList(box); };
const stockLabel = (product) => (product.stock === null ? 'Sin límite' : product.stock === 0 ? 'Agotado' : `${product.stock} ${product.stock === 1 ? 'pieza' : 'piezas'}`);
const productRow = (product) => html`<li><a href="#admin/tienda/${product.id}">${photo(product.photos[0], { fallbackLabel: product.name.slice(0, 1) })}<div><b>${product.name}</b><span>${money(product.price_cents)} · ${product.category} · ${stockLabel(product)}</span></div></a>${!product.active && html`<span class="etiqueta">Oculto</span>`}${product.featured && html`<span class="etiqueta oro">Destacado</span>`}</li>`;
// Sin precio de envío no se ofrece: así nadie paga un pedido cuyo envío no se cobró por descuido.
const deliveryReminder = (settings) => !settings.shipping && html`<p class="invitacion-guardar">${icon('alerta')}<span>Todavía no se ofrece envío a domicilio. Escribe cuánto cuesta en <a href="#admin/tienda/entregas">Entregas</a> y actívalo.</span></p>`;
const mountProductList = (box) => {
  loadInto(box, readCatalog, ({ products, settings }) => html`<div class="acciones"><a class="boton dorado" href="#admin/tienda/nuevo">${icon('agregar')}Agregar un producto</a><a class="boton linea" href="#admin/tienda/entregas">Entregas</a>${products.length > 5 && html`<label class="buscador">${icon('buscar')}<span class="oculto-visual">Buscar producto</span><input type="search" placeholder="Buscar"></label>`}</div>
    <div data-list>${deliveryReminder(settings)}${products.length ? html`<ul class="filas">${products.map(productRow)}</ul>` : emptyState('Todavía no hay productos', 'Agrega el primero con su foto, su precio y cuántas piezas hay.')}</div>`);
  box.addEventListener('input', debounce(({ target }) => { if (target.type === 'search') $$('.filas li', box).forEach((row) => { row.hidden = !row.textContent.toLowerCase().includes(target.value.trim().toLowerCase()); }); }, 120));
};

const PHOTOS = { key: 'photos', type: 'items', label: 'Fotos', itemName: 'foto', max: 6, listOnly: true, title: (item) => item.image.alt || 'Foto', fields: [{ key: 'image', type: 'image', label: 'Foto' }] };
const SQUARE = { ratio: 1 }; // la forma en que se ve en la Tienda
const newProduct = () => ({ id: null, name: '', description: '', category: '', price_cents: null, photos: [], stock: 1, ships: true, featured: false, active: true });

const mountProductForm = (box, id) => {
  loadEditorStyles(); let stopWarning;
  const view = ({ products }) => {
    const product = id === 'nuevo' ? newProduct() : products.find((item) => item.id === id);
    if (!product) return emptyState('No encontramos este producto', 'Vuelve a la lista para elegir otro.', html`<a class="boton linea" href="#admin/tienda">Ver los productos</a>`);
    return html`<form class="formulario ancho-form"><div class="dos-campos iguales"><label>Nombre<input name="name" required minlength="2" maxlength="100" value="${product.name}"></label><label>Categoría<input name="category" required minlength="2" maxlength="40" list="categorias-tienda" value="${product.category}" placeholder="Por ejemplo, Platos"><small>Con ella se filtra en la Tienda. Elige una que ya exista o escribe otra.</small></label></div><datalist id="categorias-tienda">${[...new Set(products.map((item) => item.category))].map((name) => html`<option value="${name}"></option>`)}</datalist>
      <div class="dos-campos iguales"><label>Precio en pesos, con IVA<input name="price" type="number" required min="10" max="100000" step="0.01" inputmode="decimal" value="${pesos(product.price_cents)}"></label><label>Cuántas piezas hay<input name="stock" type="number" min="0" max="100000" step="1" inputmode="numeric" value="${product.stock ?? ''}"><small>Baja sola con cada venta. Déjalo vacío si no hay límite.</small></label></div>
      <div class="fotos-producto"><div data-photos></div><div class="acciones"><label class="boton linea subir">${icon('foto')}<span>Subir fotos</span><input type="file" accept="image/*" multiple class="oculto-visual"></label><span class="suave" role="status"></span></div><p class="suave">Hasta ${PHOTOS.max}. La primera es la que se ve en la Tienda. Toca una para encuadrarla.</p></div>
      <label>Descripción<textarea name="description" rows="6" maxlength="3000" placeholder="Medidas, material, quién la hizo y cómo cuidarla">${product.description}</textarea></label>
      <div><label class="casilla"><input type="checkbox" name="ships" ${product.ships && 'checked'}><span>Se puede enviar a domicilio</span></label><label class="casilla"><input type="checkbox" name="featured" ${product.featured && 'checked'}><span>Destacar: sale entre los primeros</span></label><label class="casilla"><input type="checkbox" name="active" ${product.active && 'checked'}><span>Mostrar en la Tienda</span></label></div>
      <div class="acciones barra-guardar"><button class="boton dorado">Guardar</button>${product.id && html`<a class="boton linea" href="#tienda/${product.id}">Ver en la Tienda</a><button type="button" class="enlace peligro" data-delete>Borrar</button>`}</div></form>`;
  };
  let products = [];
  loadInto(box, async () => { const data = await readCatalog(); products = data.products; return data; }, view).then((loaded) => {
    const form = $('form', box); if (!loaded || !form) return;
    const product = products.find((item) => item.id === id) ?? newProduct(); const draft = { photos: product.photos.map((image) => ({ id: uid('f'), image: normalizeImage(image) })) };
    let dirty = false; const warn = (event) => { if (dirty) event.preventDefault(); }; addEventListener('beforeunload', warn); stopWarning = () => removeEventListener('beforeunload', warn);
    form.addEventListener('input', () => { dirty = true; });
    const list = mountFields($('[data-photos]', form), [PHOTOS], draft, { site: state.site, ratioFor: () => SQUARE, changed: ({ onlyFocus }) => { if (!onlyFocus) dirty = true; } });
    const picker = $('input[type=file]', form); const status = $('[role=status]', form); const save = $('.barra-guardar .boton', form);
    const upload = async (files) => {
      const chosen = files.slice(0, PHOTOS.max - draft.photos.length); if (chosen.length < files.length) toast(`Caben ${PHOTOS.max} fotos. Quita alguna para subir más.`, 'error');
      try {
        for (const [index, file] of chosen.entries()) { status.textContent = `Subiendo ${index + 1} de ${chosen.length}…`; draft.photos.push({ id: uid('f'), image: normalizeImage(await uploadPhoto(file)) }); dirty = true; }
      } finally { status.textContent = ''; list.draw(); }
    };
    picker.addEventListener('change', async () => { const files = [...picker.files]; picker.value = ''; save.disabled = true; await withBusy(picker, () => upload(files)); save.disabled = false; });
    form.addEventListener('submit', (event) => { event.preventDefault(); withBusy(save, async () => {
      const values = new FormData(form); const stock = values.get('stock');
      await service.rpc('admin_save_shop_product', { p_id: product.id, p_name: values.get('name').trim(), p_description: values.get('description').trim(), p_category: values.get('category').trim(), p_price_cents: toCents(values.get('price')), p_photos: draft.photos.map(({ image }) => image).filter((image) => image.src), p_stock: stock === '' ? null : Number(stock), p_ships: values.has('ships'), p_featured: values.has('featured'), p_active: values.has('active') });
      dirty = false; saved(values.has('active') ? 'Guardado. Ya se ve en la Tienda.' : 'Guardado. Está oculto.'); location.hash = '#admin/tienda';
    }); });
    $('[data-delete]', form)?.addEventListener('click', async () => {
      if (!await confirmDialog(`¿Borrar «${product.name}»?`, 'Se quita de la Tienda. Los pedidos que ya lo incluyen se conservan. Si solo se agotó, mejor deja las piezas en cero.', 'Borrar')) return;
      withBusy($('[data-delete]', form), async () => { await service.rpc('admin_delete_shop_product', { p_id: product.id }); dirty = false; saved('Producto borrado'); location.hash = '#admin/tienda'; });
    });
  });
  return () => stopWarning?.();
};

// ───── Entregas ─────
const mountDelivery = (box) => {
  loadInto(box, async () => (await readCatalog()).settings, (settings) => html`<p class="bajada">Lo que actives aquí es lo que la gente puede elegir al pagar.</p><form class="formulario ancho-form">
    <label class="casilla"><input type="checkbox" name="shipping" ${settings.shipping && 'checked'}><span>Enviar a domicilio, solo en México</span></label>
    <div class="dos-campos iguales"><label>Precio del envío terrestre en pesos<input name="shipping_price" type="number" min="0" max="10000" step="0.01" inputmode="decimal" value="${settings.shipping ? pesos(settings.shipping_cents) : pesos(settings.shipping_cents || null)}"><small>Es el mismo para todo el país y para todo el pedido. Escribe 0 si es gratis.</small></label><label>Terrestre gratis desde<input name="free_from" type="number" min="0" max="100000" step="0.01" inputmode="decimal" value="${pesos(settings.free_from_cents)}" placeholder="Nunca"><small>Opcional. En pesos, sin contar el envío.</small></label></div>
    <label>Cuánto tarda el terrestre<input name="shipping_text" maxlength="300" value="${settings.shipping_text}" placeholder="Llega en 3 a 5 días hábiles."></label>
    <div class="dos-campos iguales"><label>Precio del envío express en pesos<input name="express_price" type="number" min="0" max="10000" step="0.01" inputmode="decimal" value="${pesos(settings.express_cents)}" placeholder="No se ofrece"><small>Opcional. Déjalo vacío si no ofreces express.</small></label><label>Cuánto tarda el express<input name="express_text" maxlength="300" value="${settings.express_text ?? ''}" placeholder="Llega en 1 a 2 días hábiles."></label></div>
    <label class="casilla"><input type="checkbox" name="pickup" ${settings.pickup && 'checked'}><span>Recoger en persona, sin costo</span></label>
    <label>Dónde y en qué horario<textarea name="pickup_text" rows="2" maxlength="300">${settings.pickup_text}</textarea></label>
    <div class="acciones barra-guardar"><button class="boton dorado">Guardar</button><a class="boton linea" href="#admin/tienda">Ver los productos</a></div></form>`);
  box.addEventListener('change', () => { const { shipping, shipping_price: price } = $('form', box).elements; price.required = shipping.checked; });
  box.addEventListener('submit', (event) => { event.preventDefault(); const form = event.target; withBusy($('.boton', form), async () => {
    const values = new FormData(form); const price = toCents(values.get('shipping_price'));
    if (values.has('shipping') && price === null) throw new Error('Escribe cuánto cuesta el envío. Si es gratis, escribe 0.');
    if (!values.has('shipping') && !values.has('pickup')) throw new Error('Deja al menos una forma de entrega. Sin ninguna, nadie puede comprar.');
    await service.rpc('admin_save_shop_settings', { p_pickup: values.has('pickup'), p_pickup_text: values.get('pickup_text').trim(), p_shipping: values.has('shipping'), p_shipping_cents: price, p_free_from_cents: toCents(values.get('free_from')), p_shipping_text: values.get('shipping_text').trim(), p_express_cents: toCents(values.get('express_price')), p_express_text: values.get('express_text').trim() });
    saved('Guardado');
  }); });
};

// ───── Pedidos ─────
const nextStatuses = (order) => ['pagado', 'preparando', order.delivery === 'envio' ? 'enviado' : 'listo', 'entregado'];
const addressText = ({ recipient, address, phone }) => [recipient, address?.line1, address?.line2, [address?.postal_code, address?.city].filter(Boolean).join(' '), address?.state, phone && `Tel. ${phone}`].filter(Boolean).join('\n');
const stripeLink = (order) => `https://dashboard.stripe.com/${order.test ? 'test/' : ''}payments/${encodeURIComponent(order.payment_id)}`;
const orderCard = (order) => html`<article class="tarjeta-suelta fila-pedido" data-id="${order.id}"><header><h2>Pedido ${order.number}</h2>${order.test && html`<span class="etiqueta">De prueba, no se entrega</span>`}<span class="etiqueta oro">${ORDER_STATUS[order.status]}</span></header><p class="suave">${formatDate(order.paid_at)}</p>
  ${order.needs_review && html`<p class="error">Revísalo antes de entregarlo: se vendió sin piezas suficientes o el banco abrió una aclaración por este pago.</p>`}
  <div class="dos-campos iguales"><div>${orderLines(order)}</div><div><b>${order.delivery === 'envio' ? `${deliveryName(order)} a` : 'Lo recoge'}</b><address>${lines(addressText(order))}</address><p class="suave">${order.email}</p><div class="acciones">${order.delivery === 'envio' && html`<button type="button" class="enlace" data-copy>Copiar dirección</button>`}${order.payment_id && html`<a class="enlace" href="${stripeLink(order)}" target="_blank" rel="noopener">Ver el pago o reembolsar</a>`}</div></div></div>
  ${order.status !== 'reembolsado' && html`<form class="formulario"><div class="dos-campos iguales"><label>Estado<select name="status">${nextStatuses(order).map((status) => html`<option value="${status}" ${status === order.status && 'selected'}>${ORDER_STATUS[status]}</option>`)}</select></label>${order.delivery === 'envio' && html`<label>Paquetería y guía<input name="tracking" maxlength="200" value="${order.tracking}" placeholder="Opcional"></label>`}</div><div class="acciones"><button class="boton linea">Guardar</button></div></form>`}</article>`;

export const mountShopOrders = (box) => {
  let onlyOpen = true; let orders = EMPTY_LIST;
  render(box, html`<p class="bajada">Al cambiar el estado a «En camino» o «Listo para recoger», la persona recibe un aviso en la app.</p><div class="chips">${[[true, 'Por entregar'], [false, 'Todos']].map(([value, label]) => html`<button type="button" class="chip" data-open="${value}" aria-pressed="${value === onlyOpen}">${label}</button>`)}</div><div data-list></div>`);
  const list = $('[data-list]', box); const fetchPage = async ({ take, skip }) => (await service.rpc('admin_shop_orders', { p_open: onlyOpen, p_take: take, p_skip: skip })).items;
  const view = () => (orders.items.length ? html`${orders.items.map(orderCard)}${orders.hasMore && html`<div class="acciones"><button type="button" class="boton linea" data-more>Ver más</button></div>`}` : emptyState(onlyOpen ? 'No hay pedidos por entregar' : 'Todavía no hay pedidos', 'Cuando alguien compre en la Tienda, su pedido aparece aquí.'));
  const load = () => loadInto(list, () => nextPage(EMPTY_LIST, fetchPage), (first) => { orders = first; return view(); });
  const loadMore = async () => { const before = orders; const longer = await nextPage(before, fetchPage); if (orders !== before) return; orders = longer; render(list, view()); }; // si mientras tanto se cambió de filtro, ya no toca
  box.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-open]'); if (tab) { onlyOpen = tab.dataset.open === 'true'; $$('[data-open]', box).forEach((item) => item.setAttribute('aria-pressed', item === tab)); load(); }
    const more = event.target.closest('[data-more]'); if (more) withBusy(more, loadMore);
    if (event.target.closest('[data-copy]')) copyText(addressText(orders.items.find((order) => order.id === event.target.closest('[data-id]').dataset.id)));
  });
  box.addEventListener('submit', (event) => { event.preventDefault(); const form = event.target; withBusy($('.boton', form), async () => {
    const values = new FormData(form); await service.rpc('admin_set_shop_order', { p_order: form.closest('[data-id]').dataset.id, p_status: values.get('status'), p_tracking: values.get('tracking') ?? '' }); toast('Pedido actualizado'); await load();
  }); });
  load();
};
// Acceso de la portada del panel. Si el conteo no llega, queda el texto y el enlace sigue sirviendo.
export const fillOrdersShortcut = async (area) => {
  const { open } = await service.rpc('admin_shop_orders', { p_take: 1 }).catch(() => ({})); const shortcut = $('[data-orders-shortcut]', area);
  if (open && shortcut) render(shortcut, html`<b>${open} ${open === 1 ? 'pedido' : 'pedidos'} por entregar</b><span>Prepáralos, envíalos o entrégalos.</span>`);
};
