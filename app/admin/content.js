// Recetas, notas, libro, marca y revistas. Guardar aquí publica de inmediato.
import { html, $, render, withBusy, toast, uid, confirmDialog, formatDate, debounce, safeLink } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { photo, normalizeImage } from '../lib/image.js';
import { service, state, allRecipes, findRecipe, loadMedia } from '../store.js';
import { GROUPS, KINDS, recipeCategories } from '../model/site.js';
import { saveContent } from '../editor/draft.js';
import { editPhoto } from '../editor/photo.js';
import { emptyState } from '../views/live.js';
import { connectPlaces, placesField } from '../views/place.js';

export const loadEditorStyles = () => { if (!$('#estilos-editor')) document.head.append(Object.assign(document.createElement('link'), { id: 'estilos-editor', rel: 'stylesheet', href: 'app/styles/editor.css' })); };
const linesOf = (text) => String(text).split('\n').map((line) => line.trim()).filter(Boolean);
const photoField = (image, ratio) => html`<div class="ed-campo"><span>Foto</span><button type="button" class="ed-foto" data-photo-field style="--proporcion:${ratio}">${photo(image, { fallbackLabel: 'Agregar foto' })}<span>${icon('foto')}Cambiar o encuadrar</span></button></div>`;
const connectPhoto = (form, image, ratio) => { loadEditorStyles(); $('[data-photo-field]', form).addEventListener('click', async () => { await editPhoto(image, { ratio, site: state.site, onChange: (next) => { Object.assign(image, next); const holder = $('[data-photo-field]', form); holder.firstElementChild.outerHTML = String(photo(image, { fallbackLabel: 'Agregar foto' })); } }); }); };
// Avisa antes de salir con cambios sin guardar.
const guardForm = (form) => { let dirty = false; const warn = (event) => { if (dirty) event.preventDefault(); }; form.addEventListener('input', () => { dirty = true; }); addEventListener('beforeunload', warn); return { saved: () => { dirty = false; }, stop: () => removeEventListener('beforeunload', warn) }; };

