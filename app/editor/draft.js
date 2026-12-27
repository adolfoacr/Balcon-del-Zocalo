// Borrador del editor: historial para deshacer, guardado automático y publicación.
import { readItem, writeItem, removeItem } from '../lib/idb.js';
import { debounce } from '../lib/dom.js';
import { config } from '../config.js';
import { state, publishSite, reloadDocument } from '../store.js';
import { siteProblems, readSite, withTitles } from '../model/site.js';

const KEY = config.demo ? 'borrador-demo' : 'borrador';
const HISTORY_LIMIT = 80;
const channel = 'BroadcastChannel' in globalThis ? new BroadcastChannel('balcon-borrador') : null;

export const readDraft = () => readItem(KEY).then((draft) => draft && { ...draft, site: withTitles(draft.site) }).catch(() => null);
export const onDraftSaved = (listener) => channel?.addEventListener('message', listener);
const storeDraft = async (site, revision) => { await writeItem(KEY, { site, revision, savedAt: Date.now() }); channel?.postMessage('guardado'); };

export class Draft {
  constructor(site, { saved = false } = {}) {
    this.site = structuredClone(site); this.past = []; this.future = []; this.last = JSON.stringify(this.site); this.hasChanges = saved; this.onChange = () => {};
    this.saveSoon = debounce(() => storeDraft(this.site, state.revision).then(() => this.onChange('guardado')).catch(() => this.onChange('sin-guardar')), 500);
    this.commitSoon = debounce(() => this.commit(), 500);
  }
  // Cada cambio terminado es un paso que se puede deshacer; escribir seguido cuenta como un solo paso.
  commit() {
    const now = JSON.stringify(this.site); if (now === this.last) return;
    this.past.push(this.last); if (this.past.length > HISTORY_LIMIT) this.past.shift();
    this.future = []; this.last = now; this.hasChanges = true; this.onChange('cambio'); this.saveSoon();
  }
  #travel(from, to) { this.commit(); const target = from.pop(); if (!target) return false; to.push(this.last); this.last = target; this.site = JSON.parse(target); this.hasChanges = true; this.onChange('cambio'); this.saveSoon(); return true; }
  undo() { return this.#travel(this.past, this.future); }
  redo() { if (!this.future.length) return false; const target = this.future.pop(); this.past.push(this.last); this.last = target; this.site = JSON.parse(target); this.onChange('cambio'); this.saveSoon(); return true; }
  async publish() {
    this.commit(); const [problem] = siteProblems(this.site); if (problem) throw new Error(problem);
    await publishSite(this.site); await removeItem(KEY); this.hasChanges = false; this.past = []; this.future = [];
  }
  async discard() { await removeItem(KEY); this.hasChanges = false; }
}
// Guarda y publica un cambio puntual del panel (una receta, una nota) sin perder el borrador de diseño que esté abierto.
// Si otra persona publicó mientras tanto, el cambio se aplica sobre lo último publicado: no se pierde lo de nadie.
export const saveContent = async (change) => {
  const draft = await readDraft();
  const apply = async () => {
    const next = structuredClone(readSite(state.document)); change(next);
    const [problem] = siteProblems(next); if (problem) throw new Error(problem);
    const wasCurrent = draft?.revision === state.revision; await publishSite(next); return wasCurrent;
  };
  const wasCurrent = await apply().catch(async (error) => { if (error.code !== 'revision_conflict') throw error; await reloadDocument(); return apply(); });
  if (draft && wasCurrent) { change(draft.site); await storeDraft(draft.site, state.revision); }
};
