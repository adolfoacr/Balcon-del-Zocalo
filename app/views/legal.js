// Textos legales: normas de la comunidad, aviso de privacidad, términos de uso y avisos cortos de los formularios.
// Describen lo que la app hace de verdad: si cambia qué se guarda, quién lo recibe o cómo se cobra, cambian aquí también.
// Bases: Ley Federal de Protección de Datos Personales en Posesión de los Particulares (2025), arts. 14 a 16 y 21 a 34;
// Ley Federal de Protección al Consumidor, arts. 7 Bis, 53, 56 y 76 Bis; reglas 1.2, 3.1.2 y 5.1.1 de la App Store.
import { html } from '../lib/dom.js';
import { state } from '../store.js';
import { config } from '../config.js';

const APPLE_LICENSE = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';
const APPLE_REFUNDS = 'https://reportaproblem.apple.com';

// ───── Responsable ─────
// Los datos que faltan se anuncian en la página: nadie debe inventarlos. Se escriben en app/config.js; el correo, en el panel.
const contactEmail = () => state.site.brand.contactEmail;
const missingData = () => [
  !config.legal.company && 'la razón social', !config.legal.address && 'el domicilio legal',
  !config.legal.phone && 'un teléfono', !contactEmail() && 'un correo de contacto',
].filter(Boolean);
const asList = (items) => new Intl.ListFormat('es-MX', { type: 'conjunction' }).format(items);
const companyName = () => config.legal.company || 'Balcón del Zócalo';
const companyAddress = () => config.legal.address || config.address;
const pendingNote = () => { const missing = missingData(); return missing.length > 0 && html`<p class="por-completar"><b>Texto preliminar.</b> Falta agregar ${asList(missing)} del responsable. Se completará antes de cobrar o de publicar en tiendas.</p>`; };
const contactWays = () => html`<a href="#contacto/cuenta">Contacto</a>${contactEmail() && html`, al correo <a href="mailto:${contactEmail()}">${contactEmail()}</a>`}${config.legal.phone && html` o al teléfono ${config.legal.phone}`}`;

// Aviso simplificado: la ley pide mostrarlo donde se piden los datos, con el enlace al completo.
export const shortNotice = (use) => html`<p class="suave">${companyName()}, con domicilio en ${companyAddress()}, usa ${use}. No los vendemos ni los usamos para publicidad de terceros. Para limitar su uso, escribe desde <a href="#contacto/cuenta">Contacto</a>. Consulta el <a href="#privacidad">aviso de privacidad completo</a>.</p>`;

const legalPage = (title, body, { dated = true } = {}) => ({
  title: () => title,
  render: () => html`<article class="ancho articulo"><h1>${title}</h1><div class="prosa">${dated && html`${pendingNote()}<p class="suave">Última actualización: ${config.legal.updated}</p>`}${body()}</div></article>`,
});

// ───── Normas de la comunidad ─────
export const rulesPage = legalPage('Normas de la comunidad', () => html`
  <p>Este espacio es para aprender de cocina entre todos. Al publicar, aceptas estas normas. No toleramos contenido ofensivo ni a quien maltrata a otras personas.</p>
  <ul>
    <li>Trata a los demás con respeto. No se permiten insultos, acoso, amenazas ni discriminación.</li>
    <li>No publiques contenido sexual, violento o ilegal, ni nada que ponga en riesgo a menores de edad.</li>
    <li>Comparte solo trabajo tuyo o con permiso, y da crédito a tus fuentes. Si en una foto aparece otra persona, pídele permiso antes.</li>
    <li>Fermentar y conservar implica riesgos. Di temperaturas, tiempos y cuidados, y no recomiendes prácticas peligrosas.</li>
    <li>No publiques anuncios ni enlaces engañosos, no te hagas pasar por alguien más y no compartas datos personales tuyos o de otros.</li>
  </ul>
  <p>Un filtro revisa cada texto antes de publicarlo. Con el botón ⋯ de cada publicación puedes reportarla o bloquear a su autor. Lo que recibe tres reportes de personas distintas se oculta mientras lo revisa el equipo. Podemos borrar lo que incumpla estas normas y suspender a quien lo publicó.</p>
  <p>¿Alguien publicó tu trabajo o tu foto sin permiso, o hay un problema urgente? <a href="#contacto/comunidad">Escríbenos</a>. Si crees que borramos algo tuyo o suspendimos tu cuenta por error, también.</p>`, { dated: false });

