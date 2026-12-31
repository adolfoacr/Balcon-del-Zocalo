// La Tienda de la demostración: repite las reglas de supabase/tienda.sql con piezas de ejemplo.
const DAY = 86400000;
const piece = (id, name, category, pesos, days, extra = {}) => ({
  id, name, category, description: 'Pieza de ejemplo de la demostración. Aquí van las medidas, el material y los cuidados de cada pieza.', price_cents: pesos * 100, currency: 'mxn', photos: [], stock: 8, ships: true, featured: false, active: true,
  created_at: new Date(Date.now() - days * DAY).toISOString(), ...extra,
});
export const shopSeed = () => ({
  shopSettings: { pickup: true, pickup_text: 'Balcón del Zócalo, Av. 5 de Mayo 61, Centro Histórico, Ciudad de México', shipping: true, shipping_cents: 20000, free_from_cents: 250000, shipping_text: 'Llega en 3 a 5 días hábiles.', express_cents: 28000, express_text: 'Llega en 1 a 2 días hábiles.' },
  shopProducts: [
    piece('pieza-1', 'Estatuilla de ejemplo', 'Estatuillas', 1450, 2, { featured: true, stock: 2 }), piece('pieza-2', 'Plato hondo de ejemplo', 'Platos', 480, 5), piece('pieza-3', 'Plato extendido de ejemplo', 'Platos', 620, 1),
    piece('pieza-4', 'Estatuilla grande de ejemplo', 'Estatuillas', 3200, 9, { ships: false, stock: 1 }), piece('pieza-5', 'Taza de ejemplo', 'Tazas', 290, 12), piece('pieza-6', 'Cuenco de ejemplo', 'Platos', 350, 20, { stock: 0 }),
  ],
  shopOrders: [],
});

const HIDDEN_FROM_BUYER = ['user_id', 'email', 'recipient', 'phone', 'address', 'payment_id', 'needs_review'];
const OPEN = ['pagado', 'preparando', 'listo', 'enviado'];
export const shopHandlers = ({ data, user, isAdmin, fail }) => {
  const notify = (person, title, body) => { if (person === user()?.id || isAdmin()) data().notifications.unshift({ id: crypto.randomUUID(), title, body, link: '#cuenta', is_read: false, created_at: new Date().toISOString() }); };
  return {
    shop_catalog: () => ({ settings: data().shopSettings, products: data().shopProducts.filter((item) => item.active || isAdmin()).sort((a, b) => b.featured - a.featured || b.created_at.localeCompare(a.created_at)).map((item) => ({ ...item, available: item.stock, stock: isAdmin() ? item.stock : null })) }),
    my_shop_orders: () => data().shopOrders.filter((order) => order.user_id === user()?.id).map((order) => Object.fromEntries(Object.entries(order).filter(([key]) => !HIDDEN_FROM_BUYER.includes(key)))),
    admin_save_shop_product: ({ p_id: id, p_name: name, p_description: description, p_category: category, p_price_cents: price, p_photos: photos, p_stock: stock, p_ships: ships, p_featured: featured, p_active: active }) => {
      const list = data().shopProducts; const values = { name, description, category, price_cents: price, photos, stock, ships, featured, active }; const known = list.find((item) => item.id === id);
      if (known) Object.assign(known, values); else list.push({ id: id ?? crypto.randomUUID(), currency: 'mxn', created_at: new Date().toISOString(), ...values });
      return known?.id ?? list.at(-1).id;
    },
    admin_delete_shop_product: ({ p_id: id }) => { data().shopProducts = data().shopProducts.filter((item) => item.id !== id); },
    admin_save_shop_settings: ({ p_pickup: pickup, p_pickup_text: pickupText, p_shipping: shipping, p_shipping_cents: shippingCents, p_free_from_cents: freeFrom, p_shipping_text: shippingText, p_express_cents: expressCents = null, p_express_text: expressText = '' }) => { data().shopSettings = { pickup, pickup_text: pickupText, shipping, shipping_cents: shippingCents ?? 0, free_from_cents: freeFrom, shipping_text: shippingText, express_cents: expressCents, express_text: expressText }; },
    admin_shop_orders: ({ p_open: open = true, p_take: take = 50, p_skip: skip = 0 }) => ({ open: data().shopOrders.filter((order) => OPEN.includes(order.status)).length, items: data().shopOrders.filter((order) => !open || OPEN.includes(order.status)).slice(skip, skip + take) }),
    admin_set_shop_order: ({ p_order: id, p_status: status, p_tracking: tracking = '' }) => {
      const order = data().shopOrders.find((item) => item.id === id); if (!order || order.status === 'reembolsado') fail('invalid_order_status');
      if (order.status !== status && ['listo', 'enviado'].includes(status)) notify(order.user_id, `Tu pedido ${order.number} ${status === 'listo' ? 'ya está listo para recoger' : 'va en camino'}`, status === 'listo' ? data().shopSettings.pickup_text : tracking && `Guía: ${tracking}`);
      Object.assign(order, { status, tracking, needs_review: false });
    },
  };
};

