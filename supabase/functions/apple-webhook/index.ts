// Avisos de la App Store (App Store Server Notifications, versión 2): renovaciones, cancelaciones, cobros fallidos y reembolsos.
// No necesita secretos. Publicar con --no-verify-jwt: la firma de Apple hace esa función.
import { applyTransaction, BUNDLE_ID } from '../_compartido/apple.ts';
import { readSigned } from '../_compartido/firma-apple.ts';

export const handle = async (request: Request): Promise<Response> => {
  try {
    const { signedPayload } = await request.json();
    const { notificationType, subtype, data } = await readSigned(signedPayload);
    if (data?.bundleId !== BUNDLE_ID) return new Response('otra app', { status: 400 });
    if (!data.signedTransactionInfo) return new Response('ok'); // aviso de prueba, sin compra
    const outcome = await applyTransaction(data.signedTransactionInfo, data.signedRenewalInfo ?? null, null);
    console.log('apple-webhook', notificationType, subtype ?? '', outcome);
    // Un producto sin registrar se corrige en la base; Apple repite el aviso durante tres días.
    return outcome === 'unknown_product' ? new Response('producto desconocido', { status: 500 }) : new Response('ok');
  } catch (error) {
    console.error('apple-webhook', error);
    const isInvalid = error instanceof SyntaxError || String(error).includes('apple_signature');
    return isInvalid ? new Response('firma no válida', { status: 400 }) : new Response('reintentar', { status: 500 });
  }
};

(globalThis as any).Deno?.serve?.(handle);
