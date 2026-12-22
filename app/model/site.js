// Documento del sitio: contenido de fábrica, lectura del formato anterior y revisión antes de publicar.
import { safeLink, uid } from '../lib/dom.js';
import { normalizeImage } from '../lib/image.js';

export const MODEL_VERSION = 2;
export const CATEGORIES = ['Aprovechamientos', 'Aplicaciones', 'Bebidas', 'Alimentos', 'Fermentos'];
export const BOOK_TITLE = 'Del descarte al descubrimiento I+D balcón';
const photoOf = (name, x = 50, y = 50, alt = '') => ({ src: `assets/fotos/${name}.webp`, x, y, zoom: 1, fit: 'cover', alt });
const section = (type, id, props = {}) => ({ id, type, hidden: false, tone: 'oscuro', ...props });

export const MENU = [
  { id: 'inicio', label: 'Inicio', icon: 'inicio' }, { id: 'recetario', label: 'Recetario', icon: 'recetario' }, { id: 'libro', label: 'Libro', icon: 'libro' },
  { id: 'comunidad', label: 'Comunidad', icon: 'comunidad' }, { id: 'medio', label: 'En el Medio', icon: 'medio' }, { id: 'visitanos', label: 'Visítanos', icon: 'lugar' },
];
export const SYSTEM_PAGES = { inicio: 'Inicio', conocer: 'Conocer más', recetario: 'Recetario', libro: 'Libro', comunidad: 'Comunidad', medio: 'En el Medio', visitanos: 'Visítanos' };

