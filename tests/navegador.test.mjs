// Recorridos completos en un navegador real, con la demostración (no toca la base).
// Correr: node --test tests/navegador.test.mjs   Requiere Playwright con Chromium.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const PHONE = { width: 390, height: 844 }; const DESK = { width: 1360, height: 860 };
const PIXEL = { name: 'foto.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAQAAAACCAIAAADwyuo0AAAAEElEQVR4nGP4z8AARwzEcQCukw/x0F8jngAAAABJRU5ErkJggg==', 'base64') };
let server; let browser; let base;

before(async () => {
  server = createServer(async (request, response) => { try { const path = normalize(decodeURIComponent(new URL(request.url, 'http://x').pathname)); const file = join(ROOT, path === '/' ? 'index.html' : path); const body = await readFile(file); response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }); response.end(body); } catch { response.writeHead(404); response.end(); } });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); }); base = `http://127.0.0.1:${server.address().port}/index.html?demo=1`; browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

// Abre la demostración como `person` y falla si la página lanza un error de programación.
const open = async (person = 'visitante', hash = '#inicio', viewport = DESK) => {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce', hasTouch: viewport === PHONE, acceptDownloads: true }); const page = await context.newPage(); page.errors = []; await context.route(/^https:/, (route) => route.abort()); // las fotos de las revistas no se piden en las pruebas
  page.on('pageerror', (error) => page.errors.push(error.message)); page.on('console', (message) => { if (message.type() === 'error' && !/Failed to load|ERR_|net::/.test(message.text())) page.errors.push(message.text()); });
  page.setDefaultTimeout(6000); await page.goto(base); await ready(page);
  if (person !== 'visitante') await become(page, person);
  await go(page, hash); return page;
};
const ready = (page) => page.waitForSelector('body:not(.cargando) #contenido > *');
const become = async (page, person) => { await page.evaluate(async (who) => { (await import('/app/store.js')).service.become(who); }, person); await page.reload(); await ready(page); await page.waitForTimeout(150); };
const go = async (page, hash) => { await page.evaluate((next) => { location.hash = next; }, hash); await page.waitForTimeout(250); };
const close = async (page) => { assert.deepEqual(page.errors, []); await page.context().close(); };
const toast = (page, text) => page.getByText(text).first().waitFor();
const edit = async (page) => { await page.evaluate(() => dispatchEvent(new Event('editar'))); await page.waitForSelector('.ed-superior'); await page.waitForSelector('.ed-barra', { state: 'attached' }); };
const act = async (page, section, name) => { await page.locator(`#${section}`).scrollIntoViewIfNeeded(); await page.locator(`#${section}`).hover({ position: { x: 200, y: 60 } }); await page.locator(`#${section} .ed-barra [data-act=${name}]`).click(); };
const order = (page) => page.$$eval('[data-section]', (nodes) => nodes.map((node) => node.dataset.section));
// Desliza con el dedo de verdad: `distance` negativa va hacia la izquierda. Con `hold` deja el dedo puesto.
const swipe = async (page, selector, distance, { hold = false } = {}) => {
  const touch = await page.context().newCDPSession(page); const box = await page.locator(selector).first().boundingBox(); const x = box.x + box.width / 2; const y = Math.max(box.y, 0) + 120;
  const send = (type, at) => touch.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x: at, y }] });
  await send('touchStart', x); for (let step = 1; step <= 5; step += 1) await send('touchMove', x + (distance * step) / 5);
  if (!hold) await send('touchEnd'); return () => send('touchEnd');
};
const site = (page) => page.evaluate(async () => structuredClone((await import('/app/store.js')).state.site));

const ROUTES = ['#inicio', '#conocer', '#recetario', '#recetario/libro-kombucha', '#libro', '#tienda', '#tienda/pieza-1', '#tienda/carrito', '#tienda/gracias/x', '#comunidad', '#comunidad/foro', '#comunidad/foro/t-1', '#comunidad/comparte', '#medio', '#visitanos', '#planes', '#canjear', '#cuenta', '#cuenta/crear', '#contacto', '#normas', '#privacidad', '#terminos'];
for (const [name, viewport] of [['teléfono', PHONE], ['teléfono chico', { width: 340, height: 640 }], ['tableta', { width: 820, height: 1100 }], ['computadora', DESK]]) test(`ninguna pantalla se desborda en ${name}`, async () => {
  const page = await open('visitante', '#inicio', viewport);
  for (const route of ROUTES) { await go(page, route); const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(extra <= 0, `${route} se pasa ${extra} px`); }
  await close(page);
});
test('el encabezado cabe completo y todo usa las letras de la casa', async () => {
  for (const [person, width] of [['visitante', 340], ['admin', 340], ['admin', 390], ['admin', 950], ['admin', 1100]]) {
    const page = await open(person, '#inicio', { width, height: 700 }); const right = await page.locator('#encabezado a:visible').evaluateAll((links) => Math.max(...links.map((link) => link.getBoundingClientRect().right))); assert.ok(right <= width - 8, `${person} a ${width} px llega a ${right}`);
    assert.deepEqual(await page.evaluate(() => [...new Set([...document.querySelectorAll('body *')].map((node) => getComputedStyle(node).fontFamily.split(',')[0]))]), ['Raleway']); assert.equal(await page.evaluate(() => document.fonts.check('700 20px Raleway', 'Ññáéíóú¿¡+0123')), true); await close(page);
  }
});
// Regla de Adolfo: todos los títulos llevan el mismo cartel, derecho, y son lo más grande de su sección o tarjeta.
const titleProblems = () => {
  const problems = []; const styles = new Set(); const box = 'article, .seccion, .pagina, .tarjeta, .nota, .tema, .plan, .tarjeta-suelta, .globo-detalle, .revista'; const size = (node) => parseFloat(getComputedStyle(node).fontSize);
  const titles = [...document.querySelectorAll('#contenido :is(h1, h2, .cartel):not(.subtitulo, .prosa h2, .panel-tarea h2)')].filter((node) => node.getClientRects().length);
  for (const title of titles) {
    const look = getComputedStyle(title); styles.add([look.backgroundColor, look.color, look.fontFamily, look.fontWeight, look.borderRadius, look.transform, look.rotate].join('|'));
    const container = title.closest(box) ?? document.querySelector('#contenido');
    for (const node of container.querySelectorAll('*')) { const hasText = [...node.childNodes].some((child) => child.nodeType === 3 && child.data.trim()); if (hasText && !title.contains(node) && !titles.includes(node) && node.closest(box) === container && size(node) >= size(title)) problems.push(`«${node.textContent.trim().slice(0, 40)}» es igual o más grande que «${title.textContent.trim()}»`); }
  }
  for (const section of document.querySelectorAll('.seccion:not(.s-modulo)')) if (!section.querySelector('h1, h2, .cartel')) problems.push(`${section.id} no tiene título`);
  return { count: titles.length, styles: [...styles], problems };
};
for (const [name, viewport] of [['teléfono', PHONE], ['computadora', DESK]]) test(`todos los títulos llevan el mismo cartel y son lo más grande de su lugar en ${name}`, async () => {
  const page = await open('visitante', '#inicio', viewport); const looks = new Set();
  for (const route of ROUTES) { await go(page, route); const { count, styles, problems } = await page.evaluate(titleProblems); assert.ok(count > 0, `${route} no tiene título`); assert.deepEqual(problems, [], route); styles.forEach((style) => looks.add(style)); }
  await become(page, 'admin');
  for (const route of ['#admin', '#admin/suscripciones', '#admin/recetas', '#admin/ofertas', '#cuenta']) { await go(page, route); const { styles, problems } = await page.evaluate(titleProblems); assert.deepEqual(problems, [], route); styles.forEach((style) => looks.add(style)); }
  assert.equal(looks.size, 1, [...looks].join('\n')); await close(page);
});
for (const viewport of [PHONE, DESK]) test(`el panel no se desborda a ${viewport.width} px`, async () => {
  const page = await open('admin', '#admin', viewport);
  for (const task of ['', '/nuevo', '/recetas', '/recetas/nueva', '/recetas/libro-kombucha', '/notas', '/notas/nueva', '/libro', '/revistas', '/suscripciones', '/ofertas', '/productos', '/trabajos', '/moderacion', '/personas', '/mensajes', '/equipo', '/historial']) { await go(page, `#admin${task}`); await page.waitForSelector('.panel h1'); const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(extra <= 0, `${task} se pasa ${extra} px`); }
  await close(page);
});

