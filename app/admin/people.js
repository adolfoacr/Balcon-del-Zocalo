// Trabajos recibidos, moderación, personas, mensajes, administradores e historial.
import { html, $, render, element, linkAttributes, withBusy, toast, lines, timeAgo, formatDate, confirmDialog, openDialog, formValues, downloadFile, debounce } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { service, state } from '../store.js';
import { readSite } from '../model/site.js';
import { saveContent } from '../editor/draft.js';
import { loadInto, emptyState } from '../views/live.js';
import { KIND_LABEL, listenFiles, placeOf, showWorkPhotos } from '../views/community.js';

const STATUS = { received: 'Nuevo', reviewing: 'En revisión', selected: 'Elegido', declined: 'No elegido' };
const workRow = (work) => html`<li><button type="button" class="fila-abrir" data-id="${work.id}"><b>${work.title}</b><span>${KIND_LABEL[work.kind]} · ${work.author_name || 'Participante'} · ${timeAgo(work.created_at)} · ${placeOf(work)}</span></button><span class="etiqueta ${work.status === 'received' && 'oro'}">${STATUS[work.status]}</span></li>`;
export const mountWorksReview = (box) => {
  let waiting = []; let others = [];
  const load = () => loadInto(box, async () => { const [toApprove, recent] = await Promise.all([service.worksToApprove(), service.works(false)]); waiting = toApprove; others = recent.filter((work) => !waiting.some((item) => item.id === work.id)); }, () => (waiting.length || others.length ? html`<h2>Por aprobar</h2>${waiting.length ? html`<p class="suave">Nadie más los ve hasta que los apruebes. Ábrelos para leerlos completos.</p><ul class="filas">${waiting.map(workRow)}</ul>` : html`<p class="suave">No hay trabajos esperando.</p>`}${others.length > 0 && html`<h2>Los demás</h2><ul class="filas">${others.map(workRow)}</ul>`}` : emptyState('No hay trabajos todavía', 'Cuando alguien comparta el suyo, aparecerá aquí.')));
  box.addEventListener('click', (event) => { const id = event.target.closest('[data-id]')?.dataset.id; const work = [...waiting, ...others].find((item) => item.id === id); if (work) review(work, load); });
  load();
};
const isPhoto = (path) => /\.(jpe?g|png|webp)$/i.test(path);
// Aprobar es de cualquier administrador; la respuesta sobre el potencial del trabajo sigue siendo solo del chef.
const approvalForm = (work) => work.visibility === 'public' && work.approval && html`<form class="formulario" data-approval><h3>${work.approval === 'approved' ? 'Se ve en Comunidad' : work.approval === 'rejected' ? 'No se publicó' : '¿Se publica en Comunidad?'}</h3>${work.approval === 'rejected' && work.approval_note && html`<blockquote>${lines(work.approval_note)}</blockquote>`}
  ${work.approval !== 'rejected' && html`<label>Motivo si no se publica (opcional)<textarea name="note" rows="2" maxlength="500"></textarea><small>Lo lee solo su autor.</small></label>`}
  <div class="acciones">${work.approval !== 'approved' && html`<button class="boton dorado" value="approved">Aprobar y publicar</button>`}${work.approval !== 'rejected' && html`<button class="boton linea" value="rejected">${work.approval === 'approved' ? 'Retirar de Comunidad' : 'No publicar'}</button>`}</div></form>`;
