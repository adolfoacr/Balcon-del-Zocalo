// Documento del sitio: contenido de fábrica, lectura del formato anterior y revisión antes de publicar.
import { safeLink, uid } from '../lib/dom.js';
import { normalizeImage } from '../lib/image.js';
import { correctTexts } from './correcciones.js';

export const MODEL_VERSION = 2;
// Toda receta es bebida o alimento; además puede ser aprovechamiento, conserva, las dos o ninguna.
export const KINDS = ['Bebidas', 'Alimentos'];
export const GROUPS = ['Aprovechamientos', 'Conservas'];
export const CATEGORIES = [...KINDS, ...GROUPS];
// Nombres que tuvo el recetario hasta diciembre de 2026: siguen en enlaces compartidos y en lo ya publicado.
export const FORMER_CATEGORIES = { Fermentos: 'Conservas', Aplicaciones: 'Aprovechamientos' };
export const recipeCategories = (names) => { const has = new Set(names.map((name) => (name === 'Fermentos' ? 'Conservas' : name))); return CATEGORIES.filter((name) => (name === 'Alimentos' ? !has.has('Bebidas') : has.has(name))); };
export const BOOK_TITLE = 'Del descarte al descubrimiento I+D Balcón';
export const NEWS_ID = 'inicio-nuevo'; // el carrusel de hasta arriba de Inicio
export const LOCAL_ID = 'inicio-localidad'; // «Cerca de ti»: lo de la localidad de cada persona
const photoOf = (name, x = 50, y = 50, alt = '') => ({ src: `assets/fotos/${name}.webp`, x, y, zoom: 1, fit: 'cover', alt });
const section = (type, id, props = {}) => ({ id, type, hidden: false, tone: 'oscuro', ...props });

export const MENU = [
  { id: 'inicio', label: 'Inicio', icon: 'inicio' }, { id: 'recetario', label: 'Recetario', icon: 'recetario' }, { id: 'libro', label: 'Libro', icon: 'libro' },
  { id: 'tienda', label: 'Tienda', icon: 'tienda' },
  { id: 'comunidad', label: 'Comunidad', icon: 'comunidad' }, { id: 'medio', label: 'En el medio', icon: 'medio' }, { id: 'visitanos', label: 'Visítanos', icon: 'lugar' },
];
export const SYSTEM_PAGES = { inicio: 'Inicio', conocer: 'Conocer más', recetario: 'Recetario', libro: 'Libro', tienda: 'Tienda', comunidad: 'Comunidad', medio: 'En el medio', visitanos: 'Visítanos' };

// Los restaurantes de la casa y su página de reservas en OpenTable.
const VENUES = [
  { id: 'balcon', title: 'Balcón del Zócalo', subtitle: 'Restaurante', text: 'Lo que sale del laboratorio llega a esta mesa, frente al Zócalo.', link: 'https://www.opentable.com/r/el-balcon-del-zocalo-ciudad-de-mexico', images: [photoOf('chef-zocalo', 38, 45, 'Vista al Zócalo desde Balcón'), photoOf('mesa', 50, 50, 'Mesa puesta con velas en Balcón del Zócalo')] },
  { id: 'salon-central', title: 'Salón Central', subtitle: 'Bar', text: 'Cubas y coctelería clásica en el Centro Histórico.', link: 'https://www.opentable.com/r/salon-central-ciudad-de-mexico', images: [{}] },
  { id: 'taco-tasting-room', title: 'Taco Tasting Room', subtitle: 'Barra de tacos', text: 'Un menú de degustación de tacos en el Centro Histórico.', link: 'https://www.opentable.com/r/taco-tasting-room-ciudad-de-mexico', images: [{}] },
];

