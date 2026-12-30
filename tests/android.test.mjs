// Recorridos dentro de la app de Android ya instalada en un teléfono virtual. Los corre .github/workflows/android.yml.
// Uso: node --test tests/android.test.mjs   Requiere Playwright y un Android encendido con la versión de demostración instalada.
import { test, before, beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const { _android } = createRequire(import.meta.url)('playwright');
const APP = 'com.balcondelzocalo.idbalcon';
const PHOTOS = fileURLToPath(new URL('../android/capturas/', import.meta.url));
const BOOK_BYTES = 9_000_000; // el PDF del libro pesa más que esto

let phone; let page;
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const shell = async (command) => (await phone.shell(command)).toString();
const until = async (what, check, seconds = 20) => {
  for (let turn = 0; turn < seconds * 4; turn += 1) { if (await check().catch(() => false)) return; await wait(250); }
  await photo(`falla-${what.replace(/\W+/g, '-')}`); assert.fail(`No pasó: ${what}`);
};
const photo = (name) => phone.screenshot({ path: `${PHOTOS}${name}.png` });
const inFront = async () => (await shell('dumpsys activity activities')).match(/(?:topResumedActivity|ResumedActivity)[:=].*?\s([\w.]+)\//)?.[1];
const back = async () => { await shell('input keyevent KEYCODE_BACK'); await wait(700); };
// Toca un botón de una ventana del sistema, que no es parte de la página.
const tapSystem = async (label) => {
  await shell('uiautomator dump /sdcard/ventana.xml'); const screen = await shell('cat /sdcard/ventana.xml');
  const node = screen.match(/<node[^>]*>/g)?.find((item) => label.test(item.match(/ text="([^"]*)"/)?.[1] ?? '')); if (!node) return false;
  const [x1, y1, x2, y2] = node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).slice(1).map(Number); await shell(`input tap ${(x1 + x2) / 2} ${(y1 + y2) / 2}`); return true;
};

const ready = () => page.waitForSelector('body:not(.cargando) #contenido > *', { timeout: 60_000 });
const attach = async () => {
  page = await (await phone.webView({ pkg: APP }, { timeout: 60_000 })).page(); page.setDefaultTimeout(15_000);
  page.errors = []; page.on('pageerror', (error) => page.errors.push(error.message)); await ready();
};
const launch = async () => { await shell(`am force-stop ${APP}`); await wait(500); await shell(`am start -W -n ${APP}/.MainActivity`); await attach(); };
const findPhone = async () => { [phone] = await _android.devices(); assert.ok(phone, 'no hay un Android encendido'); phone.setDefaultTimeout(60_000); };
const go = async (hash) => { await page.evaluate((next) => { location.hash = next; }, hash); await wait(500); };
const become = async (person) => { await page.evaluate(async (who) => { (await import('/app/store.js')).service.become(who); }, person); await page.reload(); await ready(); await wait(300); };
const hash = () => page.evaluate(() => location.hash);
// Otra app que apenas está abriendo puede volver a ponerse enfrente: se insiste hasta que esta se quede.
const comeBack = () => until('regresa a la app', async () => {
  if ((await inFront()) !== APP) await shell(`am start -n ${APP}/.MainActivity`);
  await wait(1200); return (await inFront()) === APP;
}, 8);
// Una ventana del teléfono que apenas abre puede ignorar el primer toque: se repite solo mientras siga enfrente.
const leaveSystem = () => until('regresa a la app', async () => { if ((await inFront()) === APP) return true; await back(); await wait(800); return (await inFront()) === APP; }, 8);
const noErrors = () => assert.deepEqual(page.errors, []);

before(async () => {
  await mkdir(PHOTOS, { recursive: true }); await findPhone(); await launch();
});
// Si un recorrido cerró la app o la dejó atrás, ese falla; los demás empiezan con la app abierta otra vez.
beforeEach(async () => { if (page.isClosed() || (await inFront()) !== APP) await launch(); });
after(async () => { await phone?.close(); });

test('la app abre completa y nada queda debajo de la hora ni de los botones del teléfono', async () => {
  await wait(1500); await photo('1-inicio');
  const edges = await page.evaluate(() => {
    const probe = document.createElement('div'); probe.style.cssText = 'position:fixed;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)'; document.body.append(probe);
    const { paddingTop, paddingBottom } = getComputedStyle(probe); probe.remove(); const box = (selector) => document.querySelector(selector).getBoundingClientRect();
    return { top: parseFloat(paddingTop), bottom: parseFloat(paddingBottom), logo: box('#encabezado .logo img').top, bar: innerHeight - box('#barra-telefono a').bottom, channel: document.body.dataset.canal };
  });
  assert.equal(edges.channel, 'android'); assert.ok(edges.logo >= edges.top, `el logo empieza en ${edges.logo} y la barra de la hora mide ${edges.top}`); assert.ok(edges.bar >= edges.bottom, `la barra de abajo deja ${edges.bar} y hacen falta ${edges.bottom}`);
  noErrors();
});
test('todas las pantallas abren sin desbordarse', async () => {
  for (const [index, route] of ['#recetario', '#recetario/libro-kombucha', '#libro', '#tienda', '#tienda/pieza-1', '#comunidad', '#comunidad/foro', '#comunidad/comparte', '#medio', '#visitanos', '#conocer', '#cuenta', '#cuenta/crear', '#contacto', '#privacidad', '#terminos', '#borrar-cuenta'].entries()) {
    await go(route); const { extra, text } = await page.evaluate(() => ({ extra: document.documentElement.scrollWidth - innerWidth, text: document.querySelector('#contenido').innerText.trim().length }));
    assert.ok(extra <= 0, `${route} se pasa ${extra} px`); assert.ok(text > 20, `${route} salió vacía`); if (index % 2 === 0) await photo(`2-${route.slice(1).replace('/', '-')}`);
  }
  noErrors();
});
test('el botón de regresar cierra ventanas, vuelve a la pantalla anterior y desde Inicio sale de la app', async () => {
  await launch(); await go('#recetario'); await go('#recetario/libro-kombucha'); await back(); assert.equal(await hash(), '#recetario');
  await go('#cuenta'); await become('cuenta'); await page.click('[data-delete-account]'); await page.waitForSelector('dialog[open]'); await back();
  assert.equal(await page.locator('dialog[open]').count(), 0, 'la ventana se cierra'); assert.equal(await hash(), '#cuenta', 'y la pantalla no cambia');
  await go('#inicio'); await back(); await until('sale de la app', async () => (await inFront()) !== APP);
  await comeBack(); noErrors();
});
test('los enlaces a otros sitios abren el navegador y la app sigue donde estaba', async () => {
  for (const open of [() => page.evaluate(() => { const link = Object.assign(document.createElement('a'), { href: 'https://www.opentable.com.mx/', target: '_blank' }); document.body.append(link); link.click(); link.remove(); }), () => page.evaluate(() => { location.assign('https://checkout.stripe.com/'); })]) {
    await go('#visitanos'); await open(); await until('se abre el navegador', async () => { const app = await inFront(); return app && app !== APP; });
    await comeBack(); assert.equal(await hash(), '#visitanos');
  }
});
test('compartir una receta abre la ventana del teléfono con la dirección de la web', async () => {
  await go('#recetario/libro-kombucha'); await page.click('[data-share]');
  await until('se abre la ventana de compartir', async () => /chooser|resolver|intentresolver/i.test(await shell('dumpsys activity activities | grep -i resumed'))); await photo('3-compartir'); await back(); noErrors();
});
test('el libro se lee dentro de la app', async () => {
  await go('#libro/leer'); await until('se dibuja la página', () => page.evaluate(() => /Página \d+ de \d+/.test(document.querySelector('[data-count]').textContent) && document.querySelector('canvas').width > 300), 40);
  await wait(1200); await photo('4-lector'); const top = await page.evaluate(() => document.querySelector('.lector header a').getBoundingClientRect().top); assert.ok(top >= 0); await back(); noErrors();
});
test('el libro se guarda completo en el teléfono', async () => {
  await become('visitante'); await go('#libro'); await shell('rm -f "/sdcard/Download/Del descarte al descubrimiento.pdf"'); await page.click('[data-download]');
  await until('se abre la ventana de guardar', async () => /documentsui/i.test(await inFront() ?? '')); await wait(1000); await photo('5-guardar'); await until('se toca Guardar', () => tapSystem(/^(save|guardar)$/i));
  await page.getByText('Descarga lista').waitFor(); await until('el archivo está completo', async () => Number(await shell('stat -c %s "/sdcard/Download/Del descarte al descubrimiento.pdf"')) > BOOK_BYTES); noErrors();
});
test('decidir no guardar no es un error', async () => {
  await page.click('[data-download]'); await until('se abre la ventana de guardar', async () => /documentsui/i.test(await inFront() ?? '')); await wait(1000); await leaveSystem(); await wait(500);
  assert.equal(await page.locator('.aviso-flotante[data-kind=error]').count(), 0); assert.ok(await page.locator('[data-download]').isEnabled());
});
test('en la Tienda se paga en el navegador y, al volver a la app, el pedido ya está', async () => {
  await become('cuenta'); await go('#tienda/pieza-2'); await page.click('[data-add]'); await wait(500); await photo('11-tienda'); await page.click('.barra-carrito'); await page.waitForSelector('.resumen'); await page.check('[value=recoger]');
  // El pedido es simulado, pero el salto a la página de Stripe y el regreso son los de verdad.
  await page.evaluate(async () => { const { service } = await import('/app/store.js'); const pay = service.payCart.bind(service); service.payCart = async (...order) => ({ ...await pay(...order), url: 'https://checkout.stripe.com/' }); });
  await photo('12-carrito');
  // Mientras Playwright está conectado, la página cree que siempre está a la vista y no se entera de que la persona volvió. Se suelta y se conecta de nuevo al final.
  await page.evaluate(() => { setTimeout(() => document.querySelector('[data-pay]').click(), 5000); }); await phone.close(); await findPhone();
  await until('se abre el navegador para pagar', async () => { const app = await inFront(); return app && app !== APP; }); await wait(8000); await photo('13-pagar');
  await comeBack(); await wait(6000); await photo('14-pedido'); await attach(); assert.match(await page.evaluate(() => document.body.innerText), /Tu pedido es el 1001/); noErrors();
});
test('se puede elegir una foto para compartir un trabajo', async () => {
  await become('cuenta'); await go('#comunidad/comparte'); const field = page.locator('input[type=file]').first(); await field.scrollIntoViewIfNeeded(); await field.click();
  await until('se abre el selector de archivos', async () => { const app = await inFront(); return app && app !== APP; }); await wait(1000); await photo('6-elegir-foto'); await leaveSystem(); noErrors();
});
test('el teclado no tapa lo que se escribe', async () => {
  await go('#contacto'); const field = page.locator('#contenido textarea').first(); const height = () => page.evaluate(() => visualViewport.height); const before = await height();
  await field.scrollIntoViewIfNeeded(); await field.click(); await until('la página se encoge para dejar lugar al teclado', async () => await height() < before - 150, 8); await shell('input text Hola'); await wait(1000); await photo('7-teclado');
  const { top, visible, value } = await field.evaluate((node) => ({ top: node.getBoundingClientRect().top, visible: visualViewport.height + visualViewport.offsetTop, value: node.value }));
  assert.equal(value, 'Hola'); assert.ok(top >= 0 && top + 40 <= visible, `el campo empieza en ${top} y se ven ${visible}`);
  await back(); noErrors();
});
test('girar el teléfono no rompe la pantalla ni la recarga', async () => {
  await go('#recetario'); await page.evaluate(() => { window.misma = true; }); await shell('settings put system accelerometer_rotation 0'); await shell('settings put system user_rotation 1'); await wait(2000); await photo('8-horizontal');
  assert.ok(await page.evaluate(() => window.misma && innerWidth > innerHeight && document.documentElement.scrollWidth <= innerWidth)); await shell('settings put system user_rotation 0'); await wait(1500); noErrors();
});
test('la ubicación aproximada se pide una vez y llega a la app', async () => {
  await shell(`pm revoke ${APP} android.permission.ACCESS_COARSE_LOCATION`).catch(() => {}); await launch(); const signal = setInterval(() => execFile('adb', ['emu', 'geo', 'fix', '-99.1332', '19.4326'], () => {}), 1000);
  await page.evaluate(() => { window.lugar = null; navigator.geolocation.getCurrentPosition(({ coords }) => { window.lugar = { latitude: coords.latitude }; }, ({ code }) => { window.lugar = { code }; }, { timeout: 30_000, maximumAge: 600_000 }); });
  try {
    await until('se pide permiso', () => tapSystem(/^(while using the app|mientras (la app está en uso|se usa la app))$/i)); await photo('10-permiso-ubicacion'); await until('responde el teléfono', () => page.evaluate(() => window.lugar !== null), 40);
  } finally { clearInterval(signal); }
  const place = await page.evaluate(() => window.lugar); console.log('Ubicación:', JSON.stringify(place)); assert.notEqual(place.code, 1, 'el permiso dado debe llegar a la página'); noErrors();
});
test('sin internet la app abre con el recetario', async () => {
  await shell('svc wifi disable'); await shell('svc data disable'); await wait(2000);
  try { await launch(); await go('#recetario'); assert.ok(await page.locator('.rejilla-recetas > *').count() > 10); await photo('9-sin-internet'); } finally { await shell('svc wifi enable'); await shell('svc data enable'); }
});
