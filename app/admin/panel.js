// Panel de administración: una lista de tareas a la izquierda y la tarea elegida a la derecha.
import { html, $, render } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { service } from '../store.js';
import { emptyState } from '../views/live.js';
import { mountRecipes, mountNotes, mountBookSettings, mountMediaSources } from './content.js';
import { mountNews } from './news.js';
import { mountOffers, mountProducts } from './offers.js';
import { mountShopProducts, mountShopOrders, fillOrdersShortcut } from './tienda.js';
import { mountSubscriptions, subscriptionsShortcut, fillSubscriptionsShortcut } from './subscriptions.js';
import { mountModeration, mountWorksReview, mountMembers, mountInbox, mountTeam, mountHistory } from './people.js';

const TASKS = [
  ['Contenido', [['nuevo', 'Lo nuevo', 'foto', mountNews], ['diseno', 'Diseño de la app', 'lapiz'], ['recetas', 'Recetas', 'recetario', mountRecipes], ['notas', 'Notas', 'medio', mountNotes], ['libro', 'Libro y marca', 'libro', mountBookSettings], ['revistas', 'Revistas', 'externo', mountMediaSources]]],
  ['Ventas', [['pedidos', 'Pedidos', 'carrito', mountShopOrders], ['tienda', 'Productos de la Tienda', 'tienda', mountShopProducts], ['suscripciones', 'Suscripciones', 'listo', mountSubscriptions], ['ofertas', 'Ofertas y descuentos', 'qr', mountOffers], ['productos', 'Suscripción y precios', 'regalo', mountProducts]]],
  ['Comunidad', [['trabajos', 'Trabajos recibidos', 'enviar', mountWorksReview], ['moderacion', 'Moderación', 'alerta', mountModeration], ['personas', 'Personas', 'comunidad', mountMembers], ['mensajes', 'Mensajes y boletín', 'campana', mountInbox]]],
  ['Sistema', [['equipo', 'Administradores', 'cuenta', mountTeam], ['historial', 'Historial', 'reloj', mountHistory]]],
];
const loadStyles = () => { if (!$('#estilos-panel')) document.head.append(Object.assign(document.createElement('link'), { id: 'estilos-panel', rel: 'stylesheet', href: 'app/styles/panel.css' })); };

export const mountPanel = (box, [taskId, ...params]) => {
  loadStyles();
  if (!service.isAdmin) { render(box, emptyState('Esta sección es para administradores', 'Entra con la cuenta que administra el sitio.', html`<a class="boton dorado" href="#cuenta">Ir a mi cuenta</a>`)); return undefined; }
  const all = TASKS.flatMap(([, tasks]) => tasks); const task = all.find(([id]) => id === taskId);
  render(box, html`<div class="panel ${task && 'con-tarea'}"><nav class="panel-menu" aria-label="Tareas">${TASKS.map(([group, tasks]) => html`<p>${group}</p>${tasks.map(([id, label, name]) => html`<a href="#admin/${id}" ${id === taskId && 'aria-current="page"'}>${icon(name)}${label}</a>`)}`)}</nav><section class="panel-tarea" data-task></section></div>`);
  $('[href="#admin/diseno"]', box).addEventListener('click', (event) => { event.preventDefault(); openDesign(); });
  const area = $('[data-task]', box);
  if (taskId === 'diseno') { openDesign(); return undefined; }
  if (task) { render(area, html`<a class="volver panel-volver" href="#admin">${icon('atras')}Panel</a><h1>${task[1]}</h1><div data-area></div>`); return task[3]($('[data-area]', area), params); }
  render(area, html`<h1>Hola, ${service.user.name || 'equipo'}</h1><p class="bajada">¿Qué quieres hacer?</p><div class="panel-atajos"><a href="#admin/nuevo"><b>Subir fotos a «Lo nuevo»</b><span>El carrusel de hasta arriba de Inicio.</span></a><a href="#admin/pedidos" data-orders-shortcut><b>Pedidos de la Tienda</b><span>Lo que falta preparar, enviar o entregar.</span></a>${subscriptionsShortcut()}<button type="button" data-design><b>Cambiar el diseño</b><span>Mueve secciones, cambia fotos y textos sobre la misma página.</span></button><a href="#admin/recetas/nueva"><b>Agregar una receta</b><span>Con foto, ingredientes y pasos.</span></a><a href="#admin/ofertas"><b>Crear un QR de regalo</b><span>Un solo uso, con la vigencia que elijas.</span></a><a href="#admin/notas/nueva"><b>Publicar una nota</b><span>Aparece en «Nuestra selección».</span></a></div>`);
  $('[data-design]', area).addEventListener('click', openDesign); fillSubscriptionsShortcut(area); fillOrdersShortcut(area);
  return undefined;
};
const openDesign = () => { addEventListener('pagina', () => dispatchEvent(new Event('editar')), { once: true }); location.hash = '#inicio'; };