const localSection = () => section('localidad', LOCAL_ID, { tone: 'elevado', title: '¿De dónde eres?', subtitle: '', text: 'Te mostramos primero lo de tu tierra.', near: 'Cerca de ti', amount: 8 });
const defaultPages = () => ({
  inicio: [
    section('banner', NEWS_ID, { tag: 'Lo nuevo', height: 'alta', layout: 'encima', align: 'izquierda', veil: 45, autoplay: 6, slides: [
      { id: 'nuevo-1', title: 'Cerveza de pan', text: 'El pan que sobra también tiene una segunda vida. Conoce esta prueba de aprovechamiento del laboratorio.', linkLabel: 'Ver la receta', link: '#recetario/libro-cerveza-de-pan', image: photoOf('cerveza-de-pan', 12, 60, 'Pan tostado en trozos, frascos y agua para empezar una cerveza de pan') },
      { id: 'nuevo-2', title: 'El libro ya está en la app', text: '41 recetas del laboratorio para leer en línea.', linkLabel: 'Ver el libro', link: '#libro', image: photoOf('cuaderno', 50, 50, 'Cuaderno de notas del laboratorio') },
      { id: 'nuevo-3', title: 'Abrimos el foro', text: 'Pregunta, responde y cuenta qué te salió.', linkLabel: 'Entrar al foro', link: '#comunidad/foro', image: photoOf('equipo', 50, 40, 'El equipo de cocina de Balcón del Zócalo') },
    ] }),
    localSection(),
    section('fotoTexto', 'inicio-quienes', { tone: 'papel', side: 'derecha', title: 'Quiénes somos', subtitle: 'La cocina de Balcón del Zócalo que investiga antes de servir', text: 'Desde 2018 fermentamos, conservamos y aprovechamos cada ingrediente completo para que en la cocina se tire menos.', linkLabel: 'Conocer más', link: '#conocer', image: photoOf('checo-laboratorio', 62, 35, 'El chef Checo frente a los frascos del laboratorio'), facts: [] }),
    section('tarjetas', 'inicio-secciones', { title: 'Explora', columns: 4, items: [
      { id: 'c-recetario', title: 'Recetario', text: 'Recetas y fermentos paso a paso.', link: '#recetario', image: photoOf('fermentos', 50, 60) },
      { id: 'c-libro', title: 'Libro', text: '41 recetas para leer o guardar en PDF.', link: '#libro', image: photoOf('cuaderno', 50, 50) },
      { id: 'c-medio', title: 'En el medio', text: 'Lo que publican las revistas de cocina.', link: '#medio', image: photoOf('pizarron', 50, 50) },
      { id: 'c-visitanos', title: 'Visítanos', text: 'Nuestras mesas y cómo reservar.', link: '#visitanos', image: photoOf('chef-zocalo', 38, 45) },
    ] }),
    section('accesos', 'inicio-comunidad', { tone: 'elevado', title: 'Comunidad', subtitle: 'Aquí se cocina entre todos', text: '', linkLabel: 'Entrar a Comunidad', link: '#comunidad', image: photoOf('equipo', 50, 40, 'El equipo de cocina de Balcón del Zócalo'), items: [
      { id: 'a-foro', title: 'Pregunta en el foro', text: 'Pide ayuda o cuenta qué te salió.', link: '#comunidad/foro' },
      { id: 'a-trabajos', title: 'Descubre trabajos', text: 'Mira lo que investigan otras cocinas.', link: '#comunidad' },
      { id: 'a-comparte', title: 'Comparte el tuyo', text: 'Manda tu receta o investigación.', link: '#comunidad/comparte' },
      { id: 'a-resenas', title: 'Califica con estrellas', text: 'Dinos qué te parece I+D Balcón.', link: '#comunidad/resenas' },
    ] }),
  ],
  conocer: [
    section('globos', 'conocer-globos', { title: 'Conocer más', subtitle: 'Nuestro trabajo, pregunta por pregunta', text: 'Cada una cuenta una parte de lo que hacemos en el laboratorio.', items: [
      { id: 'g-que', label: '¿Qué hacemos?', text: 'Investigación y desarrollo de cocina: fermentación, conservación y aprovechamiento. Cada preparación se prueba, se ajusta y se documenta.', image: photoOf('laboratorio', 50, 72) },
      { id: 'g-quienes', label: '¿Quiénes?', text: 'El chef Checo dirige I+D con el equipo de cocina de Balcón del Zócalo.', image: photoOf('equipo', 50, 35) },
      { id: 'g-donde', label: '¿Dónde?', text: 'En la cocina de Balcón del Zócalo, Av. 5 de Mayo 61, Centro Histórico de la Ciudad de México.', image: photoOf('chef-zocalo', 60, 40) },
      { id: 'g-cuando', label: '¿Desde cuándo?', text: 'Desde 2018. En 2026 decidimos hacer esta aplicación para llegar a más gente, formar comunidad y llevar más lejos el sentido ecológico de reciclar y aprovechar.', image: photoOf('pizarron') },
      { id: 'g-porque', label: '¿Por qué?', text: 'Porque cáscaras, huesos y pan de ayer todavía tienen sabor. Documentar una prueba permite que otra cocina la repita y tire menos.', image: photoOf('deshidratado') },
      { id: 'g-buscamos', label: '¿Qué buscamos?', text: 'Aprovechar cada ingrediente completo y compartir lo aprendido con cocinas, estudiantes y curiosos.', image: photoOf('frascos') },
      { id: 'g-resultados', label: '¿Qué ha salido?', text: 'Un libro con 41 recetas y una biblioteca de fermentos y conservas que sigue creciendo.', image: photoOf('repisa') },
    ] }),
    section('fotoTexto', 'conocer-quienes', { tone: 'papel', side: 'derecha', title: 'Quiénes somos', subtitle: 'La cocina de Balcón del Zócalo que investiga antes de servir', text: 'Somos I+D Balcón, el área de investigación y desarrollo del restaurante, en el Centro Histórico de la Ciudad de México. Fermentamos, conservamos y aprovechamos los ingredientes completos, y documentamos cada prueba para que otras cocinas puedan usarla.\n\nBuscamos que en la cocina se tire menos: que una cáscara, un pan de ayer o un hueso tengan un segundo uso.\n\nEmpezamos en 2018. En 2026 decidimos hacer esta aplicación para llegar a más gente, formar comunidad y llevar más lejos ese sentido ecológico de reciclar y aprovechar.', linkLabel: '', link: '', image: photoOf('checo-laboratorio', 62, 35, 'El chef Checo frente a los frascos del laboratorio'), facts: [
      { id: 'q-quien', label: 'Quiénes', value: 'El chef Checo y el equipo de cocina de Balcón del Zócalo' },
      { id: 'q-donde', label: 'Dónde', value: 'Av. 5 de Mayo 61, Centro Histórico, Ciudad de México' },
      { id: 'q-cuando', label: 'Desde cuándo', value: '2018, y con esta aplicación desde 2026' },
    ] }),
    section('cifras', 'conocer-resultados', { tone: 'elevado', title: 'Resultados', subtitle: 'Lo que hemos visto hasta hoy', items: [
      { id: 'r-recetas', value: '41', label: 'recetas probadas y documentadas en el libro' },
      { id: 'r-escuelas', value: '35', label: 'escuelas de la Ciudad de México y sus alrededores colaboran con nuestro programa de practicantes' },
    ] }),
    section('fotoTexto', 'conocer-libro', { side: 'izquierda', title: 'El libro', subtitle: BOOK_TITLE, text: 'Este recetario reúne el trabajo de fermentación, conservación y aprovechamiento de la cocina de I+D. Cada preparación ha sido probada, ajustada y documentada.', linkLabel: 'Ver el libro', link: '#libro', image: { ...photoOf('portada-libro'), fit: 'contain' }, facts: [] }),
  ],
  recetario: [
    section('encabezado', 'recetario-titulo', { title: 'Recetario', text: 'Procesos que dejan huella: recetas, fermentos y aprovechamientos del laboratorio. Cada ficha dice qué necesitas, cómo se hace y qué cuidar.' }),
    section('modulo', 'recetario-lista', { module: 'recetario' }),
    section('texto', 'recetario-aplicaciones', { tone: 'elevado', title: 'Aprovechamientos', subtitle: 'De la prueba al plato', text: 'Un fermento no termina en el frasco. En Aprovechamientos reunimos usos concretos: salsas, sales, jarabes y masas que salen de una merma y vuelven a la carta.', linkLabel: 'Ver aprovechamientos', link: '#recetario/categoria/aprovechamientos', align: 'centro' }),
  ],
  libro: [
    section('modulo', 'libro-ficha', { module: 'libro' }),
    section('creditos', 'libro-creditos', { tone: 'elevado', title: 'Quienes lo hicieron', subtitle: 'Las personas detrás del libro', text: 'Agradecemos a todo el equipo de cocina, cuyo esfuerzo e ideas hicieron posible este recetario.', items: [
      { id: 'cr-salinas', name: 'Chef Pepe Salinas', role: 'Dirección general', image: {} },
      { id: 'cr-negron', name: 'Adolfo Mario Negrón Ojeda', role: '', image: {} },
      { id: 'cr-cardenas', name: 'Diana Cárdenas', role: '', image: {} },
      { id: 'cr-checo', name: 'Chef Checo', role: 'Investigación y desarrollo', image: photoOf('checo-laboratorio', 78, 25) },
    ] }),
    section('galeria', 'libro-galeria', { title: 'Así se hizo', images: [photoOf('pizarron'), photoOf('pruebas'), photoOf('repisa'), photoOf('deshidratado')].map((image, index) => ({ id: `lg-${index}`, image, caption: '' })) }),
  ],
  tienda: [
    section('encabezado', 'tienda-titulo', { title: 'Tienda', text: 'Piezas de colección de Balcón del Zócalo.' }),
    section('modulo', 'tienda-lista', { module: 'tienda' }),
  ],
  comunidad: [
    section('encabezado', 'comunidad-titulo', { title: 'Comunidad', text: 'Del descarte al descubrimiento: trabajos compartidos y conversación entre cocinas.' }),
    section('modulo', 'comunidad-modulo', { module: 'comunidad' }),
  ],
  medio: [
    section('encabezado', 'medio-titulo', { title: 'En el medio', text: 'Noticias y hallazgos de gastronomía, y las notas que elegimos.' }),
    section('aviso', 'medio-publica', { tone: 'papel', title: 'Publica con nosotros', subtitle: '¿Te interesa que publiquemos tu investigación y desarrollo?', text: 'Contáctanos aquí y te contamos cómo aparecer en esta sección.', linkLabel: 'Contactar', link: '#contacto/publicar' }),
    section('notas', 'medio-seleccion', { title: 'Nuestra selección', subtitle: 'Notas del laboratorio' }),
    section('medios', 'medio-revistas', { title: 'Recomendaciones', subtitle: 'Revistas que leemos', layout: 'completo' }),
    section('boletin', 'medio-boletin', { tone: 'elevado', title: 'Boletín', subtitle: 'Recibe lo nuevo en tu correo', text: 'Recetas, hallazgos y notas del laboratorio. Sin publicidad de terceros.' }),
  ],
  visitanos: [
    section('encabezado', 'visitanos-titulo', { title: 'Visítanos', text: 'Lo que sale del laboratorio se prueba en la mesa.' }),
    ...VENUES.map(({ id, ...venue }) => section('banner', `visitanos-${id}`, { height: 'media', layout: 'encima', align: 'izquierda', veil: 50, autoplay: 6, shared: true, slides: venue.images.map((image, index) => ({ id: `${id}-${index}`, title: venue.title, subtitle: venue.subtitle, text: venue.text, linkLabel: 'Reservar', link: venue.link, image })) })),
    section('mapa', 'visitanos-mapa', { tone: 'elevado', title: 'Cómo llegar', subtitle: 'Encuéntranos en el corazón de la ciudad', text: 'Av. 5 de Mayo 61, Centro Histórico, Ciudad de México', query: 'Balcón del Zócalo, Av. 5 de Mayo 61, Ciudad de México', linkLabel: 'Cómo llegar' }),
  ],
});

