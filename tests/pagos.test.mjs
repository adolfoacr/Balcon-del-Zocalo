// Ejecuta las funciones de pago contra un Stripe y una base simulados. Uso: node --test tests/pagos.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

const secrets = { STRIPE_SECRET_KEY: 'sk_prueba', STRIPE_WEBHOOK_SECRET: 'whsec_prueba', APP_URL: 'https://app.ejemplo.com/', SUPABASE_URL: 'https://base.ejemplo.com', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'servicio' };
globalThis.Deno = { env: { get: (name) => secrets[name] } };
let calls = [], routes = {};
globalThis.fetch = async (url, options = {}) => {
  const call = { url: String(url), method: options.method ?? 'GET', body: options.body ?? '' };
  calls.push(call);
  const key = Object.keys(routes).find((route) => call.url.includes(route));
  const answer = typeof routes[key] === 'function' ? routes[key](call) : routes[key];
  return new Response(JSON.stringify(answer ?? null), { status: answer?.__status ?? 200 });
};
const pagos = (await import('../supabase/functions/pagos/index.ts')).handle;
const webhook = (await import('../supabase/functions/stripe-webhook/index.ts')).handle;
const start = (next) => { calls = []; routes = next; };
const user = { '/auth/v1/user': { id: 'u1', email: 'a@b.mx', email_confirmed_at: '2026-01-01' } };
const post = (body, origin = 'https://app.ejemplo.com') => pagos(new Request('https://x/pagos', { method: 'POST', headers: { Origin: origin, Authorization: 'Bearer t' }, body: JSON.stringify(body) }));
const signed = (event, secret = 'whsec_prueba', at = Math.floor(Date.now() / 1000)) => {
  const payload = JSON.stringify(event);
  const signature = createHmac('sha256', secret).update(`${at}.${payload}`).digest('hex');
  return webhook(new Request('https://x', { method: 'POST', headers: { 'Stripe-Signature': `t=${at},v1=${signature}` }, body: payload }));
};
const applied = (fn) => calls.filter((call) => call.url.endsWith(`/rpc/${fn}`)).map((call) => JSON.parse(call.body));

