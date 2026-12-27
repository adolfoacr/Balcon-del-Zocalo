// Traduce los errores del servicio a frases que dicen qué pasó y qué hacer.
const AUTH = {
  over_email_send_rate_limit: 'Se alcanzó el límite de envío de correos. Espera unos minutos antes de intentarlo de nuevo.',
  over_request_rate_limit: 'Hubo demasiados intentos. Espera unos minutos y vuelve a intentar.',
  email_address_not_authorized: 'Todavía no podemos enviar correos de confirmación a esta dirección. Estamos configurando el envío.',
  email_address_invalid: 'Revisa que el correo esté escrito correctamente.',
  email_exists: 'Este correo ya tiene una cuenta. Inicia sesión o recupera tu contraseña.',
  user_already_exists: 'Este correo ya tiene una cuenta. Inicia sesión o recupera tu contraseña.',
  weak_password: 'Elige una contraseña de al menos 12 caracteres que combine letras, números y símbolos.',
  signup_disabled: 'El registro está desactivado por ahora.', email_provider_disabled: 'El registro por correo está desactivado por ahora.',
  email_not_confirmed: 'Confirma tu correo antes de iniciar sesión. Revisa también la carpeta de spam.',
  invalid_credentials: 'El correo o la contraseña no coinciden. Revisa tus datos o recupera el acceso.',
  otp_expired: 'El enlace caducó o ya se usó. Solicita uno nuevo.', same_password: 'Elige una contraseña diferente a la anterior.',
  reauthentication_needed: 'Por seguridad, solicita un enlace de recuperación nuevo antes de cambiar la contraseña.', session_not_found: 'Tu acceso terminó. Inicia sesión de nuevo.',
};
const REASONS = {
  confirmed_account_required: 'Confirma tu correo para participar. Te enviamos un enlace al registrarte.', account_suspended: 'Tu cuenta está suspendida y no puede publicar. Escríbenos desde Contacto si crees que es un error.',
  forbidden_language: 'Tu texto incluye una palabra que no permitimos. Cámbiala y vuelve a enviarlo.', invalid_post: 'Revisa la extensión del texto antes de publicarlo.', posting_too_fast: 'Publicaste mucho en poco tiempo. Espera un rato e intenta de nuevo.',
  topic_locked: 'Este tema está cerrado y ya no recibe respuestas.', content_not_found: 'Este contenido ya no está disponible.',
  invalid_offer: 'Revisa el beneficio, la vigencia y la cantidad de códigos.', code_not_available: 'Este código ya se usó o se anuló, así que no se puede reemplazar.',
  admin_cannot_be_suspended: 'No se puede suspender a un administrador.', owner_cannot_be_deleted: 'La cuenta propietaria no se puede borrar desde aquí: el sitio se quedaría sin administración.', cancel_subscription_first: 'Tu suscripción sigue activa y se renovaría. Cancélala antes de borrar la cuenta.',
  invalid_email: 'Revisa que el correo esté escrito correctamente.', chef_required: 'Solo la cuenta asignada al chef puede responder propuestas.', invalid_submission: 'Revisa la extensión de los textos y que el enlace empiece con https.',
  daily_submission_limit: 'Puedes enviar hasta tres trabajos al día. Lo que escribiste se conserva: envíalo mañana.', monthly_submission_limit: 'Puedes enviar hasta diez trabajos cada 30 días. Lo que escribiste se conserva para después.',
  pending_submission_limit: 'Ya tienes tres trabajos esperando aprobación. Cuando revisemos uno podrás publicar otro.', duplicate_submission: 'Ya enviaste este mismo trabajo. Para cambiarlo, borra el anterior en «Mis trabajos».',
  'new row violates row-level security policy': 'No pudimos guardar el archivo. Puedes subir hasta doce al día y 100 MB en total.', invalid_attachment: 'No pudimos verificar tus archivos adjuntos.', admin_required: 'Tu cuenta no tiene permisos de administración.', owner_required: 'Solo la cuenta propietaria puede hacer esto.',
  revision_conflict: 'Otra persona publicó cambios mientras editabas. Carga la última versión; tu borrador se conserva.', owner_cannot_be_changed_here: 'La cuenta propietaria no se cambia desde este panel.', registered_confirmed_account_required: 'Esa cuenta debe estar registrada y con el correo confirmado.',
  invalid_cart: 'No pudimos leer tu carrito. Quita alguna pieza e intenta de nuevo.', out_of_stock: 'Alguien se adelantó y ya no quedan suficientes piezas. Revisa tu carrito.', product_not_found: 'Una pieza de tu carrito ya no está a la venta.',
  delivery_unavailable: 'Esa forma de entrega ya no está disponible. Elige otra.', pickup_only: 'Una de tus piezas solo se puede recoger en el restaurante.', invalid_order_status: 'Ese pedido ya cambió. Carga la lista de nuevo.',
  demo_lleno: 'La demostración ya no tiene espacio en este navegador. Usa «Empezar de cero».',
  not_configured: 'Los pagos todavía no están activados.', payment_unavailable: 'No pudimos abrir el pago. No se hizo ningún cargo; intenta de nuevo.',
};
export const REDEEM_REASONS = {
  code_unknown: 'No encontramos ese código. Revisa que esté completo.', code_used: 'Este código ya se usó en otra cuenta. Cada código sirve una sola vez.', code_already_yours: 'Este código ya está aplicado en tu cuenta.', code_revoked: 'Este código fue anulado.', code_expired: 'Este código está fuera de vigencia.',
  code_for_someone_else: 'Este código está ligado a otro correo.', temporary_email: 'Los códigos necesitan una cuenta con un correo permanente.', offer_already_used: 'Ya usaste esta oferta. Es una por persona.', too_many_attempts: 'Hubo demasiados intentos. Espera una hora y vuelve a probar.',
};
export class ServiceError extends Error { constructor(message, code = '', status = 0) { super(message); this.code = code; this.status = status; } }

export const PENDING_ACTIVATION = 'pendiente_activar';
export const toServiceError = (status, data) => {
  const code = data?.code || data?.error_code || '';
  const reason = String(data?.message || data?.msg || data?.error_description || data?.error || '');
  if (code === 'PGRST202' || code === 'PGRST205' || code === '42P01' || code === '42883') return new ServiceError('Esta función estará disponible cuando se active la actualización de la base de datos.', PENDING_ACTIVATION, status);
  if (code === '22P02') return new ServiceError(REASONS.content_not_found, 'content_not_found', status); // un enlace incompleto no apunta a nada
  const known = AUTH[code] ?? AUTH[reason] ?? REASONS[reason] ?? (code === '40001' ? REASONS.revision_conflict : null);
  if (known) return new ServiceError(known, REASONS[reason] ? reason : code, status);
  if (/smtp|sending .*email/i.test(reason)) return new ServiceError('No pudimos enviar el correo. Intenta más tarde.', code, status);
  if (status === 429) return new ServiceError(AUTH.over_request_rate_limit, code, status);
  if (status === 401) return new ServiceError('Tu sesión terminó. Inicia sesión de nuevo.', code, status);
  if (status === 403 || code === '42501') return new ServiceError('Tu cuenta no tiene permiso para esta acción.', code, status);
  return new ServiceError('No pudimos completar la solicitud. Intenta de nuevo.', code, status);
};