const defaultPages = () => ({
  inicio: [
    section('banner', 'inicio-nuevo', { height: 'alta', layout: 'encima', align: 'izquierda', veil: 45, autoplay: 6, slides: [
      { id: 'nuevo-1', eyebrow: 'Lo nuevo', title: 'Cerveza de pan', text: 'El pan que sobra también tiene una segunda vida. Conoce esta prueba de aprovechamiento del laboratorio.', linkLabel: 'Ver la receta', link: '#recetario/libro-cerveza-de-pan', image: photoOf('cerveza-de-pan', 12, 60, 'Pan tostado en trozos, frascos y agua para empezar una cerveza de pan') },
    ] }),
    section('fotoTexto', 'inicio-quienes', { tone: 'papel', side: 'derecha', eyebrow: 'Quiénes somos', title: 'La cocina de Balcón del Zócalo que investiga antes de servir.', text: 'Somos I+D Balcón, el área de investigación y desarrollo del restaurante, en el Centro Histórico de la Ciudad de México. Fermentamos, conservamos y aprovechamos los ingredientes completos, y documentamos cada prueba para que otras cocinas puedan usarla.\n\nBuscamos que en la cocina se tire menos: que una cáscara, un pan de ayer o un hueso tengan un segundo uso.', linkLabel: 'Conocer más', link: '#conocer', image: photoOf('checo-laboratorio', 62, 35, 'El chef Checo frente a los frascos del laboratorio'), facts: [
      { id: 'q-quien', label: 'Quiénes', value: 'El chef Checo y el equipo de cocina de Balcón del Zócalo' },
      { id: 'q-donde', label: 'Dónde', value: 'Av. 5 de Mayo 61, Centro Histórico, Ciudad de México' },
      { id: 'q-cuando', label: 'Desde cuándo', value: 'Alrededor de 2018', pending: true },
    ] }),
    section('tarjetas', 'inicio-secciones', { eyebrow: 'Explora', title: 'Entra por donde quieras', columns: 2, items: [
      { id: 'c-recetario', eyebrow: 'Recetario', title: 'Procesos que dejan huella', text: 'Fermentos, bebidas y aprovechamientos paso a paso.', link: '#recetario', image: photoOf('fermentos', 50, 60) },
      { id: 'c-comunidad', eyebrow: 'Comunidad', title: 'Del descarte al descubrimiento', text: 'Lo que otras cocinas están investigando, y el foro para platicarlo.', link: '#comunidad', image: photoOf('equipo', 50, 40) },
      { id: 'c-comparte', eyebrow: 'Comunidad', title: 'Comparte tu trabajo', text: 'Tu investigación o tu receta puede llegar al laboratorio.', link: '#comunidad/comparte', image: photoOf('chef-probando', 60, 30) },
      { id: 'c-libro', eyebrow: 'Libro', title: 'Descarga el libro en PDF', text: '41 recetas del laboratorio para guardar y consultar sin conexión.', link: '#libro', image: photoOf('cuaderno', 50, 50) },
    ] }),
    section('banner', 'inicio-recetario', { height: 'media', layout: 'lado', align: 'izquierda', veil: 40, autoplay: 0, slides: [{ id: 'rec-1', eyebrow: 'Recetario', title: 'Cocina con lo que otros tiran', text: 'Kombucha, miso, tepache, garum, polvos y conservas. Cada ficha dice qué necesitas, cómo se hace y qué cuidar.', linkLabel: 'Abrir el recetario', link: '#recetario', image: photoOf('frascos', 50, 50, 'Frascos con ingredientes en conserva') }] }),
    section('recetas', 'inicio-recetas', { eyebrow: '', title: 'Para empezar', category: 'Todos', amount: 8 }),
    section('cifras', 'inicio-resultados', { tone: 'elevado', eyebrow: 'Resultados', title: 'Lo que hemos visto hasta hoy', items: [
      { id: 'r-recetas', value: '41', label: 'recetas probadas y documentadas en el libro' },
      { id: 'r-rentabilidad', value: '2 %', label: 'más rentabilidad con design thinking, según DPL News (julio de 2024)', pending: true },
      { id: 'r-escuelas', value: '35', label: 'escuelas en el programa de practicantes, según DPL News (julio de 2024)', pending: true },
    ] }),
    section('texto', 'inicio-aplicaciones', { eyebrow: 'Aplicaciones', title: 'De la prueba al plato', text: 'Un fermento no termina en el frasco. En Aplicaciones reunimos usos concretos: salsas, sales, jarabes y masas que salen de una merma y vuelven a la carta.', linkLabel: 'Ver aplicaciones', link: '#recetario/categoria/aplicaciones', align: 'centro' }),
    section('medios', 'inicio-medios', { eyebrow: 'En el Medio', title: 'Lo que se está publicando', layout: 'compacto' }),
    section('resenas', 'inicio-resenas', { tone: 'elevado', eyebrow: 'Reseñas', title: 'Lo que opina la comunidad' }),
    section('foro', 'inicio-foro', { eyebrow: 'Foro de la comunidad', title: 'Pregunta, responde, cuenta qué te salió', amount: 4 }),
  ],
  conocer: [
    section('globos', 'conocer-globos', { eyebrow: 'Conocer más', title: 'Toca un globo', text: 'Cada uno cuenta una parte de lo que hacemos en el laboratorio.', items: [
      { id: 'g-que', label: '¿Qué hacemos?', text: 'Investigación y desarrollo de cocina: fermentación, conservación y aprovechamiento. Cada preparación se prueba, se ajusta y se documenta.', image: photoOf('laboratorio', 50, 72) },
      { id: 'g-quienes', label: '¿Quiénes?', text: 'El chef Checo dirige I+D con el equipo de cocina de Balcón del Zócalo.', image: photoOf('equipo', 50, 35) },
      { id: 'g-donde', label: '¿Dónde?', text: 'En la cocina de Balcón del Zócalo, Av. 5 de Mayo 61, Centro Histórico de la Ciudad de México.', image: photoOf('chef-zocalo', 60, 40) },
      { id: 'g-cuando', label: '¿Desde cuándo?', text: 'Desde alrededor de 2018.', image: photoOf('pizarron'), pending: true },
      { id: 'g-porque', label: '¿Por qué?', text: 'Porque cáscaras, huesos y pan de ayer todavía tienen sabor. Documentar una prueba permite que otra cocina la repita y tire menos.', image: photoOf('deshidratado') },
      { id: 'g-buscamos', label: '¿Qué buscamos?', text: 'Aprovechar cada ingrediente completo y compartir lo aprendido con cocinas, estudiantes y curiosos.', image: photoOf('frascos') },
      { id: 'g-resultados', label: '¿Qué ha salido?', text: 'Un libro con 41 recetas y una biblioteca de fermentos y conservas que sigue creciendo.', image: photoOf('repisa') },
    ] }),
    section('fotoTexto', 'conocer-libro', { side: 'izquierda', eyebrow: 'El libro', title: BOOK_TITLE, text: 'Este recetario reúne el trabajo de fermentación, conservación y aprovechamiento de la cocina de I+D. Cada preparación ha sido probada, ajustada y documentada.', linkLabel: 'Ver el libro', link: '#libro', image: { ...photoOf('portada-libro'), fit: 'contain' }, facts: [] }),
  ],
  recetario: [
    section('encabezado', 'recetario-titulo', { eyebrow: '', title: 'Recetario', text: 'Procesos que dejan huella: recetas, fermentos y aprovechamientos del laboratorio.' }),
    section('modulo', 'recetario-lista', { module: 'recetario' }),
  ],
  libro: [
    section('modulo', 'libro-ficha', { module: 'libro' }),
    section('creditos', 'libro-creditos', { tone: 'elevado', eyebrow: 'Quienes lo hicieron', title: 'Las personas detrás del libro', text: 'Agradecemos a todo el equipo de cocina, cuyo esfuerzo e ideas hicieron posible este recetario.', items: [{ id: 'cr-checo', name: 'Chef Checo', role: 'Investigación y desarrollo', image: photoOf('checo-laboratorio', 78, 25) }] }),
    section('galeria', 'libro-galeria', { title: 'Así se hizo', images: [photoOf('pizarron'), photoOf('pruebas'), photoOf('repisa'), photoOf('deshidratado')].map((image, index) => ({ id: `lg-${index}`, image, caption: '' })) }),
  ],
  comunidad: [
    section('encabezado', 'comunidad-titulo', { eyebrow: '', title: 'Comunidad', text: 'Del descarte al descubrimiento: trabajos compartidos y conversación entre cocinas.' }),
    section('modulo', 'comunidad-modulo', { module: 'comunidad' }),
  ],
  medio: [
    section('encabezado', 'medio-titulo', { eyebrow: '', title: 'En el Medio', text: 'Noticias y hallazgos de gastronomía, y las notas que elegimos.' }),
    section('aviso', 'medio-publica', { tone: 'papel', title: '¿Te interesa que publiquemos tu investigación y desarrollo?', text: 'Contáctanos aquí y te contamos cómo aparecer en esta sección.', linkLabel: 'Contactar', link: '#contacto/publicar' }),
    section('notas', 'medio-seleccion', { eyebrow: 'Nuestra selección', title: 'Notas del laboratorio' }),
    section('medios', 'medio-revistas', { eyebrow: 'Recomendaciones', title: 'Revistas que leemos', layout: 'completo' }),
    section('boletin', 'medio-boletin', { tone: 'elevado', eyebrow: 'Boletín', title: 'Recibe lo nuevo en tu correo', text: 'Recetas, hallazgos y notas del laboratorio. Sin publicidad de terceros.' }),
  ],
  visitanos: [
    section('encabezado', 'visitanos-titulo', { eyebrow: '', title: 'Visítanos', text: 'Lo que sale del laboratorio se prueba en la mesa.' }),
    section('tarjetas', 'visitanos-casas', { eyebrow: '', title: '', columns: 1, items: [{ id: 'casa-balcon', eyebrow: 'Restaurante', title: 'Balcón del Zócalo', text: 'Av. 5 de Mayo 61, Centro Histórico, Ciudad de México.', link: 'https://www.google.com/maps/search/?api=1&query=Balc%C3%B3n+del+Z%C3%B3calo+5+de+Mayo+61', linkLabel: 'Cómo llegar', image: photoOf('chef-zocalo', 60, 45, 'Vista al Zócalo desde Balcón') }] }),
  ],
});

