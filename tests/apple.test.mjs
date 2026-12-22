// Cobros de Apple en el servidor, con una App Store y una base simuladas. Uso: node --experimental-strip-types --test tests/apple.test.mjs
// Firma los recibos con una cadena de certificados propia, creada al momento con openssl.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, createPrivateKey, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const secrets = { APP_URL: 'https://app.ejemplo.com/', SUPABASE_URL: 'https://base.ejemplo.com', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'servicio' };
globalThis.Deno = { env: { get: (name) => secrets[name] } };
let calls = []; let outcome = 'ok';
const USER = '00000000-0000-0000-0000-0000000000a1';
globalThis.fetch = async (url, options = {}) => {
  calls.push({ url: String(url), body: options.body });
  if (String(url).includes('/auth/v1/user')) return new Response(JSON.stringify({ id: USER, email_confirmed_at: '2026-01-01' }), { status: options.headers.Authorization === 'Bearer t' ? 200 : 401 });
  return outcome === 'caída' ? new Response('sin base', { status: 500 }) : new Response(JSON.stringify(outcome));
};
const { trust, verifyChain, readSigned } = await import('../supabase/functions/_compartido/firma-apple.ts');
const { BUNDLE_ID } = await import('../supabase/functions/_compartido/apple.ts');
const app = (await import('../supabase/functions/apple/index.ts')).handle;
const webhook = (await import('../supabase/functions/apple-webhook/index.ts')).handle;

// ───── Una App Store de mentira ─────
const folder = mkdtempSync(join(tmpdir(), 'apple-')); after(() => rmSync(folder, { recursive: true }));
const openssl = (...args) => execFileSync('openssl', args, { cwd: folder, stdio: 'pipe' });
const createAuthority = (name) => {
  const certificate = (part, curve, mark, issuer) => {
    openssl('ecparam', '-name', curve, '-genkey', '-noout', '-out', `${name}-${part}.key`);
    openssl('req', '-new', '-key', `${name}-${part}.key`, '-subj', `/CN=${name} ${part}`, '-out', `${name}-${part}.csr`);
    writeFileSync(join(folder, 'ext'), `basicConstraints=CA:${part !== 'hoja'}\n${mark ? `${mark}=ASN1:NULL\n` : ''}`);
    openssl('x509', '-req', '-in', `${name}-${part}.csr`, ...(issuer ? ['-CA', `${name}-${issuer}.pem`, '-CAkey', `${name}-${issuer}.key`, '-CAcreateserial'] : ['-signkey', `${name}-${part}.key`]), '-sha384', '-days', '30', '-extfile', 'ext', '-out', `${name}-${part}.pem`);
    return openssl('x509', '-in', `${name}-${part}.pem`, '-outform', 'DER').toString('base64');
  };
  const root = certificate('raiz', 'secp384r1'); const middle = certificate('media', 'secp384r1', '1.2.840.113635.100.6.2.1', 'raiz'); const leaf = certificate('hoja', 'prime256v1', '1.2.840.113635.100.6.11.1', 'media');
  return { chain: [leaf, middle, root], key: createPrivateKey(readFileSync(join(folder, `${name}-hoja.key`))) };
};
const store = createAuthority('tienda'); const impostor = createAuthority('impostor');
const certificates = JSON.parse(readFileSync(new URL('./apple/certificados.json', import.meta.url)));
const fingerprint = (certificate) => createHash('sha256').update(Buffer.from(certificate, 'base64')).digest('hex');
const APPLE_ROOT = trust.root; trust.root = fingerprint(store.chain[2]);

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
const NOW = Date.now() + 1000; const YEAR = 31_536_000_000;
const signAs = ({ chain, key }, content, alg = 'ES256') => { const body = `${encode({ alg, x5c: chain })}.${encode({ signedDate: NOW, ...content })}`; return `${body}.${sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`; };
const purchase = { bundleId: BUNDLE_ID, environment: 'Production', originalTransactionId: '100', transactionId: '100', productId: `${BUNDLE_ID}.anual`, purchaseDate: NOW - 5000, expiresDate: NOW + YEAR, appAccountToken: USER };
const receipt = (changes = {}) => signAs(store, { ...purchase, ...changes });
const confirm = async (receipts, { token = 't', origin = 'capacitor://localhost' } = {}) => { calls = []; return app(new Request('https://x/apple', { method: 'POST', headers: { Origin: origin, Authorization: `Bearer ${token}` }, body: JSON.stringify({ receipts }) })); };
const notify = async (content, renewal, changes = {}, signer = store) => { calls = []; return webhook(new Request('https://x', { method: 'POST', body: JSON.stringify({ signedPayload: signAs(signer, { notificationType: 'DID_RENEW', data: { bundleId: BUNDLE_ID, signedTransactionInfo: content && receipt(content), signedRenewalInfo: renewal && signAs(store, renewal) }, ...changes }) }) })); };
const applied = () => calls.filter((call) => call.url.endsWith('/rpc/apple_apply')).map((call) => JSON.parse(call.body));

