// Run with: node --test projects/subnet_calculator/subnet.test.js
const test = require('node:test');
const assert = require('node:assert');
const S = require('./subnet.js');

const info = text => { const p = S.parseCidr(text); return S.describe(p.ip, p.prefix); };
const ip = S.toIp;

test('a /26 in the middle of a /24', () => {
  const r = info('192.168.1.130/26');
  assert.deepStrictEqual([ip(r.network), ip(r.broadcast), ip(r.first), ip(r.last), r.hosts, ip(r.mask), ip(r.wildcard)],
    ['192.168.1.128', '192.168.1.191', '192.168.1.129', '192.168.1.190', 62, '255.255.255.192', '0.0.0.63']);
});

test('edge prefixes /0, /31 and /32', () => {
  assert.strictEqual(info('8.8.8.8/0').hosts, 4294967294);
  assert.strictEqual(ip(info('8.8.8.8/0').broadcast), '255.255.255.255');
  const p2p = info('10.0.0.5/31');
  assert.deepStrictEqual([ip(p2p.first), ip(p2p.last), p2p.hosts, p2p.broadcast], ['10.0.0.4', '10.0.0.5', 2, null]);
  const host = info('255.255.255.255/32');
  assert.deepStrictEqual([ip(host.first), ip(host.last), host.hosts, host.broadcast], ['255.255.255.255', '255.255.255.255', 1, null]);
});

test('mask notation', () => {
  assert.strictEqual(S.parseCidr('10.1.2.3 255.255.240.0').prefix, 20);
  assert.strictEqual(S.parseCidr(' 10.1.2.3 / 255.0.0.0 ').prefix, 8);
  assert.strictEqual(S.parseCidr('10.1.2.3/0.0.0.0').prefix, 0);
});

test('invalid input is refused', () => {
  for (const bad of ['', '10.0.0.1', '256.0.0.1/24', '10.0.0/24', '10.0.0.01/24', '10.0.0.1/33',
    '10.0.0.1 255.0.255.0', 'a.b.c.d/8', '10.0.0.1/-1', '10.0.0.1/24/1', '1e1.0.0.1/8'])
    assert.ok(S.parseCidr(bad).error, bad);
});

test('address types', () => {
  const cases = { '10.2.3.4/8': 'private', '172.31.255.1/16': 'private', '172.32.0.1/16': 'public',
    '192.168.0.0/16': 'private', '192.168.0.0/15': 'mixed', '100.64.1.1/24': 'cgnat', '127.0.0.1/8': 'loopback',
    '169.254.1.1/16': 'linklocal', '224.0.0.1/32': 'multicast', '203.0.113.9/24': 'docs', '8.8.8.8/24': 'public' };
  for (const [cidr, type] of Object.entries(cases)) assert.strictEqual(info(cidr).type, type, cidr);
});

test('prefix for a number of hosts', () => {
  for (const [hosts, prefix] of [[1, 30], [2, 30], [3, 29], [6, 29], [7, 28], [62, 26], [63, 25], [254, 24], [255, 23]])
    assert.strictEqual(S.prefixForHosts(hosts), prefix, String(hosts));
  assert.strictEqual(S.prefixForHosts(2 ** 32), null);
});

test('VLSM textbook example', () => {
  const r = S.vlsm(S.parseIp('192.168.1.0'), 24, [
    { name: 'C', hosts: 10 }, { name: 'A', hosts: 100 }, { name: 'B', hosts: 50 }, { name: 'WAN', hosts: 2 }]);
  assert.deepStrictEqual(r.subnets.map(s => `${s.name} ${ip(s.network)}/${s.prefix}`),
    ['A 192.168.1.0/25', 'B 192.168.1.128/26', 'C 192.168.1.192/28', 'WAN 192.168.1.208/30']);
  assert.deepStrictEqual(r.free.map(b => `${ip(b.network)}/${b.prefix}`), ['192.168.1.212/30', '192.168.1.216/29', '192.168.1.224/27']);
});

test('VLSM reports what does not fit and still places the rest', () => {
  const r = S.vlsm(S.parseIp('192.168.1.0'), 24, [{ name: 'a', hosts: 100 }, { name: 'b', hosts: 100 }, { name: 'c', hosts: 100 }, { name: 'd', hosts: 2 }]);
  assert.deepStrictEqual(r.unfit.map(u => u.name), ['c', 'd']);
  assert.deepStrictEqual(r.subnets.map(s => s.name), ['a', 'b']);
  assert.strictEqual(r.subnets.length + r.unfit.length, 4);
});

test('equal split', () => {
  const r = S.split(S.parseIp('10.0.0.0'), 24, 26);
  assert.strictEqual(r.count, 4);
  assert.deepStrictEqual(r.subnets.map(s => ip(s.network)), ['10.0.0.0', '10.0.0.64', '10.0.0.128', '10.0.0.192']);
  const huge = S.split(0, 0, 32);
  assert.deepStrictEqual([huge.count, huge.subnets.length], [4294967296, 256]);
});

// Deterministic pseudo-random inputs checked against properties that must always hold
test('random VLSM plans: aligned, inside the base, no overlaps, nothing lost', () => {
  let seed = 42;
  const rnd = n => (seed = (seed * 48271) % 2147483647) % n;
  for (let t = 0; t < 3000; t++) {
    const prefix = rnd(31), base = S.describe(rnd(65536) * 65536 + rnd(65536), prefix);
    const requests = Array.from({ length: 1 + rnd(12) }, (_, i) => ({ name: 'n' + i, hosts: 1 + rnd(2 ** (1 + rnd(16))) }));
    const r = S.vlsm(base.network, prefix, requests);
    let next = base.network;
    for (const s of r.subnets) {
      assert.strictEqual(s.network, next);
      assert.strictEqual(s.network % s.total, 0);
      assert.ok(s.hosts >= s.requested && s.end <= base.end);
      next = s.end + 1;
    }
    for (const b of r.free) {
      assert.strictEqual(b.network, next);
      assert.strictEqual(b.network % S.size(b.prefix), 0);
      next += S.size(b.prefix);
    }
    assert.strictEqual(next, base.end + 1);
    assert.strictEqual(r.subnets.length + r.unfit.length, requests.length);
    for (const u of r.unfit) assert.ok(u.prefix === null || S.size(u.prefix) > base.end + 1 - (base.network + r.used));
  }
});