const review = (work, done) => openDialog(html`<h2>${work.title}</h2><p class="tipo">${KIND_LABEL[work.kind]}</p><p class="suave">${work.author_name || 'Participante'} · ${formatDate(work.created_at)} · ${placeOf(work)}</p><h3>Motivación</h3><p>${lines(work.summary)}</p><h3>Contenido</h3><p>${lines(work.body)}</p>${work.reference_url && html`<p>Referencia: <a ${linkAttributes(work.reference_url)}>${work.reference_url}</a></p>`}
  ${work.attachment_paths?.filter(isPhoto).map((path) => html`<span class="foto trabajo-foto" data-work-photo="${path}"></span>`)}${work.attachment_paths?.length > 0 && html`<div class="acciones">${work.attachment_paths.map((path, index) => html`<button type="button" class="boton linea" data-file="${path}">Archivo ${index + 1}</button>`)}</div>`}
  ${approvalForm(work)}
  ${service.isChef ? html`<form class="formulario" data-answer><h3>Respuesta del chef</h3><label>Estado<select name="decision">${['reviewing', 'selected', 'declined'].map((id) => html`<option value="${id}" ${id === work.status && 'selected'}>${STATUS[id]}</option>`)}</select></label><label>Respuesta privada<textarea name="message" rows="4" maxlength="5000">${work.feedback}</textarea></label><div class="acciones"><button class="boton linea">Enviar respuesta</button><button type="button" class="enlace peligro" data-delete>Borrar trabajo</button></div></form>` : html`<p class="suave">Solo la cuenta asignada al chef puede responder. <button type="button" class="enlace peligro" data-delete>Borrar trabajo</button></p>`}`,
{ onOpen: (dialog, close) => {
  listenFiles(dialog); showWorkPhotos(dialog);
  $('[data-approval]', dialog)?.addEventListener('submit', (event) => { event.preventDefault(); const decision = event.submitter.value; const { note = '' } = formValues(event.target); withBusy(event.submitter, async () => { await service.rpc('admin_review_work', { p_id: work.id, p_decision: decision, p_note: note }); close(); toast(decision === 'approved' ? 'Trabajo publicado en Comunidad' : 'El trabajo no se ve en Comunidad'); done(); }); });
  $('[data-answer]', dialog)?.addEventListener('submit', (event) => { event.preventDefault(); const values = formValues(event.target); withBusy($('.boton', event.target), async () => { await service.rpc('review_work', { work_id: work.id, decision: values.decision, message: values.message }); close(); toast('Respuesta enviada'); done(); }); });
  $('[data-delete]', dialog).addEventListener('click', async () => { if (await confirmDialog('¿Borrar este trabajo?', 'No se puede recuperar.', 'Borrar')) withBusy(null, async () => { await service.deleteWork(work); close(); done(); }); });
} });
// Acceso de la portada del panel: solo aparece cuando hay algo que aprobar.
export const fillWorksShortcut = async (area) => {
  const total = (await service.worksToApprove().catch(() => [])).length; if (!total) return;
  $('.panel-atajos', area)?.prepend(element(html`<a href="#admin/trabajos"><b>${total} ${total === 1 ? 'trabajo por aprobar' : 'trabajos por aprobar'}</b><span>Nada se publica hasta que lo revises.</span></a>`));
};