// ───── Recetas ─────
const singular = (category) => category.replace(/s$/, '');
// «Título: texto» o solo texto; una línea por paso.
const readStep = (line) => { const match = line.match(/^([^:]{2,40}):\s+(.+)$/); return match ? { title: match[1], text: match[2] } : { title: '', text: line }; };
const writeStep = (step) => (step.title ? `${step.title}: ${step.text}` : step.text);
export const mountRecipes = (box, [id]) => (id ? mountRecipeForm(box, id) : mountRecipeList(box));
const mountRecipeList = (box) => {
  render(box, html`<div class="acciones"><a class="boton dorado" href="#admin/recetas/nueva">${icon('agregar')}Nueva receta</a><label class="buscador">${icon('buscar')}<span class="oculto-visual">Buscar receta</span><input type="search" placeholder="Buscar"></label></div><ul class="filas"></ul>`);
  const list = $('.filas', box);
  const draw = (query = '') => render(list, allRecipes(state.site, { includeHidden: true }).filter((recipe) => recipe.name.toLowerCase().includes(query.toLowerCase())).map((recipe) => html`<li><a href="#admin/recetas/${recipe.id}">${photo(recipe.image, { fallbackLabel: recipe.name.slice(0, 1) })}<div><b>${recipe.name}</b><span>${recipe.categories.join(' · ')}${recipe.fromBook && ' · Del libro'}</span></div></a>${recipe.hidden && html`<span class="etiqueta">Oculta</span>`}${recipe.access === 'suscripcion' && html`<span class="etiqueta oro">Suscripción</span>`}</li>`));
  $('input', box).addEventListener('input', debounce((event) => draw(event.target.value), 120)); draw();
};
const mountRecipeForm = (box, id) => {
  const isNew = id === 'nueva'; const recipe = isNew ? { id: uid('receta'), name: '', categories: [], description: '', ingredients: [], steps: [], time: '', safety: '', image: {}, access: 'libre', hidden: false } : structuredClone(findRecipe(id));
  if (!recipe) { render(box, emptyState('No encontramos esta receta', 'Vuelve a la lista para elegir otra.')); return undefined; }
  const image = normalizeImage(recipe.image); const wasPremium = recipe.access === 'suscripcion';
  render(box, html`<form class="formulario ancho-form"><div class="dos-campos"><div class="formulario"><label>Nombre<input name="name" required maxlength="100" value="${recipe.name}"></label><fieldset class="interruptor"><legend>¿Es bebida o alimento?</legend>${KINDS.map((name) => html`<label><input type="radio" name="kind" value="${name}" required ${recipe.categories.includes(name) && 'checked'}>${singular(name)}</label>`)}</fieldset><fieldset class="interruptor"><legend>¿También es aprovechamiento o conserva?</legend>${GROUPS.map((name) => html`<label><input type="checkbox" name="groups" value="${name}" ${recipe.categories.includes(name) && 'checked'}>${singular(name)}</label>`)}<small>Puedes marcar las dos o ninguna. Conserva es lo que se guarda por fermentación, sal, azúcar, vinagre, aceite o secado.</small></fieldset><label>Descripción<textarea name="description" rows="3" maxlength="600">${recipe.description}</textarea></label></div>${photoField(image, 1)}</div>
    <label>Ingredientes<textarea name="ingredients" rows="7" required placeholder="Uno por línea">${recipe.ingredients.join('\n')}</textarea><small>Uno por línea, con su cantidad.</small></label>
    <label>Preparación<textarea name="steps" rows="9" required placeholder="Secado: Secar y trocear el pan.">${recipe.steps.map(writeStep).join('\n')}</textarea><small>Un paso por línea. Si empieza con «Nombre: », ese nombre se resalta.</small></label>
    <label>Tiempo<input name="time" maxlength="160" value="${recipe.time}"></label><label>Qué cuidar<textarea name="safety" rows="2" maxlength="600">${recipe.safety}</textarea></label>${placesField()}
    <fieldset class="opciones"><legend>¿Quién puede verla?</legend><label><input type="radio" name="access" value="libre" ${!wasPremium && 'checked'}>Todos</label><label><input type="radio" name="access" value="suscripcion" ${wasPremium && 'checked'}>Solo suscriptores</label></fieldset>${recipe.fromBook && html`<p class="suave">Esta receta viene del libro. Si la reservas para suscriptores, se cierra en la app, pero su texto sigue en los archivos públicos del sitio hasta que se retire de ahí.</p>`}
    <label class="casilla"><input type="checkbox" name="hidden" ${recipe.hidden && 'checked'}><span>Ocultarla del recetario</span></label>
    <div class="acciones barra-guardar"><button class="boton dorado">Guardar y publicar</button><a class="boton linea" href="#admin/recetas">Cancelar</a>${!isNew && !recipe.fromBook && html`<button type="button" class="enlace peligro" data-delete>Eliminar receta</button>`}</div></form>`);
  const form = $('form', box); const guard = guardForm(form); connectPhoto(form, image, 1); const chosenPlaces = connectPlaces(form, recipe.places);
  if (wasPremium) withBusy($('.boton.dorado', form), async () => { const content = await service.rpc('get_premium', { p_id: recipe.id }); if (content) { form.elements.ingredients.value = content.ingredients.join('\n'); form.elements.steps.value = content.steps.map(writeStep).join('\n'); form.elements.safety.value = content.safety ?? ''; } });
  form.addEventListener('submit', (event) => { event.preventDefault(); withBusy($('.boton.dorado', form), async () => {
    const values = new FormData(form); const read = (name) => String(values.get(name) ?? '').trim(); if (!read('kind')) throw new Error('Elige si es bebida o alimento.'); const categories = recipeCategories([read('kind'), ...values.getAll('groups')]);
    const next = { id: recipe.id, name: read('name'), categories, description: read('description'), ingredients: linesOf(read('ingredients')), steps: linesOf(read('steps')).map(readStep), time: read('time'), safety: read('safety'), places: chosenPlaces(), image, access: read('access'), hidden: values.has('hidden') };
    // Lo reservado se guarda aparte, donde solo lo lee quien tiene acceso; en el sitio queda la portada.
    if (next.access === 'suscripcion') { await service.rpc('admin_save_premium', { p_id: next.id, p_content: { ingredients: next.ingredients, steps: next.steps, safety: next.safety } }); Object.assign(next, { ingredients: [], steps: [], safety: '' }); }
    const { id: recipeId, ...override } = next; if (recipe.fromBook && recipe.cutout && image.src === normalizeImage(recipe.image).src) override.cutout = true; else if (recipe.fromBook) override.cutout = false;
    await saveContent((site) => { if (recipe.fromBook) site.bookRecipes[recipeId] = override; else { const index = site.recipes.findIndex((item) => item.id === recipeId); if (index < 0) site.recipes.unshift(next); else site.recipes[index] = next; } });
    guard.saved(); toast('Receta publicada'); location.hash = '#admin/recetas';
  }); });
  $('[data-delete]', form)?.addEventListener('click', async () => { if (!await confirmDialog(`¿Eliminar «${recipe.name}»?`, 'Se quita del recetario. Puedes recuperarla desde Historial.', 'Eliminar')) return; withBusy(null, async () => { await saveContent((site) => { site.recipes = site.recipes.filter((item) => item.id !== recipe.id); }); guard.saved(); toast('Receta eliminada'); location.hash = '#admin/recetas'; }); });
  return guard.stop;
};

