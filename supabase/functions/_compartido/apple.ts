// Convierte una compra de la App Store en acceso. Lo usan la app (al comprar) y los avisos de Apple (al renovar o reembolsar).
import { database } from './base.ts';
import { readSigned } from './firma-apple.ts';

// El mismo identificador que iphone/capacitor.config.json. No es secreto.
export const BUNDLE_ID = 'com.balcondelzocalo.idbalcon';
// Un día de margen, igual que con Stripe: el aviso de renovación puede llegar después de la hora exacta de corte.
const RENEWAL_MARGIN = 86_400_000;

const asDate = (milliseconds: number) => new Date(milliseconds).toISOString();

export type Outcome = 'ok' | 'other_account' | 'unknown_product' | 'unclaimed';

// `claimant` es la cuenta que tiene la sesión abierta en el iPhone; en los avisos de Apple no hay ninguna.
export const applyTransaction = async (signedTransaction: string, signedRenewal: string | null, claimant: string | null): Promise<Outcome> => {
  const transaction = await readSigned(signedTransaction);
  const renewal = signedRenewal ? await readSigned(signedRenewal) : null;
  if (transaction.bundleId !== BUNDLE_ID) throw new Error('apple_signature: other_app');
  // «Sandbox» se acepta a propósito: con él compran TestFlight y el equipo de revisión de Apple, sin cobro real.
  const isProduction = transaction.environment === 'Production';
  const ends = transaction.expiresDate ? Math.max(transaction.expiresDate, renewal?.gracePeriodExpiresDate ?? 0) + (isProduction ? RENEWAL_MARGIN : 0) : null;
  return database('apple_apply', {
    p_claimant: claimant,
    p_buyer: transaction.appAccountToken ?? null,
    p_apple_product: transaction.productId,
    p_external: `${isProduction ? '' : 'prueba-'}${transaction.originalTransactionId}`,
    p_expires: ends && asDate(ends),
    p_revoked: Boolean(transaction.revocationDate),
    p_renews: renewal ? renewal.autoRenewStatus === 1 : null,
    p_purchased: asDate(transaction.purchaseDate),
    p_signed: asDate(Math.max(transaction.signedDate, renewal?.signedDate ?? 0)),
  });
};
