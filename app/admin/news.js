// «Lo nuevo»: el carrusel de hasta arriba de Inicio. Subir, ordenar y quitar fotos sin entrar al editor.
import { html, $, render, withBusy, toast, uid } from '../lib/dom.js';
import { icon } from '../lib/icons.js';
import { state } from '../store.js';
import { NEWS_ID, defaultSite } from '../model/site.js';
import { SECTIONS } from '../sections.js';
import { saveContent } from '../editor/draft.js';
import { mountFields } from '../editor/fields.js';
import { uploadPhoto } from '../editor/photo.js';
import { loadEditorStyles } from './content.js';

const FRAME = { ratio: 1.6, phoneRatio: 366 / 530 }; // la forma del carrusel en computadora y en teléfono
const slidesField = SECTIONS.banner.fields.find((field) => field.key === 'slides');
const PHOTOS = { ...slidesField, label: 'Fotos', itemName: 'foto', listOnly: true, title: (slide) => slide.title || 'Foto sin título', fields: slidesField.fields.filter((field) => field.key !== 'subtitle') };

const findNews = (site) => site.pages.inicio.find((section) => section.id === NEWS_ID);
// Si alguien quitó el carrusel desde el editor, vuelve a su lugar al publicar.
const ensureNews = (site) => { if (!findNews(site)) site.pages.inicio.unshift(findNews(defaultSite())); return findNews(site); };
const newSlide = (src) => ({ id: uid('d'), title: '', subtitle: '', text: '', linkLabel: '', link: '', image: { src, alt: '', x: 50, y: 50, zoom: 1, fit: 'cover' } });

// Lo que no se ha publicado sigue aquí si la persona sale a otra pantalla y regresa.
let unpublished = null;

export const mountNews = (box) => {
  loadEditorStyles();
  const news = unpublished ?? { slides: structuredClone(ensureNews(structuredClone(state.site)).slides) };
  render(box, html`<p class="bajada">Es lo primero que se ve en Inicio. Las fotos pasan solas y la primera de la lista sale primero.</p>
    <form class="formulario ancho-form"><div class="acciones"><label class="boton dorado subir">${icon('foto')}<span>Subir fotos</span><input type="file" accept="image/*" multiple class="oculto-visual"></label><span class="suave" role="status"></span></div>
      <div data-photos></div><p class="suave">Toca una foto para encuadrarla o ponerle título, texto y botón. Nada de eso es obligatorio.</p>
      <div class="acciones barra-guardar"><button class="boton dorado">Publicar</button><a class="boton linea" href="#inicio">Ver Inicio</a></div></form>`);
  const form = $('form', box); const picker = $('input[type=file]', form); const publish = $('.barra-guardar .boton', form); const status = $('[role=status]', form);
  const markChanged = () => { unpublished = news; form.dataset.pendiente = ''; publish.disabled = false; };
  const list = mountFields($('[data-photos]', form), [PHOTOS], news, { site: state.site, ratioFor: () => FRAME, changed: ({ onlyFocus }) => { if (!onlyFocus) markChanged(); } });
  publish.disabled = true; if (unpublished) { markChanged(); status.textContent = 'Tienes cambios sin publicar.'; }

  const upload = async (files) => {
    const room = PHOTOS.max - news.slides.length; const chosen = files.slice(0, room); const added = [];
    if (chosen.length < files.length) toast(`Caben ${PHOTOS.max} fotos. Quita alguna para subir más.`, 'error');
    try {
      for (const [index, file] of chosen.entries()) { status.textContent = `Subiendo ${index + 1} de ${chosen.length}…`; added.push(newSlide(await uploadPhoto(file))); }
    } finally {
      // Si una falla a medio camino, las que ya subieron no se pierden.
      status.textContent = ''; if (added.length) { news.slides.unshift(...added); markChanged(); list.draw(); status.textContent = 'Listas. Falta publicarlas.'; }
    }
  };
  picker.addEventListener('change', async () => {
    const files = [...picker.files]; picker.value = ''; const hadChanges = !publish.disabled; publish.disabled = true;
    await withBusy(picker, () => upload(files)); publish.disabled = !(hadChanges || unpublished);
  });
  form.addEventListener('submit', (event) => { event.preventDefault(); withBusy(publish, async () => {
    await saveContent((site) => { Object.assign(ensureNews(site), { slides: structuredClone(news.slides), hidden: false }); });
    unpublished = null; delete form.dataset.pendiente; toast('Publicado. Ya lo ven todos.'); location.hash = '#inicio';
  }); });
  const warn = (event) => { if (unpublished) event.preventDefault(); }; addEventListener('beforeunload', warn);
  return () => removeEventListener('beforeunload', warn);
};
