// Pagos desde la web: abrir Stripe Checkout, abrir el portal del cliente y cancelar antes de borrar la cuenta.
// Secretos: STRIPE_SECRET_KEY y APP_URL (dirección pública de la app; admite varias separadas por coma).
import { applySubscription, database, env, stripe } from '../_compartido/stripe.ts';

type User = { id: string; email: string; email_confirmed_at?: string };

const allowedOrigins = () => env('APP_URL').split(',').map((url) => url.trim()).filter(Boolean);

const corsHeaders = (origin: string) => ({
  'Access-Control-Allow-Origin': allowedOrigins().some((url) => new URL(url).origin === origin) ? origin : 'null',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
});

const signedInUser = async (request: Request): Promise<User | null> => {
  const response = await fetch(`${env('SUPABASE_URL')}/auth/v1/user`, {
    headers: { apikey: env('SUPABASE_ANON_KEY'), Authorization: request.headers.get('Authorization') ?? '' },
  });
  return response.ok ? await response.json() : null;
};

const customerFor = async (user: User, knownCustomer: string | null): Promise<string> => {
  if (knownCustomer) return knownCustomer;
  const customer = await stripe('POST', 'customers', { email: user.email, metadata: { user_id: user.id } }, `cliente-${user.id}`);
  await database('stripe_link_customer', { p_user: user.id, p_customer: customer.id });
  return customer.id;
};

// El cupón lleva el id del código canjeado y admite un solo uso: dos pagos abiertos a la vez no lo gastan dos veces.
const couponFor = async (discount: { code_id: string; benefit: string; amount: number }, currency: string): Promise<string> => {
  const id = `bz-${discount.code_id}`;
  const value = discount.benefit === 'porcentaje' ? { percent_off: discount.amount } : { amount_off: discount.amount, currency };
  try {
    await stripe('POST', 'coupons', { id, duration: 'once', max_redemptions: 1, ...value });
  } catch (error) {
    if ((error as any).code !== 'resource_already_exists') throw error;
  }
  return id;
};

const openCheckout = async (user: User, productId: string, returnTo: string) => {
  const context = await database('stripe_checkout_context', { p_user: user.id, p_product: productId });
  if (context.error) return { error: context.error };
  const customer = await customerFor(user, context.customer_id);
  const isSubscription = context.kind !== 'item';
  const metadata = { user_id: user.id, product_id: context.id, discount_id: context.discount?.code_id ?? '' };
  const session = await stripe('POST', 'checkout/sessions', {
    mode: isSubscription ? 'subscription' : 'payment',
    customer,
    client_reference_id: user.id,
    locale: 'es-419',
    success_url: `${returnTo}#cuenta/pago-listo`,
    cancel_url: `${returnTo}#planes`,
    line_items: [{
      quantity: 1,
      price_data: {
        currency: context.currency,
        unit_amount: context.price_cents,
        product_data: { name: context.name },
        ...(isSubscription ? { recurring: { interval: context.kind } } : {}),
      },
    }],
    ...(context.discount ? { discounts: [{ coupon: await couponFor(context.discount, context.currency) }] } : {}),
    metadata,
    ...(isSubscription ? { subscription_data: { metadata } } : { payment_intent_data: { metadata } }),
  });
  return { url: session.url };
};

const openPortal = async (user: User, returnTo: string) => {
  const customer = await database('stripe_customer_of', { p_user: user.id });
  if (!customer) return { error: 'no_customer' };
  const session = await stripe('POST', 'billing_portal/sessions', { customer, return_url: `${returnTo}#cuenta` });
  return { url: session.url };
};

const cancelNow = async (user: User) => {
  const customer = await database('stripe_customer_of', { p_user: user.id });
  if (!customer) return { ok: true };
  const list = await stripe('GET', `subscriptions?customer=${encodeURIComponent(customer)}&status=all&limit=100`);
  for (const subscription of list.data) {
    if (!['canceled', 'incomplete_expired'].includes(subscription.status)) await stripe('DELETE', `subscriptions/${subscription.id}`);
    await applySubscription({ id: `cancelacion-${subscription.id}`, type: 'cuenta.eliminada' }, subscription.id);
  }
  return { ok: true };
};

export const handle = async (request: Request): Promise<Response> => {
  const origin = request.headers.get('Origin') ?? '';
  const reply = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' } });
  if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders(origin) });
  if (!env('STRIPE_SECRET_KEY') || !env('APP_URL')) return reply({ error: 'not_configured' }, 503);
  const user = await signedInUser(request);
  if (!user?.email_confirmed_at) return reply({ error: 'confirmed_account_required' }, 401);
  const returnTo = allowedOrigins().find((url) => new URL(url).origin === origin) ?? allowedOrigins()[0];
  try {
    const { action, product } = await request.json();
    if (action === 'checkout') return reply(await openCheckout(user, String(product ?? ''), returnTo));
    if (action === 'portal') return reply(await openPortal(user, returnTo));
    if (action === 'cancel') return reply(await cancelNow(user));
    return reply({ error: 'unknown_action' }, 400);
  } catch (error) {
    console.error('pagos', error);
    return reply({ error: 'payment_unavailable' }, 502);
  }
};

(globalThis as any).Deno?.serve?.(handle);