// ───── Aviso de privacidad ─────
export const privacyPage = legalPage('Aviso de privacidad', () => html`
  <h2>Quién es responsable de tus datos</h2>
  <p>${companyName()}, con domicilio en ${companyAddress()}, es responsable de los datos personales que se usan en ${config.appName}, en la web y en el iPhone. Para cualquier asunto sobre tus datos, escríbenos desde ${contactWays()}.</p>

  <h2>Qué datos usamos</h2>
  <ul>
    <li><b>Tu cuenta:</b> correo, contraseña (guardada de forma que nadie puede leerla) y el nombre que elijas. No tiene que ser tu nombre real.</li>
    <li><b>Lo que haces en la comunidad:</b> tus temas, respuestas, estrellas, trabajos y archivos, lo que guardas o te gusta, tus reportes y las personas que bloqueas.</li>
    <li><b>Tus compras y regalos:</b> qué compraste, cuándo vence, si se renueva y los códigos que canjeaste. No vemos ni guardamos tu tarjeta.</li>
    <li><b>Tus pedidos de la Tienda:</b> qué piezas compraste, cuánto pagaste, tu nombre, tu correo, tu teléfono y, si pediste envío, tu dirección. Los escribes en la página de Stripe y nos llegan con el pago.</li>
    <li><b>Contacto y boletín:</b> tu nombre, tu correo y tu mensaje si nos escribes; solo tu correo si te suscribes al boletín.</li>
    <li><b>Datos técnicos:</b> los servidores registran la dirección IP, el tipo de navegador y la hora de cada visita para funcionar y protegerse.</li>
  </ul>
  <p>Tú nos das estos datos al usar la app; los de tus compras llegan de Stripe o de Apple. Si el equipo te manda un regalo ligado a tu correo, lo guardamos aunque todavía no tengas cuenta.</p>
  <p>No pedimos datos sensibles, como los de salud. Por favor no los escribas en el foro ni en tus mensajes.</p>

  <h2>Para qué los usamos</h2>
  <p>Son necesarios para darte lo que pides:</p>
  <ul>
    <li>Crear tu cuenta, confirmar tu correo y ayudarte a recuperar tu contraseña.</li>
    <li>Mostrar lo que publicas y avisarte dentro de la app cuando te responden.</li>
    <li>Activar tus compras y regalos, y evitar que un regalo se use dos veces.</li>
    <li>Preparar, enviar o entregar tus pedidos de la Tienda, avisarte cómo van y atender devoluciones.</li>
    <li>Revisar los trabajos que envías y contestar tus mensajes.</li>
    <li>Cuidar la seguridad, atender reportes y cumplir la ley.</li>
  </ul>
  <p>Solo si tú lo pides, usamos tu correo para mandarte el boletín. No es necesario para usar la app. No vendemos tus datos, no mostramos publicidad de terceros y no te seguimos en otras apps o sitios.</p>

  <h2>Qué ven los demás</h2>
  <p>Tu nombre y lo que publicas en el foro, en Reseñas o como trabajo público lo puede ver cualquier persona, incluso sin cuenta. Los trabajos que marcas «Solo el laboratorio» los ven únicamente tú y el equipo. Tu correo nunca se muestra a otros usuarios; el equipo que administra la app sí puede verlo.</p>

  <h2>Con quién los compartimos</h2>
  <ul>
    <li><b>Supabase</b> guarda las cuentas, el contenido y los archivos, y <b>GitHub</b> aloja la página web.</li>
    <li><b>Un servicio de correo</b> envía los mensajes de confirmación y de recuperación de contraseña.</li>
    <li><b>Stripe</b> cobra en la web y, en todas las versiones de la app, lo que compras en la Tienda. Recibe tu correo, el número de tu cuenta y los datos de pago y de entrega que escribes en su página.</li>
    <li><b>La paquetería</b> que lleva tu pedido recibe tu nombre, tu dirección y tu teléfono.</li>
    <li><b>Apple</b> cobra en el iPhone. Recibe el número de tu cuenta, sin tu nombre ni tu correo, y nos manda el recibo.</li>
    <li><b>Autoridades</b>, solo cuando la ley nos obligue.</li>
  </ul>
  <p>Quienes trabajan por nuestra cuenta solo pueden usar tus datos para darnos su servicio y deben protegerlos al menos igual que aquí. Stripe y Apple también los tratan según sus propios avisos: <a href="https://stripe.com/mx/privacy" target="_blank" rel="noopener">Stripe</a> y <a href="https://www.apple.com/legal/privacy/" target="_blank" rel="noopener">Apple</a>. Estos servicios pueden tener sus servidores fuera de México. No necesitamos tu consentimiento para compartirles lo indispensable para cumplir lo que contrataste; para cualquier otro uso te lo pediríamos antes.</p>
  <p>Las fotos de «En el medio» se cargan desde cada revista y el mapa, si lo abres, desde Google. Esos sitios reciben tu dirección IP, igual que cuando los visitas. Los enlaces a otros sitios, como las reservas en OpenTable, siguen las reglas de cada uno.</p>

  <h2>Lo que se guarda en tu teléfono o computadora</h2>
  <p>La app guarda en tu dispositivo tu sesión, tus favoritos, tu carrito de la Tienda, el borrador del trabajo que estés escribiendo y una copia del contenido para abrir más rápido. No usamos cookies de publicidad ni de seguimiento. Puedes borrarlo desde los ajustes de tu navegador o quitando la app. La cámara solo se usa si escaneas un QR; la imagen no sale de tu dispositivo.</p>

  <h2>Cuánto tiempo los guardamos</h2>
  <p>Mientras tengas cuenta. Puedes borrarla cuando quieras desde <a href="#cuenta">Mi cuenta</a>: se eliminan tu perfil, tus publicaciones, tus archivos y el registro de tus compras en la app. Después de borrarla puede quedar esto:</p>
  <ul>
    <li>Si canjeaste un regalo, una clave calculada a partir de tu correo. No es tu correo; sirve para reconocer si se intenta usar la misma oferta otra vez. Si el regalo se creó a tu nombre, también queda el correo al que se asignó.</li>
    <li>Los avisos que otras personas ya recibieron, con tu nombre y una parte de tu respuesta. Se eliminan por antigüedad a partir de los seis meses.</li>
    <li>Tus pedidos de la Tienda, con sus datos de entrega y ya sin ligarlos a una cuenta, para poder entregarlos, atender devoluciones y cumplir las leyes fiscales.</li>
    <li>Los mensajes que mandaste desde Contacto y tu correo en el boletín, porque no dependen de la cuenta. Pídenos borrarlos y lo hacemos.</li>
    <li>Los comprobantes de pago que tienen Stripe, Apple o nosotros, durante el tiempo que pidan las leyes fiscales.</li>
  </ul>

  <h2>Cómo limitar el uso de tus datos</h2>
  <p>Puedes cambiar tu nombre, borrar publicaciones, hacer privado un trabajo o borrar tu cuenta desde la app. Para dejar el boletín o retirar tu consentimiento, escríbenos desde <a href="#contacto/cuenta">Contacto</a>. Si retiras un dato indispensable, como tu correo, ya no podremos mantener tu cuenta.</p>

  <h2>Tus derechos</h2>
  <p>Puedes pedir acceso a tus datos, corregirlos, cancelarlos u oponerte a que los usemos. Se llaman derechos ARCO y ejercerlos es gratis. Mándanos una solicitud desde ${contactWays()} con:</p>
  <ul>
    <li>Tu nombre y un domicilio o correo para responderte.</li>
    <li>Un documento que acredite tu identidad o la de quien te representa. Te diremos por correo cómo enviarlo; no lo pongas en el formulario.</li>
    <li>Qué derecho quieres ejercer y sobre qué datos.</li>
  </ul>
  <p>Te respondemos en un máximo de 20 días y, si procede, lo hacemos en los 15 días siguientes. La ley permite ampliar cada plazo una sola vez, y te explicaríamos por qué. Si no estás de acuerdo con la respuesta, tienes 15 días para acudir a la Secretaría Anticorrupción y Buen Gobierno, la autoridad en datos personales.</p>

  <h2>Menores de edad</h2>
  <p>Si tienes menos de 18 años, usa la app con permiso de tu madre, padre o tutor. Si crees que un menor nos dio sus datos sin ese permiso, avísanos y los borramos.</p>

  <h2>Cambios a este aviso</h2>
  <p>Publicaremos aquí cualquier cambio, con su fecha. Si cambia para qué usamos tus datos o con quién los compartimos, lo avisaremos dentro de la app antes de aplicarlo y, cuando la ley lo pida, te pediremos permiso otra vez.</p>`);

