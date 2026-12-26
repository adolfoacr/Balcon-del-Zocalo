# Publicar I+D Balcón en la App Store

La app y las compras ya están construidas y se prueban solas con una tienda simulada. Lo que sigue solo se puede hacer con una cuenta de desarrollador de Apple. No hace falta una Mac.

## 1. Abrir la cuenta (99 USD al año)

En [developer.apple.com/programs/enroll](https://developer.apple.com/programs/enroll/).

- **A nombre del restaurante:** piden que sea una empresa legalmente constituida, un número D-U-N-S (gratuito), un correo con el dominio del restaurante y un sitio web en ese dominio. En la App Store aparece la razón social.
- **A nombre propio:** solo identificación y tarjeta. En la App Store aparece tu nombre legal.

Después, en App Store Connect → **Business**, acepta el contrato **Paid Apps** y llena los datos bancarios y fiscales. Sin eso no se puede vender, ni siquiera en pruebas. Inscríbete también en el [programa para pequeñas empresas](https://developer.apple.com/app-store/small-business-program/): con él, Apple cobra 15 % de comisión.

## 2. Registrar la app

En App Store Connect → **Apps → +**:

| Campo | Valor |
| --- | --- |
| Nombre | I+D Balcón |
| Idioma principal | Español (México) |
| Bundle ID | `com.balcondelzocalo.idbalcon` (se crea antes en Certificates, Identifiers & Profiles, tipo App) |
| SKU | `idbalcon` |

El Bundle ID ya no se puede cambiar después de subir la primera versión.

## 3. Crear los productos

Los identificadores deben escribirse igual que aquí. Apple no permite reutilizar uno borrado.

| Producto | Tipo | Identificador |
| --- | --- | --- |
| Suscripción anual | Suscripción renovable, 1 año | `com.balcondelzocalo.idbalcon.anual` |
| Suscripción mensual | Suscripción renovable, 1 mes | `com.balcondelzocalo.idbalcon.mensual` |
| Libro en PDF | No consumible | `com.balcondelzocalo.idbalcon.libro` |

Las dos suscripciones van en un mismo grupo, llamado «I+D Balcón», y en el mismo nivel. No actives **Compartir en familia**. El precio del iPhone se decide aquí; el de la web, en el panel de la app.

## 4. Avisos de renovación y reembolso

1. En Supabase ejecuta el código de `activar.html` si no lo has hecho desde esta versión.
2. En GitHub ejecuta **Actions → Instalar los pagos en Supabase**.
3. En App Store Connect → tu app → **App Information → App Store Server Notifications**, pon esta dirección en Producción y en Sandbox, versión 2: `https://TU-PROYECTO.supabase.co/functions/v1/apple-webhook`

Los cobros de Apple no necesitan ninguna clave en Supabase: Apple firma cada recibo y la función comprueba la firma.

## 5. Subir la app sin Mac

1. En App Store Connect → **Users and Access → Integrations → App Store Connect API** crea una llave con acceso **Admin** y descarga el archivo `.p8` (solo se puede una vez).
2. En GitHub → **Settings → Secrets and variables → Actions** guarda estos secretos:
   - `APPLE_TEAM_ID`: Team ID, en developer.apple.com → Membership.
   - `APPLE_KEY_ID` y `APPLE_ISSUER_ID`: aparecen junto a la llave.
   - `APPLE_KEY`: el contenido completo del archivo `.p8`.
3. En la pestaña **Variables** guarda `APP_URL`: la dirección pública de la app.
4. Ejecuta **Actions → Enviar la app a App Store Connect**. En unos minutos aparece en TestFlight.

Esas llaves nunca van en un archivo del repositorio, que es público.

## 6. Probar con la App Store de verdad

En **Users and Access → Sandbox** crea un comprador de prueba. Instala la app desde TestFlight, compra la suscripción (no cobra; un año dura cerca de una hora) y revisa que Mi cuenta diga «App Store». Cancélala y confirma que cambia de «Se renueva» a «Hasta».

## 7. Enviar a revisión

- La primera vez, los tres productos se envían junto con la versión de la app.
- Completa antes los datos legales (paso 5 de [ACTIVAR.md](../ACTIVAR.md)): Apple revisa el aviso de privacidad y no debe decir «Texto preliminar».
- Pon la dirección de la página de privacidad (la de la app, terminada en `#privacidad`) y, en la descripción, el enlace al [contrato de licencia de Apple](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/).
- En **App Privacy** declara lo mismo que el aviso de privacidad y `PrivacyInfo.xcprivacy`. Todo va ligado a la identidad y nada se usa para rastrear:
  - Correo electrónico: funcionamiento de la app y publicidad o marketing propio (el boletín).
  - Nombre, dirección física y número de teléfono (los pedidos de la Tienda), identificador de usuario, historial de compras, fotos o videos, atención al cliente y otro contenido del usuario: funcionamiento de la app.
- Da a los revisores un correo y una contraseña de una cuenta de prueba ya confirmada.
- En las notas explica por qué se pide cuenta antes de comprar. Texto sugerido:

> Purchases are linked to an I+D Balcón account because the same subscription unlocks the recipes on our website as well as in the app. Most of the content is free and available without an account. Purchases can be restored from Suscripción and Mi cuenta, and the account can be deleted from Mi cuenta.

> The Tienda section sells physical collectibles (ceramics, figurines) that are shipped or picked up at our restaurant, so it uses card payments through Stripe instead of In-App Purchase, as required by guideline 3.1.3(e). It contains no digital goods.

- Ten productos reales dados de alta en la Tienda antes de enviar: Apple rechaza secciones vacías o de ejemplo (regla 2.1).

Riesgo conocido: Apple a veces objeta que se pida cuenta antes de comprar (regla 5.1.1). La explicación anterior es la respuesta; si no la aceptan, habría que permitir comprar primero y crear la cuenta después.

## Regalos en el iPhone

Los QR del panel se canjean en la web y lo que abren también se ve en el iPhone. Apple no permite canjearlos dentro de la app. Para regalar desde el iPhone están los **códigos de oferta** de App Store Connect (mínimo 500 por lote, vigencia de hasta 6 meses, con la app ya publicada). La app ya tiene el botón «Usar código de App Store».

## Para quien programe

```sh
cd iphone && npm ci          # Node 24
npm run preparar             # copia la app web y sincroniza el proyecto de Xcode
node preparar.mjs --demo     # con datos simulados, para las pruebas
```

`www/` se genera: los cambios se hacen en la app web. `ios/App/Pruebas` compra dentro de la app con la tienda simulada de Xcode y corre en cada cambio (`.github/workflows/iphone.yml`). Los precios de `Tienda.storekit` son inventados.