// ───── Editor ─────
test('el editor cambia textos sobre la página, deshace, rehace y publica', async () => {
  const page = await open('admin'); await edit(page); const title = page.locator('#inicio-nuevo [data-edit=title]').first(); const original = await title.innerText();
  await title.click(); await page.keyboard.press('Control+A'); await page.keyboard.type('Vinagre de piña'); await page.keyboard.press('Enter'); await page.waitForTimeout(700);
  await page.click('[data-do=undo]'); await page.waitForTimeout(100); assert.equal(await title.innerText(), original);
  await page.click('[data-do=redo]'); await page.waitForTimeout(100); assert.equal(await title.innerText(), 'Vinagre de piña');
  await page.click('[data-do=publish]'); await page.locator('dialog .boton.dorado').click(); await toast(page, 'Publicado.'); await page.click('[data-do=exit]'); await become(page, 'visitante');
  await page.getByText('Vinagre de piña').first().waitFor(); await close(page);
});
test('las secciones se agregan, duplican, ocultan, mueven, arrastran y eliminan', async () => {
  const page = await open('admin'); await edit(page); const start = await order(page);
  await act(page, start[1], 'down'); let now = await order(page); assert.deepEqual([now[1], now[2]], [start[2], start[1]]);
  await act(page, start[1], 'up'); assert.deepEqual(await order(page), start);
  await act(page, start[1], 'copy'); now = await order(page); assert.equal(now.length, start.length + 1); const copy = now[2]; assert.ok(!start.includes(copy));
  await act(page, copy, 'hide'); assert.equal((await site(page)).pages.inicio.find((item) => item.id === copy).hidden, true);
  await act(page, copy, 'delete'); assert.deepEqual(await order(page), start);
  const handle = page.locator(`#${start[1]} .ed-barra [data-handle]`); await page.locator(`#${start[1]}`).scrollIntoViewIfNeeded(); await page.locator(`#${start[1]}`).hover({ position: { x: 200, y: 60 } });
  const box = await handle.boundingBox(); await page.mouse.move(box.x + 8, box.y + 8); await page.mouse.down(); await page.waitForTimeout(150); const target = await page.locator(`#${start[3]}`).boundingBox(); await page.mouse.move(box.x + 20, target.y + target.height - 4, { steps: 12 }); await page.waitForTimeout(400); await page.mouse.up(); await page.waitForTimeout(300);
  now = await order(page); assert.ok(now.indexOf(start[1]) > 1, 'arrastrar la mueve hacia abajo'); assert.deepEqual([...now].sort(), [...start].sort());
  await close(page);
});
test('todos los tipos de sección se pueden crear y editar sin errores', async () => {
  const page = await open('admin'); await edit(page); const first = (await order(page))[0];
  await act(page, first, 'edit'); await page.click('[data-do=close-panel]');
  await page.locator(`#${first} > .ed-insertar`).click(); const types = await page.$$eval('[data-type]', (nodes) => nodes.map((node) => node.dataset.type)); await page.keyboard.press('Escape'); assert.ok(types.length >= 8);
  for (const type of types) {
    const before = await order(page); await page.locator(`#${first} > .ed-insertar`).click(); await page.click(`dialog [data-type=${type}]`); await page.waitForSelector('.ed-panel:not([hidden])');
    const created = (await order(page)).find((id) => !before.includes(id)); assert.ok(created, type); const panel = page.locator('.ed-panel-cuerpo');
    for (const button of await panel.locator('[data-choice]').all()) { const { choice, value } = await button.evaluate((node) => ({ ...node.dataset })).catch(() => ({})); if (choice) await panel.locator(`[data-choice="${choice}"][data-value='${value}']`).first().click().catch(() => null); }
    const add = panel.locator('[data-add-item]').first(); if (await add.count()) { await add.click(); await page.waitForTimeout(60); await panel.locator('.ed-dentro:not([hidden])').waitFor(); }
    await page.waitForTimeout(80); assert.ok(await page.locator(`#${created}`).count(), `${type} sigue en la página`); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${type} se desborda`);
    await page.click('[data-do=close-panel]'); await act(page, created, 'delete');
  }
  await close(page);
});
test('las fotos se suben, encuadran y ajustan, y cancelar las deja como estaban', async () => {
  const page = await open('admin'); await edit(page); const image = async () => (await site(page)).pages.inicio.find((item) => item.id === 'inicio-nuevo').slides[0].image; const original = await image();
  const photoButton = page.locator('#inicio-nuevo [data-act=photo]').first();
  await photoButton.click(); const frame = await page.locator('.encuadre-marco').boundingBox(); await page.waitForTimeout(200);
  await page.fill('dialog input[type=range]', '1.5'); await page.mouse.move(frame.x + 200, frame.y + 150); await page.mouse.down(); await page.mouse.move(frame.x + 120, frame.y + 100, { steps: 6 }); await page.mouse.up();
  await page.keyboard.press('Escape'); await page.waitForTimeout(150); let now = await image(); assert.deepEqual([now.src, now.x, now.y, now.zoom ?? 1], [original.src, original.x, original.y, original.zoom ?? 1]);
  await photoButton.click(); await page.waitForTimeout(200); await page.fill('dialog input[type=range]', '1.5'); await page.mouse.move(frame.x + 200, frame.y + 150); await page.mouse.down(); await page.mouse.move(frame.x + 120, frame.y + 100, { steps: 6 }); await page.mouse.up(); await page.click('[data-done]');
  now = await image(); assert.ok(now.x > original.x, 'arrastrar a la izquierda muestra más de la derecha'); assert.equal(now.zoom, 1.5);
  await photoButton.click(); await page.setInputFiles('dialog input[type=file]', PIXEL); await toast(page, 'Foto lista'); await page.locator('dialog [value=contain]').check(); await page.click('[data-done]'); now = await image(); assert.equal(now.fit, 'contain'); assert.match(now.src, /^data:image/);
  assert.equal(await page.locator('#inicio-nuevo .foto img').first().evaluate((node) => node.naturalWidth > 0), true); await close(page);
});
test('el banner se acomoda y su texto cambia de lugar', async () => {
  const page = await open('admin'); await edit(page); await act(page, 'inicio-nuevo', 'edit'); const before = await page.locator('#inicio-nuevo').boundingBox();
  await page.locator('.ed-panel [data-choice=height]').first().click(); await page.waitForTimeout(150); const after = await page.locator('#inicio-nuevo').boundingBox(); assert.ok(after.height < before.height, 'la altura baja se nota');
  for (const button of await page.locator('.ed-panel [data-choice=layout]').all()) { await button.click().catch(() => null); }
  await page.locator('.ed-panel [data-add-item]').click(); await page.waitForTimeout(150); assert.ok(await page.locator('#inicio-nuevo [data-item]').count() >= 2); await close(page);
});
test('se crea una página nueva, aparece en el menú y el borrador sobrevive a cerrar', async () => {
  const page = await open('admin'); await edit(page); await page.click('[data-do=pages]'); await page.fill('dialog [name=title]', 'Talleres 2027'); await page.click('dialog .linea-correo .boton'); await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => location.hash), '#talleres-2027'); await page.locator('#encabezado').getByText('Talleres 2027').waitFor(); await page.waitForTimeout(800);
  await page.reload(); await ready(page); await page.waitForTimeout(200); assert.equal(await page.locator('#encabezado').getByText('Talleres 2027').count(), 0, 'nadie la ve antes de publicar');
  await edit(page); await page.locator('#encabezado').getByText('Talleres 2027').waitFor(); await page.getByText('Sigues con tu borrador').waitFor();
  await page.click('[data-do=phone]'); const frame = page.frameLocator('.ed-telefono iframe'); await frame.locator('#barra-telefono').waitFor(); await page.keyboard.press('Escape');
  await page.click('[data-do=publish]'); await page.locator('dialog .boton.dorado').click(); await toast(page, 'Publicado.'); await page.click('[data-do=exit]'); await become(page, 'visitante'); await page.locator('#encabezado').getByText('Talleres 2027').click(); await page.getByRole('heading', { name: 'Talleres 2027' }).waitFor(); await close(page);
});
test('el editor también funciona en el teléfono', async () => {
  const page = await open('admin', '#inicio', PHONE); await edit(page); await page.locator('#inicio-nuevo .ed-barra [data-act=edit]').tap(); await page.waitForSelector('.ed-panel:not([hidden])'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('.ed-panel [data-open-item]').first().tap(); await page.locator('.ed-dentro [data-key=title]').fill('Título desde el teléfono'); await page.waitForTimeout(200); assert.match(await page.locator('#inicio-nuevo').innerText(), /Título desde el teléfono/); await close(page);
});

// ───── Panel ─────
test('un QR de regalo se crea, se canjea una sola vez y nadie más puede usarlo', async () => {
  const page = await open('admin', '#admin/ofertas'); await page.click('[data-new]'); await page.fill('dialog [name=name]', 'Regalo de prueba'); await page.click('dialog .boton.dorado'); await page.waitForSelector('.hoja-qr svg'); const code = await page.locator('.hoja-qr [data-code]').getAttribute('data-code'); assert.match(code, /^([0-9A-Z]{5}-){3}[0-9A-Z]{5}$/);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-image]')]); assert.match(download.suggestedFilename(), /\.png$/);
  // El QR dibujado se lee de verdad y lleva al canje.
  await page.addScriptTag({ url: 'vendor/jsqr.js' }); const read = await page.evaluate(async () => { const svg = document.querySelector('.hoja-qr svg').cloneNode(true); svg.setAttribute('width', 400); svg.setAttribute('height', 400); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); const image = new Image(); image.src = `data:image/svg+xml,${encodeURIComponent(svg.outerHTML)}`; await image.decode(); const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 400 }); const pen = canvas.getContext('2d'); pen.drawImage(image, 0, 0); return globalThis.jsQR(pen.getImageData(0, 0, 400, 400).data, 400, 400)?.data; }); assert.ok(read.endsWith(`#canjear/${code}`), read);
  await become(page, 'cuenta'); await go(page, `#canjear/${code}`); await page.click('form .boton.dorado'); await page.getByText('Tienes suscripción gratis hasta').waitFor();
  await become(page, 'otra'); await go(page, `#canjear/${code}`); await page.click('form .boton.dorado'); await page.locator('[data-result] .error').waitFor(); assert.equal(await page.evaluate(async () => (await import('/app/store.js')).state.account.subscribed), false);
  await become(page, 'admin'); await go(page, '#admin/ofertas'); await page.getByText('1 de 1 usados').waitFor(); await page.click('[data-codes]'); await page.locator('dialog').getByText('Usado', { exact: true }).waitFor(); await close(page);
});
test('el panel cuenta las suscripciones y separa las pagadas de las regaladas con QR', async () => {
  const page = await open('admin', '#admin'); await page.getByText('0 suscripciones activas').waitFor(); await go(page, '#admin/suscripciones'); await page.getByText('Todavía no hay suscripciones').waitFor();
  const add = (list) => page.evaluate(async (items) => { const { data } = (await import('/app/store.js')).service; const end = new Date(Date.now() + 9e9).toISOString(); data.entitlements.push(...items.map(([user, source, renews, expires = end], index) => ({ id: `s-${source}-${index}`, user_id: user, product_id: 'suscripcion', source, renews, expires_at: expires }))); }, list);
  await add([['u-ana', 'regalo', false], ['u-ana', 'stripe', true], ['u-beto', 'regalo', false], ['u-admin', 'stripe', true, '2020-01-01T00:00:00Z']]);
  const [charge, end] = await page.evaluate(async () => { const { formatDate } = await import('/app/lib/dom.js'); return [Date.now() + 9e9 - 864e5, Date.now() + 9e9].map(formatDate); });
  await go(page, '#admin'); await page.getByText('2 suscripciones activas').waitFor(); await page.getByText('1 pagada y 1 regalada.').click(); await page.waitForSelector('.conteo');
  assert.deepEqual(await page.locator('.conteo strong').allInnerTexts(), ['2', '1', '1']); assert.equal(await page.locator('.filas li').count(), 2); await page.locator('.filas li', { hasText: 'Ana' }).getByText('Pagada en la web').waitFor();
  await page.getByText(`Se renueva el ${charge}`).waitFor(); await page.getByText(`Termina el ${end}`).waitFor(); // lo pagado lleva un día de margen en la base; lo regalado no
  await become(page, 'cuenta'); await go(page, '#admin/suscripciones'); await page.getByText('Esta sección es para administradores').waitFor();
  assert.equal(await page.evaluate(async () => (await import('/app/store.js')).service.rpc('admin_subscriptions').then(() => 'abierto', () => 'cerrado')), 'cerrado'); await close(page);
});
for (const benefit of ['porcentaje', 'monto', 'articulo']) test(`una oferta de ${benefit} se crea y se canjea`, async () => {
  const page = await open('admin', '#admin/ofertas'); await page.click('[data-new]'); await page.locator(`dialog [value=${benefit}]`).check(); await page.fill('dialog [name=name]', `Oferta ${benefit}`); await page.fill('dialog [name=quantity]', '3'); await page.click('dialog .boton.dorado'); await page.waitForSelector('.hoja-qr svg'); const codes = await page.$$eval('.hoja-qr [data-code]', (nodes) => nodes.map((node) => node.dataset.code)); assert.equal(new Set(codes).size, 3);
  await become(page, 'cuenta'); await go(page, `#canjear/${codes[0]}`); await page.click('form .boton.dorado'); await page.locator('.exito').waitFor(); await close(page);
});
test('anular o pausar un QR lo deja sin efecto', async () => {
  const page = await open('admin', '#admin/ofertas'); await page.click('[data-new]'); await page.fill('dialog [name=name]', 'Para anular'); await page.click('dialog .boton.dorado'); const code = await page.locator('.hoja-qr [data-code]').getAttribute('data-code'); await page.keyboard.press('Escape');
  await page.click('[data-codes]'); await page.click('[data-revoke]'); await page.locator('dialog').last().getByRole('button', { name: 'Anular' }).click(); await toast(page, 'QR anulado'); await become(page, 'cuenta'); await go(page, `#canjear/${code}`); await page.click('form .boton.dorado'); await page.locator('[data-result] .error').waitFor(); await close(page);
});
test('el recetario separa bebidas y alimentos, también dentro de aprovechamientos y conservas', async () => {
  const page = await open('visitante', '#recetario', PHONE); const chip = (name) => page.locator('.barra-filtros .chip', { hasText: new RegExp(`^${name}$`) });
  const shown = () => page.$$eval('[data-recipe] p', (nodes) => nodes.map((node) => node.textContent.split(' · '))); const choose = async (name) => { await chip(name).first().click(); return shown(); };
  assert.deepEqual(await page.locator('[data-filter]').allInnerTexts(), ['Todos', 'Bebidas', 'Alimentos', 'Aprovechamientos', 'Conservas', 'Favoritos']);
  const all = await shown(); const drinks = await choose('Bebidas'); assert.equal(await page.locator('[data-kind]').count(), 0); const food = await choose('Alimentos'); assert.equal(drinks.length + food.length, all.length, 'cada receta es bebida o alimento');
  for (const group of ['Aprovechamientos', 'Conservas']) {
    const total = (await choose(group)).length; assert.ok(total);
    for (const [kind, everywhere] of [['Bebidas', drinks], ['Alimentos', food]]) { await page.locator(`[data-kind=${kind}]`).click(); const found = await shown(); assert.ok(found.length); assert.ok(found.every((names) => names.includes(group) && names.includes(kind))); assert.equal(found.length, everywhere.filter((names) => names.includes(group)).length); }
    await page.locator('[data-kind=""]').click(); assert.equal((await shown()).length, total);
  }
  await page.locator('[data-kind=Bebidas]').click(); const before = await shown(); await page.locator('[data-recipe] a').first().click(); await page.waitForSelector('.ficha'); await page.goBack(); await page.waitForSelector('.barra-filtros'); assert.deepEqual(await shown(), before, 'al volver sigue el mismo filtro');
  await go(page, '#recetario/categoria/fermentos'); assert.equal(await chip('Conservas').getAttribute('aria-pressed'), 'true', 'los enlaces de antes siguen abriendo'); await close(page);
});
test('una receta reservada no deja su contenido en el sitio público', async () => {
  const page = await open('admin', '#admin/recetas/nueva'); await page.fill('[name=name]', 'Garum secreto'); await page.locator('[name=kind][value=Alimentos]').check(); await page.locator('[name=groups][value=Conservas]').check(); await page.fill('[name=ingredients]', 'Ingrediente reservado'); await page.fill('[name=steps]', 'Mezcla: Paso reservado'); await page.locator('[name=access][value=suscripcion]').check(); await page.click('form .boton.dorado'); await toast(page, 'Receta publicada');
  const published = await page.evaluate(async () => JSON.stringify((await import('/app/store.js')).state.document)); assert.match(published, /Garum secreto/); assert.doesNotMatch(published, /reservado/); const id = (await site(page)).recipes[0].id;
  await go(page, `#admin/recetas/${id}`); await page.waitForTimeout(200); assert.equal(await page.inputValue('[name=steps]'), 'Mezcla: Paso reservado');
  await become(page, 'cuenta'); await go(page, `#recetario/${id}`); await page.getByText('Receta para suscriptores').waitFor(); await close(page);
});
test('las notas, la moderación, los precios y el historial funcionan', async () => {
  const page = await open('admin', '#admin/notas/nueva'); await page.fill('[name=title]', 'Hallazgo del mes'); await page.fill('[name=excerpt]', 'Un resumen'); await page.fill('[name=body]', 'Texto completo'); await page.click('form .boton.dorado'); await toast(page, 'Nota publicada'); await go(page, '#medio'); await page.getByText('Hallazgo del mes').first().waitFor();
  await go(page, '#admin/moderacion'); await page.fill('[name=word]', 'zanahoria'); await page.click('[data-word] .boton'); await toast(page, 'Palabra agregada');
  await go(page, '#admin/productos'); const annual = page.locator('[data-id=suscripcion-anual]'); await annual.locator('[name=price]').fill('499'); await annual.locator('.boton').click(); await toast(page, 'Guardado');
  await go(page, '#admin/historial'); await page.getByText('Publicada', { exact: true }).waitFor();
  await become(page, 'cuenta'); await go(page, '#planes'); await page.getByText('$499').first().waitFor(); await page.locator('[data-buy=suscripcion-anual]').click(); await page.waitForTimeout(400); assert.equal(await page.evaluate(async () => (await import('/app/store.js')).state.account.subscribed), true); await close(page);
});

// ───── Comunidad ─────
test('solo quien tiene cuenta escribe en el foro, y el filtro detiene groserías', async () => {
  const page = await open('visitante', '#comunidad/foro/t-1'); await page.fill('[name=body]', 'Yo uso 60 grados'); await page.click('.responder .boton'); await page.getByText('Entra con tu cuenta').waitFor();
  await become(page, 'cuenta'); await go(page, '#comunidad/foro/nuevo'); await page.fill('[name=title]', 'Una duda de masa madre'); await page.fill('[name=body]', 'eres un p3nd3j0 de verdad'); await page.click('form .boton.dorado'); await toast(page, 'una palabra que no permitimos'); await page.fill('[name=body]', '¿Cada cuánto la alimentan?'); await page.click('form .boton.dorado'); await page.getByRole('heading', { name: 'Una duda de masa madre' }).waitFor(); await page.fill('[name=body]', 'Me respondo: cada doce horas'); await page.click('.responder .boton'); await page.getByText('1 respuesta', { exact: true }).waitFor();
  await become(page, 'otra'); await go(page, '#comunidad/foro'); await page.getByText('Una duda de masa madre').click(); await page.locator('[data-kind=topic] [data-menu]').click(); await page.click('[data-action=report]'); await page.click('dialog form .boton'); await toast(page, 'El equipo revisará'); await page.locator('[data-kind=topic] [data-menu]').click(); await page.click('[data-action=block]'); await page.locator('dialog').getByRole('button', { name: 'Bloquear', exact: true }).click(); await page.waitForTimeout(300); await go(page, '#comunidad/foro'); assert.equal(await page.getByText('Una duda de masa madre').count(), 0);
  await become(page, 'admin'); await go(page, '#admin/moderacion'); await page.locator('.reporte').getByText('Una duda de masa madre').waitFor(); await page.click('[data-action=hide]'); await page.getByText('No hay reportes pendientes').waitFor(); await close(page);
});
test('una persona deja una sola reseña, solo con estrellas, y puede cambiarla', async () => {
  const page = await open('visitante', '#comunidad/resenas'); const reviews = page.locator('.resenas'); await reviews.scrollIntoViewIfNeeded(); await page.click('[data-rate="3"]'); await page.getByText('Entra con tu cuenta').waitFor(); await become(page, 'cuenta'); await reviews.scrollIntoViewIfNeeded();
  for (const value of [4, 5]) { await page.click(`[data-rate="${value}"]`); await page.locator(`[data-rate="${value}"][aria-pressed=true]`).waitFor(); }
  assert.equal(await page.locator('.resenas textarea, .resenas input').count(), 0); assert.deepEqual(await page.evaluate(async () => (await import('/app/store.js')).service.data.reviews.filter((item) => item.author_id === 'u-ana').map((item) => item.rating)), [5]); await close(page);
});
test('Visítanos muestra los tres restaurantes, cada uno con su reserva, y el mapa', async () => {
  const page = await open('visitante', '#visitanos');
  for (const [id, path] of [['balcon', 'el-balcon-del-zocalo'], ['salon-central', 'salon-central'], ['taco-tasting-room', 'taco-tasting-room']]) { const link = await page.locator(`#visitanos-${id} .lamina.activa .boton`).getAttribute('href'); assert.ok(link.startsWith(`https://www.opentable.com/r/${path}`), link); }
  await page.click('[data-map]'); assert.match(await page.locator('.mapa-marco iframe').getAttribute('src'), /google\.com\/maps/); await close(page);
});
test('en Visítanos las fotos pasan solas, también con movimiento reducido, y se deslizan con el dedo a los dos lados', async () => {
  const page = await open('visitante', '#visitanos', PHONE); const active = () => page.$eval('#visitanos-balcon .lamina.activa', (node) => node.dataset.item);
  const changesFrom = async (id) => { await page.waitForFunction((before) => document.querySelector('#visitanos-balcon .lamina.activa').dataset.item !== before, id, { timeout: 9000 }); return active(); };
  const first = await active(); const second = await changesFrom(first); const photos = '#visitanos-balcon .laminas'; await page.locator(photos).scrollIntoViewIfNeeded();
  await swipe(page, photos, 110); assert.equal(await active(), first); await swipe(page, photos, -110); assert.equal(await active(), second); await swipe(page, photos, -20); assert.equal(await active(), second, 'un roce no la cambia');
  const lift = await swipe(page, photos, -20, { hold: true }); await page.waitForTimeout(6500); assert.equal(await active(), second, 'con el dedo encima espera'); await lift(); assert.equal(await changesFrom(second), first); await close(page);
});
test('la demostración parte del contenido publicado, con sus fotos', async () => {
  const page = await open(); const blocks = [{ id: 'b', type: 'carousel', title: 'Salón Central', buttonLabel: 'RESERVA', slides: [{ image: 'assets/fotos/repisa.webp' }, { image: 'assets/fotos/mesa.webp' }] }];
  await page.route(/cms_site/, (route) => route.fulfill({ headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: [{ revision: 7, document: { cmsVersion: 1, pages: [{ id: 'p', title: 'Empresas hermanas', blocks }] } }] }));
  await page.reload(); await ready(page); await go(page, '#visitanos'); assert.equal(await page.locator('#visitanos-salon-central .lamina').count(), 2); await page.locator('#visitanos-salon-central').getByText('Reservar').first().waitFor(); await close(page);
});
test('los proyectos de ejemplo se leen completos y un administrador puede quitarlos', async () => {
  const page = await open('admin', '#comunidad'); await page.locator('[data-example]').first().waitFor(); assert.equal(await page.locator('[data-example]').count(), 4);
  await page.locator('[data-open-example]').first().click(); await page.locator('dialog').getByText('Siguiente paso').waitFor(); await page.keyboard.press('Escape');
  await page.locator('[data-remove-example]').first().click(); await page.locator('dialog').getByRole('button', { name: 'Quitar' }).click(); await toast(page, 'Ejemplo quitado'); await become(page, 'visitante'); await page.locator('[data-example]').first().waitFor(); assert.equal(await page.locator('[data-example]').count(), 3); await close(page);
});
test('un trabajo se envía, se responde y se borra', async () => {
  const page = await open('cuenta', '#comunidad/comparte'); await page.fill('[name=title]', 'Vinagre de plátano'); await page.fill('[name=summary]', 'Sobraban cáscaras de plátano cada semana.'); await page.fill('textarea[name=body]', 'Cáscaras, agua y azúcar. Fermentar dos semanas, colar y dejar oxidar al aire un mes más.'); await page.click('form .boton.dorado'); await toast(page, 'Recibimos tu trabajo');
  await become(page, 'admin'); await go(page, '#admin/trabajos'); await page.getByText('Vinagre de plátano').click(); await page.selectOption('dialog select', 'selected'); await page.fill('dialog textarea', 'Lo probamos en el laboratorio.'); await page.click('dialog form .boton'); await toast(page, 'Respuesta enviada');
  await become(page, 'cuenta'); await go(page, '#comunidad/comparte'); await page.getByText('Lo probamos en el laboratorio.').waitFor(); await page.click('[data-mine] [data-delete]'); await page.locator('dialog').getByRole('button', { name: 'Borrar' }).click(); await page.getByText('Todavía no envías ninguno').waitFor(); await close(page);
});
test('la historia del proyecto y los créditos del libro están a la vista, en su orden', async () => {
  const page = await open('visitante', '#conocer', PHONE); assert.match(await page.locator('.datos').first().innerText(), /2018[^]*2026/); assert.match(await page.locator('.cifras').innerText(), /35\s+escuelas/);
  await page.getByRole('button', { name: '¿Desde cuándo?' }).click(); await page.getByText('Desde 2018. En 2026').waitFor();
  await page.goto(page.url().replace('#conocer', '#libro')); await page.locator('.personas li').first().waitFor();
  assert.deepEqual(await page.locator('.personas li div b').allInnerTexts(), ['Chef Pepe Salinas', 'Adolfo Mario Negrón Ojeda', 'Diana Cárdenas', 'Chef Checo']); assert.match(await page.locator('.personas li').first().innerText(), /Dirección general/); await close(page);
});
test('Inicio es corto: un solo bloque de Comunidad, accesos a lo demás y carruseles sin botones a la vista', async () => {
  const page = await open('visitante', '#inicio', PHONE); assert.deepEqual(await order(page), ['inicio-nuevo', 'inicio-quienes', 'inicio-secciones', 'inicio-comunidad']);
  assert.deepEqual(await page.locator('#inicio-secciones .tarjeta').evaluateAll((links) => links.map((link) => link.getAttribute('href'))), ['#recetario', '#libro', '#medio', '#visitanos']);
  for (const [name, hash] of [['Pregunta en el foro', '#comunidad/foro'], ['Descubre trabajos', '#comunidad'], ['Comparte el tuyo', '#comunidad/comparte'], ['Califica con estrellas', '#comunidad/resenas']]) { await page.locator('#inicio-comunidad').getByRole('link', { name }).tap(); await page.waitForFunction((target) => location.hash === target, hash); await page.locator('.pestanas [aria-current]').waitFor(); await go(page, '#inicio'); }
  for (const route of ['#inicio', '#visitanos', '#medio']) { await go(page, route); await page.locator('.controles-teclado').first().waitFor({ state: 'attached' }); const sizes = await page.locator('.controles-teclado button').evaluateAll((buttons) => buttons.map((button) => button.offsetWidth)); assert.ok(sizes.every((width) => width <= 1), route); }
  await page.locator('.controles-teclado button').first().focus(); await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => document.activeElement.offsetWidth > 40), 'con el teclado sí aparecen'); await close(page);
});
test('un administrador sube, ordena y quita fotos de «Lo nuevo» desde el teléfono, y pasan solas en Inicio', async () => {
  const page = await open('admin', '#inicio', PHONE); const slides = page.locator('#inicio-nuevo .lamina'); const rows = page.locator('[data-photos] li'); const before = await slides.count();
  assert.equal(await page.locator('.pagina-secciones > :first-child').getAttribute('id'), 'inicio-nuevo'); assert.equal(await page.locator('#inicio-nuevo .cartel-fijo').innerText(), 'Lo nuevo');
  await page.getByRole('link', { name: 'Cambiar fotos' }).tap(); await rows.first().waitFor(); assert.equal(await page.getByRole('button', { name: 'Publicar' }).isDisabled(), true);
  await page.setInputFiles('.panel input[type=file]', ['mesa', 'repisa'].map((name) => join(ROOT, `assets/fotos/${name}.webp`))); await page.getByText('Falta publicarlas').waitFor(); assert.equal(await rows.count(), before + 2);
  await rows.first().locator('[data-open-item]').tap(); await page.locator('.ed-dentro [data-key=title]').fill('Mole de temporada'); await page.locator('.ed-dentro [data-key=title]').blur();
  await rows.first().locator('[data-handle]').press('ArrowDown'); await rows.nth(before + 1).locator('[data-delete-item]').tap(); assert.equal(await rows.count(), before + 1);
  await go(page, '#cuenta'); await go(page, '#admin/nuevo'); assert.equal(await rows.count(), before + 1, 'salir sin publicar no pierde las fotos');
  await page.getByRole('button', { name: 'Publicar' }).tap(); await toast(page, 'Publicado'); await slides.first().waitFor(); assert.equal(await slides.count(), before + 1); assert.match(await slides.nth(1).textContent(), /Mole de temporada/);
  const active = () => page.locator('#inicio-nuevo .lamina.activa').getAttribute('data-item'); const first = await active(); await page.waitForFunction((id) => document.querySelector('#inicio-nuevo .activa').dataset.item !== id, first, { timeout: 9000 });
  await close(page);
});
test('cada revista pasa sus notas sola, con la foto arriba y los dos botones debajo', async () => {
  const page = await open('visitante', '#medio', PHONE); const media = JSON.parse(await readFile(join(ROOT, 'data/media-news.json'), 'utf8')); const source = media.sources.find((item) => item.status === 'ok');
  const card = page.locator(`.revista[data-revista="${source.name}"]`); await card.scrollIntoViewIfNeeded(); const slide = card.locator('.lamina.activa'); const active = () => slide.getAttribute('data-item');
  assert.equal(await card.locator('.lamina').count(), source.items.length); assert.equal(await active(), source.items[0].id);
  assert.equal(await slide.getByRole('link', { name: 'Leer la nota' }).getAttribute('href'), source.items[0].url); assert.equal(await slide.getByRole('link', { name: `Visita ${source.name}` }).getAttribute('href'), source.home);
  const [photo, title] = await slide.evaluate((node) => [node.querySelector('.revista-foto').getBoundingClientRect().bottom, node.querySelector('h3').getBoundingClientRect().top]); assert.ok(title >= photo, 'el texto va debajo de la foto');
  await page.waitForFunction(([name, first]) => document.querySelector(`.revista[data-revista="${name}"] .activa`).dataset.item !== first, [source.name, source.items[0].id], { timeout: 9000 }); assert.equal(await active(), source.items[1].id);
  await swipe(page, `.revista[data-revista="${source.name}"]`, 110); assert.equal(await active(), source.items[0].id); await swipe(page, `.revista[data-revista="${source.name}"]`, -110); assert.equal(await active(), source.items[1].id); assert.equal(new URL(page.url()).hash, '#medio', 'deslizar no abre la nota'); await close(page);
});
test('una revista caída abre su copia guardada o un resumen, nunca una página rota', async () => {
  const page = await open('visitante', '#medio'); await page.waitForSelector('.revista'); const media = JSON.parse(await readFile(join(ROOT, 'data/media-news.json'), 'utf8')); assert.equal(await page.locator('.revista').count(), media.sources.length);
  for (const down of media.sources.filter((source) => source.status !== 'ok')) {
    const banner = page.locator(`.revista[data-revista="${down.name}"]`); const links = await banner.locator('a').evaluateAll((list) => list.map((link) => link.href)); assert.ok(links.every((link) => !link.startsWith(down.home)), `enlace a la página caída: ${links}`);
if (down.archive) { assert.match(await banner.locator('.activa .boton.dorado').getAttribute('href'), /^https:\/\/web\.archive\.org\//); assert.equal(await banner.locator('.activa .boton.linea').getAttribute('href'), down.archive[down.home]); }
    const withoutCopy = down.items.findIndex((item) => !down.archive?.[item.url]);
    if (withoutCopy >= 0) { await banner.evaluate((node) => node.showSlide(node.querySelector('.lamina:has([data-source])').dataset.item)); await banner.locator('.activa [data-source].boton').click(); await page.locator('dialog').getByText('Buscar la nota').waitFor(); await page.keyboard.press('Escape'); }
  }
  await close(page);
});
test('Mi cuenta abre al recargar con la sesión iniciada', async () => {
  const page = await open('cuenta', '#cuenta'); await page.reload(); await ready(page); await page.getByRole('heading', { name: /^Hola, Ana/ }).waitFor(); await close(page);
});

// La app real (sin demostración) con un servicio de cuentas simulado: cada llave de renovación sirve una sola vez, como en Supabase.
const openReal = async (hash) => {
  const context = await browser.newContext({ viewport: PHONE, reducedMotion: 'reduce' }); const auth = { key: 'llave-1', renewals: 0 }; const user = { id: 'u-1', email: 'ana@ejemplo.com', email_confirmed_at: '2026-12-01', user_metadata: { full_name: 'Ana' } };
  await context.route(/^https:/, (route) => {
    const url = route.request().url(); const answer = (json, status = 200) => route.fulfill({ status, json, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': '*' } }); if (route.request().method() === 'OPTIONS') return answer({});
    if (url.includes('grant_type=refresh_token')) { if (route.request().postDataJSON().refresh_token !== auth.key) return answer({ error_code: 'refresh_token_already_used' }, 400); auth.renewals += 1; auth.key = `llave-${auth.renewals + 1}`; return answer({ access_token: 'acceso', refresh_token: auth.key, expires_in: 3600, user }); }
    if (url.includes('/auth/v1/user')) return answer(user);
    if (url.includes('/rpc/my_account')) return answer({ name: 'Ana', email: user.email, confirmed: true, subscribed: false, access: [], discounts: [], favorites: [] });
    return url.includes('/rest/v1/') ? answer([]) : route.abort();
  });
  const visit = async (next) => { const page = await context.newPage(); page.setDefaultTimeout(6000); await page.goto(base.replace('?demo=1', next)); await page.waitForSelector('body:not(.cargando)'); return page; };
  return { context, auth, visit, page: await visit(hash) };
};
test('Mi cuenta explica cuando el enlace del correo ya caducó, y el aviso no se borra solo', async () => {
  const { context, page } = await openReal('#error=access_denied&error_code=otp_expired'); await page.waitForTimeout(800); await page.locator('#contenido .error').waitFor(); await go(page, '#contacto'); await go(page, '#cuenta'); assert.equal(await page.locator('#contenido .error').count(), 0); await context.close();
});
test('Mi cuenta sigue abierta en dos pestañas cuando la sesión se renueva', async () => {
  const { context, auth, visit, page } = await openReal('#cuenta#access_token=acceso&refresh_token=llave-1&expires_in=3600&type=signup'); await page.getByText('Correo confirmado').waitFor(); const other = await visit('#cuenta'); await other.getByText('Hola, Ana').waitFor();
  for (const tab of [page, other]) await tab.evaluate(async () => { const { service } = await import('/app/store.js'); service.session = { ...service.session, expires_at: Date.now() / 1000 - 5 }; localStorage.setItem(service.storageKey, JSON.stringify(service.session)); });
  for (const tab of [page, other]) assert.equal(await tab.evaluate(async () => { const { service } = await import('/app/store.js'); await service.rpc('my_account'); return Boolean(service.session && service.user); }), true);
  assert.equal(auth.renewals, 1); await context.close();
});
test('un código QR escrito sin cuenta sigue ahí al volver, y uno mal escrito no rompe la página', async () => {
  const page = await open('visitante', '#canjear'); await page.fill('[name=code]', 'AAAAA-BBBBB-CCCCC-DDDDD'); await page.click('form .boton.dorado'); await page.getByText('Entra con tu cuenta').waitFor(); assert.match(page.url(), /#canjear\/AAAAA-BBBBB-CCCCC-DDDDD$/);
  await page.reload(); await ready(page); assert.equal(await page.inputValue('[name=code]'), 'AAAAA-BBBBB-CCCCC-DDDDD'); await go(page, '#canjear/%'); await page.locator('[name=code]').waitFor(); await close(page);
});
test('volver atrás con la ventana de la reseña abierta la cierra', async () => {
  const page = await open('visitante', '#recetario'); await go(page, '#comunidad/resenas'); await page.click('[data-rate="3"]'); await page.locator('dialog[open]').waitFor(); await page.goBack(); await page.waitForTimeout(300); assert.equal(await page.locator('dialog[open]').count(), 0); await close(page);
});
test('después de enviar un trabajo el formulario queda vacío aunque hubiera un borrador', async () => {
  const page = await open('cuenta', '#comunidad/comparte'); await page.fill('[name=title]', 'Mi borrador'); await page.fill('[name=summary]', 'Sobraban cáscaras de plátano cada semana.'); await page.fill('textarea[name=body]', 'Cáscaras, agua y azúcar. Fermentar dos semanas, colar y dejar oxidar al aire un mes más.'); await go(page, '#inicio'); await go(page, '#comunidad/comparte'); assert.equal(await page.inputValue('[name=title]'), 'Mi borrador');
  await page.click('form .boton.dorado'); await toast(page, 'Recibimos tu trabajo'); await page.waitForTimeout(300); assert.equal(await page.inputValue('[name=title]'), ''); await close(page);
});

// ───── Textos legales ─────
const setLegal = (page, legal, email) => page.evaluate(async ([values, contactEmail]) => { Object.assign((await import('/app/config.js')).config.legal, values); (await import('/app/store.js')).state.site.brand.contactEmail = contactEmail; }, [legal, email]);
test('los textos legales avisan qué datos del responsable faltan y dejan de avisar al completarlos', async () => {
  const page = await open(); await setLegal(page, { company: '', address: '', phone: '' }, '');
  for (const route of ['#privacidad', '#terminos']) { await go(page, route); assert.match(await page.locator('.por-completar').innerText(), /razón social.*domicilio legal.*teléfono.*correo/s, route); }
  await setLegal(page, { company: 'Empresa de Prueba, S.A. de C.V.', address: 'Calle de Prueba 1', phone: '55 0000 0000' }, 'prueba@ejemplo.com');
  for (const route of ['#privacidad', '#terminos']) { await go(page, route); assert.equal(await page.locator('.por-completar').count(), 0, route); const text = await page.locator('.prosa').innerText(); for (const value of ['Empresa de Prueba, S.A. de C.V.', 'Calle de Prueba 1', '55 0000 0000', 'prueba@ejemplo.com']) assert.ok(text.includes(value), `${route}: ${value}`); }
  await close(page);
});
test('cada formulario que pide datos lleva los textos legales a la vista', async () => {
  const page = await open();
  for (const route of ['#cuenta/crear', '#contacto', '#medio']) { await go(page, route); const notice = page.locator('form p.suave', { has: page.locator('a[href="#privacidad"]') }); await notice.waitFor(); assert.match(await notice.innerText(), /con domicilio en .*Para limitar su uso/s, route); }
  await close(page);
});
test('los textos legales y los planes dicen cómo se cobra en la web', async () => {
  const page = await open('cuenta'); await page.evaluate(async () => { const { service } = await import('/app/store.js'); service.data.products[0].price_cents = 99900; });
  await go(page, '#planes'); await page.locator('.plan', { hasText: 'Se cobra hoy y cada año en esta fecha' }).waitFor(); await page.getByText('cinco días antes de cada renovación').waitFor();
  await go(page, '#terminos'); await page.getByText('cinco días hábiles para arrepentirte').waitFor(); await close(page);
});
test('Mi cuenta dice el día en que se cobra la renovación, y el regalo conserva su fecha', async () => {
  const page = await open('cuenta');
  const dates = await page.evaluate(async () => {
    const { service } = await import('/app/store.js'); const { formatDate } = await import('/app/lib/dom.js'); service.data.products[1].price_cents = 12000; await service.pay('checkout', 'suscripcion-mensual');
    const month = new Date(); month.setMonth(month.getMonth() + 1); const gift = new Date(); gift.setMonth(gift.getMonth() + 3);
    const member = service.user.id; service.become('admin'); await service.rpc('admin_grant_access', { p_user: member, p_months: 3 }); service.become('cuenta'); return { month: formatDate(month), gift: formatDate(gift) };
  });
  await page.reload(); await ready(page); await go(page, '#cuenta'); await page.getByText(`Pago en línea · Se renueva el ${dates.month}`).waitFor(); await page.getByText(`Cortesía del equipo · Hasta el ${dates.gift}`).waitFor();
  await become(page, 'admin'); await go(page, '#admin/personas'); await page.getByText(`(pago) hasta ${dates.month}`).waitFor(); await page.getByText(`(cortesía) hasta ${dates.gift}`).waitFor(); await close(page);
});

// ───── iPhone: compra de Apple simulada ─────
const openIPhone = async (person, hash) => {
  const page = await open(person, '#inicio', PHONE);
  await page.evaluate(async () => { const { service } = await import('/app/store.js'); const { data } = service; data.products[0].price_cents = 99900; data.products[2].price_cents = 29900; service.become(data.person); });
  await page.goto(`${base}&canal=ios${hash}`); await ready(page); await page.waitForTimeout(200); return page;
};
test('la versión de iPhone no ofrece Stripe ni códigos QR', async () => {
  const page = await openIPhone('cuenta', '#inicio');
  for (const route of ['#inicio', '#planes', '#canjear', '#libro', '#cuenta', '#recetario']) { await go(page, route); assert.equal(await page.locator('[data-portal], a[href="#canjear"]:visible').count(), 0, route); assert.equal(await page.getByText(/Stripe|canjéalo/i).count(), 0, route); }
  await go(page, '#terminos'); await page.getByText('el cobro se hace a tu cuenta de Apple').waitFor(); assert.equal(await page.locator('.prosa').getByText(/código|regalo|Administrar pagos/i).count(), 0, 'en los términos del iPhone Stripe solo aparece por la Tienda');
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(extra <= 0); await close(page);
});
test('en el iPhone la suscripción se compra con Apple y queda en la cuenta', async () => {
  const page = await openIPhone('cuenta', '#planes');
  await page.getByText('$999.00').waitFor(); assert.ok(await page.locator('[data-buy=suscripcion-mensual]').isDisabled(), 'sin precio de Apple no se vende'); assert.equal(await page.locator('a[href*="stdeula"], .pagina a[href="#privacidad"], .pagina a[href="#terminos"]').count(), 3);
  await page.click('[data-buy=suscripcion-anual]'); await toast(page, 'Listo. Tu compra ya está en tu cuenta.'); await toast(page, 'Tu suscripción está activa');
  assert.ok(await page.locator('[data-buy=suscripcion-anual]').isDisabled(), 'no se paga dos veces');
  await go(page, '#cuenta'); await page.getByText(/App Store · Se renueva/).waitFor(); assert.ok(await page.locator('[data-apple-manage]').isVisible());
  await page.click('[data-delete-account]'); await page.getByText(/no se cancela al borrar la cuenta/).waitFor(); await page.keyboard.press('Escape');
  await page.goto(base); await ready(page); await go(page, '#cuenta'); await page.getByText('Contrataste tu suscripción en el iPhone').waitFor(); await close(page);
});
test('en el iPhone el libro se compra aparte y sin cuenta se pide entrar', async () => {
  const page = await openIPhone('visitante', '#planes'); await page.click('[data-buy=libro-pdf]'); await page.getByText('Entra con tu cuenta').waitFor(); await page.keyboard.press('Escape');
  await page.evaluate(async () => { (await import('/app/store.js')).service.become('cuenta'); }); await page.reload(); await ready(page); await page.click('[data-buy=libro-pdf]'); await toast(page, 'Listo. Tu compra');
  await go(page, '#libro'); await page.getByText('Ya tienes acceso a la descarga.').waitFor(); await close(page);
});
test('la barra del teléfono se desliza y deja a la vista la sección abierta', async () => {
  const page = await open('visitante', '#inicio', PHONE); const strip = page.locator('#barra-telefono > div');
  assert.deepEqual(await strip.locator('a').evaluateAll((links) => links.map((link) => link.dataset.nav)), ['inicio', 'recetario', 'libro', 'tienda', 'comunidad', 'medio', 'visitanos', 'conocer', 'planes', 'cuenta']);
  assert.equal(await strip.getAttribute('class'), 'sigue-derecha');
  for (const id of ['visitanos', 'cuenta', 'conocer', 'inicio']) {
    await strip.locator(`[data-nav=${id}]`).click(); await page.waitForTimeout(250);
    const [link, screen] = await strip.locator('[aria-current]').evaluate((node) => [{ id: node.dataset.nav, left: node.getBoundingClientRect().left, right: node.getBoundingClientRect().right }, innerWidth]);
    assert.equal(link.id, id); assert.ok(link.left >= 0 && link.right <= screen, `${id} quedó fuera de la pantalla`);
  }
  await close(page);
});
test('la app toma la versión recién publicada al abrirla y al volver a ella, y abre sin conexión', async (t) => {
  // Servidor que, como el alojamiento, pide guardar cada archivo diez minutos. No se usa context.route porque apaga esa memoria del navegador.
  let version = 1; const hosting = createServer(async (request, response) => { try {
    const path = new URL(request.url, 'http://x').pathname; const body = await readFile(join(ROOT, normalize(path === '/' ? 'index.html' : path)));
    response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'text/html', 'cache-control': 'max-age=600', 'last-modified': new Date(Date.UTC(2026, 0, version)).toUTCString() });
    response.end(path === '/app/phone-bar.js' ? `${body}\ndocument.body.dataset.version = ${version};` : path === '/' ? String(body).replace(/https:\/\/\w+\.supabase\.co/, `http://${request.headers.host}/sin-base`) : body);
  } catch { response.writeHead(404); response.end(); } });
  await new Promise((resolve) => { hosting.listen(0, '127.0.0.1', resolve); }); const url = `http://127.0.0.1:${hosting.address().port}/`;
  const context = await browser.newContext({ viewport: PHONE });
  t.after(async () => { await context.close(); hosting.closeAllConnections(); hosting.close(); });
  const visit = async () => { const page = await context.newPage(); page.setDefaultTimeout(6000); await page.goto(url); await ready(page); return page; }; const seen = (page) => page.evaluate(() => document.body.dataset.version);
  const first = await visit(); assert.equal(await seen(first), '1'); await first.waitForFunction(() => navigator.serviceWorker.controller); await first.reload(); await ready(first);
  version = 2; const second = await visit(); assert.equal(await seen(second), '2', 'al abrirla');
  version = 3; await second.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); }); await second.waitForFunction(() => document.body.dataset.version === '3');
  await context.setOffline(true); const offline = await visit(); assert.equal(await seen(offline), '3', 'sin conexión'); assert.ok(await offline.locator('#barra-telefono a').count());
});

