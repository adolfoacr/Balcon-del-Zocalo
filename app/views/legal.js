// Textos legales: normas de la comunidad, aviso de privacidad, términos de uso y avisos cortos de los formularios.
// Describen lo que la app hace de verdad: si cambia qué se guarda, quién lo recibe o cómo se cobra, cambian aquí también.
// Bases: Ley Federal de Protección de Datos Personales en Posesión de los Particulares (2025), arts. 14 a 16 y 21 a 34;
// reglas 1.2 y 5.1.1 de la App Store. Al vender algo aplica también la Ley Federal de Protección al Consumidor (arts. 7 Bis, 56 y 76 Bis).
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
  <p>${companyName()}, con domicilio en ${companyAddress()}, es responsable de los datos personales que se usan en ${config.appName}, en la web y en el iPhone. Para cualquier asunto sobre tus datos, escríbenos desde ${contactWays()}.</p>

  <h2>Qué datos usamos</h2>
  <ul>
    <li><b>Tu cuenta:</b> correo, contraseña (guardada de forma que nadie puede leerla) y el nombre que elijas. No tiene que ser tu nombre real.</li>
    <li><b>Lo que haces en la comunidad:</b> tus temas, respuestas, estrellas, trabajos y archivos, lo que guardas o te gusta, tus reportes y las personas que bloqueas.</li>
    <li><b>Contacto y boletín:</b> tu nombre, tu correo y tu mensaje si nos escribes; solo tu correo si te suscribes al boletín.</li>
    <li><b>Datos técnicos:</b> los servidores registran la dirección IP, el tipo de navegador y la hora de cada visita para funcionar y protegerse.</li>
  </ul>
  <p>Tú nos das estos datos al usar la app.</p>
  <p>No pedimos datos sensibles, como los de salud. Por favor no los escribas en el foro ni en tus mensajes.</p>

  <h2>Para qué los usamos</h2>
  <p>Son necesarios para darte lo que pides:</p>
  <ul>
    <li>Crear tu cuenta, confirmar tu correo y ayudarte a recuperar tu contraseña.</li>
    <li>Mostrar lo que publicas y avisarte dentro de la app cuando te responden.</li>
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
    <li><b>Autoridades</b>, solo cuando la ley nos obligue.</li>
  </ul>
  <p>Quienes trabajan por nuestra cuenta solo pueden usar tus datos para darnos su servicio y deben protegerlos al menos igual que aquí. Estos servicios pueden tener sus servidores fuera de México. No necesitamos tu consentimiento para compartirles lo indispensable para que la app funcione; para cualquier otro uso te lo pediríamos antes.</p>
  <p>Las fotos de «En el medio» se cargan desde cada revista y el mapa, si lo abres, desde Google. Esos sitios reciben tu dirección IP, igual que cuando los visitas. Los enlaces a otros sitios, como las reservas en OpenTable, siguen las reglas de cada uno.</p>

  <h2>Lo que se guarda en tu teléfono o computadora</h2>
  <p>La app guarda en tu dispositivo tu sesión, tus favoritos, el borrador del trabajo que estés escribiendo y una copia del contenido para abrir más rápido. No usamos cookies de publicidad ni de seguimiento. Puedes borrarlo desde los ajustes de tu navegador o quitando la app.</p>

  <h2>Cuánto tiempo los guardamos</h2>
  <p>Mientras tengas cuenta. Puedes borrarla cuando quieras desde <a href="#cuenta">Mi cuenta</a>: se eliminan tu perfil, tus publicaciones y tus archivos. Después de borrarla puede quedar esto:</p>
  <ul>
    <li>Los avisos que otras personas ya recibieron, con tu nombre y una parte de tu respuesta. Se eliminan por antigüedad a partir de los seis meses.</li>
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
  <p>Te respondemos en un máximo de 20 días y, si procede, lo hacemos en los 15 días siguientes. La ley permite ampliar cada plazo una sola vez, y te explicaríamos por qué. Si no estás de acuerdo con la respuesta, tienes 15 días para acudir a la Secretaría Anticorrupción y Buen Gobierno, la autoridad en datos personales.</p>

  <h2>Menores de edad</h2>
  <p>Si tienes menos de 18 años, usa la app con permiso de tu madre, padre o tutor. Si crees que un menor nos dio sus datos sin ese permiso, avísanos y los borramos.</p>

  <h2>Cambios a este aviso</h2>
  <p>Publicaremos aquí cualquier cambio, con su fecha. Si cambia para qué usamos tus datos o con quién los compartimos, lo avisaremos dentro de la app antes de aplicarlo y, cuando la ley lo pida, te pediremos permiso otra vez.</p>`);

// ───── Términos de uso ─────
export const termsPage = legalPage('Términos de uso', () => html`
  <p>Estos términos son el acuerdo entre tú y ${companyName()}, con domicilio en ${companyAddress()}, para usar ${config.appName}. Al crear una cuenta, los aceptas. Si tienes una duda o una queja, escríbenos desde ${contactWays()}.</p>

  <h2>Todo el contenido es gratis</h2>
  <p>Las recetas, el libro, las notas y la comunidad no cuestan nada. No hay suscripciones ni cobros por ver contenido.</p>

  <h2>La cuenta</h2>
  <p>La mayor parte de la app se puede usar sin cuenta y crearla también es gratis. Es personal: cuida tu contraseña y no la compartas. Eres responsable de lo que publicas con ella. Si tienes menos de 18 años, necesitas permiso de tu madre, padre o tutor para usarla.</p>
  <p>Puedes borrarla cuando quieras desde <a href="#cuenta">Mi cuenta</a>.</p>

  <h2>Tu contenido</h2>
  <p>Lo que compartes sigue siendo tuyo. Al hacerlo público, nos permites guardarlo y mostrarlo dentro de la app, sin costo, mientras lo dejes ahí. Puedes borrarlo o hacerlo privado cuando quieras. Para usarlo en un libro, en un menú o en cualquier otro lugar, te pediríamos permiso aparte.</p>
  <p>Confirmas que es tuyo o que tienes permiso para compartirlo, y que cumple las <a href="#normas">normas de la comunidad</a>. Podemos borrar lo que no las cumpla y suspender la cuenta. Suspenderla te impide publicar, no leer el contenido.</p>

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
