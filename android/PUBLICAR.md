# Publicar I+D Balcón en Play Store

La app ya está construida y se prueba sola en teléfonos virtuales. Lo que sigue solo se puede hacer con una cuenta de Google Play. Se hace desde cualquier computadora con un navegador.

## 1. Abrir la cuenta (25 USD, un solo pago)

En [play.google.com/console/signup](https://play.google.com/console/signup).

| | A nombre del restaurante | A nombre propio |
| --- | --- | --- |
| Piden | Número D-U-N-S, sitio web, teléfono y correo de la empresa | Identificación y domicilio |
| Prueba obligatoria | No | 12 personas usando la app 14 días seguidos, y después hasta 7 días de revisión |
| Se ve en Play Store | Nombre, correo y teléfono de la empresa | Nombre elegido y un correo |

El D-U-N-S es un solo número y sirve para Google y para Apple. Búscalo o pídelo gratis en el [buscador de Apple](https://developer.apple.com/enroll/duns-lookup/): calculan hasta cinco días hábiles, aunque la emisora puede tardar hasta 30 días. [CIAL Dun & Bradstreet](https://es.cialdnb.com/duns-number), que lo emite en México, ofrece entrega en 48 a 72 horas con costo. La razón social y el domicilio deben escribirse exactamente igual en los dos lados.

Fuentes: [datos para abrir la cuenta](https://support.google.com/googleplay/android-developer/answer/13628312?hl=es-419) y [prueba de 14 días](https://support.google.com/googleplay/android-developer/answer/14151465?hl=es-419).

La app no cobra nada digital, así que no hace falta cuenta de pagos de Google. La Tienda vende piezas físicas y cobra con Stripe: Google lo permite.

## 2. Guardar la llave en GitHub

Cada versión se firma con una llave. En GitHub → **Settings → Secrets and variables → Actions** guarda dos secretos, `ANDROID_LLAVE` y `ANDROID_LLAVE_CLAVE`, con los valores del archivo que te entregó Claude. En la pestaña **Variables** guarda `APP_URL`: la dirección pública de la app.

Conserva una copia de ese archivo en un lugar seguro y nunca lo pongas en el repositorio, que es público. Si se pierde, se puede pedir una llave nueva desde Play Console, en **Integridad de la app**.

## 3. Armar el archivo

En GitHub ejecuta **Actions → Armar la app para Play Store**. Al terminar, descarga `id-balcon-…-play-store`, abre el zip y guarda el archivo `app-release.aab`.

## 4. Crear la app en Play Console

**Crear app**, con estos datos:

| Campo | Valor |
| --- | --- |
| Nombre | I+D Balcón |
| Idioma predeterminado | Español (Latinoamérica) o Español (México) |
| Tipo | App, gratis |

El identificador, `com.balcondelzocalo.idbalcon`, lo toma del archivo y ya no se puede cambiar. Una app gratuita no puede pasar después a ser de pago.

## 5. Probarla

En **Prueba interna** crea una versión, sube el `app-release.aab`, acepta la firma de Google y agrega los correos de quienes la probarán. En minutos pueden instalarla con el enlace que da la página. Con una cuenta a nombre propio, abre además la **Prueba cerrada** con al menos 12 personas: los 14 días cuentan desde que aceptan la invitación.

## 6. Contenido de la app

En **Política → Contenido de la app**:

| Sección | Respuesta |
| --- | --- |
| Política de privacidad | La dirección pública terminada en `#privacidad`. No debe decir «Texto preliminar»: completa antes el paso 5 de [ACTIVAR.md](../ACTIVAR.md) |
| Anuncios | No |
| Datos de acceso | Parte de la app pide cuenta: escribe el correo y la contraseña de una cuenta de prueba ya confirmada |
| Público objetivo | 18 años o más. Las edades menores suman las reglas para familias |
| Clasificación del contenido | Las personas publican y conversan entre ellas; hay filtro, reportes, bloqueo y moderación. Aparecen bebidas alcohólicas en recetas |
| Borrado de cuentas | La dirección pública terminada en `#borrar-cuenta` |

**Seguridad de los datos.** Se envían cifrados y se pueden borrar. No se comparten con terceros para publicidad:

| Dato | Obligatorio | Para qué |
| --- | --- | --- |
| Nombre e identificador de usuario | Solo con cuenta | Funcionamiento de la app y gestión de la cuenta |
| Correo electrónico | Solo con cuenta o boletín | Lo anterior y mensajes del equipo |
| Fotos, archivos y otro contenido que la persona publica | Opcional | Funcionamiento de la app |
| Mensajes a Contacto | Opcional | Atención |
| Dirección, teléfono e historial de compras | Solo al comprar en la Tienda | Entregar la pieza |

La ubicación no se declara: se compara dentro del teléfono y no se envía, y Google [solo pide declarar lo que sale del dispositivo](https://support.google.com/googleplay/android-developer/answer/10787469?hl=es-419).

Si cambia lo que la app guarda, cambian esta tabla y el aviso de privacidad.

## 7. Ficha de Play Store

- Ícono de 512 × 512 (PNG) y gráfico de funciones de 1024 × 500 (sin transparencia).
- De 2 a 8 capturas de teléfono, en vertical 9:16.
- Descripción breve, hasta 80 caracteres. Sugerida: «Recetas, fermentos y aprovechamientos del laboratorio de Balcón del Zócalo.»
- Descripción completa, categoría **Comer y beber**, correo de contacto.

## 8. Enviar a revisión

En **Producción** crea la versión con el mismo archivo, elige los países y envíala. En una cuenta nueva la revisión puede tardar siete días o más, así que conviene mandarla al menos diez días antes de la fecha de lanzamiento. Con **Publicación administrada** queda aprobada y tú eliges el momento de publicarla.

## Versiones siguientes

Lo que se publica desde el panel (recetas, fotos, Lo nuevo, Tienda) llega solo a la app. Un cambio en el código no: hay que repetir los pasos 3 y 8 con un número de versión nuevo.

## Para quien programe

```sh
cd android && npm ci         # Node 24, Java 21 y el SDK de Android
npm run preparar             # copia la app web y sincroniza el proyecto
node ../scripts/preparar-app.mjs android --demo && npx cap sync android   # con datos simulados, para las pruebas
cd android && ./gradlew assembleDebug
```

`www/` se genera: los cambios se hacen en la app web. `tests/android.test.mjs` recorre la app instalada en cada cambio (`.github/workflows/android.yml`).