export const defaultSite = () => ({
  version: MODEL_VERSION,
  brand: { name: 'I+D Balcón', logo: '', footer: 'Investigar. Aprovechar. Crear.', contactEmail: '' },
  menu: MENU.map(({ id, label }) => ({ id, label, hidden: false })),
  pages: defaultPages(), customPages: [], recipes: [], bookRecipes: {}, notes: [], hiddenSources: [],
  book: { title: BOOK_TITLE, text: '41 recetas de fermentación, conservación y aprovechamiento, con ingredientes, preparación y cuidados.', cover: photoOf('portada-libro', 50, 50, 'Portada del libro'), pdf: 'assets/books/libro-bz-20261110.pdf', readOnline: true },
});

// ───── Lectura del formato anterior ─────
const isTest = (text) => /prueba\s*,?\s*ignorar|^prueba$/i.test(String(text ?? '').trim());
const LEGACY_LINKS = { '#noticias': '#inicio', '#novedades': '#medio', '#comparte': '#comunidad' };
const legacyLink = (link) => LEGACY_LINKS[link] ?? safeLink(link, '');
const legacyImage = (item, key = 'image') => normalizeImage({ src: item[key], x: item.imageFocusX, y: item.imageFocusY, zoom: item.imageZoom ? item.imageZoom / (item.imageZoom > 3 ? 100 : 1) : 1, fit: item.imageFit, alt: item.alt });
const toSlide = (item, block = item) => ({ id: uid('d'), eyebrow: item.eyebrow ?? '', title: item.title ?? block.title ?? '', text: item.text ?? item.description ?? block.text ?? '', linkLabel: item.buttonLabel ?? '', link: legacyLink(item.buttonLink ?? item.link), image: legacyImage(item) });
const fromBlock = (block) => {
  const id = `b-${String(block.id || uid('b')).slice(0, 60)}`;
  if (block.type === 'carousel') return section('banner', id, { height: 'media', layout: block.presentation === 'overlay' ? 'encima' : 'lado', align: 'izquierda', veil: 50, autoplay: block.autoplay === false ? 0 : Math.round((block.interval || 5000) / 1000), slides: (block.slides || []).map((slide) => toSlide(slide, block)) });
  if (block.type === 'banner') return section('banner', id, { height: 'media', layout: 'encima', align: 'izquierda', veil: 50, autoplay: 0, slides: [toSlide(block)] });
  if (block.type === 'image') return section('galeria', id, { title: '', images: [{ id: uid('g'), image: legacyImage(block), caption: block.text ?? '' }] });
  if (block.type === 'group') return (block.blocks || block.items || []).flatMap((child) => fromBlock(child));
  if (block.image) return section('fotoTexto', id, { side: 'derecha', eyebrow: block.eyebrow ?? '', title: block.title ?? '', text: block.text ?? '', linkLabel: block.buttonLabel ?? '', link: legacyLink(block.buttonLink ?? block.link), image: legacyImage(block), facts: [] });
  return section('texto', id, { eyebrow: block.eyebrow ?? '', title: block.title ?? '', text: block.text ?? '', linkLabel: block.buttonLabel ?? block.label ?? '', link: legacyLink(block.buttonLink ?? block.link), align: 'izquierda' });
};
const LEGACY_PAGES = { noticias: 'inicio', novedades: 'medio', recetario: 'recetario', libro: 'libro', comparte: 'comunidad' };