export const defaultSite = () => ({
  version: MODEL_VERSION,
  brand: { name: 'I+D Balcón', logo: '', footer: 'Investigar. Aprovechar. Crear.', contactEmail: '' },
  texts: {}, layout: {}, // textos fijos reescritos y partes movidas u ocultas (app/pieces.js)
  menu: MENU.map(({ id, label }) => ({ id, label, hidden: false })),
  pages: defaultPages(), introduced: [LOCAL_ID], customPages: [], recipes: [], bookRecipes: {}, notes: [], hiddenSources: [],
  book: { title: BOOK_TITLE, text: '41 recetas de fermentación, conservación y aprovechamiento, con ingredientes, preparación y cuidados.', cover: photoOf('portada-libro', 50, 50, 'Portada del libro'), pdf: 'assets/books/libro-bz-20261110.pdf', readOnline: true },
});

// ───── Lectura del formato anterior ─────
const isTest = (text) => /prueba\s*,?\s*ignorar|^prueba$/i.test(String(text ?? '').trim());
const LEGACY_LINKS = { '#noticias': '#inicio', '#novedades': '#medio', '#comparte': '#comunidad' };
const legacyLink = (link) => LEGACY_LINKS[link] ?? safeLink(link, '');
const legacyImage = (item, block = {}) => { const read = (key) => (item[key] ?? '') === '' ? block[key] : item[key]; const zoom = read('imageZoom'); return normalizeImage({ src: item.image, x: read('imageFocusX'), y: read('imageFocusY'), zoom: zoom ? zoom / (zoom > 3 ? 100 : 1) : 1, fit: read('imageFit'), alt: item.alt }); };
const plain = (text) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const venueIn = (...texts) => VENUES.find((venue) => plain(texts.join(' ')).includes(plain(venue.title)));

