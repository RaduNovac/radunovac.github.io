// File encryption and hashing with the Web Crypto API (no DOM: also used by the tests)
// Format: "RFE1" | salt (16) | iv (12) | AES-256-GCM( name length (2) | name | content ), header authenticated
(root => {
  const MAGIC = new TextEncoder().encode('RFE1');
  const HEADER = 4 + 16 + 12;
  const ITERATIONS = 600000;
  const fail = code => Object.assign(new Error(code), { code });

  async function deriveKey(password, salt) {
    const raw = await crypto.subtle.importKey('raw', new TextEncoder().encode(password.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
      raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function encrypt(data, name, password) {
    const nameBytes = new TextEncoder().encode(name);
    if (nameBytes.length > 0xffff) throw fail('name');
    const plain = new Uint8Array(2 + nameBytes.length + data.byteLength);
    new DataView(plain.buffer).setUint16(0, nameBytes.length);
    plain.set(nameBytes, 2);
    plain.set(new Uint8Array(data), 2 + nameBytes.length);

    const header = new Uint8Array(HEADER);
    header.set(MAGIC);
    crypto.getRandomValues(header.subarray(4));
    const key = await deriveKey(password, header.subarray(4, 20));
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: header.subarray(20), additionalData: header }, key, plain);
    const out = new Uint8Array(HEADER + cipher.byteLength);
    out.set(header);
    out.set(new Uint8Array(cipher), HEADER);
    return out;
  }

  // Never let the stored name carry a path or control characters
  const safeName = name => name.replace(/[\\/:*?"<>|\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '_').replace(/^\.+/, '') || 'file';

  async function decrypt(buffer, password) {
    const bytes = new Uint8Array(buffer);
    if (bytes.length < HEADER + 16 || !MAGIC.every((b, i) => bytes[i] === b)) throw fail('format');
    const header = bytes.subarray(0, HEADER);
    const key = await deriveKey(password, header.subarray(4, 20));
    let plain;
    try {
      plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: header.subarray(20), additionalData: header }, key, bytes.subarray(HEADER)));
    } catch {
      throw fail('key'); // wrong password or modified file: AES-GCM cannot tell them apart
    }
    const length = new DataView(plain.buffer).getUint16(0);
    return { name: safeName(new TextDecoder().decode(plain.subarray(2, 2 + length))), data: plain.subarray(2 + length) };
  }

  async function hash(algorithm, buffer) {
    const digest = await crypto.subtle.digest(algorithm, buffer);
    return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
  }

  const api = { encrypt, decrypt, hash };
  if (typeof module !== 'undefined') module.exports = api;
  else root.FileCrypto = api;
})(this);
