// Compras de la App Store. Solo se usa en la app de iPhone; en la web se paga con Stripe.
// Una compra se da por terminada ante Apple solo cuando el servidor confirmó que quedó en la cuenta: si algo falla
// a medio camino (sin internet, app cerrada), Apple la vuelve a entregar y aquí se intenta de nuevo.
import { service, state, loadAccount } from '../store.js';
import { ServiceError } from './errors.js';

const CANCELLED = /cancel/i;
const PENDING = /pending/i;
const NOT_READY = 'Las compras en el iPhone todavía no están activadas.';
const FAMILY = ['year', 'month'];

// ───── La tienda: la de Apple dentro del iPhone, o una simulada en la demostración ─────
const createDemoStore = () => {
  const receipt = (content) => `demo.${btoa(JSON.stringify(content))}.demo`;
  const LENGTH = { year: 365, month: 30 };
  const actions = {
    addListener: () => null, finishTransaction: async () => null, restorePurchases: async () => null, manageSubscriptions: async () => null, presentOfferCodeRedeemSheet: async () => null,
    getUnfinishedTransactions: async () => ({ transactions: [] }), getPurchases: async () => ({ purchases: [] }),
    getProducts: async ({ productIdentifiers }) => { const products = await service.rpc('list_products'); return { products: products.filter((item) => item.price_cents && productIdentifiers.includes(item.apple_product_id)).map((item) => ({ identifier: item.apple_product_id, priceString: `$${(item.price_cents / 100).toFixed(2)}` })) }; },
    purchaseProduct: async ({ productIdentifier }) => { const { kind } = (await service.rpc('list_products')).find((item) => item.apple_product_id === productIdentifier); const transactionId = String(Date.now()); return { transactionId, jwsRepresentation: receipt({ productId: productIdentifier, originalTransactionId: transactionId, expiresDate: LENGTH[kind] && Date.now() + LENGTH[kind] * 86_400_000 }) }; },
  };
  // Igual que un complemento de Capacitor: cualquier nombre que se le pida es una función, también `then`.
  return new Proxy(actions, { get: (known, name) => known[name] ?? (() => new Promise(() => {})) });
};
// El complemento va siempre dentro de un objeto. Capacitor responde a `then` como si fuera una promesa, así que
// devolverlo solo desde una función async deja la espera colgada para siempre.
const connect = async () => {
  if (globalThis.Capacitor?.isNativePlatform?.()) return { store: (await import('../../vendor/capacitor.js')).registerPlugin('NativePurchases') };
  return { store: service.isDemo ? createDemoStore() : null };
};
let connection = null;
const openStore = async () => { connection ??= connect(); const { store } = await connection; if (!store) throw new ServiceError(NOT_READY); return { store }; };

// ───── Entrega de compras a la cuenta ─────
const deliver = async (transactions) => {
  if (!transactions.length) return [];
  const { store } = await openStore();
  const results = await service.confirmApple(transactions.map((item) => item.jwsRepresentation));
  await Promise.all(transactions.map((item, index) => (['ok', 'other_account'].includes(results[index]) ? store.finishTransaction({ transactionId: item.transactionId }).catch(console.error) : null)));
  return results;
};
const hasApple = () => state.account?.access.some((item) => item.source === 'apple');
const refresh = async () => { await loadAccount(); dispatchEvent(new Event('sesion')); };
// Recupera lo que quedó a medias y las renovaciones hechas con la app cerrada. Nunca interrumpe a la persona.
let collecting = null;
const collect = () => {
  collecting ??= (async () => {
    if (!service.user) return;
    const { store } = await openStore();
    const { transactions } = await store.getUnfinishedTransactions();
    const { purchases } = hasApple() ? { purchases: [] } : await store.getPurchases({ onlyCurrentEntitlements: true });
    const unique = new Map([...purchases, ...transactions].map((item) => [item.transactionId, item]));
    if ((await deliver([...unique.values()])).includes('ok')) await refresh();
  })().catch(console.error).finally(() => { collecting = null; });
  return collecting;
};
export const startAppStore = async () => {
  try { (await openStore()).store.addListener('transactionUpdated', collect); } catch { return; }
  addEventListener('sesion', () => { if (!hasApple()) collect(); });
  collect();
};

// ───── Lo que usan las pantallas ─────
export const applePrices = async (products) => {
  const productIdentifiers = products.map((item) => item.apple_product_id).filter(Boolean);
  try { const { products: found } = await (await openStore()).store.getProducts({ productIdentifiers }); return new Map(found.map((item) => [item.identifier, item.priceString])); } catch (error) { console.error(error); return new Map(); }
};
export const paidSubscription = () => state.account?.access.find((item) => item.product_id === 'suscripcion' && ['stripe', 'apple'].includes(item.source));
export const alreadyOwns = (product) => (FAMILY.includes(product.kind) ? Boolean(paidSubscription()) : Boolean(state.account?.access.some((item) => item.product_id === product.id)));

// Devuelve true si la compra ya abrió el acceso; false si la persona canceló o falta una aprobación.
export const buyWithApple = async (product, notify) => {
  const { store } = await openStore();
  await loadAccount(); // pudo pagar en la web hace un momento
  if (alreadyOwns(product)) throw new ServiceError('Ya tienes acceso a esto en tu cuenta.', 'already_owned');
  let transaction;
  try {
    transaction = await store.purchaseProduct({ productIdentifier: product.apple_product_id, appAccountToken: service.user.id, autoAcknowledgePurchases: false });
  } catch (error) {
    if (CANCELLED.test(error.message)) return false;
    if (PENDING.test(error.message)) { notify('Tu compra espera aprobación. Se activará sola en cuanto la autoricen.'); return false; }
    throw new ServiceError(`La App Store no completó la compra. ${error.message}`);
  }
  const [result] = await deliver([transaction]).catch((error) => { console.error(error); return []; });
  if (result === 'other_account') throw new ServiceError('Esta suscripción de tu Apple ID ya está ligada a otra cuenta de I+D Balcón. Entra con esa cuenta para usarla.', result);
  if (result !== 'ok') throw new ServiceError('Tu compra se hizo, pero no pudimos activarla todavía. No vuelvas a pagar: la app lo intentará de nuevo al abrirse.', 'not_delivered');
  await loadAccount();
  return true;
};
export const restoreApple = async () => {
  const { store } = await openStore();
  try { await store.restorePurchases(); } catch (error) { if (CANCELLED.test(error.message)) return ''; throw new ServiceError('No pudimos consultar tus compras en la App Store. Intenta de nuevo.'); }
  const { purchases } = await store.getPurchases({ onlyCurrentEntitlements: true });
  if (!purchases.length) return 'No encontramos compras vigentes con tu Apple ID.';
  const results = await deliver(purchases);
  if (results.includes('ok')) { await refresh(); return 'Tus compras ya están en tu cuenta.'; }
  return results.includes('other_account') ? 'Tu compra está ligada a otra cuenta de I+D Balcón. Entra con esa cuenta para usarla.' : 'No pudimos activar tus compras todavía. Intenta de nuevo en unos minutos.';
};
export const manageApple = async () => { await (await openStore()).store.manageSubscriptions(); await collect(); };
export const redeemAppleCode = async () => { await (await openStore()).store.presentOfferCodeRedeemSheet(); await collect(); };
