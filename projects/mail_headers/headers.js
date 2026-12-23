// E-mail header parsing (no DOM: also used by the tests)
(root => {
  // RFC 2047 encoded words, e.g. =?UTF-8?B?Q2lhbw==?=
  function decodeWords(value) {
    return value
      .replace(/(\?=)\s+(?==\?)/g, '$1') // spaces between two encoded words are not part of the text
      .replace(/=\?([^?*]+)(?:\*[^?]*)?\?([bq])\?([^?]*)\?=/gi, (all, charset, type, text) => {
        try {
          const binary = type.toLowerCase() === 'b'
            ? atob(text)
            : text.replace(/_/g, ' ').replace(/=([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
          return new TextDecoder(charset).decode(Uint8Array.from(binary, c => c.charCodeAt(0)));
        } catch {
          return all;
        }
      });
  }

  // Header block only (stops at the first empty line), with folded lines joined
  function split(text) {
    const headers = [];
    for (const line of String(text).replace(/^\s+/, '').split(/\r\n|\r|\n/)) {
      if (!line.trim()) break;
      if (/^[ \t]/.test(line) && headers.length) headers[headers.length - 1].value += ' ' + line.trim();
      else {
        const m = line.match(/^([!-9;-~]+):\s*(.*)$/);
        if (m) headers.push({ name: m[1].toLowerCase(), value: m[2].trim() });
      }
    }
    return headers;
  }

  function stripComments(value) {
    let previous;
    do { previous = value; value = value.replace(/\([^()]*\)/g, ' '); } while (value !== previous);
    return value;
  }

  function parseReceived(value) {
    const cut = value.lastIndexOf(';');
    const info = cut >= 0 ? value.slice(0, cut) : value;
    const time = cut >= 0 ? Date.parse(stripComments(value.slice(cut + 1)).trim()) : NaN;
    const clean = stripComments(info);
    const word = key => (clean.match(new RegExp(`(?:^|\\s)${key}\\s+([^\\s;]+)`, 'i')) || [])[1] || '';
    const fromPart = info.split(/\sby\s/i)[0];
    const ip = /^\s*from\s/i.test(fromPart)
      ? (fromPart.match(/\[(?:IPv6:)?([0-9a-f:.]+)\]/i) || fromPart.match(/\b((?:\d{1,3}\.){3}\d{1,3})\b/) || [])[1] || ''
      : '';
    return { from: word('from'), by: word('by'), with: word('with'), ip, time: Number.isNaN(time) ? null : time };
  }

  const domainOf = value => {
    const address = (value.match(/<([^<>]*)>\s*$/) || [null, value])[1];
    const m = address.match(/@([a-z0-9.\-\u00a1-\uffff]+)\s*$/i);
    return m ? m[1].toLowerCase().replace(/\.$/, '') : '';
  };

  // Same organisation, approximately: one domain is the other or a subdomain of it
  const related = (a, b) => a === b || a.endsWith('.' + b) || b.endsWith('.' + a);

  function analyze(text) {
    const headers = split(text);
    const all = name => headers.filter(h => h.name === name).map(h => h.value);
    const first = name => all(name)[0] || '';

    // Each server adds its line on top, so the path is read from the bottom
    const hops = all('received').reverse().map(parseReceived);
    let previous = null;
    hops.forEach(hop => {
      hop.delay = hop.time !== null && previous !== null ? Math.round((hop.time - previous) / 1000) : null;
      if (hop.time !== null) previous = hop.time;
    });
    const times = hops.map(h => h.time).filter(t => t !== null);

    const auth = [];
    all('authentication-results').forEach(value => {
      const clean = stripComments(value);
      const server = clean.split(';')[0].trim().split(/\s+/)[0] || '';
      for (const m of clean.matchAll(/(?:^|;)\s*(spf|dkim|dmarc)\s*=\s*([a-z]+)/gi))
        auth.push({ method: m[1].toLowerCase(), result: m[2].toLowerCase(), server });
    });
    if (!auth.some(a => a.method === 'spf') && first('received-spf'))
      auth.push({ method: 'spf', result: first('received-spf').split(/\s/)[0].toLowerCase(), server: 'Received-SPF' });

    const summary = {
      from: decodeWords(first('from')), to: decodeWords(first('to')), subject: decodeWords(first('subject')),
      date: first('date'), replyTo: decodeWords(first('reply-to')), returnPath: first('return-path'), messageId: first('message-id')
    };

    const warnings = [];
    const fromDomain = domainOf(first('from'));
    for (const [code, value] of [['replyTo', first('reply-to')], ['returnPath', first('return-path')]]) {
      const other = domainOf(value);
      if (fromDomain && other && !related(fromDomain, other)) warnings.push({ code, from: fromDomain, other });
    }
    // Only the first result of each method: it is the one added last, by the receiving side
    for (const method of ['spf', 'dkim', 'dmarc']) {
      const found = auth.filter(a => a.method === method && a.server === (auth.find(x => x.method === method) || {}).server);
      if (found.length && !found.some(a => a.result === 'pass')) warnings.push({ code: 'auth', method, result: found[0].result });
    }
    if (all('from').length > 1) warnings.push({ code: 'manyFrom' });

    return { headers, summary, hops, auth, warnings, total: times.length > 1 ? Math.round((times.at(-1) - times[0]) / 1000) : null };
  }

  const api = { decodeWords, split, parseReceived, analyze };
  if (typeof module !== 'undefined') module.exports = api;
  else root.MailHeaders = api;
})(this);
