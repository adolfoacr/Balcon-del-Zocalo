// Contenido: lo publicado con el formato anterior se conserva, y el filtro distingue groserías de cocina.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { readSite, writeDocument, siteProblems, recipeCategories, KINDS, defaultSite } from '../app/model/site.js';
import { forbiddenWord } from '../app/services/filter.js';
import { accessEnd, withMargin } from '../app/model/access.js';

const LEGACY = {
  cmsVersion: 1, home: {}, appearance: { color: 'x' }, brand: {}, recipePage: {}, bookPage: {}, shortcuts: [],
  recipes: [{ id: 'r1', name: 'PRUEBA IGNORAR', category: 'Bebidas' }, { id: 'r2', name: 'Shoyu de garbanzo', category: 'Fermentos', ingredients: ['Garbanzo'], steps: ['Cocer'], image: 'assets/img/x.webp', imageFocusX: 20, imageFocusY: 80 }],
  news: [{ id: 'n1', title: 'Nota propia', excerpt: 'Hola', body: 'Texto', channel: 'noticias', date: '2026-10-01' }, { id: 'n2', title: 'Ejemplo', verification: 'demo' }],
  navigation: [{ id: 'eventos', visible: true }],
  pages: [{ id: 'eventos', title: 'Eventos', blocks: [{ id: 'a', type: 'text', title: 'Cena', text: 'Viernes' }] }, { id: 'hermanas', title: 'Empresas Hermanas', blocks: [{ id: 'c', type: 'carousel', slides: [{ title: 'Salón Central', image: 'assets/projects/x.webp' }] }] }],
  sectionBlocks: { recetario: [{ id: 'b', type: 'banner', title: 'Temporada', image: 'assets/img/y.webp', buttonLink: '#novedades' }] },
};
test('el contenido anterior pasa completo y sin recetas de prueba', () => {
  const site = readSite(LEGACY);
  assert.deepEqual(site.recipes.map((recipe) => recipe.name), ['Shoyu de garbanzo']); assert.deepEqual([site.recipes[0].image.x, site.recipes[0].image.y], [20, 80]);
  assert.deepEqual(site.notes.map((note) => note.id), ['n1']); assert.deepEqual(site.customPages.map((page) => page.id), ['eventos']); assert.deepEqual(site.customPages[0].sections.map((section) => section.title), ['Eventos', 'Cena']); assert.equal(site.customPages[0].sections[1].text, 'Viernes');
  assert.ok(site.pages.visitanos.some((section) => section.slides?.[0]?.title === 'Salón Central')); assert.equal(site.pages.recetario.at(-1).slides[0].link, '#medio'); assert.deepEqual(siteProblems(site), []);
});
// Forma real de los restaurantes en la app publicada: nombre y botón en el bloque, fotos sin texto y retoques aparte.
const OPENTABLE = 'https://www.opentable.com/r/';
const restaurant = (id, title, extra = {}) => ({ id, type: 'carousel', textMode: 'shared', presentation: 'overlay', reservationTemplateVersion: 1, imageFit: 'cover', title, text: '', buttonLabel: 'RESERVA', link: `${OPENTABLE}${id}`, slides: [1, 2, 3].map((number) => ({ image: `https://fotos.example/${id}-${number}.webp`, title: '', buttonLabel: '', imageFocusX: number * 10 })), ...extra });
const visitWith = (blocks, elementOverrides = {}) => readSite({ ...LEGACY, elementOverrides, pages: [{ id: 'section-fbc97490-7ba', title: 'Empresas hermanas', template: 'sister-companies', blocks }] }).pages.visitanos;
test('Visítanos conserva cada restaurante con sus fotos y su reserva', () => {
  const visit = visitWith([restaurant('block-1', 'SALON CENTRAL', { autoplay: false }), restaurant('block-2', 'TACO TASTING ROOM', { slides: [{ image: 'https://fotos.example/t.webp', title: 'Otra historia' }] }), { id: 'block-3', type: 'text', title: 'Horarios', text: 'De 8 a 23 h' }]);
  assert.deepEqual(visit.map((section) => section.type), ['encabezado', 'banner', 'banner', 'banner', 'texto', 'mapa']);
  const [balcon, salon, taco] = visit.filter((section) => section.type === 'banner'); assert.ok(salon.autoplay >= 2, 'sus fotos cambian solas');
  assert.equal(balcon.slides[0].title, 'Balcón del Zócalo'); assert.ok(balcon.slides[0].link.startsWith(`${OPENTABLE}el-balcon-del-zocalo`));
  assert.deepEqual([salon.shared, salon.slides.length, salon.slides[2].title, salon.slides[2].linkLabel, salon.slides[2].link], [true, 3, 'Salón Central', 'Reservar', `${OPENTABLE}block-1`]);
  assert.deepEqual([salon.slides[1].image.src, salon.slides[1].image.x], ['https://fotos.example/block-1-2.webp', 20]); assert.equal(taco.slides[0].title, 'Taco Tasting Room');
});
test('lo publicado con el panel anterior se lee sin faltas, y lo que el equipo publique después manda', () => {
  const old = { ...LEGACY, recipes: [{ id: 'g', name: 'Gnocchis de Pan', category: 'Alimentos', ingredients: ['chile wero\t\t0.150\tkg', 'Chile seco'], steps: ['Clarificamos mantequilla', '7- Emplatado:', 'Servir'] }] };
  const site = readSite(old); const [recipe] = site.recipes;
  assert.deepEqual([recipe.name, recipe.ingredients, recipe.steps.length], ['Gnocchis de pan', ['Chile güero: 0.150 kg', 'Chile seco'], 2]);
  recipe.name = 'Gnocchis de Pan'; assert.equal(readSite(JSON.parse(JSON.stringify(writeDocument(old, site)))).recipes[0].name, 'Gnocchis de Pan');
});
test('un restaurante sin enlace guardado reserva en su página de OpenTable, y los retoques visuales se respetan', () => {
  const key = (path) => `page-section-fbc97490-7ba:article-block-block-1.${path}`;
  const [, , salon] = visitWith([restaurant('block-1', 'Nuestros espacios', { link: undefined, reservationTemplateVersion: undefined })], {
    [key('div-0.div-0.div-0.div-0.h2-0')]: { text: 'Salón Central' }, [key('div-0.div-0.div-0.div-0.a-0')]: { text: 'Reserva aquí' }, [key('div-0.div-0.div-1.button-0.img-0')]: { image: 'https://fotos.example/nueva.webp' }, [key('div-0.div-0.div-1.button-0.span-0')]: { text: '02' },
  });
  assert.deepEqual([salon.slides[0].title, salon.slides[0].linkLabel, salon.slides[0].subtitle], ['Salón Central', 'Reserva aquí', '']);
  assert.equal(salon.slides[0].link, `${OPENTABLE}salon-central-ciudad-de-mexico`); assert.equal(salon.slides[1].image.src, 'https://fotos.example/nueva.webp');
});
test('la dirección, la portada y las fotos propias del inicio también pasan', () => {
  const site = readSite({ ...LEGACY, home: { slides: [{ image: '@chef-jars' }, { image: 'https://fotos.example/inicio.webp' }] }, bookPage: { cover: 'https://fotos.example/portada.webp' }, location: { title: 'Ven', address: 'Calle 1', query: 'Balcón', buttonLabel: 'Llegar' } });
  const map = site.pages.visitanos.at(-1); assert.deepEqual([map.subtitle, map.text, map.query, map.linkLabel], ['Ven', 'Calle 1', 'Balcón', 'Llegar']);
  assert.equal(site.book.cover.src, 'https://fotos.example/portada.webp'); assert.deepEqual(site.pages.conocer.at(-1).images.map((item) => item.image.src), ['https://fotos.example/inicio.webp']);
});
test('cada receta es bebida o alimento, y lo guardado con las categorías de antes se acomoda', async () => {
  const { recipes } = JSON.parse(await readFile(new URL('../data/recetas-libro.json', import.meta.url), 'utf8'));
  for (const { name, categories } of recipes) { assert.equal(categories.filter((item) => KINDS.includes(item)).length, 1, name); assert.deepEqual(recipeCategories(categories), categories, name); }
  const old = readSite({ ...LEGACY, recipes: [{ id: 'g', name: 'Gnocchis', category: 'Platos', ingredients: ['harina de merma de pan'] }, { id: 's', name: 'Shoyu', category: 'Fermentos' }] });
  assert.deepEqual(old.recipes.map((recipe) => recipe.categories), [['Alimentos', 'Aprovechamientos'], ['Alimentos', 'Conservas']]);
  const stored = readSite({ v2: { ...readSite(null), recipes: [{ id: 'k', name: 'Kombucha', categories: ['Bebidas', 'Fermentos'] }], bookRecipes: { x: { categories: ['Aplicaciones'] }, y: { hidden: true } }, customPages: [{ id: 'p', title: 'P', sections: [{ type: 'recetas', category: 'Fermentos' }] }] } });
  assert.deepEqual([stored.recipes[0].categories, stored.bookRecipes.x.categories, stored.bookRecipes.y.categories, stored.customPages[0].sections[0].category], [['Bebidas', 'Conservas'], ['Alimentos'], undefined, 'Conservas']);
});
test('publicar conserva el formato anterior y se vuelve a leer igual', () => {
  const site = readSite(LEGACY); const document = writeDocument(LEGACY, site);
  assert.deepEqual(document.appearance, LEGACY.appearance); assert.deepEqual(readSite(JSON.parse(JSON.stringify(document))).recipes, site.recipes); assert.deepEqual(readSite(JSON.parse(JSON.stringify(document))).pages, JSON.parse(JSON.stringify(site.pages)));
});
test('un sitio nuevo es válido y sin nada publicado', () => { assert.deepEqual(siteProblems(readSite(null)), []); assert.deepEqual(readSite(null).notes, []); });
test('el filtro detiene groserías disfrazadas y deja pasar la cocina', () => {
  for (const text of ['Eres un pendejo', 'p.u.t.a', 'P3ND3J0', 'cabrooon', '¡Cabrón!', 'mierrrda']) assert.ok(forbiddenWord(text), text);
  for (const text of ['Huevos con chile y panocha', 'La disputa del culantro', 'Hace 5 años cocino con piña', 'cono de vainilla', 'Computadora']) assert.equal(forbiddenWord(text), null, text);
  assert.equal(forbiddenWord('una zanahoria', ['zanahoria']), 'zanahoria');
});
test('el libro publicado se lee desde la propia app, también dentro del iPhone', () => {
  assert.equal(readSite({ ...LEGACY, bookPage: { pdfURL: 'https://adolfoacr.github.io/Balcon-del-Zocalo/assets/books/libro.pdf' } }).book.pdf, 'assets/books/libro.pdf');
  const site = readSite(null); site.book.pdf = 'https://otro.example/libro.pdf'; assert.equal(readSite(writeDocument(LEGACY, site)).book.pdf, 'https://otro.example/libro.pdf');
});
test('lo guardado con la etiqueta chica pasa a título y subtítulo, una sola vez', () => {
  const site = defaultSite();
  site.pages.inicio = [{ id: 's', type: 'accesos', eyebrow: 'Comunidad', title: 'Aquí se cocina entre todos', items: [{ id: 'a', eyebrow: 'Bar', title: 'Salón Central' }] }, { id: 'p', type: 'encabezado', eyebrow: 'Cursos', title: 'Talleres' }, { id: 't', type: 'texto', eyebrow: 'Solo etiqueta', title: '' }];
  const read = readSite({ v2: site }); const [section, page, text] = read.pages.inicio;
  assert.deepEqual([section.title, section.subtitle, section.items[0].title, section.items[0].subtitle], ['Comunidad', 'Aquí se cocina entre todos', 'Salón Central', 'Bar']);
  assert.deepEqual([page.title, page.subtitle, text.title, text.subtitle], ['Talleres', 'Cursos', 'Solo etiqueta', '']);
  assert.deepEqual(readSite({ v2: read }).pages, read.pages); assert.doesNotMatch(JSON.stringify(read), /eyebrow/);
});
test('la fecha de un acceso pagado es la del cobro, sin el día de margen', () => {
  const now = Date.parse('2026-12-23T17:05:00Z'); const paidUntil = '2027-01-23T17:04:28.000Z'; const stored = withMargin(paidUntil);
  assert.equal(stored, '2027-01-24T17:04:28.000Z');
  for (const source of ['stripe', 'apple']) assert.equal(accessEnd({ source, expires_at: stored }, now), paidUntil, source);
  for (const source of ['regalo', 'admin']) assert.equal(accessEnd({ source, expires_at: stored }, now), stored, `${source} no lleva margen`);
  assert.equal(accessEnd({ source: 'stripe', expires_at: null }, now), null, 'lo comprado para siempre no tiene fecha');
  assert.equal(accessEnd({ source: 'apple', expires_at: '2026-12-23T17:35:00Z' }, now), new Date(now).toISOString(), 'nunca se muestra una fecha pasada');
});
