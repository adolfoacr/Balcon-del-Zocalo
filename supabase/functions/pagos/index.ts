// Pagos con Stripe: abrir la página de pago de la web y la de la Tienda (en todas las versiones de la app), abrir el portal del cliente y cancelar antes de borrar la cuenta.
// Secretos: STRIPE_SECRET_KEY y APP_URL (dirección pública de la app; admite varias separadas por coma).
import { allowedOrigins, corsHeaders, database, env, signedInUser, type User } from '../_compartido/base.ts';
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

// Lo que esta persona dejó sin pagar se cierra antes de abrir otra página de pago: así no paga dos veces ni aparta piezas de más.
const closeUnpaidOrders = async (user: User) => {
  for (const { order_id, session_id } of await database('shop_open_sessions', { p_user: user.id })) {
    if (session_id) {
      const path = `checkout/sessions/${encodeURIComponent(session_id)}`;
      const closed = await stripe('POST', `${path}/expire`).catch(() => stripe('GET', path));
      if (closed.status === 'complete') continue; // se acaba de pagar: el aviso de Stripe viene en camino
    }
    await database('shop_cancel_order', { p_order: order_id });
  }
};

// Stripe admite entre 30 minutos y 24 horas. shop_available (supabase/tienda.sql) aparta las piezas durante 45.
const SHOP_PAYMENT_SECONDS = 31 * 60;

const openShopCheckout = async (user: User, items: unknown, delivery: string, returnTo: string, cancelPage: string) => {
  await closeUnpaidOrders(user);
  const order = await database('shop_create_order', { p_user: user.id, p_items: items, p_delivery: delivery });
  if (order.error) return { error: order.error };
  const metadata = { user_id: user.id, order_id: order.order_id, discount_id: order.discount?.code_id ?? '' };
  try {
    const session = await stripe('POST', 'checkout/sessions', {
      mode: 'payment',
      customer: await customerFor(user, order.customer_id),
      client_reference_id: user.id,
      locale: 'es-419',
      // Solo tarjeta: con OXXO o transferencia se paga días después y no se pueden apartar las piezas tanto tiempo.
      payment_method_types: ['card'],
      expires_at: Math.floor(Date.now() / 1000) + SHOP_PAYMENT_SECONDS,
      success_url: `${returnTo}#tienda/gracias/${order.order_id}`,
      cancel_url: `${returnTo}#${cancelPage}`,
      line_items: order.items.map((item: any) => ({
        quantity: item.quantity,
        price_data: { currency: order.currency, unit_amount: item.unit_cents, product_data: { name: item.name } },
      })),
      phone_number_collection: { enabled: true },
      ...(delivery === 'envio' ? {
        shipping_address_collection: { allowed_countries: ['MX'] },
        shipping_options: [{ shipping_rate_data: { type: 'fixed_amount', display_name: 'Envío a domicilio', fixed_amount: { amount: order.shipping_cents, currency: order.currency } } }],
      } : {}),
      ...(order.discount ? { discounts: [{ coupon: await couponFor(order.discount, order.currency) }] } : {}),
      metadata,
      payment_intent_data: { metadata, description: `Tienda, pedido ${order.number}` },
    }, `pedido-${order.order_id}`);
    await database('shop_attach_session', { p_order: order.order_id, p_session: session.id });
    return { url: session.url, order: order.order_id };
  } catch (error) {
    await database('shop_cancel_order', { p_order: order.order_id });
    throw error;
  }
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
  const website = allowedOrigins().find((url) => new URL(url).origin === origin);
  const returnTo = website ?? allowedOrigins()[0];
  try {
    const { action, product, items, delivery } = await request.json();
    if (action === 'checkout') return reply(await openCheckout(user, String(product ?? ''), returnTo));
    // Desde la app del teléfono se paga en el navegador, que no tiene su carrito: ahí se regresa a la Tienda.
    if (action === 'tienda') return reply(await openShopCheckout(user, items ?? null, String(delivery ?? ''), returnTo, website ? 'tienda/carrito' : 'tienda'));
    if (action === 'portal') return reply(await openPortal(user, returnTo));
    if (action === 'cancel') return reply(await cancelNow(user));
    return reply({ error: 'unknown_action' }, 400);
  } catch (error) {
    console.error('pagos', error);
    return reply({ error: 'payment_unavailable' }, 502);
  }
};

(globalThis as any).Deno?.serve?.(handle);
