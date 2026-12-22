// La app de iPhone entrega aquí los recibos firmados de sus compras, y quedan ligados a la cuenta con la sesión abierta.
// No necesita secretos. Publicar con --no-verify-jwt: la sesión se comprueba aquí, igual que en «pagos».
import { corsHeaders, signedInUser } from '../_compartido/base.ts';
import { applyTransaction } from '../_compartido/apple.ts';

const MAX_RECEIPTS = 20;

const confirm = async (receipt: string, userId: string) => {
  try {
    return await applyTransaction(receipt, null, userId);
  } catch (error) {
    if (!String(error).includes('apple_signature')) throw error;
    console.warn('apple', error);
    return 'invalid_receipt';
  }
};

export const handle = async (request: Request): Promise<Response> => {
  const headers = { ...corsHeaders(request.headers.get('Origin') ?? ''), 'Content-Type': 'application/json' };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  try {
    const user = await signedInUser(request);
    if (!user?.email_confirmed_at) return reply({ error: 'confirmed_account_required' }, 401);
    const { receipts } = await request.json();
    if (!Array.isArray(receipts) || receipts.length > MAX_RECEIPTS) return reply({ error: 'invalid_receipt' }, 400);
    const results = [];
    for (const receipt of receipts) results.push(await confirm(String(receipt), user.id));
    return reply({ results });
  } catch (error) {
    console.error('apple', error);
    return reply({ error: 'confirmation_unavailable' }, 502);
  }
};

(globalThis as any).Deno?.serve?.(handle);