// ───── Notas ─────
export const mountNotes = (box, [id]) => {
  if (!id) { render(box, html`<div class="acciones"><a class="boton dorado" href="#admin/notas/nueva">${icon('agregar')}Nueva nota</a></div>${state.site.notes.length ? html`<ul class="filas">${state.site.notes.map((note) => html`<li><a href="#admin/notas/${note.id}">${photo(note.image, { fallbackLabel: note.title.slice(0, 1) })}<div><b>${note.title}</b><span>${[note.kind, note.date && formatDate(note.date)].filter(Boolean).join(' · ')}</span></div></a>${note.hidden && html`<span class="etiqueta">Oculta</span>`}</li>`)}</ul>` : emptyState('Todavía no hay notas', 'La primera aparecerá en «Nuestra selección», dentro de «En el medio».')}`); return undefined; }
  const isNew = id === 'nueva'; const note = isNew ? { id: uid('nota'), title: '', kind: '', excerpt: '', body: '', image: {}, link: '', date: new Date().toISOString().slice(0, 10), hidden: false } : structuredClone(state.site.notes.find((item) => item.id === id));
  if (!note) { render(box, emptyState('No encontramos esta nota', 'Vuelve a la lista para elegir otra.')); return undefined; }
  const image = normalizeImage(note.image);
  render(box, html`<form class="formulario ancho-form"><div class="dos-campos"><div class="formulario"><label>Título<input name="title" required maxlength="160" value="${note.title}"></label><label>Tema<input name="kind" maxlength="40" value="${note.kind}" placeholder="Fermentos, Entrevista, Hallazgo…"></label><label>Fecha<input name="date" type="date" value="${String(note.date).slice(0, 10)}"></label></div>${photoField(image, 1.5)}</div><label>Resumen<textarea name="excerpt" required rows="2" maxlength="300">${note.excerpt}</textarea></label><label>Texto<textarea name="body" rows="12" maxlength="18000">${note.body}</textarea><small>Deja una línea en blanco entre párrafos.</small></label><label>Fuente (opcional)<input name="link" inputmode="url" value="${note.link}" placeholder="https://…"></label>${placesField()}<label class="casilla"><input type="checkbox" name="hidden" ${note.hidden && 'checked'}><span>Guardar sin mostrarla</span></label><div class="acciones barra-guardar"><button class="boton dorado">Guardar y publicar</button><a class="boton linea" href="#admin/notas">Cancelar</a>${!isNew && html`<button type="button" class="enlace peligro" data-delete>Eliminar nota</button>`}</div></form>`);
  const form = $('form', box); const guard = guardForm(form); connectPhoto(form, image, 1.5); const chosenPlaces = connectPlaces(form, note.places);
  form.addEventListener('submit', (event) => { event.preventDefault(); withBusy($('.boton.dorado', form), async () => { const values = Object.fromEntries(new FormData(form)); const link = values.link.trim() ? safeLink(values.link) : ''; if (values.link.trim() && !link) throw new Error('La fuente necesita una dirección completa que empiece con https.'); const next = { ...note, ...values, link, image, places: chosenPlaces(), hidden: 'hidden' in values }; await saveContent((site) => { const index = site.notes.findIndex((item) => item.id === note.id); if (index < 0) site.notes.unshift(next); else site.notes[index] = next; }); guard.saved(); toast('Nota publicada'); location.hash = '#admin/notas'; }); });
  $('[data-delete]', form)?.addEventListener('click', async () => { if (!await confirmDialog('¿Eliminar esta nota?', 'Puedes recuperarla desde Historial.', 'Eliminar')) return; withBusy(null, async () => { await saveContent((site) => { site.notes = site.notes.filter((item) => item.id !== note.id); }); guard.saved(); location.hash = '#admin/notas'; }); });
  return guard.stop;
};