// Lo que se editaba directo sobre la página se guardaba aparte, con la ruta del elemento como clave:
// «…block-<bloque>.div-0.div-0.div-<foto>.div-0.h2-0». Aquí vuelve a su bloque y a su foto.
const EDITED_FIELD = { h1: 'title', h2: 'title', h3: 'title', p: 'text', span: 'eyebrow', a: 'button', img: 'image' };
const visualEdits = (block, overrides) => {
  const edits = {};
  for (const [key, value] of Object.entries(overrides ?? {})) {
    const path = key.split(`block-${block.id}.`)[1];
    const name = EDITED_FIELD[path?.match(/([a-z0-9]+)-0$/)?.[1]];
    if (!value || !name || (name !== 'image' && path.includes('button-'))) continue;
    const slide = path.match(/^div-0\.div-0\.div-(\d+)/)?.[1] ?? 0;
    edits[slide] = { ...edits[slide], [name]: value };
  }
  return edits;
};
const legacyCopy = (item) => ({ eyebrow: item.eyebrow, title: item.title, text: item.text ?? item.description, linkLabel: item.buttonLabel, link: item.buttonLink ?? item.link });
const mergeCopy = (first, second, isEmpty) => Object.fromEntries(Object.keys(first).map((key) => [key, (isEmpty(first[key]) ? second[key] : first[key]) ?? '']));
const applyEdits = (copy, edits = {}) => {
  const edited = (name, current) => (edits[name]?.removed ? '' : edits[name]?.text ?? current ?? '');
  return { eyebrow: edited('eyebrow', copy.eyebrow), title: edited('title', copy.title), text: edited('text', copy.text), linkLabel: edited('button', copy.linkLabel), link: legacyLink(edits.button?.link || copy.link) };
};
const editedImage = (item, block, edits) => legacyImage({ ...item, ...(edits?.image?.image && { image: edits.image.image }) }, block);