const REASON = { ofensivo: 'Lenguaje ofensivo', acoso: 'Acoso', spam: 'Publicidad o engaño', peligroso: 'Consejo peligroso', otro: 'Otro' };
const KIND = { topic: 'Tema del foro', reply: 'Respuesta', review: 'Reseña', work: 'Trabajo' };
export const mountModeration = (box) => {
  const load = () => loadInto(box, () => service.rpc('admin_moderation'), ({ reports, words, suspended }) => html`<h2>Reportes</h2>${reports.length ? reports.map((report) => html`<article class="tarjeta-suelta reporte" data-kind="${report.kind}" data-id="${report.id}"><p class="suave">${KIND[report.kind]} de <b>${report.author_name}</b> · ${report.total} ${report.total === 1 ? 'reporte' : 'reportes'} · ${report.reasons.map((reason) => REASON[reason]).join(', ')}${report.hidden && ' · Oculto'}</p><p>${lines(report.content)}</p>${report.detail && html`<blockquote>${report.detail}</blockquote>`}<div class="acciones"><button type="button" class="boton linea" data-action="show">Está bien, dejarlo</button><button type="button" class="boton linea" data-action="hide">Ocultar</button><button type="button" class="enlace peligro" data-action="delete">Borrar</button><button type="button" class="enlace peligro" data-action="suspend">Suspender la cuenta</button></div></article>`) : html`<p class="suave">No hay reportes pendientes.</p>`}
    <h2>Palabras no permitidas</h2><p class="suave">El filtro reconoce acentos, letras repetidas y números en lugar de letras. Se aplica al foro, los trabajos y los nombres.</p><form class="linea-correo" data-word><label><span class="oculto-visual">Palabra</span><input name="word" required minlength="2" maxlength="40" placeholder="Agregar palabra"></label><button class="boton dorado">Agregar</button></form><details><summary>Ver lista (${words.length})</summary><div class="palabras">${words.map((word) => html`<button type="button" data-remove-word="${word}" aria-label="Quitar ${word}">${word} ✕</button>`)}</div></details>
    ${suspended.length > 0 && html`<h2>Cuentas suspendidas</h2><ul class="filas">${suspended.map((person) => html`<li><b class="crece">${person.name}</b><button type="button" class="enlace" data-unsuspend="${person.user_id}">Quitar suspensión</button></li>`)}</ul>`}`);
  box.addEventListener('click', async (event) => {
    const button = event.target.closest('button'); if (!button) return; const { action, removeWord, unsuspend } = button.dataset; const report = button.closest('[data-kind]');
    if (action) { if (action === 'suspend' && !await confirmDialog('¿Suspender esta cuenta?', 'Podrá leer, pero no publicar. Puedes quitar la suspensión cuando quieras.', 'Suspender')) return; if (action === 'delete' && !await confirmDialog('¿Borrar esta publicación?', 'No se puede recuperar.', 'Borrar')) return; withBusy(button, async () => { await service.rpc('admin_moderate', { p_kind: report.dataset.kind, p_id: report.dataset.id, p_action: action }); toast('Listo'); load(); }); }
    if (removeWord) withBusy(button, async () => { await service.rpc('admin_set_word', { p_word: removeWord, p_on: false }); load(); });
    if (unsuspend) withBusy(button, async () => { await service.rpc('admin_unsuspend', { p_user: unsuspend }); load(); });
  });
  box.addEventListener('submit', (event) => { event.preventDefault(); const { word } = formValues(event.target); withBusy($('.boton', event.target), async () => { await service.rpc('admin_set_word', { p_word: word, p_on: true }); toast('Palabra agregada'); load(); }); });
  load();
};

export const mountMembers = (box) => {
  render(box, html`<label class="buscador">${icon('buscar')}<span class="oculto-visual">Buscar por nombre o correo</span><input type="search" placeholder="Buscar por nombre o correo"></label><div data-list></div>`); const list = $('[data-list]', box); let query = '';
  const load = () => loadInto(list, () => service.rpc('admin_members', { p_search: query }), ({ total, items }) => html`<p class="suave">${total} cuentas.</p><ul class="filas">${items.map((person) => html`<li><div class="crece"><b>${person.name}</b><span>${person.email} · desde ${formatDate(person.created_at)}${!person.confirmed && ' · correo sin confirmar'}</span></div></li>`)}</ul>`);
  $('input', box).addEventListener('input', debounce((event) => { query = event.target.value; load(); }, 350));
  load();
};

const TOPIC = { publicar: 'Quiere publicar su investigación', comunidad: 'Comunidad', cuenta: 'Cuenta', otro: 'Otro asunto' };
export const mountInbox = (box) => {
  let data; const load = () => loadInto(box, async () => { data = await service.rpc('admin_inbox'); return data; }, ({ messages, newsletter }) => html`<div class="acciones"><button type="button" class="boton linea" data-export ${!newsletter.length && 'disabled'}>${icon('descargar')}Lista del boletín (${newsletter.length})</button></div>${messages.length ? messages.map((message) => html`<article class="tarjeta-suelta reporte" data-id="${message.id}"><p class="suave"><b>${TOPIC[message.topic]}</b> · ${message.name} · ${timeAgo(message.created_at)}${message.attended && ' · Atendido'}</p><p>${lines(message.message)}</p><div class="acciones"><a class="boton linea" href="mailto:${message.email}">Responder a ${message.email}</a><button type="button" class="enlace" data-attend>${message.attended ? 'Marcar pendiente' : 'Marcar atendido'}</button></div></article>`) : emptyState('No hay mensajes', 'Lo que envíen desde Contacto llega aquí.')}`);
  box.addEventListener('click', (event) => { if (event.target.closest('[data-export]')) downloadFile('boletin.csv', `\ufeffCorreo,Fecha\r\n${data.newsletter.map((item) => `${item.email},${formatDate(item.created_at)}`).join('\r\n')}`, 'text/csv'); const attend = event.target.closest('[data-attend]'); if (attend) { const message = data.messages.find((item) => String(item.id) === attend.closest('[data-id]').dataset.id); withBusy(attend, async () => { await service.rpc('admin_attend_message', { p_id: message.id, p_attended: !message.attended }); load(); }); } });
  load();
};

