// Comunidad: trabajos compartidos, foro y envío de trabajos.
import { html, $, $$, render, lines, timeAgo, formatDate, withBusy, toast, formValues, openDialog, linkAttributes, confirmDialog } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { compressImage, photo } from '../lib/image.js';
import { service, state, home, exampleWorks } from '../store.js';
import { localFirst, workCloseness } from '../model/places.js';
import { PENDING_ACTIVATION, toServiceError } from '../services/errors.js';
import { loadInto, nextPage, EMPTY_LIST, requireAccount, emptyState, mountReviews, topicRow, openContentMenu, checkLanguage, nearNote, TOPIC_CATEGORIES } from './live.js';

export const KIND_LABEL = { research: 'Investigación', development: 'Receta' };
const TABS = [['trabajos', 'Trabajos', '#comunidad'], ['foro', 'Foro', '#comunidad/foro'], ['comparte', 'Comparte tu trabajo', '#comunidad/comparte'], ['resenas', 'Reseñas', '#comunidad/resenas']];

export const mountCommunity = (box, context) => {
  const [tab = 'trabajos', detail] = context.params;
  const active = TABS.some(([id]) => id === tab) ? tab : 'trabajos';
  render(box, html`<nav class="pestanas" aria-label="Comunidad">${TABS.map(([id, label, link]) => html`<a href="${link}" ${id === active && 'aria-current="page"'}>${label}</a>`)}</nav><div data-tab></div>`);
  const tabs = $('.pestanas', box); const current = $('[aria-current]', tabs); tabs.scrollLeft = current.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - current.offsetWidth) / 2; // en teléfono la última pestaña queda fuera de la vista
  const content = $('[data-tab]', box);
  if (active === 'foro') { if (detail === 'nuevo') mountNewTopic(content); else if (detail) mountThread(content, detail); else mountForum(content); } else if (active === 'comparte') mountShare(content); else if (active === 'resenas') { render(content, html`<div data-live></div>`); mountReviews(content, {}, context); } else mountWorks(content);
};

// ───── Trabajos ─────
const FILTERS = [['recent', 'Recientes'], ['popular', 'Más gustados'], ['liked', 'Me gustan'], ['saved', 'Guardados']];
const firstPhoto = (work) => (work.attachment_paths ?? []).find((path) => /\.(jpe?g|png|webp)$/i.test(path));
// Las fotos que manda la gente son privadas: cada una se pide con un enlace temporal; si no llega, la tarjeta queda sin foto.
export const showWorkPhotos = (list) => $$('[data-work-photo]', list).forEach(async (frame) => {
  try { frame.append(Object.assign(new Image(), { src: await service.workFile(frame.dataset.workPhoto), alt: '' })); } catch { frame.hidden = true; }
});
const workCard = (work) => html`<article class="trabajo" data-work="${work.id}"><div class="autor"><b>${work.author_name}</b><span>${timeAgo(work.created_at)}</span>${work.selected && html`<span class="fijo">Elegido por el laboratorio</span>`}<button type="button" class="redondo chico" data-menu aria-label="Opciones de ${work.title}">${icon('mas')}</button></div>
  <button type="button" class="trabajo-abrir" data-open>${firstPhoto(work) && html`<span class="foto" data-work-photo="${firstPhoto(work)}"></span>`}<h3 class="cartel">${work.title}</h3><p class="tipo">${KIND_LABEL[work.kind]}</p>${nearNote(workCloseness(home(), work))}<p>${work.summary}</p></button>
  <div class="trabajo-pie"><button type="button" data-mark="like" aria-pressed="${work.liked}" aria-label="Me gusta">${icon('corazon')}<span>${work.likes || ''}</span></button><button type="button" data-mark="save" aria-pressed="${work.saved}" aria-label="Guardar">${icon('guardar')}</button></div></article>`;
