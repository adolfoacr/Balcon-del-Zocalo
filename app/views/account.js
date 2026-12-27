// Mi cuenta: entrar, registrarse, recuperar contraseña, suscripción, avisos y borrado de cuenta.
import { html, $, render, withBusy, toast, formValues, formatDate, timeAgo, money, openDialog, lines } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { service, state, loadAccount } from '../store.js';
import { config } from '../config.js';
import { accessEnd } from '../model/access.js';
import { checkLanguage, loadInto, skeleton } from './live.js';
import { manageApple } from '../services/apple.js';
import { restorePurchases } from './plans.js';
import { shortNotice } from './legal.js';
import { mountMyOrders } from './tienda.js';

const MIN_PASSWORD = 12;
const passwordField = (name, label, autocomplete, hint = '') => html`<label>${label}<span class="campo-clave"><input type="password" name="${name}" required minlength="${autocomplete === 'new-password' ? MIN_PASSWORD : 1}" maxlength="128" autocomplete="${autocomplete}"><button type="button" data-reveal aria-label="Mostrar contraseña">${icon('ojo')}</button></span>${hint && html`<small>${hint}</small>`}</label>`;
const emailField = html`<label>Correo<input type="email" name="email" required maxlength="254" autocomplete="email" inputmode="email"></label>`;
const FORMS = {
  entrar: () => html`<h1>Entra a tu cuenta</h1><form class="formulario" data-form="login">${emailField}${passwordField('password', 'Contraseña', 'current-password')}<div class="acciones"><button class="boton dorado">Entrar</button></div></form><p><a href="#cuenta/recuperar">Olvidé mi contraseña</a></p><p>¿Es tu primera vez? <a href="#cuenta/crear">Crea tu cuenta gratis</a></p>`,
  crear: () => html`<h1>Crea tu cuenta</h1><p class="suave">Sirve para escribir en el foro, dejar reseñas y guardar recetas.</p><form class="formulario" data-form="register"><label>Nombre que verán los demás<input name="name" required minlength="2" maxlength="60" autocomplete="nickname"></label>${emailField}${passwordField('password', 'Contraseña', 'new-password', 'Al menos 12 caracteres.')}<label class="casilla"><input type="checkbox" required><span>Acepto los <a href="#terminos">términos</a>, las <a href="#normas">normas de la comunidad</a> y el <a href="#privacidad">aviso de privacidad</a>.</span></label><div class="acciones"><button class="boton dorado">Crear mi cuenta</button></div>${shortNotice('tu nombre y tu correo para crear tu cuenta, mostrar lo que publiques y activar tus compras')}</form><p>¿Ya tienes cuenta? <a href="#cuenta">Entra aquí</a></p>`,
  recuperar: () => html`<h1>Recupera tu acceso</h1><p class="suave">Te enviaremos un enlace para elegir una contraseña nueva.</p><form class="formulario" data-form="recover">${emailField}<div class="acciones"><button class="boton dorado">Enviar enlace</button></div></form><p><a href="#cuenta">Volver a entrar</a></p>`,
};
const goBack = () => { const target = sessionStorage.getItem('balcon-volver'); sessionStorage.removeItem('balcon-volver'); location.hash = target && !target.startsWith('#cuenta') ? target : '#cuenta'; };

