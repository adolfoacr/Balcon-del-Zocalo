// Textos legales: normas de la comunidad, aviso de privacidad, términos de uso y avisos cortos de los formularios.
// Describen lo que la app hace de verdad: si cambia qué se guarda, quién lo recibe o cómo se cobra, cambian aquí también.
// Bases: Ley Federal de Protección de Datos Personales en Posesión de los Particulares (2025), arts. 2 (los días son hábiles), 14 a 16 y 21 a 40;
// Ley Federal de Protección al Consumidor, arts. 7 Bis, 53, 56 y 76 Bis; reglas 1.2, 3.1.3(e) y 5.1.1 de la App Store.
import { html } from '../lib/dom.js';
import { state } from '../store.js';
import { config } from '../config.js';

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
  <p>Un filtro revisa cada texto antes de publicarlo. Además, cada trabajo que compartes se publica solo cuando alguien del equipo lo aprueba. Con el botón ⋯ de cada publicación puedes reportarla o bloquear a su autor. Lo que recibe tres reportes de personas distintas se oculta mientras lo revisa el equipo. Podemos borrar lo que incumpla estas normas y suspender a quien lo publicó.</p>
  <p>¿Alguien publicó tu trabajo o tu foto sin permiso, o hay un problema urgente? <a href="#contacto/comunidad">Escríbenos</a>. Si crees que borramos algo tuyo o suspendimos tu cuenta por error, también.</p>`, { dated: false });

// ───── Aviso de privacidad ─────
export const privacyPage = legalPage('Aviso de privacidad', () => html`
  <h2>Quién es responsable de tus datos</h2>
  <p>${companyName()}, con domicilio en ${companyAddress()}, es responsable de los datos personales que se usan en ${config.appName}, en la web y en sus apps para teléfono. Para cualquier asunto sobre tus datos, escríbenos desde ${contactWays()}.</p>

  <h2>Qué datos usamos</h2>
  <ul>
    <li><b>Tu cuenta:</b> correo, contraseña (guardada de forma que nadie puede leerla) y el nombre que elijas. No tiene que ser tu nombre real.</li>
    <li><b>Lo que haces en la comunidad:</b> tus temas, respuestas, estrellas, trabajos y archivos, lo que guardas o te gusta, tus reportes y las personas que bloqueas.</li>
    <li><b>Tus pedidos de la Tienda:</b> qué piezas compraste, cuánto pagaste, tu nombre, tu correo, tu teléfono y, si pediste envío, tu dirección. Los escribes en la página de Stripe y nos llegan con el pago.</li>
    <li><b>Tus descuentos:</b> los códigos que canjeaste y cuándo los usaste.</li>
    <li><b>Contacto y boletín:</b> tu nombre, tu correo y tu mensaje si nos escribes; solo tu correo si te suscribes al boletín.</li>
    <li><b>Datos técnicos:</b> los servidores registran la dirección IP, el tipo de navegador y la hora de cada visita para funcionar y protegerse.</li>
  </ul>
  <p>Tú nos das estos datos al usar la app; los de tus pedidos llegan de Stripe. Si el equipo te manda un código ligado a tu correo, lo guardamos aunque todavía no tengas cuenta.</p>
  <p>No pedimos datos sensibles, como los de salud. Por favor no los escribas en el foro ni en tus mensajes.</p>

  <h2>Para qué los usamos</h2>
  <p>Son necesarios para darte lo que pides:</p>
  <ul>
    <li>Crear tu cuenta, confirmar tu correo y ayudarte a recuperar tu contraseña.</li>
    <li>Mostrar lo que publicas y avisarte dentro de la app cuando te responden.</li>
    <li>Preparar, enviar o entregar tus pedidos de la Tienda, avisarte cómo van y atender devoluciones.</li>
    <li>Aplicar tus descuentos y evitar que un código se use dos veces.</li>
    <li>Revisar los trabajos que envías y contestar tus mensajes.</li>
    <li>Cuidar la seguridad, atender reportes y cumplir la ley.</li>
  </ul>
  <p>Solo si tú lo pides, usamos tu correo para mandarte el boletín. No es necesario para usar la app. No vendemos tus datos, no mostramos publicidad de terceros y no te seguimos en otras apps o sitios.</p>

  <h2>Qué ven los demás</h2>
  <p>Tu nombre y lo que publicas en el foro o en Reseñas lo puede ver cualquier persona, incluso sin cuenta. Un trabajo público se ve igual cuando el equipo lo aprueba; mientras tanto, solo lo ven tú y el equipo. Los trabajos que marcas «Solo el laboratorio» los ven únicamente tú y el equipo. Tu correo nunca se muestra a otros usuarios; el equipo que administra la app sí puede verlo.</p>

  <h2>Con quién los compartimos</h2>
  <ul>
    <li><b>Supabase</b> guarda las cuentas, el contenido y los archivos, y <b>GitHub</b> aloja la página web.</li>
    <li><b>Un servicio de correo</b> envía los mensajes de confirmación y de recuperación de contraseña.</li>
    <li><b>Stripe</b> cobra lo que compras en la Tienda. Recibe tu correo, el número de tu cuenta y los datos de pago y de entrega que escribes en su página. El número de tu tarjeta va directo a Stripe, cifrado: la app no lo ve ni lo guarda.</li>
    <li><b>La paquetería</b> que lleva tu pedido recibe tu nombre, tu dirección y tu teléfono.</li>
    <li><b>Autoridades</b>, solo cuando la ley nos obligue.</li>
  </ul>
  <p>Quienes trabajan por nuestra cuenta solo pueden usar tus datos para darnos su servicio y deben protegerlos al menos igual que aquí. Stripe también los trata según <a href="https://stripe.com/mx/privacy" target="_blank" rel="noopener">su propio aviso</a>. Estos servicios pueden tener sus servidores fuera de México. No necesitamos tu consentimiento para compartirles lo indispensable para que la app funcione y tu pedido llegue; para cualquier otro uso te lo pediríamos antes.</p>
  <p>Las fotos de «En el medio» se cargan desde cada revista y el mapa, si lo abres, desde Google. Esos sitios reciben tu dirección IP, igual que cuando los visitas. Los enlaces a otros sitios, como las reservas en OpenTable, siguen las reglas de cada uno.</p>

  <h2>Lo que se guarda en tu teléfono o computadora</h2>
  <p>La app guarda en tu dispositivo tu sesión, tus favoritos, tu carrito de la Tienda, el borrador del trabajo que estés escribiendo, la localidad que elijas y una copia del contenido para abrir más rápido. No usamos cookies de publicidad ni de seguimiento. Puedes borrarlo desde los ajustes de tu navegador o quitando la app. La cámara solo se usa si escaneas un QR; la imagen no sale de tu dispositivo.</p>
  <p>La localidad es opcional y solo sirve para mostrarte primero lo de tu tierra. No nos llega ni se liga a tu cuenta. Si tocas «Usar mi ubicación», tu teléfono te pide permiso y la app compara tu posición aproximada con una lista de municipios que ya trae; no la guarda ni la envía. Puedes cambiar o quitar tu localidad cuando quieras, al final de cualquier página.</p>

  <h2>Cuánto tiempo los guardamos</h2>
  <p>Mientras tengas cuenta. Puedes borrarla cuando quieras desde <a href="#cuenta">Mi cuenta</a>: se eliminan tu perfil, tus publicaciones, tus archivos y tus descuentos. Después de borrarla puede quedar esto:</p>
  <ul>
    <li>Si canjeaste un código, una clave calculada a partir de tu correo. No es tu correo; sirve para reconocer si se intenta usar la misma oferta otra vez. Si el código se creó a tu nombre, también queda el correo al que se asignó.</li>
    <li>Los avisos que otras personas ya recibieron, con tu nombre y una parte de tu respuesta. Se eliminan por antigüedad a partir de los seis meses.</li>
    <li>Tus pedidos de la Tienda, con sus datos de entrega y ya sin ligarlos a una cuenta, para poder entregarlos, atender devoluciones y cumplir las leyes fiscales. Stripe también guarda sus comprobantes el tiempo que pidan esas leyes.</li>
    <li>Los mensajes que mandaste desde Contacto y tu correo en el boletín, porque no dependen de la cuenta. Pídenos borrarlos y lo hacemos.</li>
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
  <p>Te respondemos en un máximo de 20 días hábiles y, si procede, lo hacemos en los 15 días hábiles siguientes. La ley permite ampliar cada plazo una sola vez, y te explicaríamos por qué. Si no estás de acuerdo con la respuesta, tienes 15 días hábiles para acudir a la Secretaría Anticorrupción y Buen Gobierno, la autoridad en datos personales.</p>

  <h2>Menores de edad</h2>
  <p>Si tienes menos de 18 años, usa la app con permiso de tu madre, padre o tutor. Si crees que un menor nos dio sus datos sin ese permiso, avísanos y los borramos.</p>

  <h2>Cambios a este aviso</h2>
  <p>Publicaremos aquí cualquier cambio, con su fecha. Si cambia para qué usamos tus datos o con quién los compartimos, lo avisaremos dentro de la app antes de aplicarlo y, cuando la ley lo pida, te pediremos permiso otra vez.</p>`);

// ───── Términos de uso ─────
// La Tienda vende piezas físicas y se cobra igual en todas las versiones.
const shopTerms = () => html`
  <h2>Tienda</h2>
  <p>En la Tienda vendemos piezas físicas. El precio que ves es el de cada pieza, en pesos mexicanos y con impuestos. Si pides envío, su costo aparece en el carrito antes de pagar. Se paga con tarjeta en la página de Stripe, por una conexión cifrada: la app no ve ni guarda el número de tu tarjeta. Tu pedido queda hecho cuando se confirma el pago.</p>
  <p>Enviamos solo dentro de México. Cada pieza dice si se puede enviar, recoger o las dos cosas, y en el carrito ves el tiempo estimado o el lugar. Si vas a recoger, espera el aviso de que tu pedido está listo. Si una pieza se agota mientras pagas, te avisamos y te devolvemos lo que pagaste por ella.</p>
  <p>Tienes cinco días hábiles desde que recibes tu pedido para arrepentirte. Escríbenos desde <a href="#contacto/cuenta">Contacto</a> con tu número de pedido y devuélvelo sin usar y bien empacado. El envío de regreso corre por tu cuenta y te devolvemos lo que pagaste por las piezas a la misma tarjeta.</p>
  <p>Si algo llega roto, defectuoso o no es lo que pediste, escríbenos. En ese caso nosotros pagamos los envíos y tú eliges si lo cambiamos o te devolvemos todo lo que pagaste, además de la bonificación que marque la ley.</p>`;
// Los códigos solo dan descuentos en la Tienda.
const discountTerms = () => html`
  <h2>Descuentos</h2>
  <p>Cada código sirve una sola vez, para una sola persona, dentro de su vigencia, y se aplica a un solo pedido de la Tienda. No se cambia por dinero ni se puede revender.</p>`;
export const termsPage = legalPage('Términos de uso', () => html`
  <p>Estos términos son el acuerdo entre tú y ${companyName()}, con domicilio en ${companyAddress()}, para usar ${config.appName}. Al crear una cuenta o comprar, los aceptas. Si tienes una duda o una queja, escríbenos desde ${contactWays()}.</p>

  <h2>Todo el contenido es gratis</h2>
  <p>Las recetas, el libro, las notas y la comunidad no cuestan nada. No hay suscripciones ni cobros por ver contenido.</p>

  <h2>La cuenta</h2>
  <p>La mayor parte de la app se puede usar sin cuenta y crearla también es gratis. Es personal: cuida tu contraseña y no la compartas. Eres responsable de lo que publicas con ella. Si tienes menos de 18 años, necesitas permiso de tu madre, padre o tutor para usarla y para comprar.</p>
  <p>Puedes borrarla cuando quieras desde <a href="#cuenta">Mi cuenta</a>.</p>

  <h2>Tu contenido</h2>
  <p>Lo que compartes sigue siendo tuyo. Al enviarlo, nos permites guardarlo y revisarlo y, si es público, mostrarlo dentro de la app, sin costo, mientras lo dejes ahí. Los trabajos públicos aparecen cuando el equipo los aprueba. Puedes borrar lo tuyo cuando quieras, y un trabajo también lo puedes hacer privado. Para usarlo en un libro, en un menú o en cualquier otro lugar, te pediríamos permiso aparte.</p>
  <p>Confirmas que es tuyo o que tienes permiso para compartirlo, y que cumple las <a href="#normas">normas de la comunidad</a>. Podemos borrar lo que no las cumpla y suspender la cuenta. Con la cuenta suspendida puedes leer el contenido, pero no publicar, canjear códigos ni hacer pedidos nuevos. Los pedidos que ya pagaste se entregan igual.</p>

  ${shopTerms()}
  ${config.features.offers && discountTerms()}

  <h2>Nuestro contenido</h2>
  <p>Las recetas, los textos, las fotos, el libro y la marca son de ${companyName()} o de sus autores. Puedes cocinar con las recetas, también en tu negocio, y guardar el libro para ti. No puedes revenderlo, publicarlo ni repartir copias. Las notas de «En el medio» son de cada revista.</p>

  <h2>Cocina con cuidado</h2>
  <p>Las recetas son información culinaria, no consejo médico. Fermentar y conservar sin higiene, temperatura o tiempo correctos puede enfermar: sigue las medidas de cada receta y, si algo huele, se ve o sabe mal, no lo comas. Consulta a un especialista si tienes alergias, estás embarazada o tienes una condición de salud. Lo que publican otras personas es su experiencia; no lo probamos nosotros.</p>

  <h2>Si algo falla</h2>
  <p>Hacemos lo posible para que la app funcione siempre, pero puede tener interrupciones. Si encuentras una falla, escríbenos para resolverla. Nada en estos términos limita los derechos que te da la ley.</p>

  <h2>Cambios y ley aplicable</h2>
  <p>Si cambiamos estos términos, publicaremos aquí la nueva versión con su fecha. Se aplican las leyes de México. Si no resolvemos tu queja, puedes acudir a la Procuraduría Federal del Consumidor (Profeco).</p>`);

// ───── Borrar la cuenta ─────
// Google Play pide una dirección web donde se explique, sin tener que instalar la app. Se escribe en Play Console: …/#borrar-cuenta
export const deletionPage = legalPage('Borrar tu cuenta', () => html`
  <p>Puedes borrar tu cuenta de ${config.appName} cuando quieras, desde la app o desde esta página web.</p>
  <h2>Cómo se hace</h2>
  <ol>
    <li>Entra a <a href="#cuenta">Mi cuenta</a> con tu correo y tu contraseña.</li>
    <li>Toca «Borrar mi cuenta».</li>
    <li>Escribe ELIMINAR y confirma. Se borra en ese momento y no se puede deshacer.</li>
  </ol>
  <p>Si ya no puedes entrar, pídelo desde <a href="#contacto/cuenta">Contacto</a> con el correo de tu cuenta y la borramos por ti.</p>
  <h2>Qué se borra y qué queda</h2>
  <p>Se borran tu perfil, tus publicaciones, tus archivos y tus descuentos.</p>
  <p>Si compraste en la Tienda, tus pedidos se conservan con sus datos de entrega, ya sin ligarlos a una cuenta, para entregarlos, atender devoluciones y cumplir las leyes fiscales.</p>
  <p>Lo demás que puede quedar, y por cuánto tiempo, está en el <a href="#privacidad">aviso de privacidad</a>, en «Cuánto tiempo los guardamos».</p>`, { dated: false });
