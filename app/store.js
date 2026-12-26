// Estado compartido de la app y las operaciones que lo cambian.
import { config } from './config.js';
import { SupabaseService } from './services/supabase.js';
import { DemoService } from './services/demo.js';
import { PENDING_ACTIVATION } from './services/errors.js';
import { readSite, writeDocument } from './model/site.js';
import { isPlace } from './model/places.js';

const CACHE_KEY = 'balcon-sitio';
const FAVORITES_KEY = 'balcon-favoritos';
const HOME_KEY = 'balcon-localidad';

export const service = config.demo ? new DemoService(() => new SupabaseService(config.service).published()) : new SupabaseService(config.service);
export const state = { document: null, revision: 0, site: null, account: null, bookRecipes: [], media: null, editing: false, offline: false, home: null };

const readJSON = async (path) => { const response = await fetch(path, { cache: 'no-cache' }); if (!response.ok) throw new Error(`No se pudo leer ${path}`); return response.json(); };
const readLocal = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const writeLocal = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sin espacio */ } };

// ───── Localidad de la persona: vive solo en este dispositivo ─────
// `state.home` es una localidad, OUTSIDE si vive fuera de México, «luego» si prefirió no elegir o null si nunca se le ha preguntado.
state.home = readLocal(HOME_KEY);
export const home = () => (isPlace(state.home) ? state.home : null);
export const setHome = (choice) => {
  state.home = choice;
  if (choice) writeLocal(HOME_KEY, choice); else localStorage.removeItem(HOME_KEY);
  dispatchEvent(new Event('localidad'));
};
let places = null;
export const loadPlaces = async () => { places ??= (await readJSON('data/municipios.json')).municipios; return places; };

const useDocument = ({ document, revision }) => { state.document = document; state.revision = revision; state.site = readSite(document); };

// Muestra de inmediato la última copia conocida y la reemplaza cuando responde el servidor.
export const loadContent = async () => {
  const cached = config.demo ? null : readLocal(CACHE_KEY);
  useDocument(cached ?? { document: null, revision: 0 });
  const recipes = readJSON('data/recetas-libro.json').then((data) => { state.bookRecipes = data.recipes; }).catch(console.error);
  const fresh = service.published().then((published) => {
    state.offline = false;
    const changed = published.revision !== cached?.revision;
    if (!config.demo) writeLocal(CACHE_KEY, { document: published.document, revision: published.revision });
    if (changed) useDocument(published);
    return changed;
  }).catch((error) => { console.error(error); state.offline = true; return false; });
  await recipes;
  return { hasCopy: Boolean(cached), fresh };
};
export const loadMedia = async () => { state.media ??= await readJSON('data/media-news.json').catch(() => ({ sources: [] })); return state.media; };

let examples = null;
// Los proyectos de ejemplo que ya tenía la galería: se ven mientras un administrador no los quite.
export const exampleWorks = async () => { examples ??= await readJSON('data/trabajos-ejemplo.json').then((data) => data.works).catch(() => []); return examples.filter((work) => !(state.site.hiddenWorks ?? []).includes(work.id)); };

export const loadAccount = async () => {
  state.account = null;
  if (!service.user) return;
  const fallback = { name: service.user.name || service.user.email.split('@')[0], confirmed: service.user.confirmed, subscribed: false, access: [], discounts: [], favorites: [], pendingActivation: true };
  try { state.account = (await service.rpc('my_account')) ?? fallback; } catch (error) { if (error.code !== PENDING_ACTIVATION) console.error(error); state.account = fallback; }
};
export const publishSite = async (site) => {
  const result = await service.publish(writeDocument(state.document, site), state.revision);
  useDocument(result);
  if (!config.demo) writeLocal(CACHE_KEY, { document: result.document, revision: result.revision });
};

// ───── Recetas ─────
const isIllustrated = (recipe) => Boolean(recipe.image?.src ?? recipe.image);
export const allRecipes = (site = state.site, { includeHidden = false } = {}) => {
  const fromBook = state.bookRecipes.map((recipe) => ({ ...recipe, access: 'libre', ...site.bookRecipes[recipe.id], fromBook: true }));
  return [...site.recipes, ...fromBook].filter((recipe) => includeHidden || !recipe.hidden).sort((a, b) => isIllustrated(b) - isIllustrated(a));
};
export const findRecipe = (id, site = state.site) => allRecipes(site, { includeHidden: service.isAdmin }).find((recipe) => recipe.id === id);
export const canOpen = (recipe) => recipe.access !== 'suscripcion' || service.isAdmin || state.account?.subscribed || state.account?.access?.some((item) => item.product_id === `receta-${recipe.id}`);

export const favorites = () => new Set([...(readLocal(FAVORITES_KEY) ?? []), ...(state.account?.favorites ?? [])]);
export const toggleFavorite = async (id) => {
  const current = favorites(); const on = !current.has(id);
  if (on) current.add(id); else current.delete(id);
  writeLocal(FAVORITES_KEY, [...current]);
  if (state.account) { state.account.favorites = [...current]; await service.rpc('set_mark', { p_kind: 'recipe', p_id: id, p_mark: 'save', p_on: on }).catch(() => null); }
  return on;
};
