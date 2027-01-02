const $ = id => document.getElementById(id);
const t = (en, it) => document.documentElement.lang === 'it' ? it : en;
const num = n => n.toLocaleString(t('en-GB', 'it-IT'), { useGrouping: 'always' });
const COLORS = ['#c26b47', '#6b8f5e', '#4f7c99', '#a9853a', '#8a5a86', '#3f8a80', '#a35252', '#6c6fa8'];

const ERRORS = {
  format: ['Write an address and a prefix, e.g. 192.168.1.0/24', 'Scrivi indirizzo e prefisso, es. 192.168.1.0/24'],
  ip: ['Invalid IP address: four numbers from 0 to 255, without leading zeros', 'Indirizzo IP non valido: quattro numeri da 0 a 255, senza zeri iniziali'],
  prefix: ['The prefix must be between 0 and 32', 'Il prefisso deve essere tra 0 e 32'],
  mask: ['Invalid subnet mask', 'Maschera di sottorete non valida']
};
const TYPES = {
  public: ['Public', 'Pubblico'], private: ['Private (RFC 1918)', 'Privato (RFC 1918)'],
  cgnat: ['Carrier-grade NAT', 'NAT del provider (CGNAT)'], loopback: ['Loopback', 'Loopback'],
  linklocal: ['Link-local', 'Link-local'], multicast: ['Multicast', 'Multicast'],
  docs: ['Documentation', 'Documentazione'], benchmark: ['Benchmarking', 'Test di rete'],
  reserved: ['Reserved', 'Riservato'], thisnet: ['"This network"', '"Questa rete"'],
  mixed: ['Mixed ranges', 'Intervalli misti']
};

let network = null; // result of Subnet.describe, null while the input is invalid
let plan = null;
let keepPlan = false; // recompute the plan while the network is being edited

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function table(headers, rows) {
  const tableEl = el('table'), head = el('tr'), body = el('tbody');
  headers.forEach(h => head.append(el('th', h)));
  rows.forEach(({ cells, color }) => {
    const tr = el('tr');
    cells.forEach((cell, i) => {
      const td = el('td', cell, i ? 'mono' : '');
      if (!i && color) {
        const dot = el('span', undefined, 'sn-dot');
        dot.style.background = color;
        td.prepend(dot);
      }
      tr.append(td);
    });
    body.append(tr);
  });
  const thead = el('thead');
  thead.append(head);
  tableEl.append(thead, body);
  return tableEl;
}

const cidrOf = s => `${Subnet.toIp(s.network)}/${s.prefix}`;
const rangeOf = s => `${Subnet.toIp(s.first)} – ${Subnet.toIp(s.last)}`;
const broadcastOf = s => s.broadcast === null ? '—' : Subnet.toIp(s.broadcast);

function renderDetails() {
  const parsed = Subnet.parseCidr($('cidr').value);
  $('cidrError').textContent = parsed.error ? t(...ERRORS[parsed.error]) : '';
  $('cidr').setAttribute('aria-invalid', Boolean(parsed.error));
  $('details').hidden = Boolean(parsed.error);
  network = parsed.error ? null : Subnet.describe(parsed.ip, parsed.prefix);
  if (!network) return;
  const n = network;
  const items = [
    [t('Network', 'Rete'), cidrOf(n)],
    [t('Broadcast', 'Broadcast'), broadcastOf(n)],
    [t('Usable hosts', 'Host utilizzabili'), num(n.hosts)],
    [t('First host', 'Primo host'), Subnet.toIp(n.first)],
    [t('Last host', 'Ultimo host'), Subnet.toIp(n.last)],
    [t('Total addresses', 'Indirizzi totali'), num(n.total)],
    [t('Subnet mask', 'Maschera di sottorete'), Subnet.toIp(n.mask)],
    [t('Wildcard mask', 'Wildcard mask'), Subnet.toIp(n.wildcard)],
    [t('Type', 'Tipo'), t(...TYPES[n.type])]
  ];
  $('results').replaceChildren(...items.map(([label, value]) => {
    const box = el('div');
    box.append(el('p', label), el('strong', value));
    return box;
  }));
  renderAnd(n);
}

