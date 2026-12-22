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
  assert.equal((await post({ action: 'checkout', product: 'suscripcion-anual' })).status, 401);
});
test('la suscripción anual cobra el precio de la base con un cupón de un solo uso', async () => {
  start({ ...user, stripe_checkout_context: { id: 'suscripcion-anual', kind: 'year', name: 'Anual', price_cents: 99900, currency: 'mxn', customer_id: null, discount: { code_id: 'c1', benefit: 'porcentaje', amount: 20 } }, '/customers': { id: 'cus_1' }, '/coupons': {}, 'checkout/sessions': { url: 'https://checkout.stripe.com/x' } });
  const response = await post({ action: 'checkout', product: 'suscripcion-anual', price: 1 });
  assert.equal((await response.json()).url, 'https://checkout.stripe.com/x');
  const session = decodeURIComponent(calls.find((call) => call.url.endsWith('checkout/sessions')).body);
  assert.match(session, /mode=subscription/); assert.match(session, /\[unit_amount\]=99900/); assert.match(session, /\[interval\]=year/); assert.match(session, /\[coupon\]=bz-c1/);
  assert.match(calls.find((call) => call.url.endsWith('/coupons')).body, /max_redemptions=1/);
});
test('un producto sin precio no llega a Stripe', async () => {
  start({ ...user, stripe_checkout_context: { error: 'price_missing' } });
  assert.equal((await (await post({ action: 'checkout', product: 'libro-pdf' })).json()).error, 'price_missing');
  assert.ok(!calls.some((call) => call.url.includes('api.stripe.com')));
});
test('otra página no recibe permiso para llamar a los pagos', async () => {
  start({ ...user, stripe_customer_of: null });
  assert.equal((await post({ action: 'portal' }, 'https://otra.com')).headers.get('Access-Control-Allow-Origin'), 'null');
});
test('un aviso con firma falsa o vieja se rechaza', async () => {
  start({});
  const event = { id: 'e', type: 'checkout.session.completed', data: { object: { id: 'cs' } } };
  assert.equal((await signed(event, 'otra')).status, 400);
  assert.equal((await signed(event, 'whsec_prueba', Math.floor(Date.now() / 1000) - 900)).status, 400);
  assert.equal(calls.length, 0);
});
test('pago confirmado de la suscripción da acceso y gasta el descuento', async () => {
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
