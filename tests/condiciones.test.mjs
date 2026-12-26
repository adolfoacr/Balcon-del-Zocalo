// La app en condiciones de verdad: internet lento, toques rápidos, volver atrás, varias cuentas y dos administradores.
// Correr: node --test tests/condiciones.test.mjs   Requiere Playwright con Chromium.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PHONE, open, become, go, close, toast } from './apoyo-navegador.mjs';

// La primera respuesta que cumpla `isSlow` llega después que las siguientes, como pasa con mala señal.
const slowDown = (page, name, argument, value) => page.evaluate(async ([rpc, key, slow]) => {
  const { service } = await import('/app/store.js'); const original = service.rpc.bind(service);
  service.rpc = async (called, args = {}) => { const result = await original(called, args); if (called === rpc && (args[key] ?? null) === slow) await new Promise((resolve) => { setTimeout(resolve, 500); }); return result; };
}, [name, argument, value]);
const breakDown = (page, name) => page.evaluate(async (rpc) => { const { service } = await import('/app/store.js'); const original = service.rpc.bind(service); service.rpc = async (called, args) => { if (called === rpc) throw new Error('Sin conexión de prueba'); return original(called, args); }; }, name);
const data = (page, change, argument) => page.evaluate(`(async () => { const { service } = await import('/app/store.js'); (${change})(service.data, ${JSON.stringify(argument ?? null)}); service.become(service.data.person); })()`);
const withoutErrors = async (page) => { page.errors = page.errors.filter((text) => !/Sin conexión de prueba/.test(text)); await close(page); };

