// Lo que comparten las pruebas en navegador: servidor de archivos, demostración con distintas cuentas y gestos.
import { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
export const PHONE = { width: 390, height: 844 }; export const DESK = { width: 1360, height: 860 };
export const PIXEL = { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAEElEQVR4nGP4z8AARwzEcQCukw/x0F8jngAAAABJRU5ErkJggg==', 'base64') };
let server; export let browser; export let base;

before(async () => {
  server = createServer(async (request, response) => { try { const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)); const file = join(ROOT, path === '/' ? 'index.html' : path); const body = await readFile(file); response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); response.end(body); } catch { response.writeHead(404); response.end(); } });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); }); base = `http://127.0.0.1:${server.address().port}/index.html?demo=1`; browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

// Abre la demostración como `person` y falla si la página lanza un error de programación.
export const open = async (person = 'visitante', hash = '#inicio', viewport = DESK) => {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', hasTouch: viewport === PHONE, acceptDownloads: true }); const page = await context.newPage(); page.errors = []; await context.route(/^https:/, (route) => route.abort()); // las fotos de las revistas no se piden en las pruebas
  page.on('pageerror', (error) => page.errors.push(error.message)); page.on('console', (message) => { if (message.type() === 'error' && !/Failed to load|ERR_|net::/.test(message.text())) page.errors.push(message.text()); });
  page.setDefaultTimeout(6000); await page.goto(base); await ready(page);
  if (person !== 'visitante') await become(page, person);
  await go(page, hash); return page;
};
export const ready = (page) => page.waitForSelector('body:not(.cargando) #contenido > *');
export const become = async (page, person) => { await page.evaluate(async (who) => { (await import('/app/store.js')).service.become(who); }, person); await page.reload(); await ready(page); await page.waitForTimeout(150); };
export const go = async (page, hash) => { await page.evaluate((next) => { location.hash = next; }, hash); await page.waitForTimeout(250); };
export const close = async (page) => { assert.deepEqual(page.errors, []); await page.context().close(); };
export const toast = (page, text) => page.getByText(text).first().waitFor();
export const edit = async (page) => { await page.evaluate(() => dispatchEvent(new Event('editar'))); await page.waitForSelector('.ed-superior'); await page.waitForSelector('.ed-barra', { state: 'attached' }); };
export const act = async (page, section, name) => { await page.locator(`#${section}`).scrollIntoViewIfNeeded(); await page.locator(`#${section}`).hover({ position: { x: 200, y: 60 } }); await page.locator(`#${section} .ed-barra [data-act=${name}]`).click(); };
export const order = (page) => page.$$eval('[data-section]', (nodes) => nodes.map((node) => node.dataset.section));
// Desliza con el dedo de verdad: `distance` negativa va hacia la izquierda. Con `hold` deja el dedo puesto.
export const swipe = async (page, selector, distance, { hold = false } = {}) => {
  const touch = await page.context().newCDPSession(page); const box = await page.locator(selector).first().boundingBox(); const x = box.x + box.width / 2; const y = Math.max(box.y, 0) + 120;
  const send = (type, at) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x: at, y }] });
  await send('touchStart', x); for (let step = 1; step <= 5; step += 1) await send('touchMove', x + (distance * step) / 5);
  if (!hold) await send('touchEnd'); return () => send('touchEnd');
};
export const site = (page) => page.evaluate(async () => structuredClone((await import('/app/store.js')).state.site));
