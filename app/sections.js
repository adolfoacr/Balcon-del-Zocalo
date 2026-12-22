// Catálogo de secciones: cómo se ve cada una, qué se puede editar y qué hace al montarse.
import { html, raw, render, lines, paragraphs, linkAttributes, isExternal, uid, $, $$ } from './lib/dom.js';
import { icon } from './lib/icons.js';
import { photo } from './lib/image.js';
import { CATEGORIES } from './model/site.js';
import * as live from './views/live.js';

const button = (item, style = 'dorado') => (item.linkLabel && item.link ? html`<a class="boton ${style}" ${linkAttributes(item.link)}>${item.linkLabel}${icon(isExternal(item.link) ? 'externo' : 'flecha')}</a>` : '');
const heading = (props, tag = 'h2') => (props.eyebrow || props.title || props.text ? html`<header class="titulo">
  ${props.eyebrow && html`<p class="cinta" data-edit="eyebrow">${props.eyebrow}</p>`}
  ${props.title && (tag === 'h1' ? html`<h1 data-edit="title">${lines(props.title)}</h1>` : html`<h2 data-edit="title">${lines(props.title)}</h2>`)}
  ${props.text && html`<div class="bajada" data-edit="text" data-multiline>${paragraphs(props.text)}</div>`}</header>` : '');
const pendingTag = (item) => item.pending && html`<span class="por-confirmar">Por confirmar · no se ve</span>`;
const published = (items, context) => (items ?? []).filter((item) => context.editing || !item.pending);

// ───── Campos reutilizables del editor ─────
const field = {
  eyebrow: { key: 'eyebrow', label: 'Etiqueta', type: 'text', max: 60, hint: 'Texto corto en la cinta de arriba.' },
  title: { key: 'title', label: 'Título', type: 'text', max: 140 },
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
  const copy = props.shared ? props.slides[0] : slide; const editable = (name) => (props.shared && index > 0 ? '' : raw(`data-edit="${name}"`));
  return html`${copy.eyebrow && html`<p class="cinta" ${editable('eyebrow')}>${copy.eyebrow}</p>`}
    ${copy.title && html`<h2 ${editable('title')}>${lines(copy.title)}</h2>`}
    ${copy.text && html`<div class="bajada" ${editable('text')} data-multiline>${paragraphs(copy.text)}</div>`}
    ${button(copy, 'dorado')}`;
};
const slideView = (slide, index, props) => html`<article class="lamina ${index === 0 && 'activa'}" data-item="${slide.id}" aria-roledescription="lámina" ${index > 0 && 'inert'}>
  ${photo(slide.image, { className: 'lamina-foto', eager: index === 0, attributes: 'data-photo="image"' })}
  <div class="lamina-texto">
    ${slideCopy(slide, index, props)}
  </div></article>`;

