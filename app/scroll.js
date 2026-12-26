// Altura de cada página del historial: al volver, la lista sigue donde se dejó aunque tarde en llegar.
const KEY = 'balcon-alturas';
const PATIENCE = 4000; // milisegundos que se espera a que la lista crezca lo suficiente
const GESTURES = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
const heights = (() => { try { return JSON.parse(sessionStorage.getItem(KEY)) ?? {}; } catch { return {}; } })();
let entry = null;

export const rememberHeight = () => { if (entry) heights[entry] = Math.round(scrollY); };
// La altura guardada de la página que se abre; 0 si es nueva.
export const openEntry = () => {
  entry = history.state?.entrada ?? null;
  if (!entry) { entry = crypto.randomUUID(); history.replaceState({ ...history.state, entrada: entry }, ''); }
  return heights[entry] ?? 0;
};
// Baja hasta esa altura y, si el contenido todavía no llega, lo intenta mientras crece. Un gesto de la persona lo cancela.
export const scrollToHeight = (top) => {
  const reach = () => { scrollTo({ top, behavior: 'instant' }); return scrollY >= top - 1; };
  if (reach()) return undefined;
  const watcher = new ResizeObserver(() => { if (reach()) stop(); });
  const stop = () => { watcher.disconnect(); clearTimeout(timer); GESTURES.forEach((type) => removeEventListener(type, stop)); };
  const timer = setTimeout(stop, PATIENCE);
  watcher.observe(document.body); GESTURES.forEach((type) => addEventListener(type, stop, { passive: true }));
  return stop;
};
export const startHeights = () => {
  history.scrollRestoration = 'manual';
  addEventListener('pagehide', () => { rememberHeight(); try { sessionStorage.setItem(KEY, JSON.stringify(heights)); } catch { /* sin almacenamiento */ } });
};