export const mountTeam = (box) => {
  if (!service.isOwner) { render(box, emptyState('Solo la cuenta propietaria administra al equipo', 'Pídele que agregue o quite administradores.')); return; }
  const load = () => loadInto(box, () => service.rpc('list_site_admins'), (admins) => html`<ul class="filas">${admins.map((admin) => html`<li data-email="${admin.email}"><div class="crece"><b>${admin.email}</b><span>${[admin.owner && 'Propietario', admin.chef && 'Chef que responde trabajos'].filter(Boolean).join(' · ') || 'Administrador'}</span></div>${!admin.chef && html`<button type="button" class="enlace" data-chef>Asignar como chef</button>`}${!admin.owner && html`<button type="button" class="enlace peligro" data-remove>Quitar</button>`}</li>`)}</ul><form class="linea-correo"><label><span class="oculto-visual">Correo</span><input type="email" name="email" required placeholder="Correo de una cuenta registrada"></label><button class="boton dorado">Agregar administrador</button></form>`);
  box.addEventListener('submit', (event) => { event.preventDefault(); const { email } = formValues(event.target); withBusy($('.boton', event.target), async () => { await service.rpc('set_site_admin', { account_email: email, enabled: true }); toast('Administrador agregado'); load(); }); });
  box.addEventListener('click', async (event) => { const email = event.target.closest('[data-email]')?.dataset.email; if (event.target.closest('[data-remove]') && await confirmDialog('¿Quitar a este administrador?', `${email} dejará de editar la app.`, 'Quitar')) withBusy(null, async () => { await service.rpc('set_site_admin', { account_email: email, enabled: false }); load(); }); if (event.target.closest('[data-chef]')) withBusy(event.target, async () => { await service.rpc('set_site_chef', { account_email: email }); toast('Chef asignado'); load(); }); });
  load();
};

export const mountHistory = (box) => {
  let versions = []; const load = () => loadInto(box, async () => { versions = await service.history(); }, () => (versions.length ? html`<p class="bajada">Cada publicación queda guardada. Volver a una versión anterior la publica de nuevo.</p><ul class="filas">${versions.map((version) => html`<li><div class="crece"><b>Versión ${version.revision}</b><span>${new Date(version.created_at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}</span></div>${version.revision === state.revision ? html`<span class="etiqueta oro">Publicada</span>` : html`<button type="button" class="boton linea" data-version="${version.revision}">Volver a esta</button>`}</li>`)}</ul>` : emptyState('Todavía no hay versiones', 'La primera aparece cuando publiques un cambio.')));
  box.addEventListener('click', async (event) => { const button = event.target.closest('[data-version]'); if (!button) return; if (!await confirmDialog(`¿Volver a la versión ${button.dataset.version}?`, 'Se publica de inmediato para todos. La versión actual también queda en el historial.', 'Publicar esta versión', { danger: false })) return; withBusy(button, async () => { const previous = readSite(versions.find((version) => String(version.revision) === button.dataset.version).document); await saveContent((site) => { Object.keys(site).forEach((key) => delete site[key]); Object.assign(site, structuredClone(previous)); }); toast('Versión publicada'); dispatchEvent(new Event('sesion')); }); });
  load();
};