const SOURCE = { stripe: 'Pago en línea', apple: 'App Store', regalo: 'Regalo', admin: 'Cortesía del equipo' };
const accessRow = (item) => html`<li><b>${item.product_id === 'suscripcion' ? 'Suscripción' : item.product_id === 'libro-pdf' ? 'Libro en PDF' : item.product_id}</b><span>${SOURCE[item.source]} · ${item.expires_at ? (item.renews ? `Se renueva el ${formatDate(accessEnd(item))}` : `Hasta el ${formatDate(accessEnd(item))}`) : 'Para siempre'}</span></li>`;
// Cada suscripción se cancela donde se contrató: así lo exigen Apple y Stripe.
const APPLE_SUBSCRIPTIONS = 'https://apps.apple.com/account/subscriptions';
const subscriptionActions = (account) => {
  const renewing = account.access.filter((item) => item.product_id === 'suscripcion'); const fromApple = renewing.some((item) => item.source === 'apple');
  if (config.features.apple) return html`${renewing.some((item) => item.source === 'stripe') && html`<p class="suave">Contrataste tu suscripción en la web y se administra desde ahí.</p>`}<div class="acciones">${!account.subscribed && html`<a class="boton dorado" href="#planes">Ver planes</a>`}${fromApple && html`<button type="button" class="boton linea" data-apple-manage>Administrar suscripción</button>`}<button type="button" class="boton linea" data-restore>Restaurar compras</button></div>`;
  if (!config.features.stripe) return '';
  return html`${fromApple && html`<p class="suave">Contrataste tu suscripción en el iPhone. Se cancela en <a href="${APPLE_SUBSCRIPTIONS}" target="_blank" rel="noopener">tu cuenta de Apple</a>.</p>`}<div class="acciones">${!account.subscribed && html`<a class="boton dorado" href="#planes">Ver planes</a>`}${account.access.some((item) => item.source === 'stripe') && html`<button type="button" class="boton linea" data-portal>Administrar pagos</button>`}<a class="boton linea" href="#canjear">Canjear un regalo</a></div>`;
};
const profile = (account) => html`<header class="titulo"><h1>Hola, ${account.name}</h1><div class="bajada"><p>${service.user.email}</p></div></header>
  ${account.suspended && html`<p class="error">Tu cuenta está suspendida y no puede publicar. <a href="#contacto/cuenta">Escríbenos</a> si crees que es un error.</p>`}
  <div class="cuenta">${service.isAdmin && html`<section class="tarjeta-suelta destacada"><h2>Administración</h2><p>Edita la app, crea ofertas y cuida la comunidad.</p><div class="acciones"><a class="boton dorado" href="#admin">Abrir el panel</a></div></section>`}
  <section class="tarjeta-suelta"><h2>Mi suscripción</h2>${account.access.length ? html`<ul class="accesos">${account.access.map(accessRow)}</ul>` : html`<p class="suave">Tienes la cuenta gratuita.</p>`}${account.discounts.map((item) => html`<p class="regalo-linea">${icon('regalo')}${item.name}: ${item.benefit === 'porcentaje' ? `${item.amount} %` : money(item.amount)} de descuento en tu próximo pago</p>`)}
    ${subscriptionActions(account)}</section>
  <section class="tarjeta-suelta" data-orders hidden></section>
  <section class="tarjeta-suelta"><h2>Avisos</h2><div data-notices></div></section>
  <section class="tarjeta-suelta"><h2>Mis datos</h2><form class="formulario" data-form="name"><label>Nombre que verán los demás<input name="name" value="${account.name}" required minlength="2" maxlength="60"></label><div class="acciones"><button class="boton linea">Guardar nombre</button></div></form><div data-blocks></div></section>
  <section class="tarjeta-suelta"><h2>Sesión</h2><div class="acciones"><button type="button" class="boton linea" data-logout>${icon('salir')}Cerrar sesión</button><button type="button" class="enlace peligro" data-delete-account>Borrar mi cuenta</button></div></section></div>`;

