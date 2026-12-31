# Activar la app

Cada paso funciona por separado. Mientras falte uno, la app muestra «Muy pronto» en esa parte y lo demás sigue funcionando.

## 1. Foro y reseñas

Abre `activar.html` en el sitio publicado, copia el código y pégalo en Supabase. No borra nada.

El mismo código activa la aprobación de «Comparte tu trabajo»: ningún trabajo se ve en Comunidad hasta que un administrador lo aprueba en **Panel → Trabajos recibidos**. Los que ya estaban publicados también pasan a esperar aprobación.

## 2. Correos de registro

Sin este paso nadie nuevo puede crear cuenta: el correo incluido de Supabase solo entrega al equipo del proyecto, dos por hora.

1. Abre una cuenta en un servicio de correo (Resend, Brevo o similar) y verifica el dominio del restaurante.
2. En Supabase entra a **Authentication → Emails → SMTP Settings** y escribe los datos que te dé el servicio.
3. En **Authentication → URL Configuration** pon la dirección pública de la app.
4. Regístrate con un correo tuyo que no sea del equipo y confirma que llega.

## 3. Alojamiento

GitHub Pages no permite usarse para vender. Antes de cobrar, muda el sitio a otro servicio (Cloudflare Pages o Netlify, por ejemplo) conectado a este repositorio. No hay que compilar: se publica la carpeta tal cual. El aviso de privacidad dice que GitHub aloja la página: al mudarla, cambia ese nombre en `app/views/legal.js`.

## 4. Pagos con Stripe

Son para la Tienda, que solo vende piezas físicas. Todo lo demás en la app es gratis.

Haz todo primero en **modo de prueba**.

1. En Stripe copia la clave secreta (`sk_test_…`).
2. En Supabase entra a **Edge Functions → Secrets** y agrega:
   - `STRIPE_SECRET_KEY`: la clave del paso anterior.
   - `APP_URL`: la dirección pública de la app. Si hay varias, separadas por coma.
3. En Supabase crea un token en **Account → Access Tokens**. En GitHub guárdalo en **Settings → Secrets and variables → Actions** como `SUPABASE_ACCESS_TOKEN`.
4. En GitHub ejecuta **Actions → Instalar los pagos en Supabase → Run workflow**.
5. En Stripe entra a **Developers → Webhooks** y agrega el destino `https://TU-PROYECTO.supabase.co/functions/v1/stripe-webhook` con estos eventos:
   - `checkout.session.completed`
   - `checkout.session.async_payment_succeeded`
   - `charge.refunded`
   - `charge.dispute.created`
6. Copia el secreto de firma (`whsec_…`) y guárdalo en Supabase como `STRIPE_WEBHOOK_SECRET`.

### Tienda

La Tienda usa las mismas claves y el mismo webhook; no hay que agregar eventos.

1. Ejecuta `supabase/tienda.sql` (ya va incluido en `activar.html`) y vuelve a instalar las funciones con el paso 4.
2. En **Panel → Productos de la Tienda → Entregas** escribe cuánto cuesta el envío terrestre y actívalo. El express es opcional: se ofrece si le pones precio. Mientras tanto solo se ofrece recoger en el restaurante.
3. En **Panel → Productos de la Tienda** agrega cada pieza con su foto, su precio con IVA y cuántas hay.
4. Compra algo con la tarjeta `4242 4242 4242 4242`. El pedido aparece en **Panel → Pedidos** con la etiqueta «De prueba» y no descuenta piezas.
5. Para devolver un pago, ábrelo en Stripe desde el pedido y reembólsalo completo: el pedido cambia solo a «Reembolsado». Las piezas regresan a la venta si aún no se habían enviado o entregado.

Cuando funcione, cambia las dos claves de Stripe por las reales y vuelve a crear el webhook en modo real.

## 5. Datos legales

El aviso de privacidad y los términos dicen «Texto preliminar» mientras falte alguno de estos datos del responsable. La ley pide mostrarlos antes de cobrar.

- Razón social, domicilio legal y teléfono: en `app/config.js`, en `legal`.
- Correo de contacto: en **Panel → Libro y marca**.

Los textos están en `app/views/legal.js`. Si cambia qué datos se guardan, quién los recibe o cómo se cobra, hay que cambiarlos también, junto con la fecha `updated` de `app/config.js`. Conviene que un abogado los revise antes de cobrar.

Las claves secretas se escriben solo en Supabase, Stripe y GitHub Secrets. Nunca en un archivo del repositorio.

## Qué limita los trabajos

Lo exige la base de datos, aunque alguien no use la app:

- 3 trabajos al día, 10 cada 30 días y 3 esperando aprobación por cuenta. Borrar uno no devuelve el lugar. El equipo no tiene límite, pero sus trabajos también esperan aprobación.
- 3 archivos por trabajo, de 10 MB cada uno; 12 archivos al día y 100 MB por cuenta.
- No se aceptan trabajos repetidos, con palabras prohibidas ni de cuentas suspendidas.
- Un archivo ya enviado no se puede reemplazar: así nadie cambia la foto después de la aprobación.

Para cambiar los números: `work_limit` y `can_add_work_file` en `supabase/plataforma.sql`, y los textos de `app/services/errors.js` y `app/views/community.js`.

## Qué protege los QR

Dan descuentos en la Tienda. Se crean en **Panel → Descuentos con QR**.

- Cada QR lleva un código distinto de 100 bits. La base guarda su huella, no el código.
- El canje ocurre en una sola operación: si dos personas lo intentan al mismo tiempo, gana una.
- Pide cuenta con correo confirmado, detecta variantes del mismo Gmail, rechaza correos desechables y limita los intentos fallidos.
- Una cuenta puede usar un solo QR por oferta. Borrarla y crearla de nuevo con el mismo correo no da otro.

Límite: quien tenga dos correos reales y dos QR distintos puede usar ambos. Para cerrarlo, liga cada QR a un correo al crearlo.
