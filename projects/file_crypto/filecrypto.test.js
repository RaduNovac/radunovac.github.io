// Run with: node --test projects/file_crypto/filecrypto.test.js
const test = require('node:test');
const assert = require('node:assert');
const nodeCrypto = require('node:crypto');
const F = require('./filecrypto.js');

test('round trip keeps content and name, including empty and large files', async () => {
  for (const size of [0, 1, 15, 16, 17, 100000, 3000000]) {
    const data = nodeCrypto.randomBytes(size);
    const out = await F.decrypt(await F.encrypt(data, 'perché 漢字.pdf', 'pässword lunga'), 'pässword lunga');
    assert.strictEqual(out.name, 'perché 漢字.pdf');
    assert.ok(Buffer.from(out.data).equals(data), String(size));
  }
});

test('the file can be decrypted by an independent implementation', async () => {
  const enc = Buffer.from(await F.encrypt(Buffer.from('ciao'), 'a.txt', 'secret123'));
  const key = nodeCrypto.pbkdf2Sync('secret123', enc.subarray(4, 20), 600000, 32, 'sha256');
  const d = nodeCrypto.createDecipheriv('aes-256-gcm', key, enc.subarray(20, 32));
  d.setAAD(enc.subarray(0, 32));
  d.setAuthTag(enc.subarray(-16));
  const plain = Buffer.concat([d.update(enc.subarray(32, -16)), d.final()]);
  assert.strictEqual(plain.subarray(2 + plain.readUInt16BE(0)).toString(), 'ciao');
});

test('wrong password, modified or foreign files are refused', async () => {
  const enc = await F.encrypt(Buffer.from('dati'), 'a', 'secret123');
  await assert.rejects(F.decrypt(enc, 'secret124'), { code: 'key' });
  for (const i of [4, 20, 32, enc.length - 1]) {
    const bad = enc.slice(); bad[i] ^= 1;
    await assert.rejects(F.decrypt(bad, 'secret123'), { code: 'key' }, 'byte ' + i);
  }
  await assert.rejects(F.decrypt(enc.slice(0, 40), 'secret123'), { code: 'format' });
  await assert.rejects(F.decrypt(Buffer.from('not an encrypted file, just some text here ok'), 'x'), { code: 'format' });
});

test('salt and iv change every time', async () => {
  const a = await F.encrypt(Buffer.from('x'), 'a', 'secret123');
  const b = await F.encrypt(Buffer.from('x'), 'a', 'secret123');
  assert.notDeepStrictEqual(a.slice(4, 32), b.slice(4, 32));
});

test('names cannot contain paths', async () => {
  const out = await F.decrypt(await F.encrypt(Buffer.from('x'), '../../etc/pass\u202Ewd', 'secret123'), 'secret123');
  assert.ok(!/[\\/\u202E]/.test(out.name) && !out.name.startsWith('.'), out.name);
});

test('hashes match node:crypto', async () => {
  const data = nodeCrypto.randomBytes(70000);
  for (const [web, node] of [['SHA-1', 'sha1'], ['SHA-256', 'sha256'], ['SHA-512', 'sha512']])
    assert.strictEqual(await F.hash(web, data), nodeCrypto.createHash(node).update(data).digest('hex'));
});