const fromCarousel = (block, id, edits) => {
  const slides = block.slides ?? []; const shared = (block.textMode || 'shared') === 'shared';
  const blockCopy = legacyCopy(block); const first = legacyCopy(slides[0] ?? {});
  const isBlank = (value) => !value; const isMissing = (value) => value === undefined || value === null;
  const venue = venueIn(block.title, ...slides.map((slide) => slide.title), ...Object.values(edits).map((edit) => edit.title?.text));
  // Antes de tener texto compartido, los restaurantes guardaban su nombre y su reserva en la primera foto.
  const common = venue && !block.reservationTemplateVersion ? mergeCopy(first, blockCopy, isBlank) : blockCopy;
  const copyFor = (slide, index) => applyEdits(shared ? common : mergeCopy(legacyCopy(slide), blockCopy, isMissing), edits[shared ? 0 : index]);
  return section('banner', id, {
    height: 'media', layout: block.presentation === 'overlay' ? 'encima' : 'lado', align: 'izquierda', veil: 50, autoplay: block.autoplay === false ? 0 : Math.round((block.interval || 5000) / 1000), shared,
    slides: slides.map((slide, index) => ({ id: uid('d'), ...copyFor(slide, index), image: editedImage(slide, block, edits[index]) })),
  });
};
const fromBlock = (block, overrides) => {
  const id = `b-${String(block.id || uid('b')).slice(0, 60)}`;
  if (block.type === 'group') return (block.blocks || block.items || []).flatMap((child) => fromBlock(child, overrides));
  const edits = visualEdits(block, overrides);
  if (block.type === 'carousel') return fromCarousel(block, id, edits);
  const copy = applyEdits({ ...legacyCopy(block), linkLabel: block.buttonLabel ?? block.label }, edits[0]); const image = editedImage(block, {}, edits[0]);
  if (block.type === 'banner') return section('banner', id, { height: 'media', layout: 'encima', align: 'izquierda', veil: 50, autoplay: 0, shared: false, slides: [{ id: uid('d'), ...copy, image }] });
  if (block.type === 'image') return section('galeria', id, { title: '', images: [{ id: uid('g'), image, caption: copy.text }] });
  if (image.src) return section('fotoTexto', id, { side: 'derecha', ...copy, image, facts: [] });
  return section('texto', id, { ...copy, align: 'izquierda' });
};
// Cada restaurante ocupa su lugar en «Visítanos» con sus fotos; si no guardó enlace, se usa el de su reserva.
const placeVenues = (visit, sections) => {
  const others = [];
  for (const item of sections) {
    const venue = item.type === 'banner' && venueIn(...item.slides.map((slide) => slide.title));
    const place = venue ? visit.findIndex((entry) => entry.id === `visitanos-${venue.id}`) : -1;
    if (place < 0) { others.push(item); continue; }
    visit[place] = { ...item, id: visit[place].id, autoplay: item.autoplay || 5, slides: item.slides.map((slide) => ({ ...slide, linkLabel: slide.linkLabel || 'Reservar', link: /^https:/.test(slide.link) ? slide.link : venue.link })) };
  }
  visit.splice(visit.findIndex((entry) => entry.type === 'mapa'), 0, ...others);
};
const isOwnPhoto = (value) => typeof value === 'string' && value !== '' && !value.startsWith('@');
const LEGACY_PAGES = { noticias: 'inicio', novedades: 'medio', recetario: 'recetario', libro: 'libro', comparte: 'comunidad' };