// ───── Términos de uso ─────
// En el iPhone Apple cobra y no se pueden mencionar regalos ni pagos por otro medio: cada versión explica solo su forma de pago.
const webPurchases = () => html`
  <h2>Precios y suscripción</h2>
  <p>El precio que ves es el total, en pesos mexicanos y con impuestos. La suscripción mensual se cobra al contratarla y cada mes en la misma fecha; la anual, al contratarla y cada año. Se renueva sola al mismo precio hasta que la canceles. Si el precio va a cambiar, te avisaremos antes y podrás decidir si sigues.</p>
  <p>Te mandaremos un correo al menos cinco días naturales antes de cada renovación. Puedes cancelar en cualquier momento, sin costo, desde <a href="#cuenta">Mi cuenta</a>, en «Administrar pagos». La renovación se detiene de inmediato y conservas el acceso hasta el final del periodo pagado. Si contrataste en el iPhone, se cancela en Ajustes, tu nombre, Suscripciones.</p>
  <h2>Libro en PDF</h2>
  <p>Es un solo pago. Lo puedes descargar mientras tengas tu cuenta y conservar tu copia para siempre.</p>
  <h2>Devoluciones</h2>
  <p>Si compraste en la web, tienes cinco días hábiles para arrepentirte. Escríbenos desde <a href="#contacto/cuenta">Contacto</a> y te devolvemos lo que pagaste; en ese momento termina el acceso. También te devolvemos cualquier cobro equivocado. Las compras del iPhone las devuelve Apple, desde <a href="${APPLE_REFUNDS}" target="_blank" rel="noopener">su página de reembolsos</a>.</p>
  <h2>Regalos y descuentos</h2>
  <p>Cada código sirve una sola vez, para una sola persona, dentro de su vigencia. Una suscripción de regalo no pide tarjeta ni se renueva: termina sola. Un descuento se aplica a un solo pago; si es en una suscripción, las renovaciones se cobran al precio normal. Los códigos no se cambian por dinero ni se pueden revender.</p>`;
