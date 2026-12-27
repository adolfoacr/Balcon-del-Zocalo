// Copia la app web a iphone/www para que el iPhone la lleve dentro y abra sin internet.
// Uso: APP_URL=https://la-direccion-publica/ npm run preparar
// Con --demo la app abre con datos simulados y sin tocar la base: así se prueba en el iPhone simulado. Nunca para publicar.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const REPO = fileURLToPath(new URL('..', import.meta.url));
const WWW = fileURLToPath(new URL('./www', import.meta.url));
const PARTS = ['index.html', 'app', 'assets', 'data', 'vendor'];

const isDemo = process.argv.includes('--demo');
const address = new URL(process.env.APP_URL ?? 'https://adolfoacr.github.io/Balcon-del-Zocalo/');
if (address.protocol !== 'https:') throw new Error('APP_URL debe empezar con https.');

await rm(WWW, { recursive: true, force: true });
await mkdir(WWW, { recursive: true });
await Promise.all(PARTS.map((part) => cp(`${REPO}${part}`, `${WWW}/${part}`, { recursive: true })));
await cp(fileURLToPath(new URL('./node_modules/@capacitor/core/dist/index.js', import.meta.url)), `${WWW}/vendor/capacitor.js`);

// Los correos de confirmación y los enlaces compartidos deben abrir la web, no los archivos internos del iPhone.
const page = await readFile(`${WWW}/index.html`, 'utf8');
const withAddress = page.replace(/(id="service-config">)(.*?)(<\/script>)/s, (_, open, config, end) => `${open}${JSON.stringify({ ...JSON.parse(config), web: address.origin + address.pathname, ...(isDemo && { demo: true }) })}${end}`);
if (withAddress === page) throw new Error('index.html no tiene la configuración del servicio (service-config).');
await writeFile(`${WWW}/index.html`, withAddress);
console.log(`Lista la copia para iPhone${isDemo ? ' (demostración)' : ''}. Dirección pública: ${address.href}`);
