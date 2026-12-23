// Run with: node --test projects/mail_headers/headers.test.js
const test = require('node:test');
const assert = require('node:assert');
const H = require('./headers.js');

const sample = [
  'Return-Path: <bounce@mailer.example.net>',
  'Received: from mx.example.org (mx.example.org [203.0.113.7])',
  '\tby inbox.example.org with ESMTPS id abc123',
  '\tfor <me@example.org>; Wed, 23 Dec 2026 10:00:09 +0100 (CET)',
  'Authentication-Results: mx.example.org; spf=pass (sender ok; dkim=fail) smtp.mailfrom=mailer.example.net;',
  ' dkim=pass header.d=example.com; dmarc=fail header.from=example.com',
  'Received: from smtp.example.net (unknown [IPv6:2001:db8::1]) by mx.example.org with ESMTP; Wed, 23 Dec 2026 09:00:04 +0000',
  'Received: by smtp.example.net with HTTP; Wed, 23 Dec 2026 09:00:00 +0000',
  'From: =?UTF-8?B?UGVyY2jDqA==?= <info@example.com>',
  'Reply-To: help@evil.test',
  'Subject: =?ISO-8859-1?Q?Citt=E0?= =?UTF-8?Q?_nuova?=',
  'To: me@example.org',
  '',
  'Body: not a header',
  'Received: from fake by body; Wed, 23 Dec 2026 09:00:00 +0000'
].join('\r\n');

test('path, delays and total time', () => {
  const r = H.analyze(sample);
  assert.deepStrictEqual(r.hops.map(h => [h.from, h.by, h.with, h.ip, h.delay]), [
    ['', 'smtp.example.net', 'HTTP', '', null],
    ['smtp.example.net', 'mx.example.org', 'ESMTP', '2001:db8::1', 4],
    ['mx.example.org', 'inbox.example.org', 'ESMTPS', '203.0.113.7', 5]
  ]);
  assert.strictEqual(r.total, 9);
});

test('authentication results ignore comments', () => {
  assert.deepStrictEqual(H.analyze(sample).auth.map(a => `${a.method}=${a.result}`), ['spf=pass', 'dkim=pass', 'dmarc=fail']);
});

test('encoded words and summary', () => {
  const { summary } = H.analyze(sample);
  assert.strictEqual(summary.from, 'Perchè <info@example.com>');
  assert.strictEqual(summary.subject, 'Città nuova');
  assert.strictEqual(H.decodeWords('=?nope?B?abc?='), '=?nope?B?abc?=');
});

test('warnings', () => {
  assert.deepStrictEqual(H.analyze(sample).warnings.map(w => w.code + (w.method || '')), ['replyTo', 'returnPath', 'authdmarc']);
  const ok = H.analyze('From: a@example.com\nReply-To: b@mail.example.com\nReturn-Path: <>');
  assert.deepStrictEqual(ok.warnings, []);
});

test('a forged lower result does not hide the failure reported on top', () => {
  const r = H.analyze('Authentication-Results: mine.test; spf=fail\nAuthentication-Results: forged.test; spf=pass\nFrom: a@b.test');
  assert.deepStrictEqual(r.warnings.map(w => w.result), ['fail']);
});

test('clock skew gives a negative delay, missing dates give none', () => {
  const r = H.analyze('Received: from b by c; Wed, 23 Dec 2026 10:00:00 +0000\nReceived: by x with SMTP\nReceived: from a by b; Wed, 23 Dec 2026 10:00:30 +0000');
  assert.deepStrictEqual(r.hops.map(h => h.delay), [null, null, -30]);
});

test('garbage does not throw', () => {
  for (const bad of ['', 'hello', ':::', 'Received:', 'Received: ;;;', 'From: <<<@@>', '\n\n', '('.repeat(5000)])
    assert.doesNotThrow(() => H.analyze(bad), bad.slice(0, 20));
});
