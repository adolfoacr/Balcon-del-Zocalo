// Conexión con Supabase por HTTP. Todo lo que la app necesita del servidor pasa por esta clase.
import { appURL } from '../config.js';
import { ServiceError, toServiceError } from './errors.js';

const TIMEOUT = 20000;
const MEDIA_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf' };
const WORK_TYPES = { 'application/pdf': 'pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MEGABYTE = 1024 * 1024;

export class SupabaseService {
  #refreshing = null;

  constructor({ url, publishableKey }) {
    this.url = url; this.key = publishableKey; this.configured = Boolean(url && publishableKey);
    this.session = null; this.user = null; this.role = null; this.notice = ''; this.issue = '';
    this.storageKey = `balcon-session:${url}`;
  }
  get isAdmin() { return Boolean(this.user && this.role); }
  get isOwner() { return this.isAdmin && this.role.owner === true; }
  get isChef() { return this.isAdmin && this.role.chef === true; }

  async request(path, { method = 'GET', json, body, headers = {}, authorized = true } = {}) {
    if (!this.configured) throw new ServiceError('El servicio de cuentas todavía no está activado.');
    if (authorized && this.session && this.session.expires_at < Date.now() / 1000 + 30) await this.#refresh();
    const allHeaders = { apikey: this.key, ...headers };
    if (authorized && this.session) allHeaders.Authorization = `Bearer ${this.session.access_token}`;
    if (json !== undefined) allHeaders['Content-Type'] = 'application/json';
    let response;
    try {
      response = await fetch(this.url + path, { method, headers: allHeaders, body: json === undefined ? body : JSON.stringify(json), cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT) });
    } catch (cause) {
      throw new ServiceError(cause.name === 'TimeoutError' ? 'El servicio tardó demasiado en responder. Intenta de nuevo.' : 'No hay conexión con el servicio. Revisa tu internet e intenta de nuevo.', 'sin_conexion');
    }
    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = null; }
    if (!response.ok) throw toServiceError(response.status, data);
    return data;
  }
  rpc(name, args = {}) { return this.request(`/rest/v1/rpc/${name}`, { method: 'POST', json: args }); }

  #save(data) {
    if (!data?.access_token || !data?.refresh_token) return;
    this.session = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: data.expires_at || Date.now() / 1000 + (data.expires_in || 3600), owner: data.user?.id ?? this.session?.owner };
    this.#remember();
  }
  #remember() { try { localStorage.setItem(this.storageKey, JSON.stringify(this.session)); } catch { /* navegación privada */ } }
  #clear() { this.session = null; this.user = null; this.role = null; try { localStorage.removeItem(this.storageKey); } catch { /* sin almacenamiento */ } }
  // Cada renovación gasta la llave anterior. Con la app abierta en dos pestañas, la segunda usa la que ya renovó la primera en vez de cerrar la sesión de ambas.
  #adopt() {
    try {
      const saved = JSON.parse(localStorage.getItem(this.storageKey)); const isNewer = saved?.expires_at > this.session.expires_at && saved.expires_at > Date.now() / 1000 + 30;
      if (isNewer && saved.owner && saved.owner === this.session.owner) { this.session = saved; return true; }
    } catch { /* sin almacenamiento */ }
    return false;
  }
  #refresh() {
    if (this.#adopt()) return Promise.resolve();
    this.#refreshing ??= (async () => {
      try { this.#save(await this.request('/auth/v1/token?grant_type=refresh_token', { method: 'POST', json: { refresh_token: this.session.refresh_token }, authorized: false })); } catch (error) {
        if (this.#adopt()) return;
        if (error.code !== 'sin_conexion') this.#clear();
        throw error;
      } finally { this.#refreshing = null; }
    })();
    return this.#refreshing;
  }
  async #identify() {
    this.role = null;
    if (!this.session) return;
    try {
      const user = await this.request('/auth/v1/user');
      this.user = { id: user.id, email: user.email, confirmed: Boolean(user.email_confirmed_at || user.confirmed_at), name: user.user_metadata?.full_name || '' };
      if (this.session.owner !== user.id) { this.session.owner = user.id; this.#remember(); }
      const roles = await this.request(`/rest/v1/cms_admins?user_id=eq.${encodeURIComponent(user.id)}&select=user_id,owner,chef`);
      this.role = roles?.find((row) => row.user_id === user.id) ?? null;
    } catch (error) { if (error.status === 401) this.#clear(); throw error; }
  }

  // Lee la sesión guardada y procesa los enlaces de confirmación y recuperación que llegan por correo.
  async restore() {
    if (!this.configured) return;
    try { const saved = JSON.parse(localStorage.getItem(this.storageKey) || 'null'); if (saved?.refresh_token) this.session = saved; } catch { /* sesión ilegible */ }
    const url = new URL(location.href); const query = url.searchParams; const hash = new URLSearchParams(location.hash.split('#').at(-1)); // el enlace del correo puede llegar como «#cuenta#access_token=…»
    const read = (key) => hash.get(key) || query.get(key);
    const recovery = read('type') === 'recovery' || query.get('auth') === 'recovery';
    if (!['access_token', 'error', 'error_code', 'token_hash'].some(read) && query.get('auth') !== 'recovery') { await this.#identify(); return; }
    const values = { access: hash.get('access_token'), refresh: hash.get('refresh_token'), expires: Number(hash.get('expires_in')), token: query.get('token_hash'), type: query.get('type'), failed: read('error') || read('error_code'), code: read('error_code') };
    ['auth', 'type', 'token_hash', 'code', 'error', 'error_code', 'error_description'].forEach((key) => query.delete(key));
    const goTo = (view) => history.replaceState(null, '', `${url.pathname}${query.size ? `?${query}` : ''}${view}`);
    goTo(recovery ? '#cuenta/nueva-clave' : '#cuenta');
    this.#clear();
    try {
      if (values.failed) throw toServiceError(400, { code: values.code || 'otp_expired' });
      if (values.access) this.#save({ access_token: values.access, refresh_token: values.refresh, expires_in: values.expires });
      else if (values.token) this.#save(await this.request('/auth/v1/verify', { method: 'POST', json: { token_hash: values.token, type: values.type }, authorized: false }));
      if (!this.session) throw toServiceError(400, { code: 'otp_expired' });
      await this.#identify();
      this.notice = recovery ? 'Enlace verificado. Escribe tu nueva contraseña.' : 'Correo confirmado. Tu cuenta ya está lista.';
    } catch (error) { this.#clear(); this.issue = error.message; goTo(recovery ? '#cuenta/recuperar' : '#cuenta'); }
  }
  async login(email, password) { this.#clear(); this.#save(await this.request('/auth/v1/token?grant_type=password', { method: 'POST', json: { email: email.trim().toLowerCase(), password }, authorized: false })); await this.#identify(); }
  async register(name, email, password) {
    const data = await this.request(`/auth/v1/signup?redirect_to=${encodeURIComponent(appURL())}`, { method: 'POST', json: { email: email.trim().toLowerCase(), password, data: { full_name: name.trim() } }, authorized: false });
    if (!data?.access_token) return false;
    this.#save(data); await this.#identify(); return true;
  }
  async logout() { try { if (this.session) await this.request('/auth/v1/logout', { method: 'POST' }); } catch { /* la sesión local se cierra igual */ } finally { this.#clear(); } }
  recover(email) { return this.request(`/auth/v1/recover?redirect_to=${encodeURIComponent(`${appURL()}?auth=recovery`)}`, { method: 'POST', json: { email: email.trim().toLowerCase() }, authorized: false }); }
  changePassword(password) { return this.request('/auth/v1/user', { method: 'PUT', json: { password } }); }

  async published() { const rows = await this.request('/rest/v1/cms_site?id=eq.1&select=document,revision,updated_at', { authorized: false }); return rows?.[0] ?? { document: null, revision: 0 }; }
  publish(document, revision) { return this.rpc('publish_site', { expected_revision: revision, new_document: document }); }
  history() { return this.request('/rest/v1/cms_revisions?select=revision,document,created_at&order=revision.desc&limit=20'); }
  works(mineOnly) { return this.request(`/rest/v1/work_submissions?select=*&order=created_at.desc&limit=100${mineOnly ? `&author_id=eq.${encodeURIComponent(this.user.id)}` : ''}`); }
  // Públicos sin revisar, del más antiguo al más nuevo. Con la base sin actualizar no hay nada que aprobar.
  worksToApprove() { return this.request('/rest/v1/work_submissions?select=*&visibility=eq.public&approval=eq.pending&order=created_at.asc&limit=100').catch((error) => { if (error.code === '42703') return []; throw error; }); }
  async deleteWork(work) { await this.rpc('delete_content', { p_kind: 'work', p_id: work.id }); await this.deleteWorkFiles(work.attachment_paths); }
  // Si un archivo no se puede borrar queda privado: no se interrumpe a la persona por eso.
  async deleteWorkFiles(paths) { if (paths?.length) await this.request('/storage/v1/object/work-files', { method: 'DELETE', json: { prefixes: paths } }).catch(() => null); }

  async #store(bucket, file, types, limit, message, upsertPath) {
    const extension = types[file.type];
    if (!extension || file.size > limit * MEGABYTE) throw new ServiceError(message);
    const path = upsertPath ?? `${this.user.id}/${crypto.randomUUID()}.${extension}`;
    await this.request(`/storage/v1/object/${bucket}/${path}`, { method: 'POST', body: file, headers: { 'Content-Type': file.type, 'x-upsert': upsertPath ? 'true' : 'false' } });
    return path;
  }
  async upload(file) { return `${this.url}/storage/v1/object/public/site-media/${await this.#store('site-media', file, MEDIA_TYPES, 30, 'Elige una imagen o un PDF de hasta 30 MB.')}`; }
  uploadWork(file) { return this.#store('work-files', file, WORK_TYPES, 10, 'Elige PDF, Word, JPG, PNG o WebP de hasta 10 MB.'); }
  uploadBook(file) { return this.#store('premium-files', file, { 'application/pdf': 'pdf' }, 50, 'Elige un PDF de hasta 50 MB.', 'libro.pdf'); }
  async #sign(bucket, path, seconds) { const data = await this.request(`/storage/v1/object/sign/${bucket}/${path}`, { method: 'POST', json: { expiresIn: seconds } }); return `${this.url}/storage/v1${data.signedURL}`; }
  workFile(path) { return this.#sign('work-files', path, 300); }
  bookFile() { return this.#sign('premium-files', 'libro.pdf', 300); }

  async pay(action, product) {
    const data = await this.request('/functions/v1/pagos', { method: 'POST', json: { action, product } }).catch((error) => { throw error.status === 404 || error.status === 503 ? toServiceError(503, { message: 'not_configured' }) : error; });
    if (data?.error) throw toServiceError(400, { message: data.error });
    return data;
  }
  // Entrega los recibos firmados por Apple. Responde, para cada uno, si quedó en la cuenta.
  async confirmApple(receipts) { const { results } = await this.request('/functions/v1/apple', { method: 'POST', json: { receipts } }); return results; }
  async deleteAccount() {
    const works = await this.works(true).catch(() => []);
    const files = works.flatMap((work) => work.attachment_paths ?? []);
    await this.deleteWorkFiles(files);
    try { await this.rpc('delete_my_account', { p_confirm: 'ELIMINAR' }); } catch (error) {
      if (error.code !== 'cancel_subscription_first') throw error;
      await this.pay('cancel'); await this.rpc('delete_my_account', { p_confirm: 'ELIMINAR' });
    }
    this.#clear();
  }
}