const mountCarousel = (root, props, context) => {
  const slides = $$('.lamina', root);
  if (slides.length < 2) return undefined;
  const banner = $('.banner', root); const pause = $('[data-pause]', root); const turnsAlone = props.autoplay >= 2 && !context.editing;
  let current = 0; let timer = null; let inView = false; let hovered = false; let paused = false;
  // Las fotos esperan fuera del recuadro: la que sigue se pide antes de que le toque.
  const preload = () => { const image = $('img', slides[(current + 1) % slides.length]); if (image) image.loading = 'eager'; };
  const show = (next, direction = 1) => {
    const previous = current; current = (next + slides.length) % slides.length;
    if (previous === current) return;
    banner.style.setProperty('--sentido', direction);
    slides.forEach((slide) => slide.classList.toggle('sale', false)); void banner.offsetWidth; // coloca la foto nueva de su lado antes de moverla
    slides.forEach((slide, index) => { slide.classList.toggle('activa', index === current); slide.classList.toggle('sale', index === previous); slide.toggleAttribute('inert', index !== current); });
    $$('[data-slide]', root).forEach((dot, index) => dot.setAttribute('aria-current', index === current));
    preload();
  };
  const schedule = () => {
    clearInterval(timer);
    if (turnsAlone && inView && !hovered && !paused) timer = setInterval(() => { if (!document.hidden) show(current + 1); }, props.autoplay * 1000);
  };
  // Al moverla a mano se queda el tiempo completo en la foto elegida y después sigue sola.
  const goTo = (next, direction) => { show(next, direction); schedule(); };
  const togglePause = () => { paused = !paused; pause.setAttribute('aria-label', paused ? 'Seguir cambiando las fotos' : 'Detener el cambio de fotos'); render(pause, icon(paused ? 'reproducir' : 'pausa')); schedule(); };
  root.addEventListener('click', (event) => {
    const dot = event.target.closest('[data-slide]'); const arrow = event.target.closest('[data-move]');
    if (dot) goTo(Number(dot.dataset.slide), Number(dot.dataset.slide) < current ? -1 : 1);
    else if (arrow) goTo(current + Number(arrow.dataset.move), Number(arrow.dataset.move));
    else if (event.target.closest('[data-pause]')) togglePause();
  });
  let startX = null;
  root.addEventListener('pointerdown', (event) => { startX = event.pointerType === 'touch' ? event.clientX : null; });
  root.addEventListener('pointerup', (event) => { if (startX !== null && Math.abs(event.clientX - startX) > 45) { const direction = event.clientX < startX ? 1 : -1; goTo(current + direction, direction); } startX = null; });
  root.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') { hovered = true; schedule(); } });
  root.addEventListener('pointerleave', () => { hovered = false; schedule(); });
  const watcher = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; if (inView) preload(); schedule(); }); watcher.observe(root);
  root.showSlide = (id) => show(Math.max(0, slides.findIndex((slide) => slide.dataset.item === id)));
  return () => { clearInterval(timer); watcher.disconnect(); };
};

