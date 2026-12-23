// Cuántas suscripciones hay activas: las que pagan, aparte de las regaladas. El conteo lo hace la base y solo responde a administradores.
import { html, $, render, formatDate } from '../lib/dom.js';
import { service } from '../store.js';
import { accessEnd } from '../model/access.js';
import { loadInto, emptyState } from '../views/live.js';

const ORIGIN = { stripe: 'Pagada en la web', apple: 'Pagada en el iPhone', regalo: 'Regalada con QR', admin: 'Cortesía del equipo' };
const isPaid = (source) => ['stripe', 'apple'].includes(source);
const read = async () => { const data = await service.rpc('admin_subscriptions'); return { ...data, paid: data.stripe + data.apple, gifted: data.regalo + data.admin }; };
const until = (item) => (item.expires_at ? `${item.renews ? 'Se renueva' : isPaid(item.source) ? 'Cancelada, termina' : 'Termina'} el ${formatDate(accessEnd(item))}` : 'Sin fecha de término');
const card = (label, amount, details) => html`<div class="tarjeta-suelta"><dt class="cartel">${label}</dt><dd><strong>${amount}</strong>${details.filter(Boolean).map((line) => html`<span>${line}</span>`)}</dd></div>`;

export const mountSubscriptions = (box) => loadInto(box, read, ({ total, paid, gifted, ending, items, ...from }) => html`<p class="bajada">Cada persona cuenta una sola vez. Si paga y además tiene un regalo, cuenta como pagada.</p>
  <dl class="conteo">${card('Activas en total', total, [])}${card('Pagadas', paid, [`${from.stripe} en la web`, `${from.apple} en el iPhone`, ending > 0 && `${ending} ${ending === 1 ? 'cancelada, sigue' : 'canceladas, siguen'} hasta terminar su periodo`])}${card('Regaladas', gifted, [`${from.regalo} con QR`, `${from.admin} de cortesía`])}</dl>
  ${items.length ? html`<h2>Quién la tiene</h2><ul class="filas">${items.map((item) => html`<li><div class="crece"><b>${item.name}</b><span>${item.email}</span><span>${until(item)}</span></div><span class="etiqueta ${isPaid(item.source) && 'oro'}">${ORIGIN[item.source]}</span></li>`)}</ul>${total > items.length && html`<p class="suave">Se muestran las ${items.length} más recientes. A las demás las encuentras en Personas.</p>`}` : emptyState('Todavía no hay suscripciones', 'Cuando alguien pague o canjee un regalo, aparecerá aquí.')}`);

// Acceso de la portada del panel. Si el conteo no llega, queda el texto y el enlace sigue sirviendo.
export const subscriptionsShortcut = () => html`<a href="#admin/suscripciones" data-subscriptions><b>Suscripciones</b><span>Cuántas hay activas, pagadas y regaladas.</span></a>`;
export const fillSubscriptionsShortcut = async (area) => {
  try { const { total, paid, gifted } = await read(); render($('[data-subscriptions]', area), html`<b>${total} ${total === 1 ? 'suscripción activa' : 'suscripciones activas'}</b><span>${paid} ${paid === 1 ? 'pagada' : 'pagadas'} y ${gifted} ${gifted === 1 ? 'regalada' : 'regaladas'}.</span>`); } catch { /* se queda el texto general */ }
};