// ───── Tienda ─────
const names = (page) => page.$$eval('.pieza h3', (nodes) => nodes.map((node) => node.textContent));
test('la Tienda se filtra por categoría, texto, precio, existencias y entrega, y se ordena', async () => {
  const page = await open('visitante', '#tienda'); assert.equal((await names(page)).length, 6); assert.equal((await names(page))[0], 'Estatuilla de ejemplo');
  await page.click('[data-category="Platos"]'); assert.deepEqual((await names(page)).sort(), ['Cuenco de ejemplo', 'Plato extendido de ejemplo', 'Plato hondo de ejemplo']); assert.equal(await page.evaluate(() => location.hash), '#tienda/categoria/platos');
  await page.click('[data-filters]'); await page.check('[name=available]'); assert.equal((await names(page)).length, 2);
  await page.selectOption('[name=order]', 'baratos'); assert.deepEqual(await names(page), ['Plato hondo de ejemplo', 'Plato extendido de ejemplo']);
  await page.fill('[name=min]', '500'); await page.waitForTimeout(200); assert.deepEqual(await names(page), ['Plato extendido de ejemplo']); assert.match(await page.textContent('[data-filters]'), /Filtros \(3\)/);
  // Al volver de una pieza, los filtros siguen puestos; un enlace a otra categoría la abre.
  await page.click('.rejilla-piezas a'); await page.getByRole('heading', { name: 'Plato extendido de ejemplo' }).waitFor(); await page.goBack(); await page.waitForSelector('.rejilla-piezas a'); assert.equal((await names(page)).length, 1);
  await page.fill('[name=query]', 'no existe'); await page.getByText('No encontramos piezas').waitFor(); await page.click('[data-clear]'); assert.equal((await names(page)).length, 6);
  await page.fill('[name=query]', 'ESTATUILLA grande'); await page.waitForTimeout(200); assert.deepEqual(await names(page), ['Estatuilla grande de ejemplo']); await page.check('[name=ships]'); assert.equal((await names(page)).length, 0);
  await close(page);
});
test('en la Tienda se compra con envío, y el pedido pasa del panel a Mi cuenta', async () => {
  const page = await open('visitante', '#tienda/pieza-1', PHONE);
  await page.click('[data-step="1"]'); assert.equal(await page.isDisabled('[data-step="1"]'), true, 'no deja pedir más de las que hay'); await page.click('[data-add]'); await toast(page, 'Agregado al carrito');
  await page.click('[data-add]'); await toast(page, 'Ya tienes en el carrito todas'); await page.click('.barra-carrito'); await page.waitForSelector('.resumen');
  assert.match(await page.textContent('.cuentas'), /\$2,900.*Gratis.*\$2,900/); await page.click('[data-step="-1"]'); assert.match(await page.textContent('.cuentas'), /\$1,450.*\$180.*\$1,630/);
  await page.check('[value=recoger]'); assert.match(await page.textContent('.total'), /\$1,450/); await page.check('[value=envio]');
  await page.click('[data-pay]'); await page.getByText('Tu carrito te espera').waitFor(); await page.click('[data-go=entrar]'); await page.waitForTimeout(200);
  await become(page, 'cuenta'); await go(page, '#tienda/carrito'); await page.click('[data-pay]'); await page.getByText('Tu pedido es el 1001').waitFor();
  assert.equal(await page.evaluate(async () => (await import('/app/cart.js')).cart.items.length), 0, 'el carrito queda vacío');
  await become(page, 'admin'); await go(page, '#admin'); await page.getByText('1 pedido por entregar').waitFor(); await go(page, '#admin/pedidos'); assert.match(await page.textContent('.fila-pedido'), /Calle de ejemplo 10/);
  await page.selectOption('[name=status]', 'enviado'); await page.fill('[name=tracking]', 'DHL 123'); await page.click('.fila-pedido form .boton'); await toast(page, 'Pedido actualizado');
  await become(page, 'cuenta'); await go(page, '#cuenta'); const orders = await page.textContent('[data-orders]'); assert.match(orders, /Pedido 1001.*En camino/); assert.match(orders, /DHL 123/); await page.getByText('Tu pedido 1001 va en camino').waitFor();
  await become(page, 'otra'); await go(page, '#cuenta'); assert.equal(await page.isVisible('[data-orders]'), false, 'nadie más lo ve'); await close(page);
});
test('el carrito de la Tienda avisa lo que ya no se puede comprar y no deja pagarlo', async () => {
  const page = await open('cuenta', '#tienda');
  await page.evaluate(async () => { const { cart } = await import('/app/cart.js'); cart.set('pieza-4', 1); cart.set('pieza-6', 1); cart.set('borrada', 1); cart.choose('envio'); }); await go(page, '#tienda/carrito');
  const text = await page.textContent('.lineas-carrito'); for (const part of ['Esta pieza no se envía', 'Se agotó', 'Ya no está a la venta']) assert.ok(text.includes(part), part); assert.equal(await page.isDisabled('[data-pay]'), true);
  await page.click('[data-id=borrada] [data-remove]'); await page.click('[data-id=pieza-6] [data-remove]'); await page.check('[value=recoger]'); assert.equal(await page.isDisabled('[data-pay]'), false);
  // Alguien se lleva la última mientras tanto: no se cobra y el carrito lo dice.
  await page.evaluate(async () => { (await import('/app/store.js')).service.data.shopProducts.find((item) => item.id === 'pieza-4').stock = 0; }); await page.click('[data-pay]'); await toast(page, 'Alguien se adelantó'); await page.locator('.problema', { hasText: 'Se agotó' }).waitFor();
  page.errors = page.errors.filter((error) => !error.includes('Alguien se adelantó')); await close(page);
});
test('un administrador da de alta un producto de la Tienda con fotos, lo oculta y define las entregas', async () => {
  const page = await open('admin', '#admin/tienda/nuevo');
  await page.fill('[name=name]', 'Plato azul'); await page.fill('[name=category]', 'Platos'); await page.fill('[name=price]', '1250.50'); await page.fill('[name=stock]', '3'); await page.setInputFiles('.subir input', [PIXEL, { ...PIXEL, name: 'dos.png' }]); await page.waitForFunction(() => document.querySelectorAll('[data-photos] li').length === 2);
  await page.click('.barra-guardar .boton'); await toast(page, 'Ya se ve en la Tienda'); await page.getByText('Plato azul').waitFor();
  await go(page, '#tienda'); await page.locator('.pieza', { hasText: 'Plato azul' }).locator('a').click(); await page.waitForSelector('.miniaturas'); assert.equal(await page.locator('.fotos-pieza img').count(), 2); assert.match(await page.textContent('.ficha-pieza'), /\$1,250\.50.*Quedan 3 piezas/); await page.click('[data-photo="1"]'); await page.waitForFunction(() => document.querySelector('[data-photo="1"]').getAttribute('aria-pressed') === 'true');
  await go(page, '#admin/tienda'); await page.getByText('Plato azul').click(); await page.uncheck('[name=active]'); await page.click('.barra-guardar .boton'); await toast(page, 'Está oculto'); await go(page, '#tienda'); assert.ok(!(await names(page)).includes('Plato azul'));
  await go(page, '#admin/tienda/entregas'); await page.uncheck('[name=shipping]'); await page.uncheck('[name=pickup]'); await page.click('.barra-guardar .boton'); await toast(page, 'Deja al menos una forma de entrega'); await page.check('[name=pickup]'); await page.click('.barra-guardar .boton'); await toast(page, /^Guardado$/);
  await go(page, '#tienda/pieza-1'); assert.equal(await page.getByText('Envío a domicilio en México').count(), 0); await go(page, '#admin/tienda'); await page.getByText('Todavía no se ofrece envío').waitFor();
  page.errors = page.errors.filter((error) => !error.includes('Deja al menos')); await close(page);
});
test('la Tienda aplica un descuento canjeado, y también vende en la versión de iPhone', async () => {
  const page = await open('cuenta', '#tienda');
  await page.evaluate(async () => { const { service } = await import('/app/store.js'); service.data.offers.push({ id: 'o', name: 'Diez por ciento', benefit: 'porcentaje', amount: 10, product_id: '', active: true, expires_at: '2099-01-01' }); service.data.codes.push({ id: 'c', offer_id: 'o', status: 'canjeado', redeemed_by: 'u-ana' }); service.become('cuenta'); (await import('/app/cart.js')).cart.set('pieza-2', 1); });
  await page.goto(`${base}&canal=ios#tienda/carrito`); await ready(page); await page.getByText('Diez por ciento: 10 % de descuento').waitFor(); await page.check('[value=recoger]'); await page.click('[data-pay]'); await page.getByText('Tu pedido es el').waitFor(); assert.match(await page.textContent('.lineas-pedido'), /Descuento−\$48.*Total\$432/); await close(page);
});
test('en la Tienda, compartir avisa si el navegador no deja copiar, y al salir un administrador ya no se ve lo oculto', async () => {
  const page = await open('admin', '#tienda/pieza-2');
  await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('NotAllowedError')) }, configurable: true }); }); await page.click('[data-share]'); await toast(page, 'No pudimos copiarlo');
  await page.evaluate(async () => { (await import('/app/store.js')).service.data.shopProducts.find((item) => item.id === 'pieza-2').active = false; (await import('/app/views/tienda.js')).forgetCatalog(); });
  await go(page, '#tienda'); await go(page, '#tienda/pieza-2'); await page.getByText('Oculta: solo la ven los administradores').waitFor();
  await go(page, '#cuenta'); await page.click('[data-logout]'); await page.waitForTimeout(250); await go(page, '#tienda/pieza-2'); await page.getByText('Esta pieza ya no está en la Tienda').waitFor(); await close(page);
});
test('los pedidos de la Tienda se ven por partes, y una respuesta lenta no cambia el filtro elegido', async () => {
  const page = await open('admin', '#inicio'); const count = () => page.locator('.fila-pedido').count();
  const fill = (total, delivered) => page.evaluate(async ([amount, done]) => {
    const { service } = await import('/app/store.js'); const paid = new Date().toISOString();
    service.data.shopOrders = Array.from({ length: amount }, (_, index) => ({ id: `o-${index}`, number: 2000 + index, status: index < done ? 'entregado' : 'pagado', delivery: 'recoger', currency: 'mxn', subtotal_cents: 1000, shipping_cents: 0, total_cents: 1000, items: [{ name: 'Pieza', quantity: 1, unit_cents: 1000 }], paid_at: paid, email: 'a@b.mx', recipient: 'A', phone: '', address: null, tracking: '', test: false, needs_review: false }));
  }, [total, delivered]);
  await fill(20, 0); await go(page, '#admin/pedidos'); assert.equal(await count(), 20); assert.equal(await page.locator('[data-more]').count(), 0, 'con la página exacta no ofrece más');
  await fill(43, 2); await go(page, '#admin'); await go(page, '#admin/pedidos'); assert.equal(await count(), 20); await page.click('[data-more]'); await page.waitForFunction(() => document.querySelectorAll('.fila-pedido').length === 40); await page.click('[data-more]'); await page.waitForFunction(() => document.querySelectorAll('.fila-pedido').length === 41); assert.equal(await page.locator('[data-more]').count(), 0);
  // «Todos» tarda; mientras tanto se vuelve a «Por entregar».
  await fill(3, 2); await page.evaluate(async () => { const { service } = await import('/app/store.js'); const rpc = service.rpc.bind(service); service.rpc = async (name, values) => { if (values?.p_open === false) await new Promise((resolve) => { setTimeout(resolve, 400); }); return rpc(name, values); }; });
  await page.click('[data-open=false]'); await page.click('[data-open=true]'); await page.waitForTimeout(700); assert.equal(await count(), 1); await close(page);
});
test('volver del pago de la Tienda sin sesión explica dónde está el pedido', async () => {
  const page = await open('visitante', '#tienda/gracias/abc'); await page.getByText('ya puedes volver a ella').waitFor(); await close(page);
});