test('sin sesión no se abre un pago', async () => {
  start({ '/auth/v1/user': { __status: 401 } });
  assert.equal((await post({ action: 'cancel' })).status, 401);
});
test('ya no se venden suscripciones ni el libro, aunque alguien lo pida a mano', async () => {
  start(user);
  for (const body of [{ action: 'checkout', product: 'suscripcion-anual' }, { action: 'checkout', product: 'libro-pdf' }, { action: 'portal' }]) {
    const response = await post(body); assert.equal(response.status, 400); assert.equal((await response.json()).error, 'unknown_action');
  }
  assert.ok(!calls.some((call) => call.url.includes('api.stripe.com')));
});
test('antes de borrar la cuenta se cancela la suscripción que siga viva', async () => {
  start({ ...user, stripe_customer_of: 'cus_1', 'subscriptions?customer=cus_1': { data: [{ id: 'sub_1', status: 'active' }] }, 'subscriptions/sub_1': { id: 'sub_1', status: 'canceled', current_period_end: 2_000_000_000, metadata: { user_id: 'u1' } } });
  assert.deepEqual(await (await post({ action: 'cancel' })).json(), { ok: true });
  assert.ok(calls.some((call) => call.method === 'DELETE' && call.url.endsWith('/subscriptions/sub_1'))); assert.equal(applied('stripe_apply')[0].p_revoked, true);
});
test('otra página no recibe permiso para llamar a los pagos', async () => {
  start({ ...user, stripe_customer_of: null });
  assert.equal((await post({ action: 'cancel' }, 'https://otra.com')).headers.get('Access-Control-Allow-Origin'), 'null');
});
test('un aviso con firma falsa o vieja se rechaza', async () => {
  start({});
  const event = { id: 'e', type: 'checkout.session.completed', data: { object: { id: 'cs' } } };
  assert.equal((await signed(event, 'otra')).status, 400);
  assert.equal((await signed(event, 'whsec_prueba', Math.floor(Date.now() / 1000) - 900)).status, 400);
  assert.equal(calls.length, 0);
});
test('un aviso de una suscripción anterior todavía se anota', async () => {
  start({ 'checkout/sessions/cs_1': { id: 'cs_1', mode: 'subscription', payment_status: 'paid', subscription: 'sub_1', metadata: { discount_id: 'c1' } }, 'subscriptions/sub_1': { id: 'sub_1', status: 'active', current_period_end: 2_000_000_000, metadata: { user_id: 'u1' } } });
  assert.equal((await signed({ id: 'evt', type: 'checkout.session.completed', data: { object: { id: 'cs_1' } } })).status, 200);
  const [row] = applied('stripe_apply');
  assert.deepEqual([row.p_user, row.p_product, row.p_external, row.p_revoked, row.p_renews, row.p_discount], ['u1', 'suscripcion', 'sub_1', false, true, 'c1']);
});
test('OXXO sin pagar todavía no da acceso', async () => {
  start({ 'checkout/sessions/cs_2': { id: 'cs_2', mode: 'payment', payment_status: 'unpaid' } });
  await signed({ id: 'evt', type: 'checkout.session.completed', data: { object: { id: 'cs_2' } } });
  assert.equal(applied('stripe_apply').length, 0);
});
test('suscripción terminada retira el acceso y el reembolso retira la compra', async () => {
  start({ 'subscriptions/sub_1': { id: 'sub_1', status: 'canceled', items: { data: [{ current_period_end: 2_000_000_000 }] }, metadata: { user_id: 'u1' } } });
  await signed({ id: 'e1', type: 'customer.subscription.deleted', data: { object: { id: 'sub_1' } } });
  assert.equal(applied('stripe_apply')[0].p_revoked, true);
  await signed({ id: 'e2', type: 'charge.refunded', data: { object: { refunded: true, payment_intent: 'pi_1' } } });
  assert.equal(applied('stripe_revoke')[0].p_external, 'pi_1');
});
test('si la base falla, Stripe recibe un error y reintenta', async () => {
  start({ 'checkout/sessions/cs_1': { id: 'cs_1', mode: 'payment', payment_status: 'paid', payment_intent: 'pi_1', metadata: {} }, stripe_apply: { __status: 500 } });
  assert.equal((await signed({ id: 'evt', type: 'checkout.session.completed', data: { object: { id: 'cs_1' } } })).status, 500);
});