const applePurchases = () => html`
  <h2>Compras y suscripción</h2>
  <p>El precio aparece antes de comprar y el cobro se hace a tu cuenta de Apple. La suscripción se renueva sola, cada mes o cada año, al mismo precio, salvo que la canceles al menos 24 horas antes de que termine el periodo. Se cancela en Ajustes, tu nombre, Suscripciones, y conservas el acceso hasta el final del periodo pagado. El libro en PDF es un solo pago.</p>
  <p>Las devoluciones las hace Apple, desde <a href="${APPLE_REFUNDS}" target="_blank" rel="noopener">su página de reembolsos</a>. En el iPhone también aplica el <a href="${APPLE_LICENSE}" target="_blank" rel="noopener">contrato de licencia de Apple</a>.</p>`;
// La Tienda vende piezas físicas y se cobra igual en todas las versiones.
const shopTerms = () => html`
  <h2>Tienda</h2>
  <p>En la Tienda vendemos piezas físicas. El precio que ves es el de cada pieza, en pesos mexicanos y con impuestos. Si pides envío, su costo aparece en el carrito antes de pagar. Se paga con tarjeta en la página de Stripe y tu pedido queda hecho cuando se confirma el pago.</p>
  <p>Enviamos solo dentro de México. Cada pieza dice si se puede enviar, recoger o las dos cosas, y en el carrito ves el tiempo estimado o el lugar. Si vas a recoger, espera el aviso de que tu pedido está listo. Si una pieza se agota mientras pagas, te avisamos y te devolvemos lo que pagaste por ella.</p>
  <p>Tienes cinco días hábiles desde que recibes tu pedido para arrepentirte. Escríbenos desde <a href="#contacto/cuenta">Contacto</a> con tu número de pedido y devuélvelo sin usar y bien empacado. El envío de regreso corre por tu cuenta y te devolvemos el precio de las piezas a la misma tarjeta.</p>
  <p>Si algo llega roto, defectuoso o no es lo que pediste, escríbenos. En ese caso nosotros pagamos los envíos y tú eliges si lo cambiamos o te devolvemos todo lo que pagaste.</p>`;