// Shows how the network address comes out of "address AND mask", octet by octet
function renderAnd(n) {
  const octets = value => [24, 16, 8, 0].map(shift => (value >>> shift) & 255);
  const address = octets(n.ip), mask = octets(n.mask), result = octets(n.network);

  const equation = el('p', undefined, 'and-equation');
  equation.append(el('span', Subnet.toIp(n.ip)), el('b', 'AND'), el('span', Subnet.toIp(n.mask)),
    el('b', '='), el('strong', Subnet.toIp(n.network)));

  const blocks = address.map((value, i) => {
    // Every octet has its own share of the prefix: 0 to 8 network bits
    const ones = Math.min(8, Math.max(0, n.prefix - i * 8));
    const row = (op, label, number, className) => {
      const tr = el('tr', undefined, className);
      const head = el('th');
      head.scope = 'row';
      head.append(el('span', op, 'and-op'), label);
      tr.append(head);
      [...number.toString(2).padStart(8, '0')].forEach((bit, j) => tr.append(el('td', bit, j < ones ? 'net' : 'host')));
      tr.append(el('td', String(number), 'and-dec'));
      return tr;
    };
    const grid = el('table');
    grid.append(row('', t('Address', 'Indirizzo'), value),
      row('AND', t('Mask', 'Maschera'), mask[i]),
      row('=', t('Network', 'Rete'), result[i], 'and-result'));

    const note = ones === 8 ? t('Mask 255: the octet is copied', 'Maschera 255: l’ottetto resta uguale')
      : ones === 0 ? t('Mask 0: the octet becomes 0', 'Maschera 0: l’ottetto diventa 0')
      : t(`Network bits: ${ones}, host bits: ${8 - ones}`, `Bit di rete: ${ones}, bit di host: ${8 - ones}`);
    const box = el('div', undefined, ones > 0 && ones < 8 ? 'and-octet mixed' : 'and-octet');
    box.append(el('p', t(`Octet ${i + 1}`, `Ottetto ${i + 1}`), 'and-title'), grid, el('p', note, 'and-note'));
    return box;
  });
  const octetGrid = el('div', undefined, 'and-grid');
  octetGrid.append(...blocks);

  const legend = el('p', undefined, 'and-legend');
  legend.append(el('span', t('Network bits: copied', 'Bit di rete: copiati'), 'net'),
    el('span', t('Host bits: set to 0', 'Bit di host: azzerati'), 'host'));

  $('binary').replaceChildren(
    el('h3', t('How the network address is found', 'Come si ricava l’indirizzo di rete')),
    el('p', t('A logical AND compares address and mask bit by bit: the result is 1 only when both bits are 1.',
      'L’AND logico confronta indirizzo e maschera bit per bit: il risultato è 1 solo se entrambi i bit sono 1.'), 'and-rule'),
    equation, legend, octetGrid);
}

function addRow(name = '', hosts = '') {
  const row = el('div', undefined, 'sn-row');
  const nameInput = el('input'), hostsInput = el('input'), remove = el('button', '×');
  Object.assign(nameInput, { type: 'text', value: name, maxLength: 40, className: 'row-name' });
  Object.assign(hostsInput, { type: 'number', value: hosts, min: 1, step: 1, className: 'row-hosts' });
  remove.type = 'button';
  remove.addEventListener('click', () => { row.remove(); keepPlan = false; clearPlan(); });
  row.append(nameInput, hostsInput, remove);
  $('rows').append(row);
  labelRows();
}

function labelRows() {
  document.querySelectorAll('.sn-row').forEach((row, i) => {
    const [name, hosts, remove] = row.children;
    name.placeholder = t(`Name (subnet ${i + 1})`, `Nome (sottorete ${i + 1})`);
    name.setAttribute('aria-label', t('Subnet name', 'Nome della sottorete'));
    hosts.placeholder = t('Hosts', 'Host');
    hosts.setAttribute('aria-label', t('Number of hosts', 'Numero di host'));
    remove.setAttribute('aria-label', t('Remove', 'Rimuovi'));
  });
}

function clearPlan() {
  plan = null;
  $('planResult').hidden = true;
  $('planError').textContent = '';
}

function makePlan() {
  clearPlan();
  if (!network) return fail('Fix the network address above first', 'Correggi prima l\'indirizzo di rete in alto');
  const requests = [];
  for (const [i, row] of [...document.querySelectorAll('.sn-row')].entries()) {
    const name = row.children[0].value.trim(), raw = row.children[1].value;
    if (!name && !raw && !row.children[1].validity.badInput) continue; // empty row
    const hosts = Number(raw);
    if (!Number.isInteger(hosts) || hosts < 1) {
      return fail(`Row ${i + 1}: enter a whole number of hosts, at least 1`, `Riga ${i + 1}: inserisci un numero intero di host, almeno 1`);
    }
    requests.push({ name: name || t(`Subnet ${i + 1}`, `Sottorete ${i + 1}`), hosts });
  }
  if (!requests.length) return fail('Add at least one subnet', 'Aggiungi almeno una sottorete');
  plan = Subnet.vlsm(network.network, network.prefix, requests);
  keepPlan = true;
  renderPlan();

  function fail(en, it) { $('planError').textContent = t(en, it); }
}