const migrateLegacy = (legacy) => {
  const site = defaultSite();
  site.recipes = (legacy.recipes ?? []).filter((recipe) => recipe.name && !isTest(recipe.name) && !/prueba.*ignorar/i.test(recipe.name)).map((recipe) => ({
    id: recipe.id, name: recipe.name, categories: [CATEGORIES.find((name) => name.toLowerCase() === String(recipe.category).toLowerCase()) ?? 'Alimentos'], description: recipe.description ?? '', ingredients: recipe.ingredients ?? [],
    steps: (recipe.steps ?? []).map((step) => (typeof step === 'string' ? { title: '', text: step } : step)), time: recipe.time ?? '', safety: '', image: legacyImage(recipe), access: 'libre', hidden: recipe.visible === false,
  }));
  site.notes = (legacy.news ?? []).filter((note) => note.title && note.verification !== 'demo' && note.channel !== 'medio' && !isTest(note.title)).map((note) => ({ id: note.id, title: note.title, kind: note.kind ?? '', excerpt: note.excerpt ?? '', body: note.body ?? '', image: legacyImage(note), link: legacyLink(note.sourceURL ?? ''), date: note.date ?? '', hidden: false }));
  const banner = legacy.home?.bookBanner;
  if (banner?.title && banner.title !== 'Cerveza de pan') site.pages.inicio[0].slides.unshift({ ...toSlide(banner), eyebrow: 'Lo nuevo' });
  if (/^https:/.test(legacy.bookPage?.pdfURL ?? '')) site.book.pdf = legacy.bookPage.pdfURL;
  for (const [from, to] of Object.entries(LEGACY_PAGES)) site.pages[to].push(...(legacy.sectionBlocks?.[from] ?? []).filter((block) => !isTest(block.title)).flatMap(fromBlock));
  site.customPages = (legacy.pages ?? []).filter((page) => !isTest(page.title)).map((page) => ({ id: page.id, title: page.title, sections: (page.blocks ?? []).flatMap(fromBlock) }));
  // «Empresas hermanas» pasa a «Visítanos»; las demás secciones propias conservan su lugar en el menú.
  const sisters = site.customPages.find((page) => /empresas?\s+herman/i.test(page.title));
  if (sisters) { site.pages.visitanos.push(...sisters.sections); site.customPages = site.customPages.filter((page) => page !== sisters); }
  const visible = new Set((legacy.navigation ?? []).filter((item) => item.visible !== false).map((item) => item.id));
  site.menu.push(...site.customPages.map((page) => ({ id: page.id, label: page.title, hidden: !visible.has(page.id) })));
  site.hiddenWorks = legacy.workPage?.removedWorkIds ?? [];
  return site;
};

