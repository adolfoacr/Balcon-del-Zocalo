// Contenido: lo publicado con el formato anterior se conserva, y el filtro distingue groserías de cocina.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSite, writeDocument, siteProblems } from '../app/model/site.js';
import { forbiddenWord } from '../app/services/filter.js';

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
  assert.deepEqual(site.notes.map((note) => note.id), ['n1']); assert.deepEqual(site.customPages.map((page) => page.id), ['eventos']); assert.equal(site.customPages[0].sections[0].text, 'Viernes');
  assert.ok(site.pages.visitanos.some((section) => section.slides?.[0]?.title === 'Salón Central')); assert.equal(site.pages.recetario.at(-1).slides[0].link, '#medio'); assert.deepEqual(siteProblems(site), []);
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