const exampleCard = (work) => html`<article class="trabajo" data-example="${work.id}"><div class="autor"><b>${work.author_name}</b><span class="por-confirmar">Ejemplo</span>${service.isAdmin && html`<button type="button" class="redondo chico" data-remove-example aria-label="Quitar ${work.title} de la galería">${icon('basura')}</button>`}</div>
  <button type="button" class="trabajo-abrir" data-open-example>${photo(work.image)}<h3 class="cartel">${work.title}</h3><p class="tipo">${KIND_LABEL[work.kind]}</p><p>${work.summary}</p></button></article>`;
const openExample = (work) => openDialog(html`<h2>${work.title}</h2><p class="tipo">${KIND_LABEL[work.kind]}</p><p class="suave">Proyecto de ejemplo: la autoría, las cifras y la foto son ilustrativas.</p>${photo(work.image, { className: 'ejemplo-foto' })}<p>${work.summary}</p>${work.sections.map((part) => html`<h3>${part.title}</h3><p>${part.text}</p>`)}`);
const removeExample = async (work, afterwards) => {
  if (!await confirmDialog('¿Quitar este ejemplo?', `«${work.title}» dejará de verse en la galería.`, 'Quitar')) return;
  await withBusy(null, async () => { const { saveContent } = await import('../editor/draft.js'); await saveContent((site) => { site.hiddenWorks = [...(site.hiddenWorks ?? []), work.id]; }); toast('Ejemplo quitado'); afterwards(); });
};
const mountWorks = (box) => {
  let filter = 'recent'; let kind = null; let works = EMPTY_LIST; let examples = [];
  render(box, html`<div class="barra-filtros"><div class="chips" role="group" aria-label="Orden">${FILTERS.map(([id, label]) => html`<button type="button" class="chip" data-filter="${id}" aria-pressed="${id === filter}">${label}</button>`)}</div><div class="chips" role="group" aria-label="Tipo">${[['', 'Todo'], ['research', 'Investigación'], ['development', 'Recetas']].map(([id, label]) => html`<button type="button" class="chip" data-kind="${id}" aria-pressed="${!id}">${label}</button>`)}</div></div><div data-list></div>`);
  const list = $('[data-list]', box);
  const fetchPage = async ({ take, skip }) => {
    try { return await service.rpc('community_works', { p_filter: filter, p_kind: kind, p_take: take, p_skip: skip }); } catch (error) {
      if (error.code !== PENDING_ACTIVATION || filter !== 'recent') throw error;
      return (await service.rpc('public_works', { take, skip })).filter((work) => !kind || work.kind === kind); // base sin actualizar
    }
  };
  const view = () => { const visible = works.items.filter((work) => !(state.site.hiddenWorks ?? []).includes(work.id)); return visible.length || examples.length ? html`<div class="trabajos">${visible.map(workCard)}${examples.map(exampleCard)}</div>${works.hasMore && html`<p class="acciones"><button type="button" class="boton linea" data-more>Ver más</button></p>`}` : filter === 'liked' || filter === 'saved' ? emptyState(filter === 'liked' ? 'Aún no marcas trabajos' : 'Aún no guardas trabajos', 'Usa los iconos de cada trabajo para encontrarlos aquí.') : emptyState('Todavía no hay trabajos públicos', 'Comparte el tuyo y abre la conversación.', html`<a class="boton dorado" href="#comunidad/comparte">Compartir mi trabajo</a>`); };
  const findExamples = async () => (['recent', 'popular'].includes(filter) ? (await exampleWorks()).filter((work) => !kind || work.kind === kind) : []);
  const firstPage = async () => { const samples = await findExamples(); return [samples, await nextPage(EMPTY_LIST, fetchPage).catch((error) => { if (error.code === PENDING_ACTIVATION && samples.length) return EMPTY_LIST; throw error; })]; };
  const load = async () => { if (await loadInto(list, firstPage, ([samples, first]) => { examples = samples; works = filter === 'recent' ? { ...first, items: localFirst(first.items, (work) => workCloseness(home(), work)) } : first; return view(); })) showWorkPhotos(list); };
  const loadMore = async () => { const before = works; const longer = await nextPage(before, fetchPage); if (works !== before) return; works = longer; render(list, view()); showWorkPhotos(list); }; // si mientras tanto se cambió de filtro, ya no toca
  // Se marca al instante; si no se pudo guardar, vuelve a como estaba.
  const drawMark = (button, work, key) => { button.setAttribute('aria-pressed', work[key]); if (key === 'liked') $('span', button).textContent = work.likes || ''; };
  const flipMark = (button, work, key) => { work[key] = !work[key]; if (key === 'liked') work.likes += work.liked ? 1 : -1; drawMark(button, work, key); };
  box.addEventListener('click', async (event) => {
    const chip = event.target.closest('[data-filter],[data-kind]');
    if (chip) {
      if (['liked', 'saved'].includes(chip.dataset.filter) && !await requireAccount('Tus me gusta y guardados viven en tu cuenta.')) return;
      if (chip.dataset.filter) filter = chip.dataset.filter; else kind = chip.dataset.kind || null;
      $$(chip.dataset.filter ? '[data-filter]' : '[data-kind]', box).forEach((item) => item.setAttribute('aria-pressed', item === chip)); load(); return;
    }
    if (event.target.closest('[data-more]')) { await withBusy(event.target, loadMore); return; }
    const example = examples.find((item) => item.id === event.target.closest('[data-example]')?.dataset.example);
    if (example) { if (event.target.closest('[data-remove-example]')) removeExample(example, load); else if (event.target.closest('[data-open-example]')) openExample(example); return; }
    const card = event.target.closest('[data-work]'); if (!card) return; const work = works.items.find((item) => item.id === card.dataset.work); const mark = event.target.closest('[data-mark]');
    if (event.target.closest('[data-menu]')) openContentMenu('work', work, load);
    else if (mark) {
      if (!await requireAccount('Crea tu cuenta para marcar y guardar trabajos.')) return;
      const key = mark.dataset.mark === 'like' ? 'liked' : 'saved';
      withBusy(mark, async () => { flipMark(mark, work, key); try { await service.rpc('set_mark', { p_kind: 'work', p_id: work.id, p_mark: mark.dataset.mark, p_on: work[key] }); } catch (error) { flipMark(mark, work, key); throw error; } });
    } else if (event.target.closest('[data-open]')) openWork(work);
  });
  load();
};
const fileLinks = (paths) => (paths?.length ? html`<div class="acciones">${paths.map((path, index) => html`<button type="button" class="boton linea" data-file="${path}">${icon('descargar')}Archivo ${index + 1}</button>`)}</div>` : '');
export const listenFiles = (root) => root.addEventListener('click', (event) => { const file = event.target.closest('[data-file]'); if (file) withBusy(file, async () => { open(await service.workFile(file.dataset.file), '_blank', 'noopener'); }); });
const openWork = (work) => openDialog(html`<h2>${work.title}</h2><p class="tipo">${KIND_LABEL[work.kind]}</p><p class="suave">${work.author_name} · ${formatDate(work.created_at)}</p><h3>Motivación</h3><p>${lines(work.summary)}</p><h3>${work.kind === 'development' ? 'Receta' : 'Desarrollo del trabajo'}</h3><p>${lines(work.body)}</p>${work.reference_url && html`<p><a ${linkAttributes(work.reference_url)}>Referencia${icon('externo')}</a></p>`}${fileLinks(work.attachment_paths)}`, { onOpen: listenFiles });