const mountBalloons = (root) => {
  const balloons = $$('.globo', root); const detail = $('.globo-detalle', root);
  const open = (balloon) => {
    balloons.forEach((item) => item.setAttribute('aria-expanded', item === balloon));
    const source = $(`template[data-for="${balloon.dataset.item}"]`, root);
    detail.replaceChildren(source.content.cloneNode(true)); detail.classList.remove('entra'); void detail.offsetWidth; detail.classList.add('entra');
  };
  root.addEventListener('click', (event) => { const balloon = event.target.closest('.globo'); if (balloon) { open(balloon); if (innerWidth < 800) detail.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
  if (balloons[0]) open(balloons[0]);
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
    create: () => ({ height: 'media', layout: 'encima', align: 'izquierda', veil: 50, autoplay: 6, slides: [{ id: uid('d'), eyebrow: '', title: 'Escribe un título', text: '', linkLabel: '', link: '', image: { src: 'assets/fotos/laboratorio.webp', x: 50, y: 40, zoom: 1, fit: 'cover' } }] }),
    fields: [
      { key: 'layout', label: 'Acomodo', type: 'choice', options: [['encima', 'Texto encima'], ['lado', 'Al lado'], ['abajo', 'Texto abajo']] },
      { key: 'height', label: 'Altura', type: 'choice', options: HEIGHTS }, { key: 'align', label: 'Lado del texto', type: 'choice', options: [['izquierda', 'Izquierda'], ['centro', 'Centro'], ['derecha', 'Derecha']] },
      { key: 'veil', label: 'Sombra sobre la foto', type: 'range', min: 0, max: 85, unit: '%', when: (props) => props.layout === 'encima' }, { key: 'autoplay', label: 'Cambiar solo cada', type: 'range', min: 0, max: 15, unit: 's', zero: 'No cambia', when: (props) => props.slides.length > 1 },
      { key: 'shared', label: 'Mismo texto en todas las fotos (el de la primera)', type: 'toggle', when: (props) => props.slides.length > 1 },
      { key: 'slides', label: 'Láminas', type: 'items', itemName: 'lámina', max: 12, title: (item) => item.title, create: () => SECTIONS.banner.create().slides[0], fields: [field.image, field.eyebrow, field.title, field.text, field.linkLabel, field.link] },
    ],
    render: (props) => html`<div class="banner" ${props.shared && 'data-compartido'} data-altura="${props.height}" data-acomodo="${props.layout}" data-lado="${props.align}" style="--velo:${props.veil / 100}">
      <div class="laminas" ${props.slides.length > 1 && 'aria-roledescription="carrusel"'}>${props.slides.map((slide, index) => slideView(slide, index, props))}</div>
      ${props.slides.length > 1 && html`<div class="puntos"><button type="button" class="flecha" data-move="-1" aria-label="Anterior">${icon('atras')}</button>${props.slides.map((slide, index) => html`<button type="button" class="punto" data-slide="${index}" aria-current="${index === 0}" aria-label="Lámina ${index + 1}: ${slide.title}"></button>`)}<button type="button" class="flecha" data-move="1" aria-label="Siguiente">${icon('flecha')}</button>${props.autoplay >= 2 && html`<button type="button" class="flecha" data-pause aria-label="Detener el cambio de fotos">${icon('pausa')}</button>`}</div>`}</div>`,
    mount: mountCarousel,
  },
  fotoTexto: {
    label: 'Foto y texto', hint: 'Una foto a un lado y un texto al otro.', icon: 'medio',
    create: () => ({ side: 'derecha', eyebrow: '', title: 'Escribe un título', text: 'Escribe aquí tu texto.', linkLabel: '', link: '', image: { src: 'assets/fotos/fermentos.webp' }, facts: [] }),
    fields: [{ key: 'side', label: 'Lado de la foto', type: 'choice', options: [['izquierda', 'Izquierda'], ['derecha', 'Derecha']] }, field.image, field.eyebrow, field.title, field.text, field.linkLabel, field.link, field.tone,
      { key: 'facts', label: 'Datos', type: 'items', itemName: 'dato', max: 8, title: (item) => item.label, create: () => ({ id: uid('q'), label: 'Dato', value: '' }), fields: [{ key: 'label', label: 'Nombre del dato', type: 'text', max: 40 }, { key: 'value', label: 'Contenido', type: 'text', max: 200 }, field.pending] }],
    render: (props, context) => html`<div class="foto-texto" data-lado="${props.side}">${photo(props.image, { attributes: 'data-photo="image"' })}<div>${heading(props)}
      ${published(props.facts, context).length > 0 && html`<dl class="datos">${published(props.facts, context).map((fact) => html`<div data-item="${fact.id}"><dt data-edit="label">${fact.label}</dt><dd><span data-edit="value">${fact.value}</span>${pendingTag(fact)}</dd></div>`)}</dl>`}${button(props)}</div></div>`,
  },
  tarjetas: {
    label: 'Tarjetas', hint: 'Paneles con foto que llevan a otra sección o página.', icon: 'ajustes',
    create: () => ({ eyebrow: '', title: '', text: '', columns: 2, items: [1, 2].map((number) => ({ id: uid('c'), eyebrow: '', title: `Tarjeta ${number}`, text: '', link: '', image: { src: `assets/fotos/${number === 1 ? 'frascos' : 'equipo'}.webp` } })) }),
    fields: [{ key: 'columns', label: 'Tarjetas por fila', type: 'choice', options: [[1, '1'], [2, '2'], [3, '3'], [4, '4']] }, field.eyebrow, field.title, field.text, field.tone,
      { key: 'items', label: 'Tarjetas', type: 'items', itemName: 'tarjeta', max: 24, title: (item) => item.title, create: () => ({ id: uid('c'), eyebrow: '', title: 'Tarjeta nueva', text: '', link: '', image: { src: 'assets/fotos/repisa.webp' } }), fields: [field.image, field.eyebrow, field.title, field.text, field.link, field.linkLabel] }],
    render: (props) => html`${heading(props)}<div class="tarjetas" data-columnas="${props.columns}">${props.items.map((item) => html`<a class="tarjeta" data-item="${item.id}" ${linkAttributes(item.link)}>${photo(item.image, { attributes: 'data-photo="image"' })}<div class="tarjeta-texto">${item.eyebrow && html`<p class="cinta" data-edit="eyebrow">${item.eyebrow}</p>`}<h3 data-edit="title">${item.title}</h3>${item.text && html`<p data-edit="text">${item.text}</p>`}${item.linkLabel && html`<span class="ir">${item.linkLabel}${icon(isExternal(item.link) ? 'externo' : 'flecha')}</span>`}</div></a>`)}</div>`,
  },
  texto: {
    label: 'Texto', hint: 'Título y párrafos, con botón opcional.', icon: 'lapiz',
    create: () => ({ eyebrow: '', title: 'Escribe un título', text: 'Escribe aquí tu texto.', linkLabel: '', link: '', align: 'izquierda' }),
    fields: [field.eyebrow, field.title, field.text, { key: 'align', label: 'Alineación', type: 'choice', options: [['izquierda', 'Izquierda'], ['centro', 'Centro']] }, field.linkLabel, field.link, field.tone],
    render: (props) => html`<div class="texto" data-lado="${props.align}">${heading(props)}${button(props, 'linea')}</div>`,
  },
  encabezado: { label: 'Título de página', hint: 'Nombre grande de la página.', icon: 'lapiz', create: () => ({ eyebrow: '', title: 'Título', text: '' }), fields: [field.eyebrow, field.title, field.text], render: (props) => html`<div class="encabezado">${heading(props, 'h1')}</div>` },
  aviso: {
    label: 'Invitación', hint: 'Franja con una invitación y un botón.', icon: 'bandera', create: () => ({ title: 'Escribe tu invitación', text: '', linkLabel: 'Contactar', link: '#contacto', tone: 'papel' }), fields: [field.title, field.text, field.linkLabel, field.link, field.tone],
    render: (props) => html`<div class="invitacion">${heading(props)}${button(props, 'oscuro')}</div>`,
  },
  cifras: {
    label: 'Resultados', hint: 'Números grandes con una explicación.', icon: 'listo', create: () => ({ eyebrow: '', title: 'Resultados', items: [{ id: uid('r'), value: '0', label: 'Qué cuenta este número' }], tone: 'elevado' }),
    fields: [field.eyebrow, field.title, field.tone, { key: 'items', label: 'Números', type: 'items', itemName: 'número', max: 8, title: (item) => `${item.value} ${item.label}`, create: () => ({ id: uid('r'), value: '0', label: '' }), fields: [{ key: 'value', label: 'Número', type: 'text', max: 20 }, { key: 'label', label: 'Explicación', type: 'text', max: 140 }, field.pending] }],
    render: (props, context) => html`${heading(props)}<dl class="cifras">${published(props.items, context).map((item) => html`<div data-item="${item.id}"><dt data-edit="value">${item.value}</dt><dd><span data-edit="label">${item.label}</span>${pendingTag(item)}</dd></div>`)}</dl>`,
  },
  galeria: {
    label: 'Galería', hint: 'Varias fotos juntas.', icon: 'foto', create: () => ({ title: '', images: ['frascos', 'repisa', 'pruebas'].map((name) => ({ id: uid('g'), image: { src: `assets/fotos/${name}.webp` }, caption: '' })) }),
    fields: [field.title, field.tone, { key: 'images', label: 'Fotos', type: 'items', itemName: 'foto', max: 30, title: (item) => item.caption || 'Foto', create: () => ({ id: uid('g'), image: { src: 'assets/fotos/mesa.webp' }, caption: '' }), fields: [field.image, { key: 'caption', label: 'Pie de foto', type: 'text', max: 140 }] }],
    render: (props) => html`${heading(props)}<div class="galeria" data-total="${Math.min(props.images.length, 5)}">${props.images.map((item) => html`<figure data-item="${item.id}">${photo(item.image, { attributes: 'data-photo="image"' })}${item.caption && html`<figcaption data-edit="caption">${item.caption}</figcaption>`}</figure>`)}</div>`,
  },
  creditos: {
    label: 'Personas', hint: 'Quiénes hicieron el proyecto.', icon: 'comunidad', create: () => ({ eyebrow: '', title: 'El equipo', text: '', items: [{ id: uid('p'), name: 'Nombre', role: 'Qué hace', image: {} }] }),
    fields: [field.eyebrow, field.title, field.text, field.tone, { key: 'items', label: 'Personas', type: 'items', itemName: 'persona', max: 30, title: (item) => item.name, create: () => ({ id: uid('p'), name: 'Nombre', role: '', image: {} }), fields: [field.image, { key: 'name', label: 'Nombre', type: 'text', max: 80 }, { key: 'role', label: 'Qué hizo', type: 'text', max: 100 }] }],
    render: (props, context) => html`${heading(props)}<ul class="personas">${props.items.map((item) => html`<li data-item="${item.id}">${photo(item.image, { fallbackLabel: item.name.slice(0, 1), attributes: 'data-photo="image"' })}<div><b data-edit="name">${item.name}</b><span data-edit="role">${item.role}</span></div></li>`)}</ul>${context.editing && html`<p class="nota-editor">Faltan los nombres de quienes hicieron el libro. Agrégalos con «Editar».</p>`}`,
  },
  globos: {
    label: 'Globos', hint: 'Presentación interactiva: cada globo abre un dato.', icon: 'comunidad', create: () => ({ eyebrow: '', title: 'Toca un globo', text: '', items: ['¿Qué?', '¿Cómo?', '¿Por qué?'].map((label) => ({ id: uid('g'), label, text: 'Escribe la respuesta.', image: {} })) }),
    fields: [field.eyebrow, field.title, field.text, { key: 'items', label: 'Globos', type: 'items', itemName: 'globo', max: 12, title: (item) => item.label, create: () => ({ id: uid('g'), label: 'Globo', text: '', image: {} }), fields: [field.image, { key: 'label', label: 'Texto del globo', type: 'text', max: 40 }, field.text, field.pending] }],
    render: (props, context) => { const items = published(props.items, context); return html`<div class="globos">${heading(props, 'h1')}<div class="globos-zona"><div class="globos-nube">${items.map((item, index) => html`<button type="button" class="globo" data-item="${item.id}" data-tamano="${index % 3}" style="--retraso:${(index % 5) * -1.3}s" aria-expanded="false"><span>${item.label}</span>${pendingTag(item)}</button>`)}</div><div class="globo-detalle" aria-live="polite"></div></div>
      ${items.map((item) => html`<template data-for="${item.id}">${photo(item.image)}<h2>${item.label}</h2>${paragraphs(item.text)}</template>`)}</div>`; },
    mount: mountBalloons,
  },
  recetas: { label: 'Recetas', hint: 'Fila de recetas que se llena sola.', icon: 'recetario', create: () => ({ eyebrow: '', title: 'Recetas', category: 'Todos', amount: 8 }), fields: [field.eyebrow, field.title, { key: 'category', label: 'Categoría', type: 'choice', options: ['Todos', ...CATEGORIES].map((name) => [name, name]) }, { key: 'amount', label: 'Cuántas', type: 'range', min: 2, max: 16 }, field.tone], render: (props) => html`${heading(props)}${live.recipeRow(props)}` },
  medios: { label: 'Revistas', hint: 'Notas de las revistas, siempre al día.', icon: 'medio', create: () => ({ eyebrow: 'En el Medio', title: 'Lo que se está publicando', layout: 'compacto' }), fields: [field.eyebrow, field.title, { key: 'layout', label: 'Tamaño', type: 'choice', options: [['compacto', 'Una fila'], ['completo', 'Un banner por revista']] }, field.tone], render: (props) => html`${heading(props)}<div data-live></div>`, mount: live.mountMedia },
  notas: { label: 'Nuestra selección', hint: 'Notas que publica el equipo.', icon: 'medio', create: () => ({ eyebrow: 'Nuestra selección', title: 'Notas del laboratorio' }), fields: [field.eyebrow, field.title, field.tone], render: (props, context) => html`${heading(props)}${live.notesGrid(context)}` },
  resenas: { label: 'Reseñas', hint: 'Calificación con estrellas de la comunidad.', icon: 'estrella', create: () => ({ eyebrow: 'Reseñas', title: 'Lo que opina la comunidad' }), fields: [field.eyebrow, field.title, field.tone], render: (props) => html`${heading(props)}<div data-live></div>`, mount: live.mountReviews },
  foro: { label: 'Foro', hint: 'Últimos temas del foro.', icon: 'comunidad', create: () => ({ eyebrow: 'Foro', title: 'Conversación', amount: 4 }), fields: [field.eyebrow, field.title, { key: 'amount', label: 'Cuántos temas', type: 'range', min: 2, max: 10 }, field.tone], render: (props) => html`${heading(props)}<div data-live></div>`, mount: live.mountForumPreview },
  boletin: { label: 'Boletín', hint: 'Registro para recibir correos.', icon: 'enviar', create: () => ({ eyebrow: 'Boletín', title: 'Recibe lo nuevo en tu correo', text: '' }), fields: [field.eyebrow, field.title, field.text, field.tone], render: (props) => html`<div class="boletin">${heading(props)}${live.newsletterForm()}</div>`, mount: live.mountNewsletter },
  mapa: {
    label: 'Mapa', hint: 'Dirección, cómo llegar y mapa de Google.', icon: 'lugar', create: () => ({ eyebrow: '', title: 'Encuéntranos', text: 'Escribe la dirección', query: 'Balcón del Zócalo, Ciudad de México', linkLabel: 'Cómo llegar' }),
    fields: [field.eyebrow, field.title, { ...field.text, label: 'Dirección' }, { key: 'query', label: 'Lo que se busca en Google Maps', type: 'text', max: 200 }, field.linkLabel, field.tone],
    render: (props) => html`<div class="mapa">${heading(props)}<div class="acciones">${button({ ...props, link: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(props.query)}` })}<button type="button" class="boton linea" data-map>Ver mapa aquí</button></div><div class="mapa-marco" hidden></div></div>`,
    mount: mountMap,
  },
  modulo: { label: 'Contenido principal', hint: '', icon: 'ajustes', fixed: true, fields: [], render: () => html`<div data-module></div>` },
};
export const ADDABLE = ['banner', 'fotoTexto', 'tarjetas', 'texto', 'galeria', 'cifras', 'aviso', 'creditos', 'globos', 'recetas', 'medios', 'notas', 'resenas', 'foro', 'boletin', 'mapa'];

export const renderSection = (section, context) => {
  const type = SECTIONS[section.type];
  if (!type || (section.hidden && !context.editing)) return '';
  return html`<section class="seccion s-${section.type}" id="${section.id}" data-section="${section.id}" data-tono="${section.tone ?? 'oscuro'}" ${section.hidden && 'data-hidden'}><div class="ancho">${type.render(section, context)}</div></section>`;
};
// Devuelve una función que detiene temporizadores y observadores de la sección.
export const mountSection = (root, section, context) => {
  const cleanups = [];
  if (section.type === 'modulo') cleanups.push(context.modules[section.module]?.($('[data-module]', root), context));
  else cleanups.push(SECTIONS[section.type]?.mount?.(root, section, context));
  return () => cleanups.forEach((cleanup) => typeof cleanup === 'function' && cleanup());
};
