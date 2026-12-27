// Copia la app web a iphone/www o android/www para que el teléfono la lleve dentro y abra sin internet.
// Uso, desde esa carpeta: APP_URL=https://la-direccion-publica/ npm run preparar
// Con --demo la app abre con datos simulados y sin tocar la base: así se prueba en los teléfonos simulados. Nunca para publicar.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const FOLDERS = ['iphone', 'android'];
const PARTS = ['index.html', 'app', 'assets', 'data', 'vendor'];

const folder = process.argv[2];
if (!FOLDERS.includes(folder)) throw new Error(`Di para qué teléfono: ${FOLDERS.join(' o ')}.`);
// Lo que solo necesita una de las dos apps.
const EXTRAS = { iphone: [], android: ['actualizar.html'] };
const isDemo = process.argv.includes('--demo');
const address = new URL(process.env.APP_URL || 'https://adolfoacr.github.io/Balcon-del-Zocalo/');
if (address.protocol !== 'https:') throw new Error('APP_URL debe empezar con https.');

const www = `${REPO}${folder}/www`;
await rm(www, { recursive: true, force: true });
await mkdir(www, { recursive: true });
await Promise.all(PARTS.map((part) => cp(`${REPO}${part}`, `${www}/${part}`, { recursive: true })));
await Promise.all(EXTRAS[folder].map((file) => cp(`${REPO}${folder}/${file}`, `${www}/${file}`)));
await cp(`${REPO}${folder}/node_modules/@capacitor/core/dist/index.js`, `${www}/vendor/capacitor.js`);

// Los correos de confirmación y los enlaces compartidos deben abrir la web, no los archivos internos del teléfono.
const page = await readFile(`${www}/index.html`, 'utf8');
const withAddress = page.replace(/(id="service-config">)(.*?)(<\/script>)/s, (_, open, config, end) => `${open}${JSON.stringify({ ...JSON.parse(config), web: address.origin + address.pathname, ...(isDemo && { demo: true }) })}${end}`);
if (withAddress === page) throw new Error('index.html no tiene la configuración del servicio (service-config).');
// Permiso para leer de la web las noticias del día (app/store.js).
const withNews = withAddress.replace("connect-src 'self'", `connect-src 'self' ${address.origin}`);
if (withNews === withAddress) throw new Error('index.html no dice con qué direcciones se puede conectar (connect-src).');
await writeFile(`${www}/index.html`, withNews);
console.log(`Lista la copia para ${folder}${isDemo ? ' (demostración)' : ''}. Dirección pública: ${address.href}`);