// ───── Foro ─────
const mountForum = (box) => {
  let category = null; let topics = EMPTY_LIST;
  render(box, html`<div class="barra-filtros"><a class="boton dorado" href="#comunidad/foro/nuevo">${icon('agregar')}Abrir un tema</a><div class="chips" role="group" aria-label="Temas">${[['', 'Todos'], ...Object.entries(TOPIC_CATEGORIES)].map(([id, label]) => html`<button type="button" class="chip" data-category="${id}" aria-pressed="${!id}">${label}</button>`)}</div></div><div data-list></div><p class="suave">Al participar, aceptas las <a href="#normas">normas de la comunidad</a>.</p>`);
  const list = $('[data-list]', box); const fetchPage = ({ take, skip }) => service.rpc('forum_list', { p_category: category, p_take: take, p_skip: skip });
  const view = () => (topics.items.length ? html`<div class="temas">${topics.items.map(topicRow)}</div>${topics.hasMore && html`<p class="acciones"><button type="button" class="boton linea" data-more>Ver más temas</button></p>`}` : emptyState('No hay temas aquí todavía', 'Abre el primero: una duda, una técnica o una prueba que salió mal.'));
  const load = () => loadInto(list, () => nextPage(EMPTY_LIST, fetchPage), (first) => { topics = first; return view(); });
  const loadMore = async () => { const before = topics; const longer = await nextPage(before, fetchPage); if (topics !== before) return; topics = longer; render(list, view()); };
  box.addEventListener('click', (event) => { const chip = event.target.closest('[data-category]'); if (chip) { category = chip.dataset.category || null; $$('[data-category]', box).forEach((item) => item.setAttribute('aria-pressed', item === chip)); load(); } if (event.target.closest('[data-more]')) withBusy(event.target, loadMore); });
  load();
};
const mountNewTopic = (box) => {
  render(box, html`<a class="volver" href="#comunidad/foro">${icon('atras')}Foro</a><form class="formulario tarjeta-suelta"><h2>Abre un tema</h2><label>Título<input name="title" required minlength="4" maxlength="120" placeholder="¿Qué quieres preguntar o contar?"></label><label>Categoría<select name="category">${Object.entries(TOPIC_CATEGORIES).map(([id, label]) => html`<option value="${id}">${label}</option>`)}</select></label><label>Mensaje<textarea name="body" required minlength="5" maxlength="4000" rows="7"></textarea></label><div class="acciones"><button class="boton dorado">Publicar tema</button></div><p class="suave">Evita dar datos personales. <a href="#normas">Normas de la comunidad</a>.</p></form>`);
  $('form', box).addEventListener('submit', async (event) => { event.preventDefault(); const form = event.target; const values = formValues(form); if (!checkLanguage(`${values.title} . ${values.body}`)) return; if (!await requireAccount('Para escribir en el foro necesitas una cuenta. Es gratis.')) return; withBusy($('.boton', form), async () => { const id = await service.rpc('forum_post_topic', { p_title: values.title, p_body: values.body, p_category: values.category }); toast('Tema publicado'); location.hash = `#comunidad/foro/${id}`; }); });
};
const post = (item, kind) => html`<article class="mensaje ${item.hidden && 'oculto'}" data-post="${item.id}" data-kind="${kind}"><div class="autor"><b>${item.author_name}</b><span>${timeAgo(item.created_at)}</span>${item.hidden && html`<span class="por-confirmar">Oculto</span>`}<button type="button" class="redondo chico" data-menu aria-label="Opciones del mensaje">${icon('mas')}</button></div>${kind === 'topic' && html`<h2>${item.title}</h2>`}<p>${lines(item.body)}</p></article>`;
// El servidor entrega hasta cien respuestas por vez.
const REPLIES = 100;
const fetchThread = async (id) => {
  const topic = await service.rpc('forum_thread', { p_topic: id, p_take: REPLIES }); let part = topic.replies;
  while (part.length === REPLIES) { part = (await service.rpc('forum_thread', { p_topic: id, p_take: REPLIES, p_skip: topic.replies.length })).replies; topic.replies.push(...part); }
  return topic;
};
const mountThread = (box, id) => {
  let topic;
  const load = () => loadInto(box, async () => { topic = await fetchThread(id); }, () => html`<a class="volver" href="#comunidad/foro">${icon('atras')}Foro</a>${post(topic, 'topic')}<h3 class="cuantas">${topic.replies.length === 1 ? '1 respuesta' : `${topic.replies.length} respuestas`}</h3>${topic.replies.map((reply) => post(reply, 'reply'))}${topic.locked ? html`<p class="suave">${icon('candado')} Este tema está cerrado.</p>` : html`<form class="formulario responder"><label>Tu respuesta<textarea name="body" required minlength="2" maxlength="2000" rows="3"></textarea></label><button class="boton dorado">Responder</button></form>`}`);
  box.addEventListener('click', (event) => { const menu = event.target.closest('[data-menu]'); if (!menu) return; const { post: postId, kind } = menu.closest('[data-post]').dataset; openContentMenu(kind, kind === 'topic' ? topic : topic.replies.find((reply) => reply.id === postId), (action) => { if (kind === 'topic' && ['delete', 'block'].includes(action)) location.hash = '#comunidad/foro'; else load(); }); });
  box.addEventListener('submit', async (event) => { event.preventDefault(); const form = event.target; const { body } = formValues(form); if (!checkLanguage(body) || !await requireAccount('Para responder necesitas una cuenta. Es gratis.')) return; withBusy($('.boton', form), async () => { await service.rpc('forum_post_reply', { p_topic: id, p_body: body }); toast('Respuesta publicada'); await load(); box.lastElementChild?.scrollIntoView({ block: 'end' }); }); });
  load();
};

