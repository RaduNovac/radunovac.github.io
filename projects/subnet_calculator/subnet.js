// IPv4 subnet maths, with no DOM access: used by the page and by subnet.test.js
(root => {
  const size = prefix => 2 ** (32 - prefix);
  const maskInt = prefix => prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const toIp = n => [24, 16, 8, 0].map(s => (n >>> s) & 255).join('.');
  const toBinary = n => [24, 16, 8, 0].map(s => ((n >>> s) & 255).toString(2).padStart(8, '0')).join('.');

  // Dotted quad to integer; null if invalid. Leading zeros are refused (some tools read them as octal).
  function parseIp(text) {
    const parts = String(text).trim().split('.');
    if (parts.length !== 4 || !parts.every(p => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255)) return null;
    return parts.reduce((n, p) => n * 256 + Number(p), 0);
  }

  // Accepts "a.b.c.d/24", "a.b.c.d 255.255.255.0" and "a.b.c.d/255.255.255.0"
  function parseCidr(text) {
    const parts = String(text).trim().split(/\s*\/\s*|\s+/);
    if (parts.length !== 2) return { error: 'format' };
    const ip = parseIp(parts[0]);
    if (ip === null) return { error: 'ip' };
    if (/^\d{1,2}$/.test(parts[1])) {
      const prefix = Number(parts[1]);
      return prefix <= 32 ? { ip, prefix } : { error: 'prefix' };
    }
    const mask = parseIp(parts[1]);
    if (mask === null) return { error: 'mask' };
    for (let prefix = 0; prefix <= 32; prefix++) if (maskInt(prefix) === mask) return { ip, prefix };
    return { error: 'mask' };
  }

  const RANGES = [
    ['0.0.0.0', 8, 'thisnet'], ['10.0.0.0', 8, 'private'], ['100.64.0.0', 10, 'cgnat'],
    ['127.0.0.0', 8, 'loopback'], ['169.254.0.0', 16, 'linklocal'], ['172.16.0.0', 12, 'private'],
    ['192.0.2.0', 24, 'docs'], ['192.168.0.0', 16, 'private'], ['198.18.0.0', 15, 'benchmark'],
    ['198.51.100.0', 24, 'docs'], ['203.0.113.0', 24, 'docs'], ['224.0.0.0', 4, 'multicast'],
    ['240.0.0.0', 4, 'reserved']
  ].map(([ip, prefix, type]) => ({ start: parseIp(ip), end: parseIp(ip) + size(prefix) - 1, type }));

  // "mixed" when the block is only partly inside a special range
  function classify(start, end) {
    const hit = RANGES.find(r => start <= r.end && end >= r.start);
    if (!hit) return 'public';
    return start >= hit.start && end <= hit.end ? hit.type : 'mixed';
  }

  function describe(ip, prefix) {
    const total = size(prefix);
    const network = ip - (ip % total);
    const last = network + total - 1;
    const p2p = prefix >= 31; // /31 (RFC 3021) and /32 have no network or broadcast address
    return {
      ip, prefix, total, network,
      broadcast: p2p ? null : last,
      end: last,
      mask: maskInt(prefix),
      wildcard: total - 1,
      first: p2p ? network : network + 1,
      last: p2p ? last : last - 1,
      hosts: p2p ? total : total - 2,
      type: classify(network, last)
    };
  }

  // Smallest conventional subnet (up to /30) with room for that many hosts; null if none
  function prefixForHosts(hosts) {
    for (let prefix = 30; prefix >= 0; prefix--) if (size(prefix) - 2 >= hosts) return prefix;
    return null;
  }

  // Splits a range into the fewest aligned CIDR blocks
  function toBlocks(start, end) {
    const blocks = [];
    while (start <= end) {
      let prefix = 32;
      while (prefix > 0 && start % size(prefix - 1) === 0 && start + size(prefix - 1) - 1 <= end) prefix--;
      blocks.push({ network: start, prefix });
      start += size(prefix);
    }
    return blocks;
  }

  // Largest first: with power-of-two sizes every block then lands on a valid boundary
  function vlsm(network, prefix, requests) {
    const base = describe(network, prefix);
    const subnets = [], unfit = [];
    let next = base.network;
    requests
      .map((r, order) => ({ ...r, order, prefix: prefixForHosts(r.hosts) }))
      .sort((a, b) => (a.prefix ?? -1) - (b.prefix ?? -1) || b.hosts - a.hosts || a.order - b.order)
      .forEach(r => {
        if (r.prefix === null || next + size(r.prefix) - 1 > base.end) return unfit.push(r);
        subnets.push({ name: r.name, requested: r.hosts, ...describe(next, r.prefix) });
        next += size(r.prefix);
      });
    return { subnets, unfit, free: toBlocks(next, base.end), used: next - base.network };
  }

  function split(network, prefix, newPrefix, limit = 256) {
    const base = describe(network, prefix);
    const count = 2 ** (newPrefix - prefix);
    const subnets = Array.from({ length: Math.min(count, limit) },
      (_, i) => describe(base.network + i * size(newPrefix), newPrefix));
    return { count, subnets };
  }

  const api = { size, maskInt, toIp, toBinary, parseIp, parseCidr, describe, prefixForHosts, toBlocks, vlsm, split };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Subnet = api;
})(this);