// El panel anterior guardaba una sola categoría; si la receta usa una merma, también es aprovechamiento.
const legacyCategories = ({ name, category, ingredients = [] }) => recipeCategories([[...CATEGORIES, 'Fermentos'].find((item) => plain(item) === plain(category)), /merma/i.test([name, ...ingredients].join(' ')) && 'Aprovechamientos']);

const migrateLegacy = (legacy) => {
  const site = defaultSite();
  site.recipes = (legacy.recipes ?? []).filter((recipe) => recipe.name && !isTest(recipe.name) && !/prueba.*ignorar/i.test(recipe.name)).map((recipe) => ({
    id: recipe.id, name: recipe.name, categories: legacyCategories(recipe), description: recipe.description ?? '', ingredients: recipe.ingredients ?? [],
    steps: (recipe.steps ?? []).map((step) => (typeof step === 'string' ? { title: '', text: step } : step)), time: recipe.time ?? '', safety: '', image: legacyImage(recipe), hidden: recipe.visible === false,
  }));
  site.notes = (legacy.news ?? []).filter((note) => note.title && note.verification !== 'demo' && note.channel !== 'medio' && !isTest(note.title)).map((note) => ({ id: note.id, title: note.title, kind: note.kind ?? '', excerpt: note.excerpt ?? '', body: note.body ?? '', image: legacyImage(note), link: legacyLink(note.sourceURL ?? ''), date: note.date ?? '', hidden: false }));
  const banner = legacy.home?.bookBanner;
  if (banner?.title && banner.title !== 'Cerveza de pan') site.pages.inicio[0].slides.unshift({ id: uid('d'), ...applyEdits(legacyCopy(banner)), eyebrow: '', image: legacyImage(banner) });
  if (/^https:/.test(legacy.bookPage?.pdfURL ?? '')) site.book.pdf = ownBook(legacy.bookPage.pdfURL);
  for (const [from, to] of Object.entries(LEGACY_PAGES)) site.pages[to].push(...(legacy.sectionBlocks?.[from] ?? []).filter((block) => !isTest(block.title)).flatMap((block) => fromBlock(block, legacy.elementOverrides)));
  if (isOwnPhoto(legacy.bookPage?.cover)) site.book.cover = legacyImage({ image: legacy.bookPage.cover, alt: 'Portada del libro' });
  const homePhotos = (legacy.home?.slides ?? []).filter((slide) => isOwnPhoto(slide.image));
  if (homePhotos.length) site.pages.conocer.push(section('galeria', 'conocer-galeria', { title: 'El laboratorio en fotos', images: homePhotos.map((slide) => ({ id: uid('g'), image: legacyImage(slide), caption: '' })) }));
  const { location } = legacy; const map = site.pages.visitanos.find((entry) => entry.type === 'mapa');
  if (location) Object.assign(map, { subtitle: location.title || map.subtitle, text: location.address || map.text, query: location.query || map.query, linkLabel: location.buttonLabel || map.linkLabel });
  const pages = (legacy.pages ?? []).filter((page) => !isTest(page.title));
  const sectionsOf = (page) => (page.blocks ?? []).flatMap((block) => fromBlock(block, legacy.elementOverrides));
  // «Empresas hermanas» pasa a «Visítanos»; las demás secciones propias conservan su lugar en el menú.
  const isSisters = (page) => page.template === 'sister-companies' || /empresas?\s+herman/i.test(page.title);
  const sisters = pages.find(isSisters);
  if (sisters) { placeVenues(site.pages.visitanos, sectionsOf(sisters)); if (sisters.description) site.pages.visitanos[0].text = sisters.description; }
  site.customPages = pages.filter((page) => page !== sisters).map((page) => ({ id: page.id, title: page.title, sections: [section('encabezado', `${page.id}-titulo`, { eyebrow: page.eyebrow ?? '', title: page.title, text: page.description ?? '' }), ...sectionsOf(page)] }));
  const visible = new Set((legacy.navigation ?? []).filter((item) => item.visible !== false).map((item) => item.id));
  site.menu.push(...site.customPages.map((page) => ({ id: page.id, label: page.title, hidden: !visible.has(page.id) })));
  site.hiddenWorks = legacy.workPage?.removedWorkIds ?? [];
  return site;
};