test('al volver de una receta o de un tema, la lista sigue donde se dejó', async () => {
  const page = await open('visitante', '#recetario', PHONE); const depth = () => page.evaluate(() => Math.round(scrollY));
  await page.evaluate(() => scrollTo({ top: 1500, behavior: 'instant' })); await page.waitForTimeout(100); const before = await depth(); assert.ok(before > 1000);
  await page.evaluate(() => [...document.querySelectorAll('.receta > a')].find((link) => link.getBoundingClientRect().top > 80).click()); await page.waitForSelector('.ficha'); assert.equal(await depth(), 0, 'la receta abre desde arriba');
  await page.goBack(); await page.waitForSelector('.rejilla-recetas .receta'); await page.waitForTimeout(300); assert.ok(Math.abs(await depth() - before) < 5, `volvió a ${await depth()} y estaba en ${before}`);
  await go(page, '#libro'); assert.equal(await depth(), 0, 'una sección nueva abre desde arriba');
  await data(page, (store) => { for (let index = 0; index < 15; index += 1) store.topics.push({ id: `t-largo-${index}`, author_id: 'u-beto', category: 'general', title: `Tema número ${index}`, body: 'Texto del tema.', pinned: false, locked: false, hidden: false, created_at: new Date().toISOString() }); });
  await slowDown(page, 'forum_list', 'p_skip', 0); await go(page, '#comunidad/foro'); await page.locator('.tema').nth(16).waitFor(); await page.evaluate(() => scrollTo({ top: 1200, behavior: 'instant' })); await page.waitForTimeout(100); const list = await depth();
  await go(page, '#comunidad/foro/t-1'); await page.goBack(); await page.locator('.tema').nth(16).waitFor(); await page.waitForTimeout(300); assert.ok(Math.abs(await depth() - list) < 5, 'también cuando la lista tarda en llegar'); await close(page);
});
test('con internet lento, la lista que se ve es la del último filtro que se tocó', async () => {
  const page = await open('cuenta', '#comunidad/foro'); await page.locator('.tema').first().waitFor(); await slowDown(page, 'forum_list', 'p_category', 'general');
  await page.click('[data-category=general]'); await page.click('[data-category=tecnicas]'); await page.waitForTimeout(900); assert.match(await page.locator('.temas').innerText(), /cáscara de piña/); assert.doesNotMatch(await page.locator('.temas').innerText(), /Bienvenida/);
  await go(page, '#comunidad'); await page.locator('[data-work]').first().waitFor(); await slowDown(page, 'community_works', 'p_filter', 'recent');
  await page.click('[data-kind=development]'); await page.click('[data-filter=saved]'); await page.waitForTimeout(900); await page.getByText('Aún no guardas trabajos').waitFor(); assert.equal(await page.locator('[data-work]').count(), 0); await close(page);
});
test('un me gusta que no se pudo guardar vuelve a como estaba', async () => {
  const page = await open('cuenta', '#comunidad'); const like = page.locator('[data-work] [data-mark=like]').first(); await like.click(); await page.waitForTimeout(100); assert.equal(await like.getAttribute('aria-pressed'), 'true');
  await breakDown(page, 'set_mark'); await like.click(); await toast(page, 'Sin conexión de prueba'); assert.equal(await like.getAttribute('aria-pressed'), 'true'); assert.equal(await like.innerText(), '1'); await withoutErrors(page);
});
test('«Ver más» se quita cuando ya no hay más, y no repite temas', async () => {
  const page = await open('visitante', '#inicio');
  await data(page, (store) => { while (store.topics.length < 40) store.topics.push({ id: `t-lista-${store.topics.length}`, author_id: 'u-beto', category: 'general', title: `Tema número ${store.topics.length}`, body: 'Texto del tema.', pinned: false, locked: false, hidden: false, created_at: new Date().toISOString() }); });
  await go(page, '#comunidad/foro'); await page.locator('.tema').nth(19).waitFor(); await page.click('[data-more]'); await page.locator('.tema').nth(39).waitFor(); assert.equal(await page.locator('.tema').count(), 40); assert.equal(await page.locator('[data-more]').count(), 0); await close(page);
});
test('un tema con más de cien respuestas las muestra todas, también la que se acaba de escribir', async () => {
  const page = await open('cuenta', '#inicio'); await data(page, (store) => { for (let index = 0; index < 130; index += 1) store.replies.push({ id: `r-${index}-x`, topic_id: 't-1', author_id: 'u-beto', body: `Respuesta número ${index}`, hidden: false, created_at: new Date().toISOString() }); });
  await go(page, '#comunidad/foro/t-1'); await page.getByText('131 respuestas').waitFor(); await page.getByText('Respuesta número 129').waitFor(); await page.fill('.responder textarea', 'La última de todas'); await page.click('.responder .boton'); await page.locator('.mensaje').getByText('La última de todas').waitFor(); await close(page);
});
test('los favoritos son de cada cuenta: lo guardado sin entrar se suma al entrar y no lo ve la siguiente persona', async () => {
  const page = await open('visitante', '#recetario'); const saved = async () => { await go(page, '#recetario/categoria/favoritos'); await page.waitForTimeout(150); return page.locator('.receta').evaluateAll((cards) => cards.map((card) => card.dataset.recipe)); };
  await page.locator('[data-recipe=libro-kombucha] [data-favorite]').click(); assert.deepEqual(await saved(), ['libro-kombucha']);
  await become(page, 'cuenta'); assert.deepEqual(await saved(), ['libro-kombucha']); assert.deepEqual(await page.evaluate(async () => (await import('/app/store.js')).service.rpc('my_account').then((account) => account.favorites)), ['libro-kombucha'], 'queda en la cuenta');
  await become(page, 'visitante'); assert.deepEqual(await saved(), []); await become(page, 'otra'); assert.deepEqual(await saved(), []);
  await become(page, 'cuenta'); assert.deepEqual(await saved(), ['libro-kombucha']); await close(page);
});
test('dos administradores publican a la vez y no se pisan ni pierden lo que escribieron', async () => {
  const page = await open('admin', '#admin/notas/nueva'); await page.fill('[name=title]', 'Nota de Checo'); await page.fill('[name=excerpt]', 'Resumen de la nota.');
  await page.evaluate(async () => { const { service, state } = await import('/app/store.js'); const { readSite, writeDocument } = await import('/app/model/site.js'); const other = readSite(state.document); other.notes.unshift({ id: 'nota-otra', title: 'Nota de Adolfo', kind: '', excerpt: 'Otra.', body: '', image: {}, link: '', date: '2026-12-26', hidden: false }); await service.publish(writeDocument(state.document, other), service.data.revision); });
  await page.click('.barra-guardar .boton.dorado'); await toast(page, 'Nota publicada'); await page.locator('.filas b').getByText('Nota de Adolfo').waitFor(); await page.locator('.filas b').getByText('Nota de Checo').waitFor(); await close(page);
});
test('al pasar rápido las páginas del libro, la que se ve es la que dice el contador', async () => {
  const page = await open('visitante', '#libro/leer', PHONE); await page.getByText(/Página 1 de/).waitFor({ timeout: 15000 }); await page.waitForTimeout(700);
  const picture = () => page.evaluate(() => document.querySelector('canvas').toDataURL()); const slide = (to) => page.evaluate((next) => { const range = document.querySelector('.lector input'); range.value = next; range.dispatchEvent(new Event('input', { bubbles: true })); }, to);
  for (const next of [3, 9, 14, 20, 12]) await slide(next); await page.waitForTimeout(1500); assert.match(await page.locator('[data-count]').innerText(), /Página 12 de/); const fast = await picture();
  await slide(13); await page.waitForTimeout(1000); await slide(12); await page.waitForTimeout(1000); assert.equal(fast === await picture(), true, 'la hoja no corresponde al contador'); await close(page);
});
test('la lupa de los buscadores queda centrada', async () => {
  const page = await open('admin', '#recetario');
  for (const route of ['#recetario', '#admin/personas', '#admin/recetas']) { await go(page, route); await page.waitForSelector('.buscador input'); const gap = await page.evaluate(() => { const middle = (selector) => { const box = document.querySelector(selector).getBoundingClientRect(); return box.top + box.height / 2; }; return Math.abs(middle('.buscador .icono') - middle('.buscador input')); }); assert.ok(gap <= 2, `${route}: ${gap} px`); }
  await close(page);
});
test('el aviso de una respuesta abre su tema, y los avisos anteriores abren el foro', async () => {
  const page = await open('cuenta', '#inicio'); await data(page, (store) => { store.notifications = [['1', { topic: 't-1' }], ['2', {}]].map(([id, extra]) => ({ id, kind: 'forum_reply', title: `Respuesta ${id}`, body: 'Texto', link: '#comunidad', data: extra, is_read: false, created_at: new Date().toISOString() })); });
  await go(page, '#cuenta'); const links = page.locator('.avisos a'); await links.first().waitFor(); assert.deepEqual(await links.evaluateAll((all) => all.map((link) => link.getAttribute('href'))), ['#comunidad/foro/t-1', '#comunidad/foro']); await close(page);
});
test('si se corta la señal, lo escrito se conserva y se puede enviar otra vez', async () => {
  const page = await open('cuenta', '#comunidad/foro/t-1'); const box = page.locator('.responder textarea'); await box.fill('Lo escribí en el metro');
  await page.evaluate(async () => { const { service } = await import('/app/store.js'); const original = service.rpc.bind(service); let failures = 1; service.rpc = async (called, args) => { if (called === 'forum_post_reply' && failures) { failures -= 1; throw new Error('Sin conexión de prueba'); } return original(called, args); }; });
  await page.click('.responder .boton'); await toast(page, 'Sin conexión de prueba'); assert.equal(await box.inputValue(), 'Lo escribí en el metro'); await page.click('.responder .boton'); await page.locator('.mensaje').getByText('Lo escribí en el metro').waitFor(); assert.equal(await page.locator('.mensaje').getByText('Lo escribí en el metro').count(), 1); await withoutErrors(page);
});
test('un corazón que no se pudo guardar vuelve a como estaba', async () => {
  const page = await open('cuenta', '#recetario'); const heart = page.locator('[data-recipe=libro-kombucha] [data-favorite]'); await breakDown(page, 'set_mark'); await heart.click(); await toast(page, 'Sin conexión de prueba'); assert.equal(await heart.getAttribute('aria-pressed'), 'false'); await withoutErrors(page);
});