function renderPlan() {
  if (!plan || !network) return;
  $('planError').textContent = plan.unfit.length
    ? t('Not enough room for: ', 'Non c\'è spazio per: ') + plan.unfit.map(u => `${u.name} (${num(u.hosts)} host)`).join(', ')
    : '';
  $('planResult').hidden = false;

  const free = plan.free.map(b => Subnet.describe(b.network, b.prefix));
  const segments = [
    ...plan.subnets.map((s, i) => ({ ...s, color: COLORS[i % COLORS.length] })),
    ...free.map(s => ({ ...s, free: true, name: t('Free', 'Libero') }))
  ];
  $('bar').replaceChildren(...segments.map(s => {
    const span = el('span', s.total / network.total > 0.08 ? s.name : '', s.free ? 'free' : '');
    span.style.flexGrow = s.total / network.total;
    if (s.color) span.style.background = s.color;
    span.title = `${s.name}: ${cidrOf(s)}`;
    return span;
  }));
  const percent = Math.round(plan.used / network.total * 1000) / 10;
  $('bar').setAttribute('aria-label', t(`${percent}% of the network assigned`, `${percent}% della rete assegnato`));
  $('barStart').textContent = Subnet.toIp(network.network);
  $('barEnd').textContent = `${num(percent)}% ${t('assigned', 'assegnato')} · ${Subnet.toIp(network.end)}`;

  $('planTable').replaceChildren(table(
    [t('Name', 'Nome'), t('Hosts asked / available', 'Host richiesti / disponibili'), t('Network', 'Rete'), t('Mask', 'Maschera'), t('Host range', 'Intervallo host'), 'Broadcast'],
    segments.map(s => ({
      color: s.color,
      cells: [s.name, s.free ? `— / ${num(s.hosts)}` : `${num(s.requested)} / ${num(s.hosts)}`, cidrOf(s), Subnet.toIp(s.mask), rangeOf(s), broadcastOf(s)]
    }))
  ));
  $('export').textContent = t('Download CSV', 'Scarica CSV');
}

function exportCsv() {
  if (!plan) return;
  // A leading = + - @ would be run as a formula by spreadsheet programs
  const cell = v => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
  const sep = t(',', ';'); // Italian Excel expects semicolons
  const rows = [[t('Name', 'Nome'), t('Hosts asked', 'Host richiesti'), t('Hosts available', 'Host disponibili'), t('Network', 'Rete'), t('Mask', 'Maschera'), t('First host', 'Primo host'), t('Last host', 'Ultimo host'), 'Broadcast'],
    ...plan.subnets.map(s => [s.name, s.requested, s.hosts, cidrOf(s), Subnet.toIp(s.mask), Subnet.toIp(s.first), Subnet.toIp(s.last), broadcastOf(s)])];
  const blob = new Blob(['\ufeff' + rows.map(r => r.map(cell).join(sep)).join('\r\n')], { type: 'text/csv' });
  const link = el('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'vlsm.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 0);
}

function fillPrefixes() {
  const select = $('newPrefix'), previous = Number(select.value);
  select.replaceChildren();
  if (network) {
    for (let p = network.prefix + 1; p <= 32; p++) select.append(new Option(`/${p}`, p));
    if (previous > network.prefix) select.value = previous;
    else if (select.options.length > 1) select.selectedIndex = 1;
  }
  select.disabled = !select.options.length;
  renderSplit();
}

function renderSplit() {
  const prefix = Number($('newPrefix').value);
  if (!network || !prefix) {
    $('splitSummary').textContent = network ? t('A /32 cannot be divided', 'Una /32 non si può dividere') : '';
    $('splitTable').replaceChildren();
    return;
  }
  const { count, subnets } = Subnet.split(network.network, network.prefix, prefix);
  $('splitSummary').textContent = t(`${num(count)} subnets, usable hosts in each: ${num(subnets[0].hosts)}`, `${num(count)} sottoreti, host utilizzabili in ciascuna: ${num(subnets[0].hosts)}`)
    + (count > subnets.length ? t(` (first ${subnets.length} shown)`, ` (mostrate le prime ${subnets.length})`) : '');
  $('splitTable').replaceChildren(table(
    ['#', t('Network', 'Rete'), t('Host range', 'Intervallo host'), 'Broadcast'],
    subnets.map((s, i) => ({ cells: [String(i + 1), cidrOf(s), rangeOf(s), broadcastOf(s)] }))
  ));
}

function onNetworkChange() {
  renderDetails();
  clearPlan();
  fillPrefixes();
  if (keepPlan && network) makePlan();
}

$('cidr').addEventListener('input', onNetworkChange);
const dropPlan = () => { keepPlan = false; clearPlan(); };
$('rows').addEventListener('input', dropPlan);
$('rows').addEventListener('keydown', e => { if (e.key === 'Enter') makePlan(); });
$('addRow').addEventListener('click', () => { addRow(); dropPlan(); });
$('plan').addEventListener('click', makePlan);
$('export').addEventListener('click', exportCsv);
$('newPrefix').addEventListener('change', renderSplit);

// Redraw the generated text when the IT/EN switch changes the page language
new MutationObserver(() => {
  renderDetails(); labelRows(); renderSplit(); renderPlan();
}).observe(document.documentElement, { attributeFilter: ['lang'] });

addRow(t('Offices', 'Uffici'), 100);
addRow('Wi-Fi', 50);
addRow('Server', 10);
renderDetails();
labelRows();
fillPrefixes();

const obs = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('visible')), { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
