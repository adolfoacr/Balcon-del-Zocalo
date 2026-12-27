// Servicio simulado: la app completa funciona en el navegador, sin tocar la base real.
// Repite las reglas de supabase/plataforma.sql para poder probarlas con distintas cuentas.
import { forbiddenWord } from './filter.js';
import { toServiceError } from './errors.js';
import { withMargin } from '../model/access.js';

const KEY = 'bz-demo-5';
const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
const id = () => crypto.randomUUID();
const fail = (reason) => { throw toServiceError(400, { message: reason }); };
export const PEOPLE = {
  visitante: null,
  cuenta: { id: 'u-ana', email: 'ana@demo.mx', name: 'Ana (demo)', confirmed: true },
  otra: { id: 'u-beto', email: 'beto@demo.mx', name: 'Beto (demo)', confirmed: true },
  admin: { id: 'u-admin', email: 'admin@demo.mx', name: 'Checo (demo)', confirmed: true, role: { owner: true, chef: true } },
};
const seed = () => ({
  person: 'visitante', document: null, revision: 0, revisions: [], names: {}, banned: [], sentWorks: [], blocks: [], reports: [], words: [], marks: [], entitlements: [], offers: [], codes: [], attempts: [], premium: {}, newsletter: [], messages: [], notifications: [],
  topics: [
    { id: 't-1', author_id: 'u-beto', category: 'tecnicas', title: '¿A qué temperatura secan la cáscara de piña?', body: 'Tema de ejemplo de la demostración. Busco que no pierda aroma.', pinned: false, locked: false, hidden: false, created_at: ago(2) },
    { id: 't-2', author_id: 'u-admin', category: 'general', title: 'Bienvenida al foro', body: 'Tema de ejemplo de la demostración. Preséntate y cuenta qué estás fermentando.', pinned: true, locked: false, hidden: false, created_at: ago(6) },
  ],
  replies: [{ id: 'r-1', topic_id: 't-1', author_id: 'u-admin', body: 'A 55 °C durante unas diez horas, volteando a la mitad. (Respuesta de ejemplo).', hidden: false, created_at: ago(1) }],
  reviews: [{ id: 'v-1', author_id: 'u-beto', rating: 5, hidden: false, created_at: ago(3) }],
  works: [{ id: 'w-1', author_id: 'u-beto', title: 'Tepache de cáscara de mango', kind: 'development', summary: 'Trabajo de ejemplo de la demostración: aprovechar la cáscara de la temporada.', body: 'Lavar la cáscara, cubrir con agua y piloncillo, tapar con tela y fermentar de dos a tres días. Colar y enfriar.', reference_url: '', attachment_paths: [], visibility: 'public', status: 'received', feedback: '', approval: 'approved', approval_note: '', hidden: false, created_at: ago(4) }],
  products: [
    { id: 'suscripcion-anual', kind: 'year', apple_product_id: 'com.balcondelzocalo.idbalcon.anual', name: 'Suscripción anual', description: 'Todas las recetas para suscriptores y el libro completo durante un año.', price_cents: null, currency: 'mxn', active: true },
    { id: 'suscripcion-mensual', kind: 'month', apple_product_id: 'com.balcondelzocalo.idbalcon.mensual', name: 'Suscripción mensual', description: 'Todas las recetas para suscriptores y el libro completo, mes a mes.', price_cents: null, currency: 'mxn', active: true },
    { id: 'libro-pdf', kind: 'item', apple_product_id: 'com.balcondelzocalo.idbalcon.libro', name: 'Libro en PDF', description: 'Del descarte al descubrimiento I+D Balcón, para descargar y conservar.', price_cents: null, currency: 'mxn', active: true },
  ],
});
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const newCode = () => [...crypto.getRandomValues(new Uint8Array(20))].map((byte, index) => (index && index % 5 === 0 ? '-' : '') + ALPHABET[byte % 32]).join('');
const cleanCode = (code) => String(code).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
const addMonths = (months) => { const date = new Date(); date.setMonth(date.getMonth() + months); return date.toISOString(); };