// El libro que vive en el propio sitio se pide con su ruta corta: con la dirección completa no abre en el iPhone ni al mudar de alojamiento.
const ownBook = (address) => String(address).match(/^https:\/\/.*\/(assets\/books\/[\w.-]+\.pdf)$/)?.[1] ?? address;

// Antes cada sección llevaba una etiqueta chica (`eyebrow`) sobre su título. Ahora el título es el cartel y lo demás, el subtítulo.
// La etiqueta nombraba la sección («Comunidad»), así que pasa a ser su título; en páginas, láminas y tarjetas el nombre ya era el título.
const withSubtitle = (keepsName) => ({ eyebrow, ...item }) => {
  if (eyebrow === undefined) return item;
  return keepsName || !eyebrow || !item.title ? { ...item, title: item.title || eyebrow, subtitle: item.title ? eyebrow : '' } : { ...item, title: eyebrow, subtitle: item.title };
};
const titledSection = (entry) => {
  const next = withSubtitle(entry.type === 'encabezado')(entry);
  for (const key of ['slides', 'items']) if (next[key]) next[key] = next[key].map(withSubtitle(true));
  return next;
};
export const withTitles = (site) => ({ ...site, pages: Object.fromEntries(Object.entries(site.pages).map(([id, sections]) => [id, sections.map(titledSection)])), customPages: site.customPages.map((page) => ({ ...page, sections: page.sections.map(titledSection) })) });

