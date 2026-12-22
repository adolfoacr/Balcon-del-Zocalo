// Comprueba que un recibo o un aviso viene de Apple. No usa ninguna clave: Apple adjunta sus certificados a cada
// firma y aquí se sigue la cadena hasta su certificado raíz, que es público y está fijado abajo por su huella.
// Reglas: https://developer.apple.com/documentation/appstoreserverapi/jwstransaction
type Bytes = ReturnType<typeof Uint8Array.from>;
type Node = { tag: number; whole: Bytes; content: Bytes };

// SHA-256 de «Apple Root CA - G3» (https://www.apple.com/certificateauthority/). Las pruebas la cambian por una propia.
export const trust = { root: '63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179' };

const LEAF_MARK = '2a864886f76364060b01'; // 1.2.840.113635.100.6.11.1: firma recibos de la App Store
const INTERMEDIATE_MARK = '2a864886f76364060201'; // 1.2.840.113635.100.6.2.1: autoridad intermedia de Apple
const HASHES: Record<string, string> = { '2a8648ce3d040302': 'SHA-256', '2a8648ce3d040303': 'SHA-384' };
const CURVES: Record<string, { name: string; size: number }> = { '2a8648ce3d030107': { name: 'P-256', size: 32 }, '2b81040022': { name: 'P-384', size: 48 } };

const hex = (bytes: Bytes) => [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
const fromBase64 = (text: string): Bytes => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
const readJSON = (part: string) => JSON.parse(new TextDecoder().decode(fromBase64(part)));
const reject = (reason: string): never => { throw new Error(`apple_signature: ${reason}`); };

// ───── Lectura mínima de certificados (DER) ─────
const readNodes = (bytes: Bytes): Node[] => {
  const nodes: Node[] = [];
  for (let at = 0; at < bytes.length;) {
    let start = at + 2; let length = bytes[at + 1];
    if (length > 127) { const count = length & 127; if (count < 1 || count > 3) reject('der'); length = 0; for (let index = 0; index < count; index += 1) length = length * 256 + bytes[start + index]; start += count; }
    const end = start + length;
    if (!(end <= bytes.length)) reject('der');
    nodes.push({ tag: bytes[at], whole: bytes.slice(at, end), content: bytes.slice(start, end) }); at = end;
  }
  return nodes;
};
const readDate = ({ tag, content }: Node): number => {
  const text = new TextDecoder().decode(content);
  const [, year, month, day, hour, minute, second] = text.match(tag === 0x17 ? /^(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/ : /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)Z$/) ?? reject('date');
  return Date.UTC(tag === 0x17 ? Number(year) + (Number(year) < 50 ? 2000 : 1900) : Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second));
};
const readCertificate = (der: Bytes) => {
  const [{ content: outer }, ...extra] = readNodes(der);
  const [signed, algorithm, signature] = readNodes(outer);
  const fields = readNodes(signed.content).filter((node) => node.tag !== 0xa0); // sin el número de versión
  const [from, until] = readNodes(fields[3].content).map(readDate);
  const extensions = fields.find((node) => node.tag === 0xa3);
  if (extra.length || !extensions) reject('certificate');
  const publicKey = fields[5];
  return {
    from, until, publicKey: publicKey.whole, signed: signed.whole,
    curve: CURVES[hex(readNodes(readNodes(publicKey.content)[0].content)[1].content)],
    hash: HASHES[hex(readNodes(algorithm.content)[0].content)],
    signature: readNodes(readNodes(signature.content.slice(1))[0].content).map((node) => node.content),
    marks: readNodes(readNodes(extensions!.content)[0].content).map((node) => hex(readNodes(node.content)[0].content)),
  };
};
type Certificate = ReturnType<typeof readCertificate>;

const verifyWith = async ({ publicKey, curve }: Certificate, hash: string, signature: Bytes, data: Bytes) => {
  const key = await crypto.subtle.importKey('spki', publicKey, { name: 'ECDSA', namedCurve: curve.name }, false, ['verify']);
  return crypto.subtle.verify({ name: 'ECDSA', hash }, key, signature, data);
};
// El certificado guarda la firma como dos enteros; la verificación la pide como dos bloques de tamaño fijo.
const isIssuedBy = (certificate: Certificate, issuer: Certificate) => {
  if (!certificate.hash || !issuer.curve || certificate.signature.length !== 2) return false;
  const { size } = issuer.curve; const flat = new Uint8Array(size * 2);
  for (const [index, integer] of certificate.signature.entries()) { const digits = integer[0] === 0 ? integer.slice(1) : integer; if (digits.length > size) return false; flat.set(digits, size * (index + 1) - digits.length); }
  return verifyWith(issuer, certificate.hash, flat, certificate.signed);
};

export const verifyChain = async (chain: string[], at: number): Promise<Certificate> => {
  if (!Array.isArray(chain) || chain.length !== 3) reject('chain_length');
  const files = chain.map(fromBase64);
  if (hex(new Uint8Array(await crypto.subtle.digest('SHA-256', files[2]))) !== trust.root) reject('unknown_root');
  const [leaf, intermediate, root] = files.map(readCertificate);
  if (![leaf, intermediate, root].every(({ from, until }) => from <= at && at <= until)) reject('expired_certificate');
  if (!leaf.marks.includes(LEAF_MARK) || !intermediate.marks.includes(INTERMEDIATE_MARK)) reject('not_app_store');
  if (!await isIssuedBy(intermediate, root) || !await isIssuedBy(leaf, intermediate)) reject('broken_chain');
  return leaf;
};

const checkSigned = async (token: string): Promise<Record<string, any>> => {
  const [header, payload, signature, ...rest] = String(token).split('.');
  if (!signature || rest.length) reject('format');
  const { alg, x5c } = readJSON(header); const content = readJSON(payload);
  if (alg !== 'ES256' || !Number.isFinite(content.signedDate)) reject('format');
  const leaf = await verifyChain(x5c, content.signedDate);
  if (leaf.curve?.name !== 'P-256' || !await verifyWith(leaf, 'SHA-256', fromBase64(signature), new TextEncoder().encode(`${header}.${payload}`))) reject('signature');
  return content;
};
// Devuelve el contenido firmado, o falla con «apple_signature». Nunca se debe leer un recibo sin pasar por aquí.
export const readSigned = async (token: string) => {
  try { return await checkSigned(token); } catch (error) {
    if (String(error).includes('apple_signature')) throw error;
    throw new Error(`apple_signature: ${error}`); // un texto que ni siquiera tiene forma de recibo
  }
};