export class DemoService {
  // `readPublished` lee, sin sesión, lo que ya está publicado: la demostración empieza con el contenido real.
  constructor(readPublished) {
    this.readPublished = readPublished; this.configured = true; this.isDemo = true; this.notice = ''; this.issue = '';
    try { this.data = JSON.parse(localStorage.getItem(KEY)) ?? seed(); } catch { this.data = seed(); }
  }
  #save() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { throw toServiceError(400, { message: 'demo_lleno' }); } }
  get user() { return PEOPLE[this.data.person]; }
  get role() { return this.user?.role ?? null; }
  get isAdmin() { return Boolean(this.role); }
  get isOwner() { return this.isAdmin; }
  get isChef() { return this.isAdmin; }
  become(person) { this.data.person = person; this.#save(); }
  reset() { localStorage.removeItem(KEY); }
  async restore() { /* la cuenta elegida ya está guardada */ }
  async login() { this.become('cuenta'); }
  async register() { this.become('cuenta'); return true; }
  async logout() { this.become('visitante'); }
  async recover() { /* sin correo en la demostración */ }
  async changePassword() { /* sin contraseña en la demostración */ }
  async published() {
    if (this.data.document) return { document: this.data.document, revision: this.data.revision };
    try { return { document: (await this.readPublished()).document, revision: this.data.revision }; } catch { return { document: null, revision: this.data.revision }; }
  }
  async publish(document, revision) {
    if (revision !== this.data.revision) fail('revision_conflict');
    const own = { v2: document.v2 }; // el formato anterior no se copia: puede pesar más de lo que guarda un navegador
    this.data.revision += 1; this.data.document = own;
    this.data.revisions = [{ revision: this.data.revision, document: own, created_at: new Date().toISOString() }, ...this.data.revisions].slice(0, 5);
    try { this.#save(); } catch { this.data.revisions.length = 1; this.#save(); }
    return { revision: this.data.revision, document: own };
  }
  async history() { return this.data.revisions; }
  async works(mineOnly) { return this.data.works.filter((work) => !mineOnly || work.author_id === this.user?.id).map((work) => ({ ...work, author_name: this.#name(work.author_id) })); }
  async worksToApprove() { return (await this.works(false)).filter((work) => work.visibility === 'public' && work.approval === 'pending').reverse(); }
  async deleteWork(work) { await this.rpc('delete_content', { p_kind: 'work', p_id: work.id }); }
  async deleteWorkFiles() { /* la demostración no guarda archivos */ }
  // La demostración guarda todo en este navegador: las fotos se reducen para que quepan.
  async upload(file) { const bitmap = await createImageBitmap(file); const ratio = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height)); const canvas = Object.assign(document.createElement('canvas'), { width: bitmap.width * ratio, height: bitmap.height * ratio }); canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height); return canvas.toDataURL('image/webp', 0.7); }
  async uploadWork() { return 'demo/archivo.pdf'; }
  async uploadBook() { this.data.bookUploaded = true; this.#save(); return 'libro.pdf'; }
  async workFile() { return 'assets/books/libro-bz-20261110.pdf'; }
  async bookFile() { if (!this.#hasAccess('libro-pdf')) fail('subscription_required'); return 'assets/books/libro-bz-20261110.pdf'; }
  async pay(action, productId) {
    if (action !== 'checkout') return { ok: true };
    const product = this.data.products.find((item) => item.id === productId);
    if (!product?.price_cents) fail('price_missing');
    this.data.entitlements.push({ id: id(), user_id: this.#member(), product_id: product.kind === 'item' ? product.id : 'suscripcion', source: 'stripe', expires_at: product.kind === 'item' ? null : withMargin(addMonths(product.kind === 'year' ? 12 : 1)), renews: product.kind !== 'item' });
    this.data.codes.filter((code) => code.redeemed_by === this.user.id && !code.used).forEach((code) => { code.used = true; });
    this.#save(); return { url: `${location.pathname}${location.search}#cuenta/pago-listo` };
  }
  // Lee el recibo sin comprobar la firma: eso lo hace el servidor real.
  async confirmApple(receipts) {
    const me = this.#member();
    const results = receipts.map((receipt) => {
      const purchase = JSON.parse(atob(receipt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      const product = this.data.products.find((item) => item.apple_product_id === purchase.productId); if (!product) return 'unknown_product';
      const external = String(purchase.originalTransactionId); const known = this.data.entitlements.find((item) => item.source === 'apple' && item.external === external);
      if (known && known.user_id !== me) return 'other_account';
      const access = { user_id: me, product_id: product.kind === 'item' ? product.id : 'suscripcion', source: 'apple', external, expires_at: purchase.expiresDate ? withMargin(purchase.expiresDate) : null, renews: product.kind !== 'item' };
      if (known) Object.assign(known, access); else this.data.entitlements.push({ id: id(), ...access });
      return 'ok';
    });
    this.#save(); return results;
  }
  async deleteAccount() { const me = this.user.id; for (const key of ['topics', 'replies', 'reviews', 'works']) this.data[key] = this.data[key].filter((item) => item.author_id !== me); this.data.entitlements = this.data.entitlements.filter((item) => item.user_id !== me); this.become('visitante'); }

  #name(userId) { return this.data.names[userId] ?? Object.values(PEOPLE).find((person) => person?.id === userId)?.name ?? 'Participante'; }
  #member() { if (!this.user) fail('confirmed_account_required'); if (this.data.banned.includes(this.user.id)) fail('account_suspended'); return this.user.id; }
  #clean(text) { if (forbiddenWord(text, this.data.words)) fail('forbidden_language'); }
  #blocked(authorId) { return this.data.blocks.some((block) => block.by === this.user?.id && block.who === authorId); }
  #visible(item) { return (!item.hidden || this.isAdmin) && !this.#blocked(item.author_id); }
  #collection(kind) { return this.data[{ topic: 'topics', reply: 'replies', review: 'reviews', work: 'works' }[kind]]; }
  #find(kind, itemId) { return this.#collection(kind)?.find((item) => item.id === itemId) ?? fail('content_not_found'); }
  #workLimit(isNew, isPublic) {
    if (this.isAdmin) return null;
    const me = this.user.id; const sent = (days) => this.data.sentWorks.filter((item) => item.by === me && item.at > Date.now() - days * DAY).length;
    if (isNew && sent(1) >= 3) return 'daily_submission_limit';
    if (isNew && sent(30) >= 10) return 'monthly_submission_limit';
    return isPublic && this.data.works.filter((work) => work.author_id === me && work.visibility === 'public' && work.approval === 'pending').length >= 3 ? 'pending_submission_limit' : null;
  }
  #hasAccess(product = 'suscripcion') { return this.isAdmin || this.data.entitlements.some((item) => item.user_id === this.user?.id && (!item.expires_at || item.expires_at > new Date().toISOString()) && ['suscripcion', product].includes(item.product_id)); }
  #post(item) { return { ...item, author_name: this.#name(item.author_id), mine: item.author_id === this.user?.id }; }

  async rpc(name, args = {}) {
    const handler = this.#handlers[name];
    if (!handler) throw toServiceError(404, { code: 'PGRST202' });
    if (name.startsWith('admin_') && !this.isAdmin) fail('admin_required');
    const result = handler(args); this.#save(); return structuredClone(result ?? null);
  }
  #handlers = {
    forum_list: ({ p_category: category, p_take: take = 20, p_skip: skip = 0 }) => this.data.topics.filter((topic) => this.#visible(topic) && (!category || topic.category === category))
      .map((topic) => { const replies = this.data.replies.filter((reply) => reply.topic_id === topic.id); return { ...this.#post(topic), reply_count: replies.length, last_activity: replies.at(-1)?.created_at ?? topic.created_at }; })
      .sort((a, b) => b.pinned - a.pinned || b.last_activity.localeCompare(a.last_activity)).slice(skip, skip + take),
    forum_thread: ({ p_topic: topicId, p_take: take = 50, p_skip: skip = 0 }) => { const topic = this.#find('topic', topicId); if (!this.#visible(topic)) fail('content_not_found'); return { ...this.#post(topic), replies: this.data.replies.filter((reply) => reply.topic_id === topicId && this.#visible(reply)).slice(skip, skip + Math.min(take, 100)).map((reply) => this.#post(reply)) }; },
    forum_post_topic: ({ p_title: title, p_body: body, p_category: category }) => { const author = this.#member(); this.#clean(`${title} . ${body}`); if (title.trim().length < 4 || body.trim().length < 5) fail('invalid_post'); const topic = { id: id(), author_id: author, category, title: title.trim(), body: body.trim(), pinned: false, locked: false, hidden: false, created_at: new Date().toISOString() }; this.data.topics.push(topic); return topic.id; },
    forum_post_reply: ({ p_topic: topicId, p_body: body }) => { const author = this.#member(); this.#clean(body); if (this.#find('topic', topicId).locked) fail('topic_locked'); if (body.trim().length < 2) fail('invalid_post'); const reply = { id: id(), topic_id: topicId, author_id: author, body: body.trim(), hidden: false, created_at: new Date().toISOString() }; this.data.replies.push(reply); return reply.id; },
    delete_content: ({ p_kind: kind, p_id: itemId }) => { const item = this.#find(kind, itemId); if (item.author_id !== this.user?.id && !this.isAdmin) fail('content_not_found'); const list = this.#collection(kind); list.splice(list.indexOf(item), 1); this.data.reports = this.data.reports.filter((report) => report.id !== itemId); },
    report_content: ({ p_kind: kind, p_id: itemId, p_reason: reason, p_detail: detail }) => { const me = this.#member(); const item = this.#find(kind, itemId); if (item.author_id === me) fail('content_not_found'); if (!this.data.reports.some((report) => report.id === itemId && report.by === me)) this.data.reports.push({ kind, id: itemId, by: me, reason, detail, at: new Date().toISOString() }); if (this.data.reports.filter((report) => report.id === itemId).length >= 3) item.hidden = true; },
    block_author: ({ p_kind: kind, p_id: itemId }) => { this.data.blocks.push({ id: id(), by: this.#member(), who: this.#find(kind, itemId).author_id, created_at: new Date().toISOString() }); },
    my_blocks: () => this.data.blocks.filter((block) => block.by === this.user?.id).map((block) => ({ id: block.id, name: this.#name(block.who), created_at: block.created_at })),
    unblock_author: ({ p_block: block }) => { this.data.blocks = this.data.blocks.filter((item) => item.id !== block); },
    reviews_overview: ({ p_take: take = 12, p_skip: skip = 0, p_stars: stars }) => { const all = this.data.reviews.filter((review) => !review.hidden); const mine = this.data.reviews.find((review) => review.author_id === this.user?.id); return { count: all.length, average: all.length ? Number((all.reduce((sum, review) => sum + review.rating, 0) / all.length).toFixed(1)) : null, stars: Object.fromEntries([1, 2, 3, 4, 5].map((star) => [star, all.filter((review) => review.rating === star).length])), mine: mine ?? null, items: all.filter((review) => this.#visible(review) && (!stars || review.rating === stars)).map((review) => this.#post(review)).slice(skip, skip + take) }; },
    save_review: ({ p_rating: rating }) => { const me = this.#member(); if (!(rating >= 1 && rating <= 5)) fail('invalid_post'); this.data.reviews = this.data.reviews.filter((review) => review.author_id !== me); this.data.reviews.unshift({ id: id(), author_id: me, rating, hidden: false, created_at: new Date().toISOString() }); },
    community_works: ({ p_filter: filter, p_kind: kind, p_take: take = 20, p_skip: skip = 0 }) => { const has = (work, mark, mine) => this.data.marks.filter((item) => item.id === work.id && item.mark === mark && (!mine || item.by === this.user?.id)).length; return this.data.works.filter((work) => work.visibility === 'public' && work.approval === 'approved' && !work.hidden && !this.#blocked(work.author_id) && (!kind || work.kind === kind) && (filter !== 'liked' || has(work, 'like', true)) && (filter !== 'saved' || has(work, 'save', true))).map((work) => ({ ...this.#post(work), likes: has(work, 'like'), liked: has(work, 'like', true) > 0, saved: has(work, 'save', true) > 0, selected: work.status === 'selected' })).sort((a, b) => (filter === 'popular' ? b.likes - a.likes : 0) || b.created_at.localeCompare(a.created_at)).slice(skip, skip + take); },
    set_mark: ({ p_kind: kind, p_id: itemId, p_mark: mark, p_on: on }) => { const me = this.#member(); this.data.marks = this.data.marks.filter((item) => !(item.by === me && item.id === itemId && item.mark === mark)); if (on) this.data.marks.push({ by: me, kind, id: itemId, mark }); },
    work_quota: ({ p_public: isPublic }) => { this.#member(); return this.#workLimit(true, isPublic); },
    submit_work_with_visibility: (work) => {
      const me = this.#member(); this.#clean(`${work.work_title} ${work.work_summary} ${work.work_body}`);
      if (this.data.works.some((item) => item.author_id === me && item.body === work.work_body)) fail('duplicate_submission');
      const limit = this.#workLimit(true, work.work_visibility === 'public'); if (limit) fail(limit);
      this.data.sentWorks.push({ by: me, at: Date.now() });
      const item = { id: id(), author_id: me, title: work.work_title, kind: work.work_kind, summary: work.work_summary, body: work.work_body, reference_url: work.work_reference, attachment_paths: work.work_attachments, visibility: work.work_visibility, status: 'received', feedback: '', approval: 'pending', approval_note: '', hidden: false, created_at: new Date().toISOString() };
      this.data.works.unshift(item); return item.id;
    },
    set_work_visibility: ({ work_id: workId, work_visibility: visibility }) => { const work = this.#find('work', workId); const limit = visibility === 'public' && work.visibility !== 'public' && work.approval === 'pending' && this.#workLimit(false, true); if (limit) fail(limit); work.visibility = visibility; },
    admin_review_work: ({ p_id: workId, p_decision: decision, p_note: note }) => { Object.assign(this.#find('work', workId), { approval: decision, approval_note: decision === 'rejected' ? note.trim() : '' }); },
    review_work: ({ work_id: workId, decision, message }) => { Object.assign(this.#find('work', workId), { status: decision, feedback: message }); },
    list_products: () => this.data.products,
    get_premium: ({ p_id: recipe }) => { if (!this.#hasAccess(`receta-${recipe}`)) fail('subscription_required'); return this.data.premium[recipe] ?? null; },
    redeem_offer: ({ p_code: typed }) => this.#redeem(typed),
    my_account: () => { if (!this.user) return null; const mine = this.data.entitlements.filter((item) => item.user_id === this.user.id); return { name: this.#name(this.user.id), confirmed: true, suspended: this.data.banned.includes(this.user.id), subscribed: mine.some((item) => item.product_id === 'suscripcion'), access: mine, discounts: this.data.codes.filter((code) => code.redeemed_by === this.user.id && !code.used && ['porcentaje', 'monto'].includes(this.#offer(code).benefit)).map((code) => this.#offer(code)), favorites: this.data.marks.filter((item) => item.by === this.user.id && item.kind === 'recipe').map((item) => item.id) }; },
    set_member_name: ({ p_name: name }) => { this.#clean(name); this.data.names[this.#member()] = name; },
    join_newsletter: ({ p_email: email }) => { if (!this.data.newsletter.some((item) => item.email === email)) this.data.newsletter.push({ email, created_at: new Date().toISOString() }); },
    send_contact: (values) => { this.data.messages.unshift({ id: Date.now(), topic: values.p_topic, name: values.p_name, email: values.p_email, message: values.p_message, attended: false, created_at: new Date().toISOString() }); },
    my_notifications: () => this.data.notifications, mark_notifications_read: () => { this.data.notifications.forEach((item) => { item.is_read = true; }); },
    list_site_admins: () => [{ user_id: 'u-admin', email: 'admin@demo.mx', owner: true, chef: true }], set_site_admin: () => null, set_site_chef: () => null,
    admin_save_product: (values) => { Object.assign(this.data.products.find((item) => item.id === values.p_id), { name: values.p_name, description: values.p_description, price_cents: values.p_price_cents, active: values.p_active }); },
    admin_save_premium: ({ p_id: recipe, p_content: content }) => { this.data.premium[recipe] = content; },
    admin_create_offer: (values) => { const offer = { id: id(), name: values.p_name, benefit: values.p_benefit, amount: values.p_amount, product_id: values.p_product, message: values.p_message, expires_at: values.p_expires, active: true, created_at: new Date().toISOString() }; this.data.offers.unshift(offer); return { id: offer.id, codes: Array.from({ length: values.p_quantity }, (_, index) => { const code = newCode(); const item = { id: id(), offer_id: offer.id, secret: cleanCode(code), hint: code.slice(-4), assigned_to: values.p_emails?.[index] ?? '', status: 'disponible' }; this.data.codes.push(item); return { id: item.id, code, assigned_to: item.assigned_to }; }) }; },
    admin_list_offers: () => this.data.offers.map((offer) => { const codes = this.data.codes.filter((code) => code.offer_id === offer.id && code.status !== 'anulado'); return { ...offer, total: codes.length, redeemed: codes.filter((code) => code.status === 'canjeado').length }; }),
    admin_offer_codes: ({ p_offer: offer }) => this.data.codes.filter((code) => code.offer_id === offer).map(({ secret, ...code }) => ({ ...code, redeemed_name: code.redeemed_by ? this.#name(code.redeemed_by) : '', redeemed_email: '' })),
    admin_set_offer: ({ p_offer: offer, p_active: active }) => { this.data.offers.find((item) => item.id === offer).active = active; },
    admin_revoke_code: ({ p_code: code }) => { this.data.codes.find((item) => item.id === code).status = 'anulado'; this.data.entitlements = this.data.entitlements.filter((item) => item.external_id !== code); },
    admin_reissue_code: ({ p_code: code }) => { const item = this.data.codes.find((entry) => entry.id === code); if (item.status !== 'disponible') fail('code_not_available'); const next = newCode(); item.secret = cleanCode(next); item.hint = next.slice(-4); return next; },
    admin_moderation: () => ({ reports: [...new Set(this.data.reports.map((report) => report.id))].map((itemId) => { const reports = this.data.reports.filter((report) => report.id === itemId); const item = this.#find(reports[0].kind, itemId); return { kind: reports[0].kind, id: itemId, total: reports.length, reasons: [...new Set(reports.map((report) => report.reason))], detail: reports.map((report) => report.detail).filter(Boolean).join(' · '), last_at: reports.at(-1).at, author_name: this.#name(item.author_id), banned: this.data.banned.includes(item.author_id), content: reports[0].kind === 'review' ? `${item.rating} de 5 estrellas` : [item.title, item.body].filter(Boolean).join('\n'), hidden: item.hidden }; }), words: this.data.words, suspended: this.data.banned.map((userId) => ({ user_id: userId, name: this.#name(userId) })) }),
    admin_moderate: ({ p_kind: kind, p_id: itemId, p_action: action }) => { const item = this.#find(kind, itemId); if (action === 'delete') this.#handlers.delete_content({ p_kind: kind, p_id: itemId }); else if (action === 'suspend') { if (item.author_id === 'u-admin') fail('admin_cannot_be_suspended'); this.data.banned.push(item.author_id); } else Object.assign(item, { hide: { hidden: true }, show: { hidden: false }, pin: { pinned: true }, unpin: { pinned: false }, lock: { locked: true }, unlock: { locked: false } }[action]); if (['hide', 'show', 'delete', 'suspend'].includes(action)) this.data.reports = this.data.reports.filter((report) => report.id !== itemId); },
    admin_unsuspend: ({ p_user: user }) => { this.data.banned = this.data.banned.filter((item) => item !== user); },
    admin_set_word: ({ p_word: word, p_on: on }) => { this.data.words = this.data.words.filter((item) => item !== word); if (on) this.data.words.push(word); },
    admin_members: () => ({ total: 3, subscribed: this.data.entitlements.filter((item) => item.product_id === 'suscripcion').length, items: Object.values(PEOPLE).filter(Boolean).map((person) => ({ ...person, created_at: ago(20), access: this.data.entitlements.filter((item) => item.user_id === person.id) })) }),
    admin_subscriptions: () => {
      const paid = (item) => ['stripe', 'apple'].includes(item.source); const now = new Date().toISOString();
      const active = this.data.entitlements.filter((item) => item.product_id === 'suscripcion' && (!item.expires_at || item.expires_at > now)).sort((a, b) => paid(b) - paid(a) || Boolean(b.renews) - Boolean(a.renews) || (b.expires_at ?? '9').localeCompare(a.expires_at ?? '9'));
      const people = [...new Map(active.reverse().map((item) => [item.user_id, item])).values()]; const count = (source) => people.filter((item) => item.source === source).length;
      return { total: people.length, stripe: count('stripe'), apple: count('apple'), regalo: count('regalo'), admin: count('admin'), ending: people.filter((item) => paid(item) && !item.renews).length, items: people.map((item) => ({ name: this.#name(item.user_id), email: Object.values(PEOPLE).find((person) => person?.id === item.user_id)?.email ?? '', source: item.source, expires_at: item.expires_at, renews: Boolean(item.renews) })) };
    },
    admin_grant_access: ({ p_user: user, p_months: months }) => { this.data.entitlements.push({ id: id(), user_id: user, product_id: 'suscripcion', source: 'admin', expires_at: addMonths(months) }); },
    admin_revoke_access: ({ p_entitlement: entitlement }) => { this.data.entitlements = this.data.entitlements.filter((item) => item.id !== entitlement); },
    admin_inbox: () => ({ messages: this.data.messages, newsletter: this.data.newsletter }),
    admin_attend_message: ({ p_id: message, p_attended: attended }) => { this.data.messages.find((item) => item.id === message).attended = attended; },
  };
  #offer(code) { return this.data.offers.find((offer) => offer.id === code.offer_id); }
  #redeem(typed) {
    const me = this.#member(); const no = (reason) => ({ ok: false, reason });
    if (this.data.attempts.filter((attempt) => attempt.by === me && attempt.at > Date.now() - 3600000).length >= 10) return no('too_many_attempts');
    const code = this.data.codes.find((item) => item.secret === cleanCode(typed));
    if (!code) { this.data.attempts.push({ by: me, at: Date.now() }); return no('code_unknown'); }
    const offer = this.#offer(code);
    if (code.status === 'canjeado') return no(code.redeemed_by === me ? 'code_already_yours' : 'code_used');
    if (code.status === 'anulado' || !offer.active) return no('code_revoked');
    if (offer.expires_at <= new Date().toISOString()) return no('code_expired');
    if (code.assigned_to && code.assigned_to !== this.user.email) return no('code_for_someone_else');
    if (this.data.codes.some((item) => item.offer_id === offer.id && item.redeemed_by === me)) return no('offer_already_used');
    if (offer.benefit === 'suscripcion' && this.data.entitlements.some((item) => item.user_id === me && item.source === 'regalo' && item.product_id === 'suscripcion')) return no('gift_still_active');
    Object.assign(code, { status: 'canjeado', redeemed_by: me, redeemed_at: new Date().toISOString() });
    const ends = offer.benefit === 'suscripcion' ? addMonths(offer.amount) : null;
    if (['suscripcion', 'articulo'].includes(offer.benefit)) this.data.entitlements.push({ id: id(), user_id: me, product_id: offer.benefit === 'suscripcion' ? 'suscripcion' : offer.product_id, source: 'regalo', external_id: code.id, expires_at: ends });
    return { ok: true, benefit: offer.benefit, amount: offer.amount, product_id: offer.product_id, name: offer.name, message: offer.message, expires_at: ends };
  }
}
