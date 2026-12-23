const $ = id => document.getElementById(id);
const t = (en, it) => document.documentElement.lang === 'it' ? it : en;
const MAX_SIZE = 500 * 1024 * 1024;

const ERRORS = {
  none: ['Choose a file first', 'Prima scegli un file'],
  size: ['The file is larger than 500 MB', 'Il file supera i 500 MB'],
  read: ['The file could not be read (folders are not supported)', 'Impossibile leggere il file (le cartelle non sono supportate)'],
  short: ['Use at least 8 characters', 'Usa almeno 8 caratteri'],
  differ: ['The two passwords do not match', 'Le due password non coincidono'],
  empty: ['Write the password', 'Scrivi la password'],
  key: ['Wrong password, or the file has been modified', 'Password errata, oppure il file è stato modificato'],
  format: ['This is not a valid file made by this tool', 'Non è un file valido creato da questo strumento'],
  name: ['The file name is too long', 'Il nome del file è troppo lungo'],
  other: ['Something went wrong: the file may be too large for this device', 'Qualcosa è andato storto: il file potrebbe essere troppo grande per questo dispositivo']
};

let file = null;
let decrypting = false; // true when the chosen file was made by this tool
let busy = '';          // '', 'crypt' or 'hash'
let messages = { file: '', crypt: '', done: null };
let digest = '';

const size = n => {
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = n ? Math.min(3, Math.floor(Math.log(n) / Math.log(1024))) : 0;
  return `${(n / 1024 ** i).toLocaleString(t('en-GB', 'it-IT'), { maximumFractionDigits: 1 })} ${units[i]}`;
};

function render() {
  $('fileInfo').textContent = file ? `${file.name} · ${size(file.size)}` : '';
  $('fileError').textContent = messages.file ? t(...ERRORS[messages.file]) : '';
  $('cryptError').textContent = messages.crypt ? t(...ERRORS[messages.crypt]) : '';
  $('cryptDone').textContent = messages.done ? t(`Done: "${messages.done}" has been downloaded.`, `Fatto: "${messages.done}" è stato scaricato.`) : '';
  $('cryptTitle').textContent = decrypting ? t('Decrypt', 'Decifra') : t('Encrypt', 'Cifra');
  $('cryptHelp').textContent = decrypting
    ? t('This file is encrypted: write its password to get the original back.', 'Questo file è cifrato: scrivi la sua password per riavere l’originale.')
    : t('You will download an encrypted copy (.enc). Drop that copy here to decrypt it.', 'Scaricherai una copia cifrata (.enc). Trascina qui quella copia per decifrarla.');
  $('confirmBox').hidden = decrypting;
  $('run').textContent = busy === 'crypt' ? t('Working…', 'Attendi…')
    : decrypting ? t('Decrypt and download', 'Decifra e scarica') : t('Encrypt and download', 'Cifra e scarica');
  $('run').disabled = $('hash').disabled = $('file').disabled = busy !== '';
  renderDigest();
}

function renderDigest() {
  $('digest').textContent = busy === 'hash' ? t('Computing…', 'Calcolo in corso…') : digest;
  $('copy').hidden = !digest;
  // Accept a bare hash or the "hash  filename" lines of checksum files
  const typed = $('expected').value.trim();
  const expected = (typed.match(/[0-9a-f]{40,}/i) || [typed])[0].toLowerCase();
  const match = $('match');
  match.textContent = !digest || !typed ? '' : expected === digest
    ? t('✓ The hashes match', '✓ Gli hash coincidono')
    : t('✗ The hashes do not match: do not trust this file', '✗ Gli hash non coincidono: non fidarti di questo file');
  match.className = expected === digest ? 'ok' : 'bad';
}

async function choose(chosen) {
  if (busy) return;
  file = null;
  digest = '';
  decrypting = false;
  messages = { file: '', crypt: '', done: null };
  $('password').value = $('confirm').value = '';
  if (chosen.size > MAX_SIZE) messages.file = 'size';
  else {
    try {
      const start = new Uint8Array(await chosen.slice(0, 4).arrayBuffer());
      decrypting = String.fromCharCode(...start) === 'RFE1';
      file = chosen;
    } catch {
      messages.file = 'read';
    }
  }
  render();
}

function download(data, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data], { type: 'application/octet-stream' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

$('file').addEventListener('change', e => {
  if (e.target.files[0]) choose(e.target.files[0]);
  e.target.value = '';
});

// A file dropped outside the box must not replace the page
['dragover', 'drop'].forEach(type => document.addEventListener(type, e => e.preventDefault()));
$('drop').addEventListener('dragover', () => $('drop').classList.add('over'));
$('drop').addEventListener('dragleave', () => $('drop').classList.remove('over'));
$('drop').addEventListener('drop', e => {
  $('drop').classList.remove('over');
  if (e.dataTransfer.files[0]) choose(e.dataTransfer.files[0]);
});

$('show').addEventListener('change', e => { $('password').type = $('confirm').type = e.target.checked ? 'text' : 'password'; });

$('cryptForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (busy) return;
  const password = $('password').value;
  messages.done = null;
  messages.crypt = !file ? 'none'
    : decrypting ? (password ? '' : 'empty')
    : password.length < 8 ? 'short'
    : password !== $('confirm').value ? 'differ' : '';
  if (messages.crypt) return render();

  busy = 'crypt';
  render();
  try {
    const data = await file.arrayBuffer();
    if (decrypting) {
      const out = await FileCrypto.decrypt(data, password);
      download(out.data, out.name);
      messages.done = out.name;
    } else {
      const name = file.name + '.enc';
      download(await FileCrypto.encrypt(data, file.name, password), name);
      messages.done = name;
    }
    $('password').value = $('confirm').value = '';
  } catch (error) {
    messages.crypt = ERRORS[error.code] ? error.code : 'other';
  }
  busy = '';
  render();
});

$('hash').addEventListener('click', async () => {
  if (busy) return;
  messages.file = file ? '' : 'none';
  if (!file) return render();
  busy = 'hash';
  digest = '';
  render();
  try {
    digest = await FileCrypto.hash($('algorithm').value, await file.arrayBuffer());
  } catch {
    messages.file = 'other';
  }
  busy = '';
  render();
});

$('expected').addEventListener('input', () => {
  // Pick the algorithm from the length of the pasted hash
  const found = $('expected').value.match(/[0-9a-f]{40,}/i);
  const algorithm = found && { 40: 'SHA-1', 64: 'SHA-256', 128: 'SHA-512' }[found[0].length];
  if (algorithm && algorithm !== $('algorithm').value) {
    $('algorithm').value = algorithm;
    digest = '';
  }
  renderDigest();
});
$('algorithm').addEventListener('change', () => { digest = ''; renderDigest(); });
$('copy').addEventListener('click', () => navigator.clipboard.writeText(digest));

render();
new MutationObserver(render).observe(document.documentElement, { attributeFilter: ['lang'] });

const obs = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('visible')), { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
