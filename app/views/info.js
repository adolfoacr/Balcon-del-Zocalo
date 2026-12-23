// Contacto. Los textos legales están en legal.js.
import { html, $, render, withBusy, formValues } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { service, state } from '../store.js';
import { config } from '../config.js';
import { shortNotice } from './legal.js';

const TOPICS = { publicar: 'Quiero publicar mi investigación', comunidad: 'Reportar algo de la comunidad', cuenta: 'Mi cuenta o un pago', otro: 'Otro asunto' };
export const contactPage = {
  title: () => 'Contacto',
  render: ([topic]) => html`<div class="ancho pagina angosta"><header class="titulo"><h1>Contacto</h1><div class="bajada"><p>${topic === 'publicar' ? 'Cuéntanos de tu investigación o desarrollo y te respondemos por correo.' : 'Escríbenos y te respondemos por correo.'}</p></div></header><form class="formulario tarjeta-suelta"><label>Asunto<select name="topic">${Object.entries(TOPICS).map(([id, label]) => html`<option value="${id}" ${id === topic && 'selected'}>${label}</option>`)}</select></label><label>Nombre<input name="name" required minlength="2" maxlength="80" autocomplete="name" value="${state.account?.name ?? ''}"></label><label>Correo<input type="email" name="email" required maxlength="254" autocomplete="email" value="${service.user?.email ?? ''}"></label><label>Mensaje<textarea name="message" required minlength="10" maxlength="3000" rows="6"></textarea></label><div class="acciones"><button class="boton dorado">Enviar mensaje</button></div>${shortNotice('tu nombre, tu correo y tu mensaje para responderte')}</form><p class="suave">${state.site.brand.contactEmail && html`También puedes escribir a <a href="mailto:${state.site.brand.contactEmail}">${state.site.brand.contactEmail}</a>. `}Estamos en ${config.address}.</p></div>`,
  mount: (root) => $('form', root).addEventListener('submit', (event) => { event.preventDefault(); const form = event.target; withBusy($('.boton', form), async () => { const values = formValues(form); await service.rpc('send_contact', { p_topic: values.topic, p_name: values.name, p_email: values.email, p_message: values.message }); render(form, html`<p class="listo">${icon('listo')}Recibimos tu mensaje. Te responderemos a ${values.email}.</p>`); }); }),
};
