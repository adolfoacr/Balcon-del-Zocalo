// Catálogo de secciones: cómo se ve cada una, qué se puede editar y qué hace al montarse.
import { html, raw, render, element, lines, paragraphs, linkAttributes, isExternal, uid, $, $$ } from './lib/dom.js';
import { icon } from './lib/icons.js';
import { photo } from './lib/image.js';
import { CATEGORIES, NEWS_ID } from './model/site.js';
import { service } from './store.js';
import * as live from './views/live.js';
import { mountMedia } from './views/magazines.js';
import { localSection, mountLocalSection } from './views/place.js';
import { carouselControls, startCarousel } from './lib/carousel.js';

// `shared` marca la copia de un texto que se edita en otra lámina: ahí no se escribe.
const button = (item, style = 'dorado', shared = false) => (item.linkLabel && item.link ? html`<a class="boton ${style}" ${linkAttributes(item.link)}><span ${raw(shared ? 'data-copia' : 'data-edit="linkLabel"')}>${item.linkLabel}</span>${icon(isExternal(item.link) ? 'externo' : 'flecha')}</a>` : '');
const heading = (props, tag = 'h2') => (props.title || props.subtitle || props.text ? html`<header class="titulo">
  ${props.title && (tag === 'h1' ? html`<h1 data-edit="title">${lines(props.title)}</h1>` : html`<h2 data-edit="title">${lines(props.title)}</h2>`)}
  ${props.subtitle && html`<p class="subtitulo" data-edit="subtitle">${lines(props.subtitle)}</p>`}
  ${props.text && html`<div class="bajada" data-edit="text" data-multiline>${paragraphs(props.text)}</div>`}</header>` : '');
const initial = (name) => name.replace(/^chef\s+/i, '').slice(0, 1);
const pendingTag = (item) => item.pending && html`<span class="por-confirmar">Por confirmar · no se ve</span>`;
const published = (items, context) => (items ?? []).filter((item) => context.editing || !item.pending);

// ───── Campos reutilizables del editor ─────
const field = {
  title: { key: 'title', label: 'Título', type: 'text', max: 140, hint: 'Va en el cartel naranja. Entre más corto, mejor.' },
  subtitle: { key: 'subtitle', label: 'Subtítulo', type: 'text', max: 200 },
  text: { key: 'text', label: 'Texto', type: 'textarea', max: 3000 },
  linkLabel: { key: 'linkLabel', label: 'Texto del botón', type: 'text', max: 40 },
  link: { key: 'link', label: 'A dónde lleva', type: 'link' },
  image: { key: 'image', label: 'Foto', type: 'image' },
  tone: { key: 'tone', label: 'Fondo', type: 'choice', options: [['oscuro', 'Oscuro'], ['elevado', 'Gris'], ['papel', 'Claro']] },
  pending: { key: 'pending', label: 'Por confirmar (no se muestra al público)', type: 'toggle' },
};
const HEIGHTS = [['baja', 'Baja'], ['media', 'Media'], ['alta', 'Alta'], ['completa', 'Pantalla']];

// Con «mismo texto en todas las fotos», el de la primera lámina se repite y solo ahí se edita.
const slideCopy = (slide, index, props) => {
  const copy = props.shared ? props.slides[0] : slide; const repeated = props.shared && index > 0; const editable = (name) => raw(repeated ? 'data-copia' : `data-edit="${name}"`);
  // Si el banner ya lleva su cartel fijo, el título de cada foto es un subtítulo: un solo cartel por banner.
  return html`${copy.title && html`<h2 class="${props.tag && 'subtitulo'}" ${editable('title')}>${lines(copy.title)}</h2>`}
    ${copy.subtitle && html`<p class="subtitulo" ${editable('subtitle')}>${lines(copy.subtitle)}</p>`}
    ${copy.text && html`<div class="bajada" ${editable('text')} data-multiline>${paragraphs(copy.text)}</div>`}
    ${button(copy, 'dorado', repeated)}`;
};
const slideView = (slide, index, props) => html`<article class="lamina ${index === 0 && 'activa'}" data-item="${slide.id}" aria-roledescription="lámina" ${index > 0 && 'inert'}>
  ${photo(slide.image, { className: 'lamina-foto', eager: index === 0, attributes: 'data-photo="image"' })}
  <div class="lamina-texto">
    ${slideCopy(slide, index, props)}
  </div></article>`;