// Completa lo que falte sin tocar lo que un administrador haya cambiado.
export const readSite = (document) => {
  const stored = document?.v2;
  if (!stored) return document ? migrateLegacy(document) : defaultSite();
  const base = defaultSite();
  const site = { ...base, ...structuredClone(stored), brand: { ...base.brand, ...stored.brand }, book: { ...base.book, ...stored.book } };
  site.pages = { ...base.pages, ...site.pages };
  for (const item of MENU) if (!site.menu.some((entry) => entry.id === item.id)) site.menu.push({ id: item.id, label: item.label, hidden: true });
  return site;
};

// ───── Escritura ─────
const LEGACY_SHAPE = { cmsVersion: 1, news: [], recipes: [], navigation: [], pages: [], shortcuts: [], home: {}, appearance: {}, brand: {}, recipePage: {}, bookPage: {} };
// `news` alimenta los avisos que la base envía al publicar notas nuevas; lo demás del formato anterior se conserva intacto.
export const writeDocument = (previous, site) => ({
  ...LEGACY_SHAPE, ...previous,
  news: site.notes.filter((note) => !note.hidden).slice(0, 100).map((note) => ({ id: note.id, title: note.title, excerpt: note.excerpt, channel: 'seleccion' })),
  v2: site,
});

export const isLocalImage = (value) => typeof value === 'string' && /^blob:/.test(value);
export const siteProblems = (site) => {
  const problems = [];
  const check = (value, trail) => {
    if (typeof value === 'string') { if (value.length > 20000) problems.push(`Hay un texto demasiado largo en ${trail}.`); if (isLocalImage(value)) problems.push(`Una foto de ${trail} no terminó de subir.`); } else if (Array.isArray(value)) value.forEach((item) => check(item, trail));
    else if (value && typeof value === 'object') Object.values(value).forEach((item) => check(item, item?.title || value.title || trail));
  };
  check(site, 'el sitio');
  if (site.recipes.some((recipe) => !recipe.name?.trim())) problems.push('Hay una receta sin nombre.');
  if (site.notes.some((note) => !note.title?.trim())) problems.push('Hay una nota sin título.');
  if (new Blob([JSON.stringify(site)]).size > 3_500_000) problems.push('El contenido supera el tamaño permitido. Quita notas o recetas antiguas.');
  return [...new Set(problems)];
};
export const pageSections = (site, pageId) => site.pages[pageId] ?? site.customPages.find((page) => page.id === pageId)?.sections ?? null;
