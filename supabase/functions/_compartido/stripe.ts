// Piezas comunes a las dos funciones de pago. Las claves viven en los secretos de Supabase, nunca en el repo.
const STRIPE_VERSION = '2024-06-20';

type Json = Record<string, any>;

export const env = (name: string): string => (globalThis as any).Deno?.env.get(name) ?? '';

const formEncode = (value: Json, prefix = ''): string[] =>
  Object.entries(value).flatMap(([key, item]) => {
    const name = prefix ? `${prefix}[${key}]` : key;
    if (item === undefined || item === null) return [];
    if (typeof item === 'object') return formEncode(item, name);
    return [`${encodeURIComponent(name)}=${encodeURIComponent(String(item))}`];
  });

export const stripe = async (method: string, path: string, body?: Json, idempotencyKey?: string): Promise<Json> => {
  const response = await fetch(`https://api.stripe.com/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env('STRIPE_SECRET_KEY')}`,
      'Stripe-Version': STRIPE_VERSION,
      'Content-Type': 'application/x-www-form-urlencoded',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: body ? formEncode(body).join('&') : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data?.error?.message ?? 'stripe_error'), { code: data?.error?.code });
  return data;
};

export const database = async (fn: string, args: Json): Promise<any> => {
  const key = env('SUPABASE_SERVICE_ROLE_KEY');
  const response = await fetch(`${env('SUPABASE_URL')}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`database_${fn}: ${text}`);
  return text ? JSON.parse(text) : null;
};

// Un día de margen: el aviso de renovación puede llegar después de la hora exacta de corte.
const RENEWAL_MARGIN_SECONDS = 86_400;
const LIVE_STATUSES = ['active', 'trialing', 'past_due'];

export const applySubscription = async (event: { id: string; type: string }, subscriptionId: string, discountId: string | null = null) => {
  const subscription = await stripe('GET', `subscriptions/${encodeURIComponent(subscriptionId)}`);
  if (subscription.status === 'incomplete') return;
  const periodEnd = subscription.current_period_end ?? subscription.items?.data?.[0]?.current_period_end;
  await database('stripe_apply', {
    p_event: event.id, p_type: event.type,
    p_user: subscription.metadata?.user_id ?? null,
    p_product: 'suscripcion', p_external: subscription.id,
    p_expires: new Date((periodEnd + RENEWAL_MARGIN_SECONDS) * 1000).toISOString(),
    p_revoked: !LIVE_STATUSES.includes(subscription.status),
    p_renews: LIVE_STATUSES.includes(subscription.status) && !subscription.cancel_at_period_end,
    p_discount: discountId,
  });
};