const mountCarousel = (root, props, context) => {
  if (root.id === NEWS_ID && service.isAdmin && !context.editing) $('.banner', root).append(element(html`<a class="boton-fotos" href="#admin/nuevo">${icon('foto')}Cambiar fotos</a>`));
  return startCarousel(root, { stage: $('.banner', root), seconds: props.autoplay >= 2 && !context.editing ? props.autoplay : 0 });
};

// Siempre hay una pregunta abierta: en pantallas anchas su foto ocupa el recuadro de al lado.
const mountQuestions = (root) => {
  const buttons = $$('.pregunta button[aria-expanded]', root);
  const open = (button) => {
    const top = button.getBoundingClientRect().top;
    buttons.forEach((item) => { item.setAttribute('aria-expanded', item === button); item.closest('.pregunta').classList.toggle('abierta', item === button); });
    scrollBy(0, button.getBoundingClientRect().top - top); // si arriba se cerró otra, la que se tocó no se mueve de su lugar
  };
  root.addEventListener('click', (event) => { const button = event.target.closest('.pregunta button[aria-expanded]'); if (button) open(button); });
};

// El mapa se pide a Google solo cuando alguien lo quiere ver.
const mountMap = (root, props, context) => {
  root.addEventListener('click', (event) => {
    const show = event.target.closest('[data-map]'); if (!show || context.editing) return;
    const frame = Object.assign(document.createElement('iframe'), { title: `Mapa: ${props.text}`, src: `https://www.google.com/maps?q=${encodeURIComponent(props.query)}&output=embed`, allowFullscreen: true });
    const box = $('.mapa-marco', root); box.hidden = false; box.replaceChildren(frame); show.remove();
  });
};