test('la cadena real con la que firma la App Store se reconoce con su raíz verdadera', async () => {
  const mine = trust.root; trust.root = APPLE_ROOT;
  try {
    assert.equal(fingerprint(certificates.real[2]), APPLE_ROOT);
    assert.equal((await verifyChain(certificates.real, Date.UTC(2026, 11, 22))).curve.name, 'P-256');
    await assert.rejects(verifyChain(certificates.real, Date.UTC(2030, 0, 1)), /expired_certificate/);
    await assert.rejects(verifyChain(certificates.prueba, Date.UTC(2026, 11, 22)), /unknown_root/);
    const altered = Buffer.from(certificates.real[0], 'base64'); altered[altered.length - 1] ^= 1;
    await assert.rejects(verifyChain([altered.toString('base64'), ...certificates.real.slice(1)], Date.UTC(2026, 11, 22)), /broken_chain/);
  } finally { trust.root = mine; }
});
test('un certificado que Apple no dio para firmar recibos no sirve', async () => {
  const mine = trust.root; trust.root = fingerprint(certificates.prueba[2]); const at = Date.UTC(2026, 11, 22);
  try {
    await verifyChain(certificates.prueba, at);
    await assert.rejects(verifyChain(certificates.intermedioSinMarca, at), /not_app_store/); await assert.rejects(verifyChain(certificates.hojaSinMarca, at), /not_app_store/);
    await assert.rejects(verifyChain(certificates.prueba.slice(1), at), /chain_length/);
  } finally { trust.root = mine; }
});
test('la app de iPhone, el servidor y la base usan los mismos identificadores', () => {
  const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  assert.equal(JSON.parse(read('iphone/capacitor.config.json')).appId, BUNDLE_ID);
  for (const product of ['anual', 'mensual', 'libro']) for (const file of ['supabase/plataforma.sql', 'app/services/demo.js', 'iphone/PUBLICAR.md', 'iphone/ios/App/Pruebas/Tienda.storekit']) assert.ok(read(file).includes(`${BUNDLE_ID}.${product}`), `${product} en ${file}`);
});
test('comprar en el iPhone da acceso a la cuenta que tiene la sesión', async () => {
  const response = await confirm([receipt()]);
  assert.deepEqual(await response.json(), { results: ['ok'] }); assert.equal(response.headers.get('Access-Control-Allow-Origin'), 'capacitor://localhost');
  const [row] = applied(); assert.deepEqual([row.p_claimant, row.p_buyer, row.p_external, row.p_revoked, row.p_renews], [USER, USER, '100', false, null]);
  assert.equal(Date.parse(row.p_expires), NOW + YEAR + 86_400_000);
});
test('el libro no vence y las compras de prueba quedan marcadas', async () => {
  await confirm([receipt({ expiresDate: undefined, productId: `${BUNDLE_ID}.libro`, environment: 'Sandbox' })]);
  assert.equal(applied()[0].p_expires, null); assert.equal(applied()[0].p_external, 'prueba-100');
});
test('un recibo falso, alterado, de otra app o de Xcode no da acceso', async () => {
  const good = receipt(); const [header, , signature] = good.split('.');
  const forged = [signAs(impostor, purchase), signAs({ chain: store.chain, key: impostor.key }, purchase), signAs({ chain: [impostor.chain[0], ...store.chain.slice(1)], key: impostor.key }, purchase), `${header}.${encode({ ...purchase, signedDate: NOW, expiresDate: NOW + YEAR * 9 })}.${signature}`, signAs(store, purchase, 'none'), receipt({ bundleId: 'com.otra.app' }), 'basura', 'a.b.c', ''];
  assert.deepEqual((await (await confirm(forged)).json()).results, forged.map(() => 'invalid_receipt')); assert.equal(applied().length, 0);
  await assert.rejects(readSigned(null), /apple_signature/);
});
test('sin sesión no se entrega nada y una compra ajena se informa', async () => {
  assert.equal((await confirm([receipt()], { token: 'malo' })).status, 401); assert.equal(applied().length, 0);
  outcome = 'other_account'; assert.deepEqual((await (await confirm([receipt()])).json()).results, ['other_account']); outcome = 'ok';
  assert.equal((await confirm([receipt()], { origin: 'https://otra.com' })).headers.get('Access-Control-Allow-Origin'), 'null');
});
test('si la base falla, el iPhone recibe un error y no da la compra por entregada', async () => {
  outcome = 'caída'; assert.equal((await confirm([receipt()])).status, 502); assert.equal((await notify({})).status, 500); outcome = 'ok';
});
test('los avisos renuevan, cancelan, dan prórroga y reembolsan', async () => {
  const renewal = { originalTransactionId: '100', autoRenewStatus: 1 };
  assert.equal((await notify({}, renewal)).status, 200); assert.deepEqual([applied()[0].p_claimant, applied()[0].p_renews], [null, true]);
  await notify({}, { ...renewal, autoRenewStatus: 0 }); assert.equal(applied()[0].p_renews, false);
  await notify({}, { ...renewal, gracePeriodExpiresDate: NOW + YEAR * 2 }); assert.equal(Date.parse(applied()[0].p_expires), NOW + YEAR * 2 + 86_400_000);
  await notify({ revocationDate: NOW }); assert.equal(applied()[0].p_revoked, true);
});
test('un aviso que no firmó Apple se rechaza, y el de prueba se acepta sin tocar nada', async () => {
  assert.equal((await notify({}, null, {}, impostor)).status, 400); assert.equal((await webhook(new Request('https://x', { method: 'POST', body: 'hola' }))).status, 400); assert.equal((await webhook(new Request('https://x', { method: 'POST', body: '{}' }))).status, 400);
  assert.equal((await notify(null, null, { notificationType: 'TEST' })).status, 200); assert.equal(calls.length, 0);
});
test('un producto sin registrar hace que Apple repita el aviso', async () => { outcome = 'unknown_product'; assert.equal((await notify({})).status, 500); outcome = 'ok'; });
