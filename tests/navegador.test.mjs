// Recorridos completos en un navegador real, con la demostración (no toca la base).
// Correr: node --test tests/navegador.test.mjs   Requiere Playwright con Chromium.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { ROOT, PHONE, DESK, PIXEL, browser, base, open, ready, become, go, close, toast, edit, act, order, swipe, site, TYPES } from './apoyo-navegador.mjs';

const ROUTES = ['#inicio', '#conocer', '#recetario', '#recetario/libro-kombucha', '#libro', '#tienda', '#tienda/pieza-1', '#tienda/carrito', '#tienda/gracias/x', '#comunidad', '#comunidad/foro', '#comunidad/foro/t-1', '#comunidad/comparte', '#medio', '#visitanos', '#canjear', '#cuenta', '#cuenta/crear', '#contacto', '#normas', '#privacidad', '#terminos', '#borrar-cuenta'];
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
  const problems = []; const styles = new Set(); const box = 'article, .seccion, .pagina, .tarjeta, .nota, .tema, .tarjeta-suelta, .revista'; const size = (node) => parseFloat(getComputedStyle(node).fontSize);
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
  for (const route of ['#admin', '#admin/recetas', '#admin/libro', '#cuenta']) { await go(page, route); const { styles, problems } = await page.evaluate(titleProblems); assert.deepEqual(problems, [], route); styles.forEach((style) => looks.add(style)); }
  assert.equal(looks.size, 1, [...looks].join('\n')); await close(page);
});
for (const viewport of [PHONE, DESK]) test(`el panel no se desborda a ${viewport.width} px`, async () => {
  const page = await open('admin', '#admin', viewport);
  for (const task of ['', '/nuevo', '/recetas', '/recetas/nueva', '/recetas/libro-kombucha', '/notas', '/notas/nueva', '/libro', '/revistas', '/trabajos', '/moderacion', '/personas', '/mensajes', '/equipo', '/historial']) { await go(page, `#admin${task}`); await page.waitForSelector('.panel h1'); const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(extra <= 0, `${task} se pasa ${extra} px`); }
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
const centre = async (locator) => { const box = await locator.boundingBox(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; };
const drag = async (page, locator, dx, dy) => { const from = await centre(locator); await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + dx, from.y + dy, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(200); };
const rewrite = async (page, locator, text) => { await locator.click(); await page.keyboard.press('Control+A'); await page.keyboard.type(text); await page.keyboard.press('Enter'); };
test('en el editor se reescribe cualquier texto, también los fijos, y lo ven los visitantes', async () => {
  const page = await open('admin', '#libro'); await edit(page);
  await rewrite(page, page.locator('#contenido h1'), 'Nuestro libro'); await rewrite(page, page.locator('[data-campo="book.title"]'), 'Cocina sin merma');
  await rewrite(page, page.locator('#contenido [data-download] ed-t'), 'Guardar el libro'); await rewrite(page, page.locator('#pie [data-campo="menu.medio"]'), 'Prensa');
  await page.selectOption('.ed-pagina select', 'recetario'); await rewrite(page, page.locator('[data-filter=Todos] ed-t'), 'Todas las recetas');
  await page.click('.buscador input'); await page.click('.ed-pieza [data-tool=text]'); await page.fill('dialog input', '¿Qué se te antoja?'); await page.click('dialog .boton.dorado');
  await page.locator('.receta h3').first().click(); assert.deepEqual(await page.locator('.ed-pieza button:visible').allInnerTexts(), ['Editar en el panel']);
  const saved = await site(page); assert.equal(saved.book.title, 'Cocina sin merma'); assert.equal(saved.menu.find((item) => item.id === 'medio').label, 'Prensa');
  await page.click('[data-do=publish]'); await page.locator('dialog .boton.dorado').click(); await toast(page, 'Publicado.'); await page.click('[data-do=exit]'); await become(page, 'visitante');
  await go(page, '#libro'); for (const text of ['Nuestro libro', 'Cocina sin merma', 'Guardar el libro']) await page.locator('#contenido').getByText(text, { exact: true }).waitFor();
  assert.ok((await page.locator('#encabezado .menu').innerText()).includes('Prensa'));
  await go(page, '#recetario'); assert.equal(await page.locator('[data-filter=Todos]').innerText(), 'Todas las recetas'); assert.equal(await page.locator('.buscador input').getAttribute('placeholder'), '¿Qué se te antoja?');
  assert.equal(await page.locator('ed-t, .ed-pieza, [contenteditable]').count(), 0); await close(page);
});
test('en el editor cualquier parte se mueve u oculta, se deshace, y el teléfono conserva su acomodo', async () => {
  const page = await open('admin', '#libro'); const title = page.locator('#contenido h1'); const start = await title.boundingBox(); await edit(page); await page.waitForTimeout(300);
  const before = await title.boundingBox(); await drag(page, title, 160, -40); const moved = await title.boundingBox();
  assert.ok(Math.abs(moved.x - before.x - 160) < 3 && Math.abs(moved.y - before.y + 40) < 3, JSON.stringify({ before, moved }));
  await page.click('[data-do=undo]'); await page.waitForTimeout(200); assert.ok(Math.abs((await title.boundingBox()).x - before.x) < 3); await page.click('[data-do=redo]'); await page.waitForTimeout(200);
  await page.locator('#contenido p.suave').click(); await page.click('.ed-pieza [data-tool=hide]');
  await page.click('[data-do=publish]'); await page.locator('dialog .boton.dorado').click(); await toast(page, 'Publicado.'); await page.click('[data-do=exit]'); await become(page, 'visitante'); await go(page, '#libro');
  assert.ok(Math.abs((await title.boundingBox()).x - start.x - 160) < 3); assert.equal(await page.locator('#contenido p.suave').isVisible(), false);
  await page.setViewportSize(PHONE); await page.waitForTimeout(300); assert.equal(await title.evaluate((node) => getComputedStyle(node).translate), 'none'); await close(page);
});
// Le pasó a Adolfo: ocultó dos textos, el editor seguía guardándoles lugar, y lo que acomodó tapó «Reservar» al publicar.
test('en el editor lo oculto no ocupa lugar, se encuentra en «Ocultas» y lo demás queda como se publica', async () => {
  const page = await open('admin', '#visitanos'); await edit(page); await page.waitForTimeout(300); const card = page.locator('[data-item=balcon-0]'); const button = card.locator('a.boton').first();
  const place = async () => { const [box, base] = [await card.locator('h2').boundingBox(), await card.boundingBox()]; return [box.x - base.x, box.y - base.y].map(Math.round); };
  for (const part of ['p.subtitulo', '.bajada p']) { await card.locator(part).click(); await page.click('.ed-pieza [data-tool=hide]'); assert.equal(await card.locator(part).isVisible(), false); }
  assert.equal(await page.locator('[data-do=hidden] b').innerText(), '2'); const edited = await place();
  const from = await centre(card.locator('h2')); const to = await centre(button); await drag(page, card.locator('h2'), to.x - from.x, to.y - from.y); await page.getByText(/así tapa el botón «Reservar»/).waitFor(); await page.click('[data-do=undo]'); await page.waitForTimeout(200);
  await page.click('[data-do=publish]'); await page.locator('dialog .boton.dorado').click(); await toast(page, 'Publicado.'); await page.click('[data-do=exit]'); await become(page, 'visitante'); await go(page, '#visitanos'); assert.deepEqual(await place(), edited);
  await become(page, 'admin'); await go(page, '#visitanos'); await edit(page); await page.click('[data-do=hidden]'); await page.locator('dialog [data-show]').first().click(); await page.locator('dialog [data-show]').first().click();
  await page.waitForSelector('dialog', { state: 'detached' }); assert.equal(await card.locator('p.subtitulo').isVisible(), true); assert.equal(await page.locator('[data-do=hidden]').isVisible(), false); await close(page);
});
test('en el editor, lo que cambia el administrador en su cuenta no toca el acceso de los visitantes, ni un ingrediente a las demás recetas', async () => {
  const page = await open('admin', '#inicio'); await edit(page); await go(page, '#cuenta'); const names = () => page.locator('#contenido [data-pieza]').evaluateAll((nodes) => nodes.map((node) => node.dataset.pieza)); const mine = await names();
  await page.getByText('Abrir el panel').click(); await page.click('.ed-pieza [data-tool=hide]'); await page.click('[data-do=publish]'); await page.locator('dialog .boton.dorado').click(); await toast(page, 'Publicado.');
  await go(page, '#recetario/libro-kombucha'); await page.locator('.ingredientes li').nth(1).click(); assert.equal(await page.locator('.ed-elegida').evaluate((node) => node.className.includes('ingredientes')), true);
  await page.click('[data-do=exit]'); await become(page, 'visitante'); await go(page, '#cuenta'); assert.deepEqual((await names()).filter((name) => mine.includes(name)), []); await page.locator('#contenido').getByRole('button', { name: 'Entrar' }).waitFor(); await close(page);
});
test('en el editor de teléfono una parte se mueve con su asa', async () => {
  const page = await open('admin', '#libro', PHONE); await edit(page); await page.waitForTimeout(300); const title = page.locator('#contenido h1');
  await title.tap(); const before = await title.boundingBox(); await drag(page, page.locator('.ed-pieza [data-tool=move]'), 40, 0);
  assert.ok((await title.boundingBox()).x - before.x > 30); const [entry] = Object.values((await site(page)).layout); assert.ok(entry.tel && !entry.pc); await close(page);
});
test('el editor también funciona en el teléfono', async () => {
  const page = await open('admin', '#inicio', PHONE); await edit(page); await page.locator('#inicio-nuevo .ed-barra [data-act=edit]').tap(); await page.waitForSelector('.ed-panel:not([hidden])'); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('.ed-panel [data-open-item]').first().tap(); await page.locator('.ed-dentro [data-key=title]').fill('Título desde el teléfono'); await page.waitForTimeout(200); assert.match(await page.locator('#inicio-nuevo').innerText(), /Título desde el teléfono/); await close(page);
});

// ───── Panel ─────
test('un QR de descuento se crea, se canjea una sola vez y nadie más puede usarlo', async () => {
  const page = await open('admin', '#admin/ofertas'); await page.click('[data-new]'); await page.fill('dialog [name=name]', 'Regalo de prueba'); await page.click('dialog .boton.dorado'); await page.waitForSelector('.hoja-qr svg'); const code = await page.locator('.hoja-qr [data-code]').getAttribute('data-code'); assert.match(code, /^([0-9A-Z]{5}-){3}[0-9A-Z]{5}$/);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-image]')]); assert.match(download.suggestedFilename(), /\.png$/);
  // El QR dibujado se lee de verdad y lleva al canje.
  await page.addScriptTag({ url: 'vendor/jsqr.js' }); const read = await page.evaluate(async () => { const svg = document.querySelector('.hoja-qr svg').cloneNode(true); svg.setAttribute('width', 400); svg.setAttribute('height', 400); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); const image = new Image(); image.src = `data:image/svg+xml,${encodeURIComponent(svg.outerHTML)}`; await image.decode(); const canvas = Object.assign(document.createElement('canvas'), { width: 400, height: 400 }); const pen = canvas.getContext('2d'); pen.drawImage(image, 0, 0); return globalThis.jsQR(pen.getImageData(0, 0, 400, 400).data, 400, 400)?.data; }); assert.ok(read.endsWith(`#canjear/${code}`), read);
  await become(page, 'cuenta'); await go(page, `#canjear/${code}`); await page.click('form .boton.dorado'); await page.getByText('Tienes 20 % de descuento').waitFor(); await go(page, '#cuenta'); await page.getByText('Mis descuentos').waitFor();
  await become(page, 'otra'); await go(page, `#canjear/${code}`); await page.click('form .boton.dorado'); await page.locator('[data-result] .error').waitFor(); assert.equal(await page.evaluate(async () => (await import('/app/store.js')).state.account.discounts.length), 0);
  await become(page, 'admin'); await go(page, '#admin/ofertas'); await page.getByText('1 de 1 usados').waitFor(); await page.click('[data-codes]'); await page.locator('dialog').getByText('Usado', { exact: true }).waitFor(); await close(page);
});
for (const benefit of ['porcentaje', 'monto']) test(`una oferta de ${benefit} se crea y se canjea`, async () => {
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
test('las recetas que antes eran para suscriptores están abiertas para todos', async () => {
  const page = await open(); await page.evaluate(async () => { (await import('/app/store.js')).findRecipe('libro-kombucha').access = 'suscripcion'; });
  await go(page, '#recetario/libro-kombucha'); await page.waitForSelector('.ficha'); await page.getByRole('heading', { name: 'Ingredientes' }).waitFor(); await close(page);
});
test('una receta abre el libro en su página, y al cerrarlo regresa a la receta sin perder la página en la que iba', async () => {
  const page = await open('visitante', '#recetario/libro-kombucha'); await page.evaluate(() => sessionStorage.setItem('balcon-pagina', 12)); const link = page.getByRole('link', { name: /Ver en el libro, página/ }); const number = (await link.innerText()).match(/\d+/)[0];
  await link.click(); await page.getByText(`Página ${number} de`).waitFor({ timeout: 30_000 }); await page.getByRole('link', { name: 'Cerrar el lector' }).click(); await page.locator('.ficha h1').waitFor(); assert.equal(await page.evaluate(() => location.hash), '#recetario/libro-kombucha');
  await go(page, '#libro/leer'); await page.getByText('Página 12 de').waitFor({ timeout: 30_000 }); await close(page);
});
test('un administrador cambia el PDF del libro desde el panel', async () => {
  const page = await open('admin', '#admin/libro'); await page.setInputFiles('[name=pdf]', { name: 'libro.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }); await page.locator('.panel form .boton.dorado').last().click(); await page.waitForTimeout(400);
  assert.match((await site(page)).book.pdf, /\.pdf$/); await go(page, '#libro'); await page.locator('[data-download]').waitFor(); await close(page);
});
test('las notas, la moderación y el historial funcionan', async () => {
  const page = await open('admin', '#admin/notas/nueva'); await page.fill('[name=title]', 'Hallazgo del mes'); await page.fill('[name=excerpt]', 'Un resumen'); await page.fill('[name=body]', 'Texto completo'); await page.click('form .boton.dorado'); await toast(page, 'Nota publicada'); await go(page, '#medio'); await page.getByText('Hallazgo del mes').first().waitFor();
  await go(page, '#admin/moderacion'); await page.fill('[name=word]', 'zanahoria'); await page.click('[data-word] .boton'); await toast(page, 'Palabra agregada');
  await go(page, '#admin/historial'); await page.getByText('Publicada', { exact: true }).waitFor(); await close(page);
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
const shareWork = async (page, title, visibility = 'public') => { await go(page, '#comunidad/comparte'); await page.fill('[name=title]', title); await page.fill('[name=summary]', 'Sobraban cáscaras de plátano cada semana.'); await page.fill('textarea[name=body]', `${title}. Cáscaras, agua y azúcar. Fermentar dos semanas, colar y dejar oxidar al aire un mes más.`); await page.check(`[name=visibility][value=${visibility}]`); await page.click('form .boton.dorado'); };
const seesWork = async (page, person, title) => { await become(page, person); await go(page, '#comunidad'); await page.locator('.trabajos').waitFor(); return page.locator('.trabajo').getByText(title, { exact: true }).count(); };
test('un trabajo no se ve en Comunidad hasta que un administrador lo aprueba, y puede retirarlo', async () => {
  const page = await open('cuenta', '#comunidad'); await shareWork(page, 'Vinagre de plátano'); await toast(page, 'cuando el equipo lo apruebe.'); await page.locator('[data-mine]').getByText('Espera aprobación').waitFor();
  for (const person of ['visitante', 'otra', 'cuenta', 'admin']) assert.equal(await seesWork(page, person, 'Vinagre de plátano'), 0, `${person} lo ve sin aprobar`);
  await go(page, '#admin'); await page.getByText('1 trabajo por aprobar').click(); await page.getByText('Vinagre de plátano').click(); await page.getByRole('button', { name: 'Aprobar y publicar' }).click(); await toast(page, 'Trabajo publicado'); await page.getByText('No hay trabajos esperando').waitFor();
  assert.equal(await seesWork(page, 'visitante', 'Vinagre de plátano'), 1);
  await become(page, 'admin'); await go(page, '#admin/trabajos'); await page.getByText('Vinagre de plátano').click(); await page.fill('[name=note]', 'La foto no es tuya.'); await page.getByRole('button', { name: 'Retirar de Comunidad' }).click(); await toast(page, 'no se ve en Comunidad');
  assert.equal(await seesWork(page, 'visitante', 'Vinagre de plátano'), 0); await become(page, 'cuenta'); await go(page, '#comunidad/comparte'); await page.locator('[data-mine]').getByText('La foto no es tuya.').waitFor(); assert.equal(await page.locator('[data-mine] [data-visibility]').count(), 0); await close(page);
});
test('los límites de trabajos avisan antes de subir archivos y conservan lo escrito', async () => {
  const page = await open('cuenta', '#comunidad/comparte'); const uploads = await page.evaluate(async () => { const { service } = await import('/app/store.js'); globalThis.subidas = 0; service.uploadWork = async () => { globalThis.subidas += 1; return 'demo/archivo.pdf'; }; return globalThis.subidas; }); assert.equal(uploads, 0);
  for (const title of ['Uno de prueba', 'Dos de prueba', 'Tres de prueba']) { await shareWork(page, title); await page.locator('[data-mine]').getByText(title).waitFor(); }
  await page.setInputFiles('[name=files]', PIXEL); await page.evaluate(() => { console.error = () => null; }); await shareWork(page, 'Cuatro de prueba'); await toast(page, 'hasta tres trabajos al día'); assert.equal(await page.inputValue('[name=title]'), 'Cuatro de prueba'); assert.equal(await page.evaluate(() => globalThis.subidas), 0); await close(page);
});
test('un trabajo se envía, se responde y se borra', async () => {
  const page = await open('cuenta', '#comunidad/comparte'); await shareWork(page, 'Vinagre de plátano', 'private'); await toast(page, 'Recibimos tu trabajo');
  await become(page, 'admin'); await go(page, '#admin/trabajos'); await page.getByText('Vinagre de plátano').click(); await page.selectOption('dialog select', 'selected'); await page.fill('dialog textarea', 'Lo probamos en el laboratorio.'); await page.click('dialog [data-answer] .boton'); await toast(page, 'Respuesta enviada');
  await become(page, 'cuenta'); await go(page, '#comunidad/comparte'); await page.getByText('Lo probamos en el laboratorio.').waitFor(); await page.click('[data-mine] [data-delete]'); await page.locator('dialog').getByRole('button', { name: 'Borrar' }).click(); await page.getByText('Todavía no envías ninguno').waitFor(); await close(page);
});
test('la historia del proyecto y los créditos del libro están a la vista, en su orden', async () => {
  const page = await open('visitante', '#conocer', PHONE); assert.match(await page.locator('.datos').first().innerText(), /2018[^]*2026/); assert.match(await page.locator('.cifras').innerText(), /35\s+escuelas/);
  await page.getByRole('button', { name: '¿Desde cuándo?' }).click(); await page.getByText('Desde 2018. En 2026').waitFor();
  await page.goto(page.url().replace('#conocer', '#libro')); await page.locator('.personas li').first().waitFor();
  assert.deepEqual(await page.locator('.personas li div b').allInnerTexts(), ['Chef Pepe Salinas', 'Adolfo Mario Negrón Ojeda', 'Diana Cárdenas', 'Chef Checo']); assert.match(await page.locator('.personas li').first().innerText(), /Dirección general/); await close(page);
});
for (const [name, viewport] of [['teléfono', PHONE], ['computadora', DESK]]) test(`en Conocer más se abre una pregunta a la vez, con su foto y su respuesta, en ${name}`, async () => {
  const page = await open('visitante', '#conocer', viewport); const buttons = page.locator('.pregunta button'); assert.equal(await buttons.count(), 7);
  for (let index = 6; index >= 0; index -= 1) {
    const button = buttons.nth(index); await button.scrollIntoViewIfNeeded(); const before = (await button.boundingBox()).y; await button.click(); await page.waitForTimeout(80);
    const moved = Math.abs((await button.boundingBox()).y - before); const atTop = await page.evaluate(() => scrollY === 0); // arriba del todo ya no hay a dónde subir
    if (viewport === PHONE && !atTop) assert.ok(moved < 2, `la pregunta ${index} se movió ${moved} px al tocarla`);
    assert.equal(await page.locator('.pregunta button[aria-expanded=true]').count(), 1); assert.equal(await button.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.locator('.respuesta .bajada:visible').count(), 1); const photo = await page.locator('.abierta .foto').boundingBox(); assert.ok(photo.width > 300 && photo.height > 200, 'se ve la foto');
  }
  await close(page);
});
test('Inicio es corto: un solo bloque de Comunidad, accesos a lo demás y carruseles sin botones a la vista', async () => {
  const page = await open('visitante', '#inicio', PHONE); assert.deepEqual(await order(page), ['inicio-nuevo', 'inicio-localidad', 'inicio-quienes', 'inicio-secciones', 'inicio-comunidad']);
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
    if (url.includes('/rpc/my_account')) return answer({ name: 'Ana', email: user.email, confirmed: true, discounts: [], favorites: [] });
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
test('los textos legales dicen días hábiles, como la ley, y qué pasa con una cuenta suspendida', async () => {
  const page = await open(); await go(page, '#privacidad'); const privacy = await page.locator('.prosa').innerText();
  assert.doesNotMatch(privacy, /\b(15|20) días(?! hábiles)/); assert.match(privacy, /el equipo lo aprueba/); assert.match(privacy, /en la web y en sus apps para teléfono/);
  await go(page, '#terminos'); assert.match(await page.locator('.prosa').innerText(), /cuenta suspendida.*ni hacer pedidos nuevos.*cinco días hábiles/s);
  await close(page);
});
test('cada formulario que pide datos lleva los textos legales a la vista', async () => {
  const page = await open();
  for (const route of ['#cuenta/crear', '#contacto', '#medio']) { await go(page, route); const notice = page.locator('form p.suave', { has: page.locator('a[href="#privacidad"]') }); await notice.waitFor(); assert.match(await notice.innerText(), /con domicilio en .*Para limitar su uso/s, route); }
  await page.evaluate(async () => { const { cart } = await import('/app/cart.js'); cart.set('pieza-1', 1); }); await go(page, '#tienda/carrito');
  for (const [way, data] of [['envio', /tu teléfono y tu dirección para cobrar y enviar/], ['express', /tu teléfono y tu dirección para cobrar y enviar/], ['recoger', /tu correo y tu teléfono para cobrar y entregar/]]) { await page.check(`[value=${way}]`); assert.match(await page.locator('.resumen').innerText(), data, way); }
  await close(page);
});

// ───── Localidad ─────
const ENSENADA = { latitude: 31.86, longitude: -116.6 };
test('quien da su ubicación elige su localidad, ve primero lo de ahí y la posición no sale del teléfono', async () => {
  const page = await open('visitante', '#inicio', PHONE); const context = page.context(); await context.grantPermissions(['geolocation']); await context.setGeolocation(ENSENADA);
  const sent = []; page.on('request', (request) => sent.push(`${request.url()} ${request.postData() ?? ''}`));
  await page.locator('#inicio-localidad [data-choose-place]').tap(); await page.locator('[data-locate]').tap(); await page.locator('.lugares button', { hasText: 'Ensenada, Baja California' }).tap();
  await page.locator('#inicio-localidad').getByText('Ensenada, Baja California').waitFor(); assert.match(await page.locator('#inicio-localidad .cerca [data-live] a').first().innerText(), /Garum de atún[^]*Con atún, producto de Baja California/);
  assert.deepEqual((await page.evaluate(titleProblems)).problems, []);
  // Las revistas cambian cada hora: aquí se usa una inventada.
  await page.evaluate(async () => { const item = (id, title) => ({ id, title, url: `https://revista.example/${id}`, excerpt: '', image: '', publishedAt: new Date().toISOString() }); (await import('/app/store.js')).state.media = { sources: [{ id: 'x', name: 'Revista', home: 'https://revista.example/', status: 'ok', lastOkAt: new Date().toISOString(), items: [item('a', 'Pan de Madrid'), item('b', 'Ostiones de Ensenada')] }] }; });
  await go(page, '#medio'); await page.locator('.revista .lamina').first().getByText('Ostiones de Ensenada').waitFor(); await go(page, '#recetario'); await page.getByText('Primero, lo relacionado con Ensenada.').waitFor(); assert.equal(await page.locator('[data-recipe] h3').first().innerText(), 'Garum de atún'); assert.equal(await page.locator('[data-recipe]').count(), await page.evaluate(async () => (await import('/app/store.js')).allRecipes().length), 'lo demás sigue ahí');
  assert.ok(sent.every((entry) => !/31\.86|116\.6/.test(entry)), 'nadie recibe la posición'); assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('balcon-localidad'))), { id: '02001', name: 'Ensenada' });
  await page.reload(); await ready(page); await go(page, '#cuenta'); await page.locator('#pie').getByText('Ensenada, Baja California').waitFor(); await page.locator('#pie [data-choose-place]').tap(); await page.locator('[data-forget]').tap(); await go(page, '#inicio'); await page.locator('#inicio-localidad').getByText('¿De dónde eres?').waitFor(); await close(page);
});
test('sin permiso de ubicación la localidad se escribe, y quien no quiere elegirla no la vuelve a ver', async () => {
  const page = await open('visitante', '#inicio', PHONE); await page.locator('#inicio-localidad [data-choose-place]').tap(); await page.locator('[data-locate]').tap(); await page.getByText('No tenemos permiso para ver tu ubicación').waitFor();
  await page.fill('dialog input', 'cancun'); await page.locator('.lugares button', { hasText: 'Cancún, Quintana Roo' }).tap(); await page.locator('#inicio-localidad').getByText('Cancún, Quintana Roo').waitFor(); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.locator('#inicio-localidad [data-choose-place]').tap(); await page.fill('dialog input', 'ciudad de mexico'); await page.locator('.lugares button').first().tap(); await page.locator('#inicio-localidad').getByRole('link', { name: /Visítanos/ }).waitFor();
  await page.locator('#inicio-localidad [data-choose-place]').tap(); await page.locator('[data-outside]').tap(); await page.locator('#inicio-localidad').waitFor({ state: 'detached' }); await page.reload(); await ready(page); assert.equal(await page.locator('#inicio-localidad').count(), 0); await close(page);
});
test('cambiar de localidad no borra lo que alguien está escribiendo', async () => {
  const page = await open('cuenta', '#inicio', PHONE); await page.setViewportSize({ width: 320, height: 640 }); let turn = 0;
  const move = async () => { const [query, label] = [['ensenada', 'Ensenada, Baja California'], ['cancun', 'Cancún, Quintana Roo']][turn++ % 2]; await page.locator('#pie [data-choose-place]').tap(); await page.fill('dialog input', query); await page.locator('.lugares button').first().tap(); await page.locator('#pie').getByText(label).waitFor(); return label; };
  for (const [route, field] of [['#comunidad/foro/nuevo', 'textarea'], ['#contacto', 'textarea'], ['#cuenta', 'form [name=name]']]) {
    await go(page, route); const box = page.locator(`#contenido ${field}`).first(); await box.fill('Algo a medio escribir'); const label = await move(); assert.equal(await box.inputValue(), 'Algo a medio escribir', route);
    if (route === '#cuenta') await page.locator('.mi-localidad').getByText(label).waitFor();
  }
  await go(page, '#recetario'); const near = page.locator('.orden-local'); await near.waitFor(); const [icon, text] = await near.evaluate((node) => ['.icono', 'span'].map((part) => node.querySelector(part).getBoundingClientRect().toJSON())); assert.ok(icon.top < text.bottom && icon.bottom > text.top && icon.right <= text.left, 'el ícono va junto al texto'); await close(page);
});
test('el equipo marca de qué localidad es una receta y quien vive ahí la ve primero', async () => {
  const page = await open('admin', '#admin/recetas/libro-kombucha'); await page.click('.de-donde [data-add]'); await page.fill('dialog input', 'ensenada'); await page.locator('.lugares button').first().click(); await page.locator('.de-donde').getByText('Ensenada, Baja California').waitFor(); await page.click('form .boton.dorado'); await toast(page, 'Receta publicada');
  await become(page, 'visitante'); await page.evaluate(async () => { (await import('/app/store.js')).setHome({ id: '02001', name: 'Ensenada' }); }); await go(page, '#recetario'); const first = page.locator('[data-recipe]').first(); assert.match(await first.innerText(), /Kombucha[^]*De Ensenada/);
  await become(page, 'admin'); await go(page, '#admin/recetas/libro-kombucha'); await page.click('.de-donde [data-remove]'); await page.click('form .boton.dorado'); await toast(page, 'Receta publicada'); assert.deepEqual((await site(page)).bookRecipes['libro-kombucha'].places, []); await close(page);
});

// ───── El contenido es gratis ─────
const SELLS = ['#tienda/carrito', '#privacidad', '#terminos']; // lo único que se cobra son las piezas de la Tienda
for (const [name, extra] of [['la web', ''], ['el iPhone', '&canal=ios']]) test(`en ${name} el contenido no se cobra: el libro se descarga sin cuenta y ninguna pantalla habla de suscripciones`, async () => {
  const page = await open('visitante', '#inicio', PHONE); await page.goto(`${base}${extra}#libro`); await ready(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('[data-download]')]); assert.equal(download.suggestedFilename(), 'Del descarte al descubrimiento.pdf'); await toast(page, 'Descarga lista');
  for (const person of ['visitante', 'cuenta', 'admin']) {
    await become(page, person);
    for (const route of [...ROUTES, ...(person === 'admin' ? ['#admin', '#admin/libro', '#admin/personas', '#admin/recetas/nueva'] : [])]) { await go(page, route); const text = (await page.locator('body').innerText()).replace('No hay suscripciones ni cobros por ver contenido.', ''); assert.doesNotMatch(text, /suscri[pb]ci|suscriptor|mensualidad|premium/i, `${person} ${route}`); if (!SELLS.includes(route)) assert.doesNotMatch(text, /stripe/i, `${person} ${route}`); }
  }
  await close(page);
});
test('el enlace de antes a los planes lleva al recetario, y el de un código abre el canje', async () => {
  const page = await open('visitante', '#planes'); assert.match(page.url(), /#recetario$/);
  await go(page, '#canjear/AAAAA-BBBBB-CCCCC-DDDDD'); assert.equal(await page.inputValue('[name=code]'), 'AAAAA-BBBBB-CCCCC-DDDDD'); await close(page);
});
test('la barra del teléfono se desliza y deja a la vista la sección abierta', async () => {
  const page = await open('visitante', '#inicio', PHONE); const strip = page.locator('#barra-telefono > div');
  assert.deepEqual(await strip.locator('a').evaluateAll((links) => links.map((link) => link.dataset.nav)), ['inicio', 'recetario', 'libro', 'tienda', 'comunidad', 'medio', 'visitanos', 'conocer', 'cuenta']);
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
  assert.match(await page.textContent('.cuentas'), /\$2,900.*Gratis.*\$2,900/); await page.click('[data-step="-1"]'); assert.match(await page.textContent('.cuentas'), /\$1,450.*Envío terrestre\$200.*\$1,650/);
  assert.match(await page.textContent('.opciones'), /Envío terrestre: \$200.*3 a 5 días hábiles.*Envío express: \$280.*1 a 2 días hábiles.*Recoger en el restaurante: sin costo/);
  await page.check('[value=recoger]'); assert.match(await page.textContent('.total'), /\$1,450/); assert.doesNotMatch(await page.textContent('.cuentas'), /Envío/, 'al recoger no se cobra envío');
  await page.check('[value=express]'); assert.match(await page.textContent('.cuentas'), /Envío express\$280.*\$1,730/);
  await page.click('[data-pay]'); await page.getByText('Tu carrito te espera').waitFor(); await page.click('[data-go=entrar]'); await page.waitForTimeout(200);
  await become(page, 'cuenta'); await go(page, '#tienda/carrito'); await page.click('[data-pay]'); await page.getByText('Tu pedido es el 1001').waitFor();
  assert.equal(await page.evaluate(async () => (await import('/app/cart.js')).cart.items.length), 0, 'el carrito queda vacío');
  await become(page, 'admin'); await go(page, '#admin'); await page.getByText('1 pedido por entregar').waitFor(); await go(page, '#admin/pedidos'); assert.match(await page.textContent('.fila-pedido'), /Envío express\$280.*Envío express a.*Calle de ejemplo 10/);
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
  await go(page, '#admin/tienda/entregas'); assert.equal(await page.inputValue('[name=shipping_price]'), '200'); await page.fill('[name=express_price]', ''); await page.click('.barra-guardar .boton'); await toast(page, /^Guardado$/);
  await go(page, '#tienda/pieza-1'); await page.getByText('Envío terrestre en México').waitFor(); assert.equal(await page.getByText('Envío express').count(), 0, 'sin precio no se ofrece');
  await go(page, '#admin/tienda/entregas'); await page.fill('[name=express_price]', '280'); await page.uncheck('[name=shipping]'); await page.uncheck('[name=pickup]'); await page.click('.barra-guardar .boton'); await toast(page, 'Deja al menos una forma de entrega'); await page.check('[name=pickup]'); await page.click('.barra-guardar .boton'); await toast(page, /^Guardado$/);
  await go(page, '#tienda/pieza-1'); assert.equal(await page.locator('.entregas').getByText('Envío').count(), 0); await go(page, '#admin/tienda'); await page.getByText('Todavía no se ofrece envío').waitFor();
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