// El mejor descuento para «cualquier compra» que la persona haya canjeado y no haya usado.
const bestDiscount = ({ codes, offers }, buyer, subtotal) => codes.filter((code) => code.redeemed_by === buyer && code.status === 'canjeado' && !code.used).map((code) => ({ code, offer: offers.find((offer) => offer.id === code.offer_id) }))
  .filter(({ offer }) => offer?.active && !offer.product_id && ['porcentaje', 'monto'].includes(offer.benefit) && offer.expires_at > new Date().toISOString())
  .map(({ code, offer }) => ({ code, cents: Math.min(subtotal, offer.benefit === 'porcentaje' ? Math.round((subtotal * offer.amount) / 100) : offer.amount) })).sort((a, b) => b.cents - a.cents)[0];

// Compra simulada: hace de una vez lo que en la app real hacen el servidor y Stripe.
export const buyInDemo = ({ data, member, user, fail }, items, delivery) => {
  const buyer = member(); const { shopProducts, shopSettings: settings, shopOrders } = data();
  const offered = { recoger: settings.pickup, envio: settings.shipping, express: settings.shipping && settings.express_cents !== null };
  if (!offered[delivery]) fail('delivery_unavailable');
  const rows = items.map(({ id, quantity }) => ({ quantity, product: shopProducts.find((item) => item.id === id && item.active) ?? fail('product_not_found') }));
  if (delivery !== 'recoger' && rows.some(({ product }) => !product.ships)) fail('pickup_only');
  if (rows.some(({ product, quantity }) => product.stock !== null && product.stock < quantity)) fail('out_of_stock');
  const subtotal = rows.reduce((sum, { product, quantity }) => sum + product.price_cents * quantity, 0);
  const ground = settings.free_from_cents !== null && subtotal >= settings.free_from_cents ? 0 : settings.shipping_cents;
  const shipping = { recoger: 0, envio: ground, express: settings.express_cents }[delivery];
  const discount = bestDiscount(data(), buyer, subtotal); if (discount) discount.code.used = true;
  for (const { product, quantity } of rows) if (product.stock !== null) product.stock -= quantity;
  const order = {
    id: crypto.randomUUID(), number: 1001 + shopOrders.length, user_id: buyer, status: 'pagado', delivery: delivery === 'recoger' ? 'recoger' : 'envio', express: delivery === 'express', subtotal_cents: subtotal, shipping_cents: shipping, total_cents: subtotal + shipping - (discount?.cents ?? 0), currency: 'mxn', tracking: '', test: false, needs_review: false, paid_at: new Date().toISOString(),
    email: user().email, recipient: user().name, phone: '55 0000 0000', payment_id: '', address: delivery !== 'recoger' ? { line1: 'Calle de ejemplo 10', line2: 'Colonia Centro', postal_code: '06000', city: 'Ciudad de México', state: 'CDMX', country: 'MX' } : null,
    items: rows.map(({ product, quantity }) => ({ product_id: product.id, name: product.name, unit_cents: product.price_cents, quantity })),
  };
  shopOrders.unshift(order); return order;
};
