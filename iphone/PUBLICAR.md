# Publicar I+D Balcón en la App Store

La app ya está construida y se prueba sola en un iPhone simulado. Lo que sigue solo se puede hacer con una cuenta de desarrollador de Apple. No hace falta una Mac.

## 1. Abrir la cuenta (99 USD al año)

En [developer.apple.com/programs/enroll](https://developer.apple.com/programs/enroll/).

- **A nombre del restaurante:** piden que sea una empresa legalmente constituida, un número D-U-N-S (gratuito), un correo con el dominio del restaurante y un sitio web en ese dominio. En la App Store aparece la razón social.
- **A nombre propio:** solo identificación y tarjeta. En la App Store aparece tu nombre legal.

La app es gratis y no vende contenido, así que no hace falta el contrato **Paid Apps** ni crear productos en Apple. Las piezas físicas de la Tienda se cobran con Stripe, sin comisión de Apple (regla 3.1.3(e)).

## 2. Registrar la app

En App Store Connect → **Apps → +**:

| Campo | Valor |
| --- | --- |
| Nombre | I+D Balcón |
| Idioma principal | Español (México) |
| Bundle ID | `com.balcondelzocalo.idbalcon` (se crea antes en Certificates, Identifiers & Profiles, tipo App) |
| SKU | `idbalcon` |

El Bundle ID ya no se puede cambiar después de subir la primera versión.

## 3. Subir la app sin Mac

1. En App Store Connect → **Users and Access → Integrations → App Store Connect API** crea una llave con acceso **Admin** y descarga el archivo `.p8` (solo se puede una vez).
2. En GitHub → **Settings → Secrets and variables → Actions** guarda estos secretos:
   - `APPLE_TEAM_ID`: Team ID, en developer.apple.com → Membership.
   - `APPLE_KEY_ID` y `APPLE_ISSUER_ID`: aparecen junto a la llave.
   - `APPLE_KEY`: el contenido completo del archivo `.p8`.
3. En la pestaña **Variables** guarda `APP_URL`: la dirección pública de la app.
4. Ejecuta **Actions → Enviar la app a App Store Connect**. En unos minutos aparece en TestFlight.

Esas llaves nunca van en un archivo del repositorio, que es público.

## 4. Probar en un iPhone de verdad

Instala la app desde TestFlight. Revisa que se pueda entrar a la cuenta, leer el libro y guardarlo con **Descargar PDF**.

## 5. Enviar a revisión

- Completa antes los datos legales (paso 5 de [ACTIVAR.md](../ACTIVAR.md)): Apple revisa el aviso de privacidad y no debe decir «Texto preliminar».
- Pon la dirección de la página de privacidad (la de la app, terminada en `#privacidad`).
- En **App Privacy** declara lo mismo que el aviso de privacidad y `PrivacyInfo.xcprivacy`. Todo va ligado a la identidad y nada se usa para rastrear:
  - Correo electrónico: funcionamiento de la app y publicidad o marketing propio (el boletín).
  - Nombre, dirección física y número de teléfono (los pedidos de la Tienda), identificador de usuario, historial de compras, fotos o videos, atención al cliente y otro contenido del usuario: funcionamiento de la app.
  - Ubicación: no se declara. La posición se usa solo dentro del teléfono para encontrar el municipio, y la localidad elegida tampoco sale de él.
- Da a los revisores un correo y una contraseña de una cuenta de prueba ya confirmada.
- En las notas explica qué se vende. Texto sugerido:

> All content in the app, including the recipes and the book, is free and available without an account. An account is only needed to take part in the community or to buy from the Tienda section, and it can be deleted from Mi cuenta. The app does not sell digital goods or subscriptions.

> The Tienda section sells physical collectibles (ceramics, figurines) that are shipped or picked up at our restaurant, so it uses card payments through Stripe instead of In-App Purchase, as required by guideline 3.1.3(e). It contains no digital goods.

- Ten productos reales dados de alta en la Tienda antes de enviar: Apple rechaza secciones vacías o de ejemplo (regla 2.1).

Riesgo conocido: Apple a veces objeta que se pida cuenta antes de comprar (regla 5.1.1). La explicación anterior es la respuesta; si no la aceptan, habría que permitir comprar primero y crear la cuenta después.

## Para quien programe

```sh
cd iphone && npm ci          # Node 24
npm run preparar             # copia la app web y sincroniza el proyecto de Xcode
node ../scripts/preparar-app.mjs iphone --demo   # con datos simulados, para las pruebas
```

`www/` se genera: los cambios se hacen en la app web. `ios/App/Pruebas` recorre la app dentro de un iPhone simulado y corre en cada cambio (`.github/workflows/iphone.yml`).
