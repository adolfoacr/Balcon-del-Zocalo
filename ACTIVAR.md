# Activar la app

Cada paso funciona por separado. Mientras falte uno, la app muestra «Muy pronto» en esa parte y lo demás sigue funcionando.

## 1. Foro, reseñas y QR

Abre `activar.html` en el sitio publicado, copia el código y pégalo en Supabase. No borra nada.

## 2. Correos de registro

Sin este paso nadie nuevo puede crear cuenta: el correo incluido de Supabase solo entrega al equipo del proyecto, dos por hora.

1. Abre una cuenta en un servicio de correo (Resend, Brevo o similar) y verifica el dominio del restaurante.
2. En Supabase entra a **Authentication → Emails → SMTP Settings** y escribe los datos que te dé el servicio.
3. En **Authentication → URL Configuration** pon la dirección pública de la app.
4. Regístrate con un correo tuyo que no sea del equipo y confirma que llega.

## 3. Alojamiento

GitHub Pages no permite usarse para vender. Antes de cobrar, muda el sitio a otro servicio (Cloudflare Pages o Netlify, por ejemplo) conectado a este repositorio. No hay que compilar: se publica la carpeta tal cual.

## 4. Pagos con Stripe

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
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `charge.refunded`
   - `charge.dispute.created`
6. Copia el secreto de firma (`whsec_…`) y guárdalo en Supabase como `STRIPE_WEBHOOK_SECRET`.
7. En Stripe activa el portal de clientes: **Settings → Billing → Customer portal**.
8. En la app entra a **Panel → Suscripción y precios** y escribe los precios. No hace falta crear productos en Stripe.
9. Paga con la tarjeta de prueba `4242 4242 4242 4242` y revisa que tu cuenta muestre la suscripción.

Cuando funcione, cambia las dos claves de Stripe por las reales y vuelve a crear el webhook en modo real.

## 5. Cobros en el iPhone

Los hace Apple, no Stripe. Necesitan la cuenta de desarrollador de Apple. Los pasos están en [iphone/PUBLICAR.md](iphone/PUBLICAR.md).

Las claves secretas se escriben solo en Supabase, Stripe y GitHub Secrets. Nunca en un archivo del repositorio.

## Qué protege los QR

- Cada QR lleva un código distinto de 100 bits. La base guarda su huella, no el código.
- El canje ocurre en una sola operación: si dos personas lo intentan al mismo tiempo, gana una.
- Pide cuenta con correo confirmado, detecta variantes del mismo Gmail, rechaza correos desechables y limita los intentos fallidos.
- Una cuenta puede usar un solo QR por oferta y tener un solo regalo de suscripción vigente.
- Borrar la cuenta y crearla de nuevo con el mismo correo no da otro regalo.

Límite: quien tenga dos correos reales y dos QR distintos puede usar ambos. Para cerrarlo, liga cada QR a un correo al crearlo.
