// Revisión pública y de solo lectura: el sitio, la base y las cuentas responden. No crea cuentas ni envía correos.
import { readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const SITE = process.env.SITIO ?? 'https://adolfoacr.github.io/Balcon-del-Zocalo/';
const ATTEMPTS = 3;
const config = JSON.parse((await readFile(new URL('../index.html', import.meta.url), 'utf8')).match(/id="service-config">(.*?)<\/script>/s)[1]);
const headers = { apikey: config.publishableKey, Origin: new URL(SITE).origin };

const read = async (url, options = {}) => {
  let failure;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    try { const response = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) }); if (!response.ok) throw new Error(`HTTP ${response.status}`); return await response.text(); } catch (error) { failure = error; }
  }
  throw failure;
};
const CHECKS = {
  'El sitio abre': async () => assert.match(await read(SITE), /service-config/),
  'La app carga': async () => assert.match(await read(`${SITE}app/main.js`), /drawPage/),
  'La base responde': async () => assert.ok(Number.isInteger(JSON.parse(await read(`${config.url}/rest/v1/cms_site?id=eq.1&select=revision`, { headers }))[0]?.revision)),
  'Se puede entrar y registrarse': async () => { const settings = JSON.parse(await read(`${config.url}/auth/v1/settings`, { headers })); assert.ok(settings.external?.email, 'el acceso por correo está apagado'); assert.notEqual(settings.disable_signup, true, 'el registro está apagado'); },
};
const results = await Promise.all(Object.entries(CHECKS).map(async ([name, check]) => { try { await check(); return { name, ok: true }; } catch (error) { return { name, ok: false, problem: error.message }; } }));
await writeFile('estado-del-servicio.json', JSON.stringify({ checkedAt: new Date().toISOString(), site: SITE, results }, null, 2));
results.forEach(({ name, ok, problem }) => console.log(`${ok ? '✓' : '✗'} ${name}${problem ? `: ${problem}` : ''}`));
if (results.some((result) => !result.ok)) process.exitCode = 1;
