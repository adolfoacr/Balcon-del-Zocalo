// Ofertas con QR de un solo uso, y precios.
import { html, $, render, withBusy, toast, formatDate, money, openDialog, confirmDialog, copyText, downloadFile } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { qrSVG, qrCardPNG } from '../lib/qr.js';
import { service } from '../store.js';
import { config, appURL } from '../config.js';
import { loadInto, emptyState } from '../views/live.js';

const BENEFITS = { suscripcion: 'Suscripción gratis', porcentaje: 'Descuento en %', monto: 'Descuento en pesos', articulo: 'Artículo gratis' };
const redeemLink = (code) => `${appURL()}${config.demo ? '?demo=1' : ''}#canjear/${code}`;
const describe = (offer, products = []) => {
  const product = products.find((item) => item.id === offer.product_id)?.name ?? 'cualquier compra';
  return { suscripcion: offer.amount === 12 ? '1 año de suscripción gratis' : `${offer.amount} ${offer.amount === 1 ? 'mes' : 'meses'} de suscripción gratis`, porcentaje: `${offer.amount} % de descuento en ${product}`, monto: `${money(offer.amount)} de descuento en ${product}`, articulo: `${product} gratis` }[offer.benefit];
};
const inDays = (days) => { const date = new Date(Date.now() + days * 86400000); return new Date(date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const endOfDay = (value) => new Date(`${value}T23:59:59`).toISOString();

export const mountOffers = (box) => {
  let products = []; let offers = [];
  render(box, html`<p class="bajada">Cada QR es único y funciona una sola vez. Al usarse, queda ligado a una cuenta y deja de servir para todos los demás.</p><div class="acciones"><button type="button" class="boton dorado" data-new>${icon('qr')}Crear QR</button></div><div data-list></div>`);
  const list = $('[data-list]', box);
  const load = () => loadInto(list, async () => { [products, offers] = await Promise.all([service.rpc('list_products'), service.rpc('admin_list_offers')]); }, () => (offers.length ? html`<ul class="filas">${offers.map((offer) => { const expired = new Date(offer.expires_at) < new Date(); return html`<li data-id="${offer.id}"><div class="crece"><b>${offer.name}</b><span>${describe(offer, products)} · ${expired ? 'venció' : 'vence'} el ${formatDate(offer.expires_at)}</span></div><span class="etiqueta ${offer.active && !expired && 'oro'}">${expired ? 'Vencida' : offer.active ? 'Activa' : 'En pausa'}</span><span class="avance"><b>${offer.redeemed}</b> de ${offer.total} usados</span><button type="button" class="boton linea" data-codes>Ver códigos</button><button type="button" class="enlace" data-pause>${offer.active ? 'Pausar' : 'Activar'}</button></li>`; })}</ul>` : emptyState('Todavía no hay ofertas', 'Crea un QR para regalar la suscripción anual, dar un descuento o regalar el libro.')));
  box.addEventListener('click', (event) => {
    if (event.target.closest('[data-new]')) createOffer(products, load);
    const offer = offers.find((item) => item.id === event.target.closest('[data-id]')?.dataset.id); if (!offer) return;
    if (event.target.closest('[data-codes]')) showCodes(offer, products, load);
    if (event.target.closest('[data-pause]')) withBusy(event.target, async () => { await service.rpc('admin_set_offer', { p_offer: offer.id, p_active: !offer.active }); toast(offer.active ? 'Oferta en pausa: sus códigos no funcionan' : 'Oferta activa'); load(); });
  });
  load();
};

const createOffer = (products, done) => openDialog(html`<h2>Crear QR</h2><form class="formulario"><fieldset class="interruptor"><legend>¿Qué da?</legend>${Object.entries(BENEFITS).map(([id, label], index) => html`<label><input type="radio" name="benefit" value="${id}" ${index === 0 && 'checked'}>${label}</label>`)}</fieldset>
  <div data-detail></div><label>Nombre de la oferta<input name="name" required minlength="3" maxlength="80" placeholder="Regalo de inauguración"></label>
  <div class="dos-campos iguales"><label>Se puede usar hasta<input name="expires" type="date" required min="${inDays(0)}" value="${inDays(30)}"></label><label>Cuántos QR<input name="quantity" type="number" min="1" max="500" value="1" required inputmode="numeric"></label></div>
  <details><summary>Más opciones</summary><div class="formulario"><label>Ligar cada QR a un correo<textarea name="emails" rows="3" placeholder="Un correo por línea"></textarea><small>Solo esa persona podrá usarlo. Es la forma más segura de regalar.</small></label><label>Mensaje al canjear<input name="message" maxlength="300" placeholder="Gracias por acompañarnos"></label></div></details><div class="acciones"><button class="boton dorado">Crear QR</button></div></form>`,
{ onOpen: (dialog, close) => {
  const form = $('form', dialog); const detail = $('[data-detail]', dialog); const productSelect = (list, any) => html`<label>${any ? 'Se aplica a' : '¿Qué artículo?'}<select name="product">${any && html`<option value="">Cualquier compra</option>`}${list.map((item) => html`<option value="${item.id}">${item.name}</option>`)}</select></label>`;
  const drawDetail = () => render(detail, { suscripcion: html`<label>Duración<select name="amount"><option value="12">1 año</option><option value="6">6 meses</option><option value="3">3 meses</option><option value="1">1 mes</option></select></label>`, porcentaje: html`<div class="dos-campos iguales"><label>Porcentaje<input name="amount" type="number" min="1" max="100" value="20" required></label>${productSelect(products, true)}</div>`, monto: html`<div class="dos-campos iguales"><label>Pesos<input name="amount" type="number" min="1" max="100000" value="100" required></label>${productSelect(products, true)}</div>`, articulo: productSelect(products.filter((item) => item.kind === 'item'), false) }[form.elements.benefit.value]);
  form.addEventListener('change', (event) => { if (event.target.name === 'benefit') drawDetail(); }); form.elements.emails.addEventListener('input', (event) => { const count = event.target.value.split('\n').filter((line) => line.trim()).length; if (count) form.elements.quantity.value = count; form.elements.quantity.readOnly = count > 0; });
  drawDetail();
  form.addEventListener('submit', (event) => { event.preventDefault(); withBusy($('.boton', form), async () => {
    const values = Object.fromEntries(new FormData(form)); const emails = values.emails.split('\n').map((line) => line.trim()).filter(Boolean); const bad = emails.find((mail) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)); if (bad) throw new Error(`Revisa este correo: ${bad}`);
    const offer = { name: values.name, benefit: values.benefit, amount: Number(values.amount ?? 0) * (values.benefit === 'monto' ? 100 : 1), product_id: values.product ?? '', message: values.message, expires_at: endOfDay(values.expires) };
    const created = await service.rpc('admin_create_offer', { p_name: offer.name, p_benefit: offer.benefit, p_amount: offer.amount, p_product: offer.product_id, p_message: offer.message, p_expires: offer.expires_at, p_quantity: Number(values.quantity), p_emails: emails });
    close(); done(); showNewCodes(offer, created.codes, products);
  }); });
} });

const csv = (rows) => `\ufeff${rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n')}`;
// Única vez que se ven los códigos completos: la base guarda solo su huella.
const showNewCodes = (offer, codes, products) => { const benefit = describe(offer, products); const until = `Hasta el ${formatDate(offer.expires_at)}`; return openDialog(html`<h2>${codes.length === 1 ? 'Tu QR está listo' : `Tus ${codes.length} QR están listos`}</h2><p class="invitacion-guardar">${icon('alerta')}Guárdalos ahora. Por seguridad, no se vuelven a mostrar; si pierdes uno, puedes reemplazarlo.</p><div class="acciones no-imprimir"><button type="button" class="boton dorado" data-print>Imprimir o guardar en PDF</button>${codes.length > 1 && html`<button type="button" class="boton linea" data-csv>${icon('descargar')}Lista en Excel</button>`}</div>
  <div class="hoja-qr">${codes.map((item) => html`<article data-code="${item.code}">${qrSVG(redeemLink(item.code))}<h3>${offer.name}</h3><p>${benefit}</p><p class="codigo">${item.code}</p><p>${until}${item.assigned_to && html`<br>Para ${item.assigned_to}`}</p><div class="acciones no-imprimir"><button type="button" class="enlace" data-image>Descargar imagen</button><button type="button" class="enlace" data-link>Copiar enlace</button></div></article>`)}</div>`,
{ className: 'grande', onOpen: (dialog) => dialog.addEventListener('click', (event) => {
  const code = event.target.closest('[data-code]')?.dataset.code;
  if (event.target.closest('[data-image]')) withBusy(event.target, async () => downloadFile(`QR ${offer.name} ${code.slice(-4)}.png`, await qrCardPNG(redeemLink(code), { title: offer.name, detail: `${benefit} · ${until}`, code })));
  if (event.target.closest('[data-link]')) copyText(redeemLink(code));
  if (event.target.closest('[data-csv]')) downloadFile(`QR ${offer.name}.csv`, csv([['Código', 'Enlace', 'Beneficio', 'Vigencia', 'Correo'], ...codes.map((item) => [item.code, redeemLink(item.code), benefit, until, item.assigned_to])]), 'text/csv');
  if (event.target.closest('[data-print]')) print();
}) }); };

const STATUS = { disponible: 'Sin usar', canjeado: 'Usado', anulado: 'Anulado' };
const showCodes = (offer, products, done) => openDialog(html`<h2>${offer.name}</h2><p class="suave">${describe(offer, products)}</p><div data-codes></div>`, { onOpen: (dialog) => {
  const box = $('[data-codes]', dialog); let codes = [];
  const load = () => loadInto(box, async () => { codes = await service.rpc('admin_offer_codes', { p_offer: offer.id }); }, () => html`<ul class="filas">${codes.map((code) => html`<li data-id="${code.id}"><div class="crece"><b class="codigo">…${code.hint}</b><span>${code.status === 'canjeado' ? `${code.redeemed_name}${code.redeemed_email ? ` (${code.redeemed_email})` : ''} · ${formatDate(code.redeemed_at)}` : code.assigned_to ? `Para ${code.assigned_to}` : ''}</span></div><span class="etiqueta ${code.status === 'disponible' && 'oro'}">${STATUS[code.status]}</span>${code.status === 'disponible' && html`<button type="button" class="enlace" data-replace>Reemplazar</button>`}${code.status !== 'anulado' && html`<button type="button" class="enlace peligro" data-revoke>Anular</button>`}</li>`)}</ul>`);
  box.addEventListener('click', async (event) => {
    const code = codes.find((item) => item.id === event.target.closest('[data-id]')?.dataset.id); if (!code) return;
    if (event.target.closest('[data-replace]') && await confirmDialog('¿Reemplazar este QR?', 'El anterior deja de funcionar en este momento y te damos uno nuevo.', 'Reemplazar', { danger: false })) withBusy(null, async () => { const next = await service.rpc('admin_reissue_code', { p_code: code.id }); load(); showNewCodes(offer, [{ code: next, assigned_to: code.assigned_to }], products); });
    if (event.target.closest('[data-revoke]') && await confirmDialog('¿Anular este QR?', code.status === 'canjeado' ? 'La persona que lo usó perderá lo que recibió.' : 'Nadie podrá usarlo.', 'Anular')) withBusy(null, async () => { await service.rpc('admin_revoke_code', { p_code: code.id }); toast('QR anulado'); load(); done(); });
  });
  load();
} });

const PERIOD = { year: 'cada año', month: 'cada mes', item: 'una sola vez' };
export const mountProducts = (box) => {
  render(box, html`<p class="bajada">Mientras un producto no tenga precio, en la app aparece como «Muy pronto» y nadie puede pagarlo.</p><div data-list></div><p class="suave">Escribe el precio total, con IVA: es lo que se cobra y lo que la ley pide mostrar. Este precio es el de la web, que cobra con Stripe. En el iPhone cobra Apple y el precio se pone aparte, en App Store Connect. Los pasos para activar los dos están en ACTIVAR.md.</p>`);
  loadInto($('[data-list]', box), () => service.rpc('list_products'), (products) => html`<div class="productos">${products.map((product) => html`<form class="formulario tarjeta-suelta" data-id="${product.id}" data-kind="${product.kind}"><label>Nombre<input name="name" required minlength="2" maxlength="80" value="${product.name}"></label><label>Descripción<textarea name="description" rows="3" maxlength="400">${product.description}</textarea></label><label>Precio en pesos, ${PERIOD[product.kind]}<input name="price" type="number" min="10" max="100000" step="0.01" inputmode="decimal" value="${product.price_cents ? product.price_cents / 100 : ''}" placeholder="Sin precio"></label><label class="casilla"><input type="checkbox" name="active" ${product.active && 'checked'}><span>Mostrar en Suscripción</span></label>${product.apple_product_id && html`<small>En App Store Connect: <code>${product.apple_product_id}</code></small>`}<div class="acciones"><button class="boton dorado">Guardar</button></div></form>`)}</div>`);
  box.addEventListener('submit', (event) => { event.preventDefault(); const form = event.target; withBusy($('.boton', form), async () => { const values = new FormData(form); const price = values.get('price'); await service.rpc('admin_save_product', { p_id: form.dataset.id, p_kind: form.dataset.kind, p_name: values.get('name'), p_description: values.get('description'), p_price_cents: price ? Math.round(Number(price) * 100) : null, p_active: values.has('active') }); toast('Guardado'); }); });
};