export const SECTIONS = {
  banner: {
    label: 'Banner', hint: 'Foto grande con texto. Con varias fotos se vuelve carrusel.', icon: 'foto',
    create: () => ({ height: 'media', layout: 'encima', align: 'izquierda', veil: 50, autoplay: 6, slides: [{ id: uid('d'), title: 'Escribe un título', subtitle: '', text: '', linkLabel: '', link: '', image: { src: 'assets/fotos/laboratorio.webp', x: 50, y: 40, zoom: 1, fit: 'cover' } }] }),
    fields: [
      { key: 'tag', label: 'Título fijo', type: 'text', max: 40, hint: 'Va en el cartel y se queda quieto mientras las fotos pasan.' },
      { key: 'layout', label: 'Acomodo', type: 'choice', options: [['encima', 'Texto encima'], ['lado', 'Al lado'], ['abajo', 'Texto abajo']] },
      { key: 'height', label: 'Altura', type: 'choice', options: HEIGHTS }, { key: 'align', label: 'Lado del texto', type: 'choice', options: [['izquierda', 'Izquierda'], ['centro', 'Centro'], ['derecha', 'Derecha']] },
      { key: 'veil', label: 'Sombra sobre la foto', type: 'range', min: 0, max: 85, unit: '%', when: (props) => props.layout === 'encima' }, { key: 'autoplay', label: 'Cambiar solo cada', type: 'range', min: 0, max: 15, unit: 's', zero: 'No cambia', when: (props) => props.slides.length > 1 },
      { key: 'shared', label: 'Mismo texto en todas las fotos (el de la primera)', type: 'toggle', when: (props) => props.slides.length > 1 },
      { key: 'slides', label: 'Láminas', type: 'items', itemName: 'lámina', max: 12, title: (item) => item.title, create: () => SECTIONS.banner.create().slides[0], fields: [field.image, field.title, field.subtitle, field.text, field.linkLabel, field.link] },
    ],
    render: (props) => html`<div class="banner" ${props.shared && 'data-compartido'} data-altura="${props.height}" data-acomodo="${props.layout}" data-lado="${props.align}" style="--velo:${props.veil / 100}">
      ${props.tag && html`<h2 class="cartel-fijo" data-edit="tag">${props.tag}</h2>`}<div class="laminas" ${props.slides.length > 1 && 'aria-roledescription="carrusel"'}>${props.slides.map((slide, index) => slideView(slide, index, props))}</div>
      ${props.slides.length > 1 && carouselControls()}</div>`,
    mount: mountCarousel,
  },
  fotoTexto: {
    label: 'Foto y texto', hint: 'Una foto a un lado y un texto al otro.', icon: 'medio',
    create: () => ({ side: 'derecha', title: 'Escribe un título', subtitle: '', text: 'Escribe aquí tu texto.', linkLabel: '', link: '', image: { src: 'assets/fotos/fermentos.webp' }, facts: [] }),
    fields: [{ key: 'side', label: 'Lado de la foto', type: 'choice', options: [['izquierda', 'Izquierda'], ['derecha', 'Derecha']] }, field.image, field.title, field.subtitle, field.text, field.linkLabel, field.link, field.tone,
      { key: 'facts', label: 'Datos', type: 'items', itemName: 'dato', max: 8, title: (item) => item.label, create: () => ({ id: uid('q'), label: 'Dato', value: '' }), fields: [{ key: 'label', label: 'Nombre del dato', type: 'text', max: 40 }, { key: 'value', label: 'Contenido', type: 'text', max: 200 }, field.pending] }],
    render: (props, context) => html`<div class="foto-texto" data-lado="${props.side}">${photo(props.image, { attributes: 'data-photo="image"' })}<div>${heading(props)}
      ${published(props.facts, context).length > 0 && html`<dl class="datos">${published(props.facts, context).map((fact) => html`<div data-item="${fact.id}"><dt data-edit="label">${fact.label}</dt><dd><span data-edit="value">${fact.value}</span>${pendingTag(fact)}</dd></div>`)}</dl>`}${button(props)}</div></div>`,
  },
  tarjetas: {
    label: 'Tarjetas', hint: 'Paneles con foto que llevan a otra sección o página.', icon: 'ajustes',
    create: () => ({ title: '', subtitle: '', text: '', columns: 2, items: [1, 2].map((number) => ({ id: uid('c'), title: `Tarjeta ${number}`, subtitle: '', text: '', link: '', image: { src: `assets/fotos/${number === 1 ? 'frascos' : 'equipo'}.webp` } })) }),
    fields: [{ key: 'columns', label: 'Tarjetas por fila', type: 'choice', options: [[1, '1'], [2, '2'], [3, '3'], [4, '4']] }, field.title, field.subtitle, field.text, field.tone,
      { key: 'items', label: 'Tarjetas', type: 'items', itemName: 'tarjeta', max: 24, title: (item) => item.title, create: () => ({ id: uid('c'), title: 'Tarjeta nueva', subtitle: '', text: '', link: '', image: { src: 'assets/fotos/repisa.webp' } }), fields: [field.image, field.title, field.subtitle, field.text, field.link, field.linkLabel] }],
    render: (props) => html`${heading(props)}<div class="tarjetas" data-columnas="${props.columns}">${props.items.map((item) => html`<a class="tarjeta" data-item="${item.id}" ${linkAttributes(item.link)}>${photo(item.image, { attributes: 'data-photo="image"' })}<div class="tarjeta-texto"><h3 class="cartel" data-edit="title">${item.title}</h3>${item.subtitle && html`<p class="subtitulo" data-edit="subtitle">${item.subtitle}</p>`}${item.text && html`<p data-edit="text">${item.text}</p>`}${item.linkLabel && html`<span class="ir"><span data-edit="linkLabel">${item.linkLabel}</span>${icon(isExternal(item.link) ? 'externo' : 'flecha')}</span>`}</div></a>`)}</div>`,
  },
  accesos: {
    label: 'Accesos', hint: 'Una foto y la lista de lo que se puede hacer en una sección.', icon: 'flecha',
    create: () => ({ title: '¿Qué puedes hacer aquí?', text: '', linkLabel: '', link: '', image: { src: 'assets/fotos/equipo.webp' }, tone: 'elevado', items: [1, 2, 3].map((number) => ({ id: uid('a'), title: `Acceso ${number}`, text: '', link: '' })) }),
    fields: [field.image, field.title, field.subtitle, field.text, field.linkLabel, field.link, field.tone,
      { key: 'items', label: 'Accesos', type: 'items', itemName: 'acceso', max: 8, title: (item) => item.title, create: () => ({ id: uid('a'), title: 'Acceso nuevo', text: '', link: '' }), fields: [field.title, field.text, field.link] }],
    render: (props) => html`<div class="con-accesos">${photo(props.image, { attributes: 'data-photo="image"' })}<div>${heading(props)}<ul class="renglones">${props.items.map((item) => html`<li data-item="${item.id}"><a ${linkAttributes(item.link)}><span><b data-edit="title">${item.title}</b>${item.text && html`<span data-edit="text">${item.text}</span>`}</span>${icon(isExternal(item.link) ? 'externo' : 'flecha')}</a></li>`)}</ul>${button(props)}</div></div>`,
  },
  texto: {
    label: 'Texto', hint: 'Título y párrafos, con botón opcional.', icon: 'lapiz',
    create: () => ({ title: 'Escribe un título', subtitle: '', text: 'Escribe aquí tu texto.', linkLabel: '', link: '', align: 'izquierda' }),
    fields: [field.title, field.subtitle, field.text, { key: 'align', label: 'Alineación', type: 'choice', options: [['izquierda', 'Izquierda'], ['centro', 'Centro']] }, field.linkLabel, field.link, field.tone],
    render: (props) => html`<div class="texto" data-lado="${props.align}">${heading(props)}${button(props, 'linea')}</div>`,
  },
  encabezado: { label: 'Título de página', hint: 'Nombre grande de la página.', icon: 'lapiz', create: () => ({ title: 'Título', subtitle: '', text: '' }), fields: [field.title, field.subtitle, field.text], render: (props) => html`<div class="encabezado">${heading(props, 'h1')}</div>` },
  aviso: {
    label: 'Invitación', hint: 'Franja con una invitación y un botón.', icon: 'bandera', create: () => ({ title: 'Escribe tu invitación', subtitle: '', text: '', linkLabel: 'Contactar', link: '#contacto', tone: 'papel' }), fields: [field.title, field.subtitle, field.text, field.linkLabel, field.link, field.tone],
    render: (props) => html`<div class="invitacion">${heading(props)}${button(props, 'oscuro')}</div>`,
  },
  cifras: {
    label: 'Resultados', hint: 'Números grandes con una explicación.', icon: 'listo', create: () => ({ title: 'Resultados', subtitle: '', items: [{ id: uid('r'), value: '0', label: 'Qué cuenta este número' }], tone: 'elevado' }),
    fields: [field.title, field.subtitle, field.tone, { key: 'items', label: 'Números', type: 'items', itemName: 'número', max: 8, title: (item) => `${item.value} ${item.label}`, create: () => ({ id: uid('r'), value: '0', label: '' }), fields: [{ key: 'value', label: 'Número', type: 'text', max: 20 }, { key: 'label', label: 'Explicación', type: 'text', max: 140 }, field.pending] }],
    render: (props, context) => html`${heading(props)}<dl class="cifras">${published(props.items, context).map((item) => html`<div data-item="${item.id}"><dt data-edit="value">${item.value}</dt><dd><span data-edit="label">${item.label}</span>${pendingTag(item)}</dd></div>`)}</dl>`,
  },
  galeria: {
    label: 'Galería', hint: 'Varias fotos juntas.', icon: 'foto', create: () => ({ title: '', images: ['frascos', 'repisa', 'pruebas'].map((name) => ({ id: uid('g'), image: { src: `assets/fotos/${name}.webp` }, caption: '' })) }),
    fields: [field.title, field.tone, { key: 'images', label: 'Fotos', type: 'items', itemName: 'foto', max: 30, title: (item) => item.caption || 'Foto', create: () => ({ id: uid('g'), image: { src: 'assets/fotos/mesa.webp' }, caption: '' }), fields: [field.image, { key: 'caption', label: 'Pie de foto', type: 'text', max: 140 }] }],
    render: (props) => html`${heading(props)}<div class="galeria" data-total="${Math.min(props.images.length, 5)}">${props.images.map((item) => html`<figure data-item="${item.id}">${photo(item.image, { attributes: 'data-photo="image"' })}${item.caption && html`<figcaption data-edit="caption">${item.caption}</figcaption>`}</figure>`)}</div>`,
  },
  creditos: {
    label: 'Personas', hint: 'Quiénes hicieron el proyecto.', icon: 'comunidad', create: () => ({ title: 'El equipo', subtitle: '', text: '', items: [{ id: uid('p'), name: 'Nombre', role: 'Qué hace', image: {} }] }),
    fields: [field.title, field.subtitle, field.text, field.tone, { key: 'items', label: 'Personas', type: 'items', itemName: 'persona', max: 30, title: (item) => item.name, create: () => ({ id: uid('p'), name: 'Nombre', role: '', image: {} }), fields: [field.image, { key: 'name', label: 'Nombre', type: 'text', max: 80 }, { key: 'role', label: 'Qué hizo', type: 'text', max: 100 }] }],
    render: (props, context) => html`${heading(props)}<ul class="personas">${props.items.map((item) => html`<li data-item="${item.id}">${photo(item.image, { fallbackLabel: initial(item.name), attributes: 'data-photo="image"' })}<div><b data-edit="name">${item.name}</b>${(item.role || context.editing) && html`<span data-edit="role">${item.role}</span>`}</div></li>`)}</ul>`,
  },
  // Se guarda como «globos» porque así se llamaba cuando eran burbujas; el nombre queda para no perder lo ya publicado.
  globos: {
    label: 'Preguntas', hint: 'Lista de preguntas: cada una abre su respuesta y su foto.', icon: 'comunidad', create: () => ({ title: 'Preguntas', subtitle: '', text: '', items: ['¿Qué?', '¿Cómo?', '¿Por qué?'].map((label) => ({ id: uid('g'), label, text: 'Escribe la respuesta.', image: {} })) }),
    fields: [field.title, field.subtitle, field.text, { key: 'items', label: 'Preguntas', type: 'items', itemName: 'pregunta', max: 12, title: (item) => item.label, create: () => ({ id: uid('g'), label: 'Pregunta nueva', text: '', image: {} }), fields: [field.image, { key: 'label', label: 'Pregunta', type: 'text', max: 40 }, { ...field.text, label: 'Respuesta' }, field.pending] }],
    render: (props, context) => html`${heading(props, 'h1')}<ul class="preguntas">${published(props.items, context).map((item, index) => html`<li class="pregunta ${index === 0 && 'abierta'}" data-item="${item.id}">
      <h3><button type="button" aria-expanded="${index === 0}" aria-controls="${props.id}-${item.id}"><span><span data-edit="label">${item.label}</span>${pendingTag(item)}</span>${icon('flecha')}</button></h3>
      <div class="respuesta" id="${props.id}-${item.id}"><div>${photo(item.image, { attributes: 'data-photo="image"' })}<div class="bajada" data-edit="text" data-multiline>${paragraphs(item.text)}</div></div></div></li>`)}</ul>`,
    mount: mountQuestions,
  },
  recetas: { label: 'Recetas', hint: 'Fila de recetas que se llena sola.', icon: 'recetario', create: () => ({ title: 'Recetas', subtitle: '', category: 'Todos', amount: 8 }), fields: [field.title, field.subtitle, { key: 'category', label: 'Categoría', type: 'choice', options: ['Todos', ...CATEGORIES].map((name) => [name, name]) }, { key: 'amount', label: 'Cuántas', type: 'range', min: 2, max: 16 }, field.tone], render: (props) => html`${heading(props)}${live.recipeRow(props)}` },
  localidad: {
    label: 'Cerca de ti', hint: 'Pregunta a cada persona de dónde es y le muestra lo de su localidad.', icon: 'lugar',
    create: () => ({ title: '¿De dónde eres?', subtitle: '', text: 'Te mostramos primero lo de tu tierra.', near: 'Cerca de ti', amount: 8, tone: 'elevado' }),
    fields: [{ ...field.title, label: 'Título de la pregunta' }, field.subtitle, field.text, { key: 'near', label: 'Título cuando ya eligió su localidad', type: 'text', max: 60 }, { key: 'amount', label: 'Cuántas cosas mostrar', type: 'range', min: 2, max: 16 }, field.tone],
    render: (props, context) => localSection(props, context, (actions) => html`<div class="invitacion">${heading(props)}${actions}</div>`),
    mount: (root, props) => { mountLocalSection(root, props); },
  },
  medios: { label: 'Revistas', hint: 'Notas de las revistas, siempre al día.', icon: 'medio', create: () => ({ title: 'En el medio', subtitle: 'Lo que se está publicando', layout: 'compacto' }), fields: [field.title, field.subtitle, { key: 'layout', label: 'Tamaño', type: 'choice', options: [['compacto', 'Una fila'], ['completo', 'Un banner por revista']] }, field.tone], render: (props) => html`${heading(props)}<div data-live></div>`, mount: mountMedia },
  notas: { label: 'Nuestra selección', hint: 'Notas que publica el equipo.', icon: 'medio', create: () => ({ title: 'Nuestra selección', subtitle: 'Notas del laboratorio' }), fields: [field.title, field.subtitle, field.tone], render: (props, context) => html`${heading(props)}${live.notesGrid(context)}` },
  resenas: { label: 'Reseñas', hint: 'Calificación con estrellas de la comunidad.', icon: 'estrella', create: () => ({ title: 'Reseñas', subtitle: 'Lo que opina la comunidad' }), fields: [field.title, field.subtitle, field.tone], render: (props) => html`${heading(props)}<div data-live></div>`, mount: live.mountReviews },
  foro: { label: 'Foro', hint: 'Últimos temas del foro.', icon: 'comunidad', create: () => ({ title: 'Foro', subtitle: 'Conversación', amount: 4 }), fields: [field.title, field.subtitle, { key: 'amount', label: 'Cuántos temas', type: 'range', min: 2, max: 10 }, field.tone], render: (props) => html`${heading(props)}<div data-live></div>`, mount: live.mountForumPreview },
  boletin: { label: 'Boletín', hint: 'Registro para recibir correos.', icon: 'enviar', create: () => ({ title: 'Boletín', subtitle: 'Recibe lo nuevo en tu correo', text: '' }), fields: [field.title, field.subtitle, field.text, field.tone], render: (props) => html`<div class="boletin">${heading(props)}${live.newsletterForm()}</div>`, mount: live.mountNewsletter },
  mapa: {
    label: 'Mapa', hint: 'Dirección, cómo llegar y mapa de Google.', icon: 'lugar', create: () => ({ title: 'Encuéntranos', subtitle: '', text: 'Escribe la dirección', query: 'Balcón del Zócalo, Ciudad de México', linkLabel: 'Cómo llegar' }),
    fields: [field.title, field.subtitle, { ...field.text, label: 'Dirección' }, { key: 'query', label: 'Lo que se busca en Google Maps', type: 'text', max: 200 }, field.linkLabel, field.tone],
    render: (props) => html`<div class="mapa">${heading(props)}<div class="acciones">${button({ ...props, link: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(props.query)}` })}<button type="button" class="boton linea" data-map>Ver mapa aquí</button></div><div class="mapa-marco" hidden></div></div>`,
    mount: mountMap,
  },
  modulo: { label: 'Contenido principal', hint: '', icon: 'ajustes', fixed: true, fields: [], render: () => html`<div data-module></div>` },
};
export const ADDABLE = ['banner', 'fotoTexto', 'tarjetas', 'accesos', 'texto', 'galeria', 'cifras', 'aviso', 'creditos', 'globos', 'recetas', 'medios', 'notas', 'resenas', 'foro', 'boletin', 'mapa'];

export const renderSection = (section, context) => {
  const type = SECTIONS[section.type];
  if (!type || (section.hidden && !context.editing)) return '';
  const content = type.render(section, context); if (!content) return ''; // «Cerca de ti» no aparece a quien prefirió no elegir localidad
  return html`<section class="seccion s-${section.type}" id="${section.id}" data-section="${section.id}" data-tono="${section.tone ?? 'oscuro'}" ${section.hidden && 'data-hidden'}><div class="ancho">${content}</div></section>`;
};
// Devuelve una función que detiene temporizadores y observadores de la sección.
export const mountSection = (root, section, context) => {
  const cleanups = [];
  if (section.type === 'modulo') cleanups.push(context.modules[section.module]?.($('[data-module]', root), context));
  else cleanups.push(SECTIONS[section.type]?.mount?.(root, section, context));
  return () => cleanups.forEach((cleanup) => typeof cleanup === 'function' && cleanup());
};