// ───── Comparte tu trabajo ─────
const STATUS = { received: 'Recibido', reviewing: 'En revisión', selected: 'Elegido por el laboratorio', declined: 'No elegido esta vez' };
// Dónde se ve un trabajo. Sin `approval` (base sin actualizar), lo público se publica al enviarlo.
export const placeOf = (work) => (work.visibility !== 'public' ? 'Privado' : work.hidden ? 'Oculto por reportes' : { pending: 'Espera aprobación', rejected: 'No publicado' }[work.approval] ?? 'Publicado');
const DRAFT = 'balcon-trabajo';
const mountShare = (box) => {
  const draft = (() => { try { return JSON.parse(localStorage.getItem(DRAFT)) ?? {}; } catch { return {}; } })();
  render(box, html`<div class="dos-columnas"><form class="formulario tarjeta-suelta"><h2>Comparte tu trabajo</h2>
    <fieldset class="interruptor"><legend>¿Qué compartes?</legend><label><input type="radio" name="kind" value="development" ${draft.kind !== 'research' && 'checked'}>Receta</label><label><input type="radio" name="kind" value="research" ${draft.kind === 'research' && 'checked'}>Investigación</label></fieldset>
    <label>Título<input name="title" required minlength="3" maxlength="160" value="${draft.title ?? ''}"></label>
    <label>Motivación<textarea name="summary" required minlength="20" maxlength="1500" rows="3" placeholder="¿Qué te llevó a hacerlo?">${draft.summary ?? ''}</textarea><small>Mínimo 20 letras.</small></label>
    <label><span data-body-label>Receta</span><textarea name="body" required minlength="50" maxlength="20000" rows="8" placeholder="Ingredientes, pasos, tiempos y resultados.">${draft.body ?? ''}</textarea><small>Mínimo 50 letras.</small></label>
    <label>Enlace de referencia (opcional)<input name="reference" type="url" maxlength="2000" pattern="https://.*" placeholder="https://" value="${draft.reference ?? ''}"></label>
    <label>Archivos (opcional)<input name="files" type="file" multiple accept="image/*,application/pdf,.docx"><small>Hasta tres: fotos, PDF o Word de 10 MB.</small></label>
    <fieldset class="opciones"><legend>¿Quién puede verlo?</legend><label><input type="radio" name="visibility" value="public" checked>Cualquier persona, cuando el equipo lo apruebe</label><label><input type="radio" name="visibility" value="private">Solo el laboratorio</label></fieldset>
    <div class="acciones"><button class="boton dorado">Enviar mi trabajo</button></div><p class="suave">Puedes enviar hasta 3 trabajos al día y 10 cada 30 días, con un máximo de 3 esperando aprobación. <a href="#normas">Normas de la comunidad</a>.</p></form>
    <aside><h2>Cómo funciona</h2><ol class="pasos-cortos"><li><b>Compartes</b><span>Cuentas tu propuesta con su proceso y sus pruebas.</span></li><li><b>El equipo la aprueba</b><span>Si cumple las normas, aparece en Comunidad. Antes de eso nadie más la ve.</span></li><li><b>Checo la revisa</b><span>El laboratorio valora su potencial.</span></li><li><b>Recibes respuesta</b><span>La lees aquí, en privado.</span></li></ol><h2>Mis trabajos</h2><div data-mine>${service.user ? '' : html`<p class="suave">Entra con tu cuenta para ver aquí lo que envíes y la respuesta del chef Checo.</p>`}</div></aside></div>`);
  const form = $('form', box); const mine = $('[data-mine]', box);
  const relabel = () => { $('[data-body-label]', form).textContent = form.elements.kind.value === 'research' ? 'Investigación' : 'Receta'; };
  const save = () => { const { files, ...values } = formValues(form); localStorage.setItem(DRAFT, JSON.stringify(values)); };
  form.addEventListener('input', () => { relabel(); save(); }); relabel();
  let works = [];
  const loadMine = () => service.user && loadInto(mine, async () => { works = await service.works(true); }, () => (works.length ? html`<ul class="mis-trabajos">${works.map((work) => html`<li data-id="${work.id}"><b>${work.title}</b><span>${placeOf(work)} · ${STATUS[work.status]}</span>${work.visibility === 'public' && work.approval === 'rejected' && html`<blockquote>${work.approval_note ? lines(work.approval_note) : 'No cumple las normas de la comunidad.'}</blockquote>`}${work.feedback && html`<blockquote>${lines(work.feedback)}</blockquote>`}<div class="acciones">${work.approval !== 'rejected' && html`<button type="button" class="enlace" data-visibility>${work.visibility === 'public' ? 'Hacer privado' : 'Pedir que se publique'}</button>`}<button type="button" class="enlace" data-delete>Borrar</button></div></li>`)}</ul>` : html`<p class="suave">Todavía no envías ninguno.</p>`), 1);
  mine.addEventListener('click', (event) => { const row = event.target.closest('[data-id]'); const work = works.find((item) => item.id === row?.dataset.id); if (event.target.closest('[data-visibility]')) withBusy(event.target, async () => { await service.rpc('set_work_visibility', { work_id: work.id, work_visibility: work.visibility === 'public' ? 'private' : 'public' }); if (work.visibility !== 'public') toast(work.approval === 'pending' ? 'Aparecerá en Comunidad cuando el equipo lo apruebe' : 'Tu trabajo ya se ve en Comunidad'); loadMine(); }); if (event.target.closest('[data-delete]')) confirmDialog('¿Borrar este trabajo?', 'Se borra para todos y no se puede recuperar.', 'Borrar').then((yes) => yes && withBusy(null, async () => { await service.deleteWork(work); loadMine(); })); });
  form.addEventListener('submit', async (event) => {
    event.preventDefault(); const values = formValues(form); const files = [...form.elements.files.files];
    if (files.length > 3) { toast('Puedes adjuntar hasta tres archivos.', 'error'); return; }
    if (!checkLanguage(`${values.title} ${values.summary} ${values.body}`)) return;
    if (!await requireAccount('Tu trabajo queda ligado a tu cuenta para que recibas la respuesta. Lo que escribiste se conserva.')) return;
    withBusy($('.boton', form), async () => {
      const isPublic = values.visibility === 'public';
      const limit = await service.rpc('work_quota', { p_public: isPublic }).catch((error) => { if (error.code === PENDING_ACTIVATION) return null; throw error; });
      if (limit) throw toServiceError(400, { message: limit });
      const attachments = [];
      try {
        for (const file of files) attachments.push(await service.uploadWork(file.type.startsWith('image/') ? await compressImage(file) : file));
        await service.rpc('submit_work_with_visibility', { work_title: values.title, work_kind: values.kind, work_summary: values.summary, work_body: values.body, work_reference: values.reference, work_attachments: attachments, work_visibility: values.visibility });
      } catch (error) { if (error.code !== 'sin_conexion') await service.deleteWorkFiles(attachments); throw error; } // sin conexión no se sabe si llegó: no se borran
      localStorage.removeItem(DRAFT); toast(isPublic ? 'Recibimos tu trabajo. Aparecerá en Comunidad cuando el equipo lo apruebe.' : 'Recibimos tu trabajo. ¡Gracias por compartirlo!'); mountShare(box);
    });
  });
  loadMine();
};
