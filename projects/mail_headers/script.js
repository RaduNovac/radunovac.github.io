const $ = id => document.getElementById(id);
const t = (en, it) => document.documentElement.lang === 'it' ? it : en;

const SAMPLE = [
  'Return-Path: <bounce@mailer.example.net>',
  'Received: from mx.example.org (mx.example.org [203.0.113.7])',
  '\tby inbox.example.org with ESMTPS; Wed, 23 Dec 2026 10:02:41 +0100',
  'Authentication-Results: mx.example.org; spf=pass smtp.mailfrom=mailer.example.net;',
  '\tdkim=none; dmarc=fail header.from=example.com',
  'Received: from smtp.example.net (unknown [198.51.100.23])',
  '\tby mx.example.org with ESMTP; Wed, 23 Dec 2026 09:02:30 +0000',
  'Received: from [192.0.2.45] by smtp.example.net with ESMTPA; Wed, 23 Dec 2026 09:00:00 +0000',
  'From: Example Bank <security@example.com>',
  'Reply-To: help@example-support.test',
  'To: you@example.org',
  'Subject: =?UTF-8?Q?Verify_your_account_=E2=9A=A0?=',
  'Date: Wed, 23 Dec 2026 09:00:00 +0000',
  'Message-ID: <abc123@smtp.example.net>'
].join('\n');

let result = null;
let error = false;

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function duration(seconds) {
  if (seconds === null) return '—';
  const s = Math.abs(seconds), sign = seconds < 0 ? '−' : '';
  if (s < 60) return `${sign}${s} s`;
  if (s < 3600) return `${sign}${Math.floor(s / 60)} min ${s % 60} s`;
  return `${sign}${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min`;
}

const warningText = w => ({
  replyTo: () => t(`Replies go to a different domain (${w.other}) from the sender’s (${w.from}).`, `Le risposte vanno a un dominio diverso (${w.other}) da quello del mittente (${w.from}).`),
  returnPath: () => t(`The bounce address (${w.other}) is not on the sender’s domain (${w.from}). Mailing services do this too.`, `L’indirizzo per i messaggi respinti (${w.other}) non è del dominio del mittente (${w.from}). Lo fanno anche i servizi di newsletter.`),
  auth: () => t(`${w.method.toUpperCase()} did not pass (result: ${w.result}).`, `${w.method.toUpperCase()} non superato (esito: ${w.result}).`),
  manyFrom: () => t('There is more than one "From" line: this is not normal.', 'C’è più di una riga "From": non è normale.')
})[w.code]();

function render() {
  $('error').textContent = error ? t('No headers found: paste the full text, starting from the first line.', 'Nessuna intestazione trovata: incolla il testo completo, dalla prima riga.') : '';
  $('output').hidden = !result;
  if (!result) return;
  const { summary, warnings, auth, hops, total } = result;

  $('summaryTitle').textContent = t('Summary', 'Riepilogo');
  $('summary').replaceChildren(...[
    [t('From', 'Da'), summary.from], [t('To', 'A'), summary.to], [t('Subject', 'Oggetto'), summary.subject],
    [t('Date', 'Data'), summary.date], [t('Reply to', 'Rispondi a'), summary.replyTo],
    ['Return-Path', summary.returnPath], ['Message-ID', summary.messageId]
  ].filter(([, value]) => value).flatMap(([label, value]) => [el('dt', label), el('dd', value)]));
  $('warnings').replaceChildren(...warnings.map(w => el('li', warningText(w))));

  $('authTitle').textContent = t('Authentication', 'Autenticazione');
  $('authHelp').textContent = auth.length
    ? t('As written in the headers. Trust only the results added by your own mail provider (see the server name). Passing does not mean the message is safe.',
        'Come riportato nelle intestazioni. Fidati solo degli esiti aggiunti dal tuo provider di posta (guarda il nome del server). Superarli non significa che il messaggio sia sicuro.')
    : t('No SPF, DKIM or DMARC result in these headers.', 'Nessun esito SPF, DKIM o DMARC in queste intestazioni.');
  $('auth').replaceChildren(...auth.map(a => {
    const box = el('div');
    box.append(el('p', a.method), el('strong', a.result, a.result === 'pass' ? 'ok' : ['fail', 'softfail', 'permerror'].includes(a.result) ? 'bad' : ''), el('small', a.server));
    return box;
  }));

  $('hopsTitle').textContent = t('Path of the message', 'Percorso del messaggio');
  $('hopsHelp').textContent = !hops.length ? t('No "Received" line in these headers.', 'Nessuna riga "Received" in queste intestazioni.')
    : t(`${hops.length} steps, oldest first`, `${hops.length} passaggi, dal più vecchio`) + (total === null ? '.' : t(`; total time ${duration(total)}.`, `; tempo totale ${duration(total)}.`))
      + (hops.some(h => h.delay < 0) ? ' ' + t('A negative delay means the clocks of two servers disagree.', 'Un ritardo negativo indica che gli orologi di due server non sono allineati.') : '');
  const table = el('table'), head = el('tr'), body = el('tbody'), thead = el('thead');
  ['#', t('From', 'Da'), 'IP', t('Received by', 'Ricevuto da'), t('Protocol', 'Protocollo'), t('Time', 'Ora'), t('Delay', 'Ritardo')].forEach(h => head.append(el('th', h)));
  hops.forEach((h, i) => {
    const row = el('tr');
    const time = h.time === null ? '—' : new Date(h.time).toLocaleString(t('en-GB', 'it-IT'));
    [i + 1, h.from || '—', h.ip || '—', h.by || '—', h.with || '—', time, duration(h.delay)].forEach(v => row.append(el('td', v, 'mono')));
    body.append(row);
  });
  thead.append(head);
  table.append(thead, body);
  $('hops').replaceChildren(...(hops.length ? [table] : []));
}

function run() {
  const text = $('input').value;
  const found = text.trim() ? MailHeaders.analyze(text) : null;
  error = !found || !found.headers.length;
  result = error ? null : found;
  render();
}

$('analyze').addEventListener('click', run);
$('input').addEventListener('paste', () => setTimeout(run));
$('input').addEventListener('input', () => { if (!$('input').value.trim()) { result = null; error = false; render(); } });
$('sample').addEventListener('click', () => { $('input').value = SAMPLE; run(); });
$('clear').addEventListener('click', () => { $('input').value = ''; result = null; error = false; render(); $('input').focus(); });

render();
new MutationObserver(render).observe(document.documentElement, { attributeFilter: ['lang'] });

const obs = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('visible')), { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