const order = { order_id: 'o1', number: 1001, currency: 'mxn', shipping_cents: 15000, customer_id: 'cus_1', discount: null, items: [{ name: 'Plato', unit_cents: 48000, quantity: 2 }] };
const cart = { action: 'tienda', items: [{ id: 'p1', quantity: 2, price_cents: 1 }], delivery: 'envio' };
const newSession = () => decodeURIComponent(calls.find((call) => call.url.endsWith('checkout/sessions'))?.body ?? '');
test('la Tienda cobra lo que dice la base, solo con tarjeta, y pide la dirección al enviar', async () => {
  start({ ...user, shop_open_sessions: [], shop_create_order: order, shop_attach_session: null, 'checkout/sessions': { id: 'cs_t', url: 'https://checkout.stripe.com/t' } });
  assert.deepEqual(await (await post(cart)).json(), { url: 'https://checkout.stripe.com/t', order: 'o1' });
  const session = newSession();
  for (const part of ['mode=payment', 'payment_method_types[0]=card', '[unit_amount]=48000', '[quantity]=2', 'allowed_countries][0]=MX', '[fixed_amount][amount]=15000', 'metadata[order_id]=o1', 'phone_number_collection[enabled]=true', 'success_url=https://app.ejemplo.com/#tienda/gracias/o1', 'cancel_url=https://app.ejemplo.com/#tienda/carrito']) assert.ok(session.includes(part), part);
  const minutes = (Number(session.match(/expires_at=(\d+)/)[1]) - Date.now() / 1000) / 60;
  assert.ok(minutes >= 30 && minutes < 45, 'la página caduca antes de que se liberen las piezas');
  assert.deepEqual(applied('shop_attach_session'), [{ p_order: 'o1', p_session: 'cs_t' }]);
});
test('en la página de pago el envío lleva su nombre y su precio, y el express también pide la dirección', async () => {
  for (const [delivery, cents, name] of [['envio', 20000, 'Envío terrestre'], ['express', 28000, 'Envío express']]) {
    start({ ...user, shop_open_sessions: [], shop_create_order: { ...order, shipping_cents: cents }, shop_attach_session: null, 'checkout/sessions': { id: 'cs_t', url: 'u' } });
    await post({ ...cart, delivery }); const session = newSession();
    assert.equal(applied('shop_create_order')[0].p_delivery, delivery);
    for (const part of ['allowed_countries][0]=MX', `[display_name]=${name}`, `[fixed_amount][amount]=${cents}`]) assert.ok(session.includes(part), part);
  }
});
test('al recoger no se pide dirección, y desde el iPhone se regresa a la web', async () => {
  start({ ...user, shop_open_sessions: [], shop_create_order: { ...order, shipping_cents: 0, discount: { code_id: 'c1', benefit: 'monto', amount: 5000 } }, '/coupons': {}, 'checkout/sessions': { id: 'cs_t', url: 'u' } });
  await post({ ...cart, delivery: 'recoger' }, 'capacitor://localhost');
  const session = newSession();
  assert.ok(!session.includes('shipping_')); assert.match(session, /\[coupon\]=bz-c1/); assert.match(session, /cancel_url=https:\/\/app\.ejemplo\.com\/#tienda(&|$)/);
});
test('sin piezas no se llega a Stripe, y si Stripe falla el pedido se cancela', async () => {
  start({ ...user, shop_open_sessions: [], shop_create_order: { error: 'out_of_stock' } });
  assert.equal((await (await post(cart)).json()).error, 'out_of_stock'); assert.equal(newSession(), '');
  start({ ...user, shop_open_sessions: [], shop_create_order: order, 'checkout/sessions': { __status: 500 } });
  assert.equal((await post(cart)).status, 502); assert.deepEqual(applied('shop_cancel_order'), [{ p_order: 'o1' }]);
});
test('abrir otro pago cierra el anterior, salvo que ya esté pagado', async () => {
  start({ ...user, shop_open_sessions: [{ order_id: 'v1', session_id: 'cs_v1' }, { order_id: 'v2', session_id: 'cs_v2' }, { order_id: 'v3', session_id: null }], shop_create_order: order,
    'cs_v1/expire': { status: 'expired' }, 'cs_v2/expire': { __status: 400 }, 'sessions/cs_v2': { status: 'complete' }, 'checkout/sessions': { id: 'cs_t', url: 'u' } });
  await post(cart);
  assert.deepEqual(applied('shop_cancel_order').map((call) => call.p_order), ['v1', 'v3']);
});
test('un pedido pagado se anota con su dirección y no da accesos', async () => {
  const address = { line1: 'Calle 1', postal_code: '06000' };
  start({ 'checkout/sessions/cs_t': { id: 'cs_t', mode: 'payment', payment_status: 'paid', payment_intent: 'pi_t', amount_total: 111000, livemode: false, metadata: { order_id: 'o1', user_id: 'u1', discount_id: '' }, customer_details: { email: 'a@b.mx', phone: '55', name: 'Ana' }, shipping_details: { name: 'Ana L.', address } } });
  assert.equal((await signed({ id: 'evt', type: 'checkout.session.completed', data: { object: { id: 'cs_t' } } })).status, 200);
  assert.deepEqual(applied('shop_mark_paid'), [{ p_event: 'evt', p_type: 'checkout.session.completed', p_order: 'o1', p_payment: 'pi_t', p_total: 111000, p_email: 'a@b.mx', p_recipient: 'Ana L.', p_phone: '55', p_address: address, p_test: true, p_discount: null }]);
  assert.equal(applied('stripe_apply').length, 0);
});
test('reembolso y aclaración llegan a la Tienda; un reembolso parcial no', async () => {
  start({});
  await signed({ id: 'e1', type: 'charge.refunded', data: { object: { refunded: false, payment_intent: 'pi_t' } } }); assert.equal(calls.length, 0);
  await signed({ id: 'e2', type: 'charge.refunded', data: { object: { refunded: true, payment_intent: 'pi_t' } } }); assert.equal(applied('shop_mark_refunded')[0].p_payment, 'pi_t');
  await signed({ id: 'e3', type: 'charge.dispute.created', data: { object: { payment_intent: 'pi_t' } } }); assert.equal(applied('shop_mark_disputed')[0].p_payment, 'pi_t');
});
