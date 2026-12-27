# I+D Balcón

App web de investigación y desarrollo de Balcón del Zócalo: recetario, libro, Tienda, comunidad, «En el medio» y panel de administración.

Es un sitio estático sin compilación: lo que está en el repositorio es lo que se publica. Las cuentas, el contenido y los permisos viven en Supabase; los pagos, en Stripe.

Todo el contenido es gratis, también el libro y su descarga. Lo único que la app cobra son piezas físicas de colección, en la Tienda.

- **Probar sin tocar nada real:** abre `index.html?demo=1`. Arriba se elige entre visitante, dos cuentas y administrador.
- **Ver la versión de iPhone en el navegador:** `index.html?demo=1&canal=ios`.
- **Activar foro, correos y pagos:** [ACTIVAR.md](ACTIVAR.md)
- **Publicar en la App Store:** [iphone/PUBLICAR.md](iphone/PUBLICAR.md)
- **Publicar en Play Store:** [android/PUBLICAR.md](android/PUBLICAR.md)

## Dónde está cada cosa

| Carpeta | Qué contiene |
| --- | --- |
| `app/main.js` | Arranque y navegación |
| `app/sections.js` | Tipos de sección. Agregar uno aquí lo hace aparecer en la página y en el editor |
| `app/model/site.js` | Forma del contenido, valores iniciales y paso desde el formato anterior |
| `app/cart.js` | Carrito de la Tienda, guardado en el dispositivo |
| `app/views/` | Recetario, libro, Tienda, comunidad, cuenta y textos legales (`legal.js`) |
| `app/editor/` | Editor sobre la página: borrador, fotos, secciones y páginas |
| `app/admin/` | Panel: fotos de «Lo nuevo», recetas, notas, libro, pedidos y productos de la Tienda, descuentos, moderación, personas |
| `app/services/` | Conexión con Supabase y su doble para la demostración, con los mismos métodos |
| `data/` | Recetas del libro, noticias de las revistas y municipios de México |
| `supabase/` | Base de datos (`.sql`) y pagos (`functions/`) |
| `iphone/` | App de iPhone: lleva dentro esta misma app web y agrega cómo guardar archivos en el teléfono |
| `android/` | App de Android: lleva dentro la misma app web. `app/services/android.js` conecta el botón de regresar y compartir |
| `.claude/skills/` | Skills de Claude para poner sonido a videos: `earshot`, `real-sfx` y `openverse-sfx`. No forman parte de la app |
| `assets/marca/` | Logo e íconos. Para cambiar de logo se reemplazan estos archivos o se sube uno desde el panel |

`assets/img` y `assets/projects` guardan fotos que usa el contenido publicado antes de esta versión.

## Reglas que no conviene romper

- Un solo formato de textos: título en su cartel naranja, derecho y siempre lo más grande de su sección o tarjeta; debajo, subtítulo, texto y nota. Los tamaños están juntos al inicio de `app/styles/base.css` (`--t-…`) y una prueba lo comprueba en cada pantalla.
<<<<<<< HEAD
- El repositorio es público: ninguna clave secreta va aquí.
- Los pagos se registran únicamente desde el servidor, después de comprobar la firma de Stripe.
- La Tienda vende solo piezas físicas y se cobra con Stripe en la web, el iPhone y Android: Apple (regla 3.1.3(e)) y Google piden cobrar lo físico fuera de sus tiendas. Lo digital nunca va en la Tienda.
- Los precios, las existencias y el total de un pedido los decide la base (`supabase/tienda.sql`), nunca el teléfono. Un pedido queda pagado solo con el aviso firmado de Stripe.
- En las apps de teléfono solo se venden objetos físicos. Vender contenido (recetas, el libro, una suscripción) obligaría a usar los cobros de Apple y de Google.
- Los QR de descuento (`features.offers` en `app/config.js`) se usan en la Tienda. Los que antes regalaban una suscripción o el libro avisan que ya todo es gratis.
- Un trabajo de la comunidad se ve solo si su autor lo hizo público y un administrador lo aprobó. Toda función nueva que muestre trabajos debe pedir `visibility='public' and approval='approved' and not hidden`.
=======
- El repositorio es público: ninguna clave secreta ni receta de pago va aquí. Las recetas reservadas se guardan en la base y se entregan solo a quien tiene acceso.
- Los permisos de suscripción se escriben únicamente desde el servidor.
- Un trabajo de la comunidad se ve solo si su autor lo hizo público y un administrador lo aprobó. Toda función nueva que muestre trabajos debe pedir `visibility='public' and approval='approved' and not hidden`.
- En el iPhone (`?canal=ios`) solo se vende con la compra de Apple: nada de Stripe, códigos QR ni enlaces a pagar en la web.
- Un recibo de Apple da acceso únicamente después de comprobar su firma en el servidor.
>>>>>>> origin/gh-pages
- La dirección del sitio no está fija en el código. Al mudar de alojamiento se cambia `APP_URL` en Supabase y `SITIO` en `service-health.yml`.

- Los archivos de `supabase/` no abren ni cierran transacciones: `activar.html` los junta en una sola, con `turno.sql` al principio, para que un error no deje la base a medias ni choque con quien usa la app.

## Localidad

Cada persona puede elegir su municipio o estado, a mano o con su ubicación, y ve primero lo de ahí. La elección vive solo en su dispositivo (`balcon-localidad`) y la posición no sale de él.

`app/model/places.js` decide qué es de casa, en este orden: el lugar que marcó el equipo en la receta o la nota, el lugar que nombra el texto (así entran solas las notas de las revistas) y el ingrediente principal que se da en ese estado. Los lugares usan las claves de INEGI: dos cifras el estado, cinco el municipio.

`data/municipios.json` sale del Censo 2020 de INEGI, tomado del paquete `catalogmx` 0.10.0 (BSD-2). Se descarga solo al buscar un lugar.

## Revistas

`data/media-sources.json` lista las seis revistas. Cada hora `media-news.yml` las lee y guarda título, resumen, foto y enlace. Si el feed no trae foto, se toma la que la propia nota ofrece para compartirse. Aunque no haya notas nuevas, la fecha de revisión se guarda al menos cada 12 horas. Si una revista no responde, se conserva su última copia y la app muestra el resumen en lugar de enviar a una página que no abre.

## Pruebas

```sh
node --test tests/modelo.test.mjs
node --experimental-strip-types --test tests/pagos.test.mjs
python3 -m unittest discover -s tests -p 'test_media_feed.py'
bash tests/sql/correr.sh                 # necesita PostgreSQL
node --test tests/navegador.test.mjs     # necesita Playwright con Chromium
node --test tests/condiciones.test.mjs   # internet lento, toques rápidos, varias cuentas
```

## Componentes de terceros

En el iPhone: Capacitor (MIT). En la web: PDF.js (Apache 2.0), qrcode-generator (MIT), jsQR (Apache 2.0), Raleway (SIL OFL 1.1, `vendor/fonts/LICENCIA-Raleway.txt`).

En `.claude/skills/`, copiadas de sus repositorios: [earshot](https://github.com/Leonxlnx/earshot) (`613c867`, MIT), [Real SFX](https://github.com/Clipwing/skills) (`edbefcb`, MIT; sonidos uisfx, CC0) y [openverse-sfx](https://github.com/varnan-tech/opendirectory) (`caac7cd`, MIT). Cambios locales: earshot se instala desde la versión revisada y openverse-sfx indica el límite real de búsquedas sin registro.