export const termsPage = legalPage('Términos de uso', () => html`
  <p>Estos términos son el acuerdo entre tú y ${companyName()}, con domicilio en ${companyAddress()}, para usar ${config.appName}. Al crear una cuenta o comprar, los aceptas. Si tienes una duda o una queja, escríbenos desde ${contactWays()}.</p>

  <h2>La cuenta</h2>
  <p>La mayor parte de la app se puede usar sin cuenta y crearla es gratis. Es personal: cuida tu contraseña y no la compartas. Eres responsable de lo que publicas con ella. Si tienes menos de 18 años, necesitas permiso de tu madre, padre o tutor para usarla y para comprar.</p>
  <p>Puedes borrarla cuando quieras desde <a href="#cuenta">Mi cuenta</a>. Al hacerlo pierdes el acceso que te quede. Una suscripción pagada en la web se cancela en ese momento; una de Apple la tienes que cancelar tú en Ajustes.</p>

  <h2>Tu contenido</h2>
  <p>Lo que compartes sigue siendo tuyo. Al hacerlo público, nos permites guardarlo y mostrarlo dentro de la app, sin costo, mientras lo dejes ahí. Puedes borrarlo o hacerlo privado cuando quieras. Para usarlo en un libro, en un menú o en cualquier otro lugar, te pediríamos permiso aparte.</p>
  <p>Confirmas que es tuyo o que tienes permiso para compartirlo, y que cumple las <a href="#normas">normas de la comunidad</a>. Podemos borrar lo que no las cumpla y suspender la cuenta. Suspenderla te impide publicar, no usar lo que pagaste.</p>

  ${config.features.apple ? applePurchases() : webPurchases()}
  ${shopTerms()}

  <h2>Nuestro contenido</h2>
  <p>Las recetas, los textos, las fotos, el libro y la marca son de ${companyName()} o de sus autores. Puedes cocinar con las recetas, también en tu negocio, y guardar el libro para ti. No puedes revenderlo, publicarlo ni repartir copias. Las notas de «En el medio» son de cada revista.</p>

  <h2>Cocina con cuidado</h2>
  <p>Las recetas son información culinaria, no consejo médico. Fermentar y conservar sin higiene, temperatura o tiempo correctos puede enfermar: sigue las medidas de cada receta y, si algo huele, se ve o sabe mal, no lo comas. Consulta a un especialista si tienes alergias, estás embarazada o tienes una condición de salud. Lo que publican otras personas es su experiencia; no lo probamos nosotros.</p>

  <h2>Si algo falla</h2>
  <p>Hacemos lo posible para que la app funcione siempre, pero puede tener interrupciones. Si una falla nuestra te impide usar lo que pagaste, escríbenos para resolverlo. Nada en estos términos limita los derechos que te da la ley.</p>

  <h2>Cambios y ley aplicable</h2>
  <p>Si cambiamos estos términos, publicaremos aquí la nueva versión con su fecha. Un cambio que afecte lo que ya pagaste no se aplica hasta tu siguiente renovación, y te avisaremos antes. Se aplican las leyes de México. Si no resolvemos tu queja, puedes acudir a la Procuraduría Federal del Consumidor (Profeco).</p>`);