// Completa lo que falte sin tocar lo que un administrador haya cambiado.
export const readSite = (document) => {
  const stored = document?.v2;
  if (!stored) return document ? withTitles(migrateLegacy(correctTexts(document))) : defaultSite();
  const base = defaultSite();
  const site = { ...base, ...structuredClone(stored), brand: { ...base.brand, ...stored.brand }, book: { ...base.book, ...stored.book } };
  site.pages = { ...base.pages, ...site.pages }; site.book.pdf = ownBook(site.book.pdf);
  // Una sección que nació después de lo publicado entra una sola vez: si el equipo la borra, no regresa.
  site.introduced = stored.introduced ?? [];
  if (!site.introduced.includes(LOCAL_ID)) { const { inicio } = site.pages; if (!inicio.some((item) => item.id === LOCAL_ID)) inicio.splice(inicio.findIndex((item) => item.id === NEWS_ID) + 1, 0, localSection()); site.introduced = [...site.introduced, LOCAL_ID]; }
  for (const recipe of [...site.recipes, ...Object.values(site.bookRecipes)]) if (recipe.categories) recipe.categories = recipeCategories(recipe.categories);
  for (const item of [...Object.values(site.pages), ...site.customPages.map((page) => page.sections)].flat()) if (item?.type === 'recetas') item.category = FORMER_CATEGORIES[item.category] ?? item.category;
  // La Tienda llegó después: quien publicó antes de que existiera también la ve en su menú, y puede ocultarla.
  for (const item of MENU) if (!site.menu.some((entry) => entry.id === item.id)) site.menu.push({ id: item.id, label: item.label, hidden: item.id !== 'tienda' });
  return withTitles(site);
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
    if (typeof value === 'string') { if (value.length > 20000 && !value.startsWith('data:image/')) problems.push(`Hay un texto demasiado largo en ${trail}.`); if (isLocalImage(value)) problems.push(`Una foto de ${trail} no terminó de subir.`); } else if (Array.isArray(value)) value.forEach((item) => check(item, trail));
    else if (value && typeof value === 'object') Object.values(value).forEach((item) => check(item, item?.title || value.title || trail));
  };
  check(site, 'el sitio');
  if (site.recipes.some((recipe) => !recipe.name?.trim())) problems.push('Hay una receta sin nombre.');
  if (site.notes.some((note) => !note.title?.trim())) problems.push('Hay una nota sin título.');
  if (new Blob([JSON.stringify(site)]).size > 3_500_000) problems.push('El contenido supera el tamaño permitido. Quita notas o recetas antiguas.');
  return [...new Set(problems)];
};
export const pageSections = (site, pageId) => site.pages[pageId] ?? site.customPages.find((page) => page.id === pageId)?.sections ?? null;
