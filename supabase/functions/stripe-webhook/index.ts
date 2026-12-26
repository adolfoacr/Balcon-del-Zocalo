// Avisos de Stripe. Es el único camino por el que un pago se convierte en acceso o en un pedido pagado.
// Secretos: STRIPE_SECRET_KEY y STRIPE_WEBHOOK_SECRET. Publicar con --no-verify-jwt: la firma de Stripe hace esa función.
import { database, env } from '../_compartido/base.ts';
import { applySubscription, stripe } from '../_compartido/stripe.ts';

const SIGNATURE_TOLERANCE_SECONDS = 300;

const constantTimeEquals = (a: string, b: string): boolean => {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
};

export const verifySignature = async (payload: string, header: string, secret: string, now = Date.now() / 1000): Promise<boolean> => {
  const parts = header.split(',').map((part) => part.trim().split('='));
  const timestamp = parts.find(([key]) => key === 't')?.[1];
  const signatures = parts.filter(([key]) => key === 'v1').map(([, value]) => value);
  if (!secret || !timestamp || Math.abs(now - Number(timestamp)) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(`${timestamp}.${payload}`));
  const expected = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return signatures.some((signature) => constantTimeEquals(signature, expected));
};

// Pedido de la Tienda. La dirección, el teléfono y el correo los escribe la persona en la página de Stripe.
const applyOrder = (event: any, session: any, discountId: string | null) => {
  const shipping = session.shipping_details ?? session.collected_information?.shipping_details;
  const buyer = session.customer_details ?? {};
  return database('shop_mark_paid', {
    p_event: event.id, p_type: event.type, p_order: session.metadata.order_id, p_payment: session.payment_intent, p_total: session.amount_total,
    p_email: buyer.email ?? '', p_recipient: shipping?.name ?? buyer.name ?? '', p_phone: buyer.phone ?? '', p_address: shipping?.address ?? null,
    p_test: !session.livemode, p_discount: discountId,
  });
};

// Se consulta el pago de nuevo en Stripe: así el orden en que lleguen los avisos no cambia el resultado.
const applyCheckout = async (event: any) => {
  const session = await stripe('GET', `checkout/sessions/${encodeURIComponent(event.data.object.id)}`);
  if (!['paid', 'no_payment_required'].includes(session.payment_status)) return; // OXXO y transferencias avisan después
  const discountId = session.metadata?.discount_id || null;
  if (session.metadata?.order_id) return applyOrder(event, session, discountId);
  if (session.mode === 'subscription') return applySubscription(event, session.subscription, discountId);
  await database('stripe_apply', {
    p_event: event.id, p_type: event.type, p_user: session.metadata?.user_id ?? null, p_product: session.metadata?.product_id,
    p_external: session.payment_intent ?? session.id, p_expires: null, p_revoked: false, p_renews: false, p_discount: discountId,
  });
};

// El aviso no dice si el pago era de un acceso o de la Tienda: cada función solo toca lo suyo.
const undoPayment = async (event: any, shopFunction: string) => {
  const payment = event.data.object.payment_intent;
  if (!payment) return;
  await database('stripe_revoke', { p_event: event.id, p_type: event.type, p_external: payment });
  await database(shopFunction, { p_event: event.id, p_type: event.type, p_payment: payment });
};

const applyEvent = async (event: any) => {
  const object = event.data.object;
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded':
      return applyCheckout(event);
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
      return applySubscription(event, object.id);
    case 'charge.refunded':
      if (object.refunded) await undoPayment(event, 'shop_mark_refunded');
      return;
    case 'charge.dispute.created':
      await undoPayment(event, 'shop_mark_disputed');
  }
};

export const handle = async (request: Request): Promise<Response> => {
  const payload = await request.text();
  const valid = await verifySignature(payload, request.headers.get('Stripe-Signature') ?? '', env('STRIPE_WEBHOOK_SECRET'));
  if (!valid) return new Response('firma no válida', { status: 400 });
  try {
    await applyEvent(JSON.parse(payload));
    return new Response('ok');
  } catch (error) {
    console.error('stripe-webhook', error);
    return new Response('reintentar', { status: 500 }); // Stripe vuelve a enviar el aviso
  }
};

(globalThis as any).Deno?.serve?.(handle);
