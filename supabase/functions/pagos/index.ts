// Cobros con Stripe. Ya no se venden suscripciones ni el libro: queda cancelar lo que siga vivo antes de borrar la cuenta.
// `customerFor` y `couponFor` son para la Tienda.
// Secretos: STRIPE_SECRET_KEY y APP_URL (dirección pública de la app; admite varias separadas por coma).
import { corsHeaders, database, env, signedInUser, type User } from '../_compartido/base.ts';
import { applySubscription, stripe } from '../_compartido/stripe.ts';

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
  try {
    const { action } = await request.json();
    if (action === 'cancel') return reply(await cancelNow(user));
    return reply({ error: 'unknown_action' }, 400);
  } catch (error) {
    console.error('pagos', error);
    return reply({ error: 'payment_unavailable' }, 502);
  }
};

(globalThis as any).Deno?.serve?.(handle);