// ───── Libro, marca y revistas ─────
export const mountBookSettings = (box) => {
  const { book, brand } = state.site; const cover = normalizeImage(book.cover);
  render(box, html`<form class="formulario ancho-form"><h2>Libro</h2><div class="dos-campos"><div class="formulario"><label>Título<input name="title" required maxlength="140" value="${book.title}"></label><label>Descripción<textarea name="text" rows="3" maxlength="600">${book.text}</textarea></label><label class="casilla"><input type="checkbox" name="readOnline" ${book.readOnline && 'checked'}><span>Permitir leerlo completo en línea, gratis</span></label></div>${photoField(cover, 0.75)}</div>
    <label>PDF que se descarga con pago<input type="file" name="premium" accept="application/pdf"><small>Se guarda en un espacio privado: solo lo baja quien lo compró o tiene suscripción.</small></label>
    <h2>Marca</h2><label>Frase del pie de página<input name="footer" maxlength="120" value="${brand.footer}"></label><label>Correo de contacto que se muestra<input name="contactEmail" type="email" maxlength="160" value="${brand.contactEmail}"></label><label>Logo (opcional)<input type="file" name="logo" accept="image/png,image/webp"><small>Si no subes uno, se usa el logo provisional. Funciona mejor horizontal, claro y con fondo transparente.</small></label>${brand.logo && html`<label class="casilla"><input type="checkbox" name="resetLogo"><span>Volver al logo provisional</span></label>`}<div class="acciones barra-guardar"><button class="boton dorado">Guardar y publicar</button></div></form>`);
  const form = $('form', box); const guard = guardForm(form); connectPhoto(form, cover, 0.75);
  form.addEventListener('submit', (event) => { event.preventDefault(); withBusy($('.boton.dorado', form), async () => { const values = new FormData(form); const premium = values.get('premium'); const logo = values.get('logo'); if (premium?.size) await service.uploadBook(premium); const logoURL = logo?.size ? await service.upload(logo) : values.has('resetLogo') ? '' : brand.logo; await saveContent((site) => { Object.assign(site.book, { title: values.get('title').trim(), text: values.get('text').trim(), readOnline: values.has('readOnline'), cover }); Object.assign(site.brand, { footer: values.get('footer').trim(), contactEmail: values.get('contactEmail').trim(), logo: logoURL }); }); guard.saved(); dispatchEvent(new Event('sesion')); toast('Cambios publicados'); }); });
  return guard.stop;
};
export const mountMediaSources = async (box) => {
  const media = await loadMedia();
  render(box, html`<p class="bajada">Se leen solas varias veces al día. Si el sitio de una revista se cae, la app muestra el resumen en lugar de mandar a una página que no abre.</p><ul class="filas">${media.sources.map((source) => html`<li><div class="crece"><b>${source.name}</b><span>${source.items.length} notas · leída el ${formatDate(source.lastOkAt)}</span></div><span class="etiqueta ${source.status === 'ok' && 'oro'}">${source.status === 'ok' ? 'Al día' : 'Su sitio no responde'}</span><label class="ed-interruptor"><input type="checkbox" value="${source.id}" ${!state.site.hiddenSources.includes(source.id) && 'checked'}><span>Mostrar</span></label></li>`)}</ul>`);
  box.addEventListener('change', (event) => withBusy(event.target, async () => { const { value, checked } = event.target; try { await saveContent((site) => { site.hiddenSources = site.hiddenSources.filter((id) => id !== value); if (!checked) site.hiddenSources.push(value); }); } catch (error) { event.target.checked = !checked; throw error; } toast(checked ? 'La revista vuelve a mostrarse' : 'La revista quedó oculta'); }));
};