// Al abrir la app la sesión se conoce antes que los datos de la cuenta. main.js vuelve a dibujar cuando llegan.
const isLoading = (view) => Boolean(service.user) && !state.account && view !== 'nueva-clave';
export const accountPage = {
  title: () => 'Mi cuenta',
  render: ([view]) => {
    if (isLoading(view)) return html`<div class="ancho pagina">${skeleton()}</div>`;
    const messages = html`${service.notice && html`<p class="listo">${icon('listo')}${service.notice}</p>`}${service.issue && html`<p class="error">${service.issue}</p>`}`;
    if (view === 'nueva-clave' && service.user) return html`<div class="ancho pagina angosta">${messages}<h1>Elige tu nueva contraseña</h1><form class="formulario" data-form="password">${passwordField('password', 'Contraseña nueva', 'new-password', 'Al menos 12 caracteres.')}<div class="acciones"><button class="boton dorado">Guardar contraseña</button></div></form></div>`;
    if (!service.user) return html`<div class="ancho pagina angosta">${messages}${(FORMS[view] ?? FORMS.entrar)()}</div>`;
    return html`<div class="ancho pagina">${messages}${view === 'pago-listo' && html`<p class="listo">${icon('listo')}Recibimos tu pago. Tu acceso se activa en unos segundos.</p>`}${profile(state.account)}</div>`;
  },
  mount: (root, [view]) => {
    if (isLoading(view)) return;
    if (view === 'pago-listo' && service.user) setTimeout(async () => { await loadAccount(); if (location.hash === '#cuenta/pago-listo') history.replaceState(null, '', '#cuenta'); dispatchEvent(new Event('hashchange')); }, 4000);
    root.addEventListener('click', (event) => {
      const reveal = event.target.closest('[data-reveal]'); if (reveal) { const input = reveal.previousElementSibling; input.type = input.type === 'password' ? 'text' : 'password'; }
      if (event.target.closest('[data-logout]')) withBusy(event.target.closest('button'), async () => { await service.logout(); state.account = null; location.hash = '#inicio'; dispatchEvent(new Event('sesion')); });
      if (event.target.closest('[data-portal]')) withBusy(event.target.closest('button'), async () => { const { url } = await service.pay('portal'); if (url) location.assign(url); });
      if (event.target.closest('[data-apple-manage]')) withBusy(event.target.closest('button'), manageApple);
      if (event.target.closest('[data-restore]')) withBusy(event.target.closest('button'), restorePurchases);
      if (event.target.closest('[data-delete-account]')) deleteAccount();
      const unblock = event.target.closest('[data-unblock]'); if (unblock) withBusy(unblock, async () => { await service.rpc('unblock_author', { p_block: unblock.dataset.unblock }); unblock.closest('li').remove(); });
    });
    root.addEventListener('submit', (event) => { event.preventDefault(); const form = event.target; service.notice = ''; service.issue = ''; withBusy($('.boton', form), () => SUBMIT[form.dataset.form](formValues(form), form)); });
    const orders = $('[data-orders]', root); if (orders) mountMyOrders(orders);
    const notices = $('[data-notices]', root); if (notices) mountNotices(notices);
    const blocks = $('[data-blocks]', root); if (blocks) service.rpc('my_blocks').then((list) => list.length && render(blocks, html`<h3>Personas bloqueadas</h3><ul class="accesos">${list.map((item) => html`<li><b>${item.name}</b><button type="button" class="enlace" data-unblock="${item.id}">Desbloquear</button></li>`)}</ul>`)).catch(() => null);
  },
};
const SUBMIT = {
  login: async ({ email, password }) => { await service.login(email, password); await loadAccount(); dispatchEvent(new Event('sesion')); goBack(); },
  register: async ({ name, email, password }, form) => { if (!checkLanguage(name)) return; const ready = await service.register(name, email, password); if (ready) { await loadAccount(); dispatchEvent(new Event('sesion')); goBack(); } else render(form, html`<p class="listo">${icon('listo')}Te enviamos un correo a ${email}. Ábrelo y confirma tu cuenta para empezar.</p>`); },
  recover: async ({ email }, form) => { await service.recover(email); render(form, html`<p class="listo">${icon('listo')}Si ese correo tiene cuenta, recibirá un enlace en unos minutos.</p>`); },
  password: async ({ password }) => { await service.changePassword(password); toast('Contraseña guardada'); location.hash = '#cuenta'; },
  name: async ({ name }) => { if (!checkLanguage(name)) return; await service.rpc('set_member_name', { p_name: name }); await loadAccount(); toast('Nombre guardado'); },
};
const LEGACY_LINKS = { '#comparte': '#comunidad/comparte', '#novedades': '#medio' };
// Una respuesta del foro lleva a su tema; los avisos anteriores a ese dato, al foro.
const noticeLink = ({ kind, link, data }) => (kind === 'forum_reply' ? `#comunidad/foro${data?.topic ? `/${data.topic}` : ''}` : LEGACY_LINKS[link] ?? (link || '#cuenta'));
const mountNotices = (box) => loadInto(box, async () => { const list = await service.rpc('my_notifications', { take: 15 }); if (list.some((item) => !item.is_read)) service.rpc('mark_notifications_read', { notification_ids: null }).catch(() => null); return list; }, (list) => (list.length ? html`<ul class="avisos">${list.map((item) => html`<li ${!item.is_read && 'data-nuevo'}><a href="${noticeLink(item)}"><b>${item.title}</b>${item.body && html`<p>${lines(item.body)}</p>`}<span>${timeAgo(item.created_at)}</span></a></li>`)}</ul>` : html`<p class="suave">No tienes avisos.</p>`), 1);
// Apple no permite que una app cancele la suscripción de alguien: hay que decirlo antes de borrar la cuenta.
const appleWarning = () => state.account.access.some((item) => item.source === 'apple' && item.renews) && html`<p class="error">Tu suscripción de la App Store no se cancela al borrar la cuenta y Apple la seguiría cobrando. Cancélala primero en <a href="${APPLE_SUBSCRIPTIONS}" target="_blank" rel="noopener">tu cuenta de Apple</a>.</p>`;
const deleteAccount = () => openDialog(html`<h2>Borrar mi cuenta</h2><p>Se borran tu perfil, tus trabajos, temas, respuestas y reseña. Pierdes el acceso que te quede de compras o regalos. Si tienes una suscripción pagada en la web, se cancela. Tus pedidos de la Tienda se conservan para poder entregarlos. No se puede deshacer.</p>${appleWarning()}<form class="formulario"><label>Escribe ELIMINAR para confirmar<input name="confirm" required pattern="ELIMINAR" autocomplete="off"></label><div class="acciones"><button class="boton peligro">Borrar mi cuenta</button><button type="button" class="boton linea" data-close>Cancelar</button></div></form>`, { className: 'chica', onOpen: (dialog, close) => $('form', dialog).addEventListener('submit', (event) => { event.preventDefault(); withBusy($('.boton', dialog), async () => { await service.deleteAccount(); state.account = null; close(); toast('Tu cuenta se borró'); location.hash = '#inicio'; dispatchEvent(new Event('sesion')); }); }) });
