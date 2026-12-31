document.getElementById('year').textContent = new Date().getFullYear();

const AUTO_LOCK_MS = 5 * 60 * 1000;
const OLD_PASSWORD_DAYS = 180;
const WEAK_ENTROPY_THRESHOLD = 60;
const SIMILAR = /[0OlI1]/g;
const CHARSETS = {
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  numbers: '0123456789',
  symbols: '!@#$%^&*-_=+;:,.<>?/',
  brackets: '[]{}()|`~'
};

const enc = new TextEncoder();
const dec = new TextDecoder();

let vaultKey = null;
let vaultData = null;
let vaultFile = null;
let vaultSalt = null;
let editingId = null;
let isDirty = false;
let autoLockDeadline = 0;
let autoLockInterval = null;
let autoLockPaused = false;
let toastTimer = null;
let fileHandle = null;    // file that "Save vault" overwrites (Chrome, Edge)
let pickedHandle = null;  // file chosen but not unlocked yet
let clipboardTimer = null;
let clearOnFocus = false;
const PICKER_TYPES = [{ description: 'Encrypted vault', accept: { 'application/json': ['.json'] } }];
const revealedEntries = new Set();

const viewState = {
  search: '',
  sort: 'recent',
  filter: 'all'
};

const generatorState = {
  length: 20,
  flags: {
    lowercase: true,
    uppercase: true,
    numbers: true,
    symbols: false,
    brackets: false,
    similar: false
  },
  lastPassword: ''
};

function $(id) {
  return document.getElementById(id);
}

function nowISO() {
  return new Date().toISOString();
}

function createEntryId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return `entry-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function normalizeText(value) {
  return String(value || '').toLowerCase().trim();
}

function escapeHtml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTime(iso) {
  if (!iso) return 'Unknown';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  return date.toLocaleString(document.documentElement.lang === 'it' ? 'it-IT' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatCountdown(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function withProtocol(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return ''; // could run code
  if (/^[^/:?#\s]+:\d{1,5}([/?#]|$)/.test(trimmed)) return `https://${trimmed}`; // host:port, e.g. nas:5000
  return /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function getSiteLabel(url) {
  const prepared = withProtocol(url);
  if (!prepared) return 'Unknown site';
  try {
    return new URL(prepared).hostname.replace(/^www\./, '') || prepared;
  } catch {
    return prepared;
  }
}

function truncateText(value, maxLength) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength - 3)}...`;
}

function maskPassword(password) {
  const length = Math.min(Math.max(String(password || '').length, 8), 20);
  return '*'.repeat(length);
}

function passwordAgeDays(entry) {
  const base = entry.passwordUpdatedAt || entry.updatedAt || entry.createdAt;
  if (!base) return 0;
  const diff = Date.now() - new Date(base).getTime();
  return Math.max(0, Math.floor(diff / 86400000));
}

function isOldPassword(entry) {
  return passwordAgeDays(entry) >= OLD_PASSWORD_DAYS;
}

function getPasswordAgeLabel(entry) {
  const days = passwordAgeDays(entry);
  if (days === 0) return 'today';
  if (days === 1) return '1 day';
  return `${days} days`;
}

function toBase64(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function fromBase64(b64) {
  return Uint8Array.from(atob(b64), character => character.charCodeAt(0)).buffer;
}

// PBKDF2 rounds for new saves. Files without "iter" were written with 100,000.
const KDF_ITERATIONS = 600000;
const LEGACY_ITERATIONS = 100000;
const MAX_ITERATIONS = 2000000;

async function deriveKey(password, salt, iterations = KDF_ITERATIONS) {
  const raw = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    raw,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encrypt(key, plaintext) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(plaintext));
  return { iv: toBase64(iv), data: toBase64(data) };
}

async function decrypt(key, ivB64, dataB64) {
  const iv = fromBase64(ivB64);
  const data = fromBase64(dataB64);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
  return dec.decode(plain);
}

function sanitizeEntry(entry) {
  const timestamp = nowISO();
  return {
    id: String(entry.id || createEntryId()),
    title: String(entry.title || '').trim() || (entry.url ? getSiteLabel(entry.url) : String(entry.username || '').trim() || 'Account'),
    url: String(entry.url || '').trim(),
    username: String(entry.username || '').trim(),
    password: String(entry.password || ''),
    notes: String(entry.notes || '').trim(),
    favorite: Boolean(entry.favorite),
    has2FA: Boolean(entry.has2FA),
    createdAt: entry.createdAt || timestamp,
    updatedAt: entry.updatedAt || entry.createdAt || timestamp,
    passwordUpdatedAt: entry.passwordUpdatedAt || entry.updatedAt || entry.createdAt || timestamp
  };
}

function sanitizeVaultPayload(payload) {
  const timestamp = nowISO();
  const meta = payload && payload.meta ? payload.meta : {};
  const entries = Array.isArray(payload && payload.entries) ? payload.entries.map(sanitizeEntry) : [];
  return {
    meta: {
      name: String(meta.name || 'My Vault').trim() || 'My Vault',
      createdAt: meta.createdAt || timestamp,
      updatedAt: meta.updatedAt || meta.createdAt || timestamp
    },
    entries
  };
}

async function serializeVault(key, salt, vaultObj) {
  const plaintext = JSON.stringify(vaultObj);
  const { iv, data } = await encrypt(key, plaintext);
  return JSON.stringify({ v: 1, iter: KDF_ITERATIONS, salt: toBase64(salt), iv, data });
}

async function deserializeVault(password, fileText) {
  const file = JSON.parse(fileText);
  if (file.v !== 1) throw new Error('Unknown vault format');
  const salt = fromBase64(file.salt);
  const iterations = file.iter === undefined ? LEGACY_ITERATIONS : file.iter;
  if (!Number.isInteger(iterations) || iterations < LEGACY_ITERATIONS || iterations > MAX_ITERATIONS) throw new Error('Unknown vault format');
  const key = await deriveKey(password, salt, iterations);
  const plain = await decrypt(key, file.iv, file.data);
  const data = sanitizeVaultPayload(JSON.parse(plain));
  if (!Array.isArray(data.entries)) throw new Error('Invalid vault payload');
  if (iterations === KDF_ITERATIONS) return { key, data, salt: new Uint8Array(salt) };

  // Older file: switch to a stronger key now, so the next save upgrades it.
  const newSalt = crypto.getRandomValues(new Uint8Array(16));
  return { key: await deriveKey(password, newSalt), data, salt: newSalt };
}

function showPanel(id) {
  document.querySelectorAll('.panel').forEach(panel => panel.classList.remove('active'));
  $(id).classList.add('active');
}

function showAuthError(id, message) {
  const target = $(id);
  target.textContent = message;
  target.classList.add('visible');
}

function clearAuthErrors() {
  ['newError', 'loadError'].forEach(id => {
    $(id).textContent = '';
    $(id).classList.remove('visible');
  });
}

function showToast(message, type = '') {
  const toast = $('toast');
  toast.textContent = message;
  toast.className = `toast${type ? ` ${type}` : ''}`;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 3200);
}

function initRevealAnimations() {
  const reveals = document.querySelectorAll('.reveal');
  if (!reveals.length) return;

  if (!('IntersectionObserver' in window)) {
    reveals.forEach(element => element.classList.add('visible'));
    return;
  }

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) entry.target.classList.add('visible');
    });
  }, { threshold: 0.08 });

  reveals.forEach(element => observer.observe(element));
}

function setDirty(dirty) {
  isDirty = dirty;
  const pill = $('dirtyStatePill');
  pill.textContent = dirty ? 'Unsaved changes' : 'Saved';
  pill.classList.toggle('dirty', dirty);
  pill.classList.toggle('clean', !dirty);
  if (!dirty) {
    autoLockPaused = false;
    updateAutoLockInfo();
  }
}

function resetSearchUi() {
  viewState.search = '';
  viewState.sort = 'recent';
  viewState.filter = 'all';
  $('entrySearch').value = '';
  $('sortSelect').value = 'recent';
  document.querySelectorAll('.filter-chip').forEach(chip => {
    chip.classList.toggle('active', chip.dataset.filter === 'all');
  });
}

function resetForm() {
  editingId = null;
  $('entryTitle').value = '';
  $('entryUrl').value = '';
  $('entryUser').value = '';
  $('entryPassword').value = '';
  $('entryPassword').type = 'password';
  $('toggleEditorPasswordBtn').textContent = 'Show';
  $('entryNotes').value = '';
  $('entryFavorite').checked = false;
  $('entry2FA').checked = false;
  $('entryFormTitle').textContent = 'New account';
  $('entryMeta').textContent = 'Create a fresh entry inside the vault.';
  $('saveEntryBtn').innerHTML = '<svg width="13" height="13" viewBox="0 0 13 13" fill="none"><path d="M2 7l2.2 2.2L11 2.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>Save account';
  $('deleteEntryBtn').style.display = 'none';
  updateEntryStrength();
}

function clearLoadedFile() {
  $('fileInput').value = '';
  $('fileDrop').classList.remove('loaded');
  $('fileDropText').innerHTML = '<strong>Click to upload</strong> your encrypted JSON vault';
}

function resetVaultState() {
  vaultKey = null;
  vaultData = null;
  vaultFile = null;
  vaultSalt = null;
  fileHandle = null;
  pickedHandle = null;
  closeModals();
  clearClipboard();
  editingId = null;
  revealedEntries.clear();
  stopAutoLock();
  setDirty(false);
  $('topSaveBar').classList.remove('visible');
  $('vaultNameTag').textContent = 'My Vault';
  $('editorEntryCount').textContent = '0 saved accounts';
  $('entriesList').innerHTML = '';
  $('autoLockInfo').textContent = 'Auto-lock in 05:00';
  $('newKey').value = '';
  $('newKeyConfirm').value = '';
  $('vaultNameInput').value = '';
  $('loadKey').value = '';
  clearAuthErrors();
  clearLoadedFile();
  resetSearchUi();
  resetForm();
  showPanel('panelSetup');
  renderDashboard(new Map());
}

function renderDashboard(passwordCounts) {
  const entries = vaultData ? vaultData.entries : [];
  const weak = entries.filter(entry => evaluatePassword(entry.password).entropy < WEAK_ENTROPY_THRESHOLD).length;
  const reused = entries.filter(entry => (passwordCounts.get(entry.password) || 0) > 1).length;
  const old = entries.filter(isOldPassword).length;
  const favorites = entries.filter(entry => entry.favorite).length;
  const twoFactor = entries.filter(entry => entry.has2FA).length;

  $('statTotalAccounts').textContent = String(entries.length);
  $('statFavorites').textContent = String(favorites);
  $('statWeak').textContent = String(weak);
  $('statReused').textContent = String(reused);
  $('statOld').textContent = String(old);
  $('stat2FA').textContent = String(twoFactor);
}

function updateVaultCounts() {
  const count = vaultData ? vaultData.entries.length : 0;
  $('topVaultInfo').textContent = `${count} account${count === 1 ? '' : 's'}`;
  $('editorEntryCount').textContent = count === 0 ? 'No saved accounts' : `${count} saved account${count === 1 ? '' : 's'}`;
}

function buildPasswordCounts(entries) {
  const map = new Map();
  entries.forEach(entry => {
    if (!entry.password) return;
    map.set(entry.password, (map.get(entry.password) || 0) + 1);
  });
  return map;
}

function matchesSearch(entry, query) {
  if (!query) return true;
  const haystack = [
    entry.title,
    entry.url,
    entry.username,
    entry.notes,
    getSiteLabel(entry.url)
  ].map(normalizeText).join(' ');
  return haystack.includes(query);
}

function matchesFilter(entry, passwordCounts) {
  switch (viewState.filter) {
    case 'favorites':
      return entry.favorite;
    case 'weak':
      return evaluatePassword(entry.password).entropy < WEAK_ENTROPY_THRESHOLD;
    case 'reused':
      return (passwordCounts.get(entry.password) || 0) > 1;
    case 'old':
      return isOldPassword(entry);
    case '2fa-off':
      return !entry.has2FA;
    default:
      return true;
  }
}

function compareEntries(a, b) {
  if (a.favorite !== b.favorite) return a.favorite ? -1 : 1;

  switch (viewState.sort) {
    case 'created':
      return b.createdAt.localeCompare(a.createdAt);
    case 'az':
      return `${a.title} ${a.username}`.localeCompare(`${b.title} ${b.username}`);
    case 'domain':
      return getSiteLabel(a.url).localeCompare(getSiteLabel(b.url)) || a.username.localeCompare(b.username);
    case 'recent':
    default:
      return b.updatedAt.localeCompare(a.updatedAt);
  }
}

function updateSearchSummary(visibleCount, totalCount) {
  const summary = $('searchSummary');
  if (!totalCount) {
    summary.textContent = 'No saved accounts yet';
    return;
  }

  if (!viewState.search && viewState.filter === 'all') {
    summary.textContent = `Showing all ${totalCount} saved account${totalCount === 1 ? '' : 's'}`;
    return;
  }

  if (!visibleCount) {
    summary.textContent = 'No accounts match the current search or filter';
    return;
  }

  summary.textContent = `Showing ${visibleCount} of ${totalCount} saved account${totalCount === 1 ? '' : 's'}`;
}

function evaluatePassword(password) {
  const value = String(password || '');
  let poolSize = 0;
  if (/[a-z]/.test(value)) poolSize += 26;
  if (/[A-Z]/.test(value)) poolSize += 26;
  if (/\d/.test(value)) poolSize += 10;
  if (/[^A-Za-z0-9]/.test(value)) poolSize += 33;

  if (!value || !poolSize) {
    return { entropy: 0, pct: 0, word: '-', color: '#8a6f5e' };
  }

  const entropy = value.length * Math.log2(poolSize);
  let pct = 0;
  let word = 'Terrible';
  let color = '#e05c5c';

  if (entropy < 28) {
    pct = 10;
    word = 'Terrible';
    color = '#e05c5c';
  } else if (entropy < 36) {
    pct = 25;
    word = 'Weak';
    color = '#e07a3a';
  } else if (entropy < 60) {
    pct = 50;
    word = 'Fair';
    color = '#d4a935';
  } else if (entropy < 80) {
    pct = 70;
    word = 'Good';
    color = '#6db07a';
  } else if (entropy < 100) {
    pct = 88;
    word = 'Strong';
    color = '#4caf7a';
  } else {
    pct = 100;
    word = 'Excellent';
    color = '#3d9e68';
  }

  return { entropy, pct, word, color };
}

function renderBadge(text, tone = '') {
  return `<span class="vault-badge${tone ? ` ${tone}` : ''}">${escapeHtml(text)}</span>`;
}

function renderEntryCard(entry, passwordCounts) {
  const revealed = revealedEntries.has(entry.id);
  const strength = evaluatePassword(entry.password);
  const reused = (passwordCounts.get(entry.password) || 0) > 1;
  const old = isOldPassword(entry);
  const safeUrl = withProtocol(entry.url);
  const siteLabel = escapeHtml(entry.url ? getSiteLabel(entry.url) : 'No website');
  const urlText = escapeHtml(entry.url || '');
  const username = escapeHtml(entry.username);
  const passwordText = revealed ? escapeHtml(entry.password) : escapeHtml(maskPassword(entry.password));
  const notes = entry.notes ? `<div class="vault-entry-notes" translate="no">${escapeHtml(truncateText(entry.notes, 220))}</div>` : '';

  const badges = [
    renderBadge(entry.favorite ? 'Pinned' : 'Standard', entry.favorite ? 'accent' : ''),
    renderBadge(entry.has2FA ? '2FA on' : '2FA off', entry.has2FA ? 'good' : 'warn'),
    renderBadge(strength.word, strength.entropy < WEAK_ENTROPY_THRESHOLD ? 'warn' : 'good')
  ];

  if (reused) badges.push(renderBadge('Reused', 'danger'));
  if (old) badges.push(renderBadge('Old', 'warn'));

  return `
    <article class="entry-item vault-entry${editingId === entry.id ? ' editing' : ''}${entry.favorite ? ' pinned' : ''}">
      <div class="vault-entry-header">
        <div class="vault-entry-main">
          <span class="vault-entry-kicker"${entry.url ? ' translate="no"' : ''}>${siteLabel}</span>
          <div class="entry-header vault-entry-title-row">
            <span class="entry-title" translate="no">${escapeHtml(entry.title)}</span>
            <span class="entry-date">Updated ${formatDateTime(entry.updatedAt)}</span>
          </div>
          ${safeUrl ? `<a class="vault-entry-link" translate="no" href="${escapeHtml(safeUrl)}" target="_blank" rel="noreferrer noopener">${urlText}</a>` : '<span class="vault-entry-link muted">No URL saved</span>'}
        </div>
        <div class="vault-entry-actions">
          <button class="mini-action" data-action="edit" data-id="${entry.id}" type="button">Edit</button>
          <button class="mini-action" data-action="favorite" data-id="${entry.id}" type="button">${entry.favorite ? 'Unpin' : 'Pin'}</button>
          <button class="mini-action" data-action="open" data-id="${entry.id}" type="button">Open</button>
        </div>
      </div>
      <div class="vault-credential-row">
        <span class="vault-credential-label">Username</span>
        <span class="vault-credential-value"${username ? ' translate="no"' : ''}>${username || '(empty)'}</span>
        <div class="vault-inline-actions">
          <button class="mini-action" data-action="copy-user" data-id="${entry.id}" type="button">Copy</button>
        </div>
      </div>
      <div class="vault-credential-row">
        <span class="vault-credential-label">Password</span>
        <span class="vault-credential-value vault-password${revealed ? ' revealed' : ''}">${passwordText}</span>
        <div class="vault-inline-actions">
          <button class="mini-action" data-action="toggle-password" data-id="${entry.id}" type="button">${revealed ? 'Hide' : 'Show'}</button>
          <button class="mini-action" data-action="copy-password" data-id="${entry.id}" type="button">Copy</button>
        </div>
      </div>
      <div class="vault-badge-row">
        ${badges.join('')}
      </div>
      ${notes}
      <div class="vault-entry-footer">
        <span>Created ${formatDateTime(entry.createdAt)}</span>
        <span>Password age ${getPasswordAgeLabel(entry)}</span>
        <span>${Math.round(strength.entropy)} bits of entropy</span>
      </div>
    </article>`;
}

function renderEntries(passwordCounts) {
  const list = $('entriesList');
  const totalEntries = vaultData.entries.length;
  const visibleEntries = vaultData.entries
    .filter(entry => matchesSearch(entry, normalizeText(viewState.search)))
    .filter(entry => matchesFilter(entry, passwordCounts))
    .sort(compareEntries);

  updateSearchSummary(visibleEntries.length, totalEntries);

  if (!totalEntries) {
    list.innerHTML = `
      <div class="entries-empty">
        <div class="entries-empty-icon">
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none"><rect x="9" y="9" width="30" height="30" rx="4" stroke="currentColor" stroke-width="1.5"/><path d="M16 20h16M16 27h16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </div>
        <p>No saved accounts yet - use the editor below to create your first one.</p>
      </div>`;
    return;
  }

  if (!visibleEntries.length) {
    list.innerHTML = `
      <div class="entries-empty">
        <div class="entries-empty-icon">
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none"><circle cx="22" cy="22" r="12" stroke="currentColor" stroke-width="1.5"/><path d="M31 31l9 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
        </div>
        <p>No accounts match the current search or filter.</p>
      </div>`;
    return;
  }

  list.innerHTML = visibleEntries.map(entry => renderEntryCard(entry, passwordCounts)).join('');
}

function renderVault() {
  if (!vaultData) return;
  const passwordCounts = buildPasswordCounts(vaultData.entries);
  renderDashboard(passwordCounts);
  renderEntries(passwordCounts);
  updateVaultCounts();
  $('vaultNameTag').textContent = vaultData.meta.name || 'My Vault';
}

function updateEntryStrength() {
  const strength = evaluatePassword($('entryPassword').value);
  $('entryStrengthFill').style.width = `${strength.pct}%`;
  $('entryStrengthFill').style.background = strength.color;
  $('entryStrengthWord').textContent = strength.word;
  $('entryStrengthWord').style.color = strength.color;
  $('entryStrengthMeta').textContent = `${Math.round(strength.entropy)} bits`;
}

function populateForm(entryId) {
  const entry = vaultData.entries.find(item => item.id === entryId);
  if (!entry) return;
  editingId = entry.id;
  $('entryTitle').value = entry.title;
  $('entryUrl').value = entry.url;
  $('entryUser').value = entry.username;
  $('entryPassword').value = entry.password;
  $('entryNotes').value = entry.notes;
  $('entryFavorite').checked = entry.favorite;
  $('entry2FA').checked = entry.has2FA;
  $('entryFormTitle').textContent = 'Edit account';
  $('entryMeta').textContent = `Created ${formatDateTime(entry.createdAt)} | Updated ${formatDateTime(entry.updatedAt)}`;
  $('saveEntryBtn').innerHTML = '<svg width="13" height="13" viewBox="0 0 13 13" fill="none"><path d="M2 7l2.2 2.2L11 2.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>Update account';
  $('deleteEntryBtn').style.display = 'inline-flex';
  updateEntryStrength();
  renderVault();
  openModal('entryModal');
}

async function copyText(text) {
  const value = String(text || '');
  if (!value) return false;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      // Fall through to textarea fallback.
    }
  }

  const textarea = document.createElement('textarea');
  textarea.value = value;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'absolute';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand('copy');
  } catch {
    copied = false;
  }

  textarea.remove();
  return copied;
}

function secureRandom(max) {
  const array = new Uint32Array(1);
  let result = 0;
  do {
    crypto.getRandomValues(array);
    result = array[0];
  } while (result >= Math.floor(0xFFFFFFFF / max) * max);
  return result % max;
}

function buildGeneratorPool() {
  let pool = '';
  if (generatorState.flags.lowercase) pool += CHARSETS.lowercase;
  if (generatorState.flags.uppercase) pool += CHARSETS.uppercase;
  if (generatorState.flags.numbers) pool += CHARSETS.numbers;
  if (generatorState.flags.symbols) pool += CHARSETS.symbols;
  if (generatorState.flags.brackets) pool += CHARSETS.brackets;
  if (generatorState.flags.similar) pool = pool.replace(SIMILAR, '');
  return pool;
}

function filteredCharset(value) {
  return generatorState.flags.similar ? value.replace(SIMILAR, '') : value;
}

function generatePassword() {
  const pool = buildGeneratorPool();
  if (!pool.length) return;

  const requiredSets = [];
  if (generatorState.flags.lowercase) requiredSets.push(filteredCharset(CHARSETS.lowercase));
  if (generatorState.flags.uppercase) requiredSets.push(filteredCharset(CHARSETS.uppercase));
  if (generatorState.flags.numbers) requiredSets.push(filteredCharset(CHARSETS.numbers));
  if (generatorState.flags.symbols) requiredSets.push(CHARSETS.symbols);
  if (generatorState.flags.brackets) requiredSets.push(CHARSETS.brackets);

  let password = '';
  requiredSets.forEach(set => {
    if (!set.length) return;
    password += set[secureRandom(set.length)];
  });

  while (password.length < generatorState.length) {
    password += pool[secureRandom(pool.length)];
  }

  const array = password.split('');
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = secureRandom(i + 1);
    [array[i], array[j]] = [array[j], array[i]];
  }

  generatorState.lastPassword = array.slice(0, generatorState.length).join('');
  $('generatedPassword').textContent = generatorState.lastPassword;

  const strength = evaluatePassword(generatorState.lastPassword);
  $('generatedStrengthFill').style.width = `${strength.pct}%`;
  $('generatedStrengthFill').style.background = strength.color;
  $('generatedStrengthWord').textContent = strength.word;
  $('generatedStrengthWord').style.color = strength.color;
}

function useGeneratedPassword() {
  if (!generatorState.lastPassword) {
    showToast('Generate a password first', 'error');
    return;
  }
  $('entryPassword').value = generatorState.lastPassword;
  updateEntryStrength();
  showToast('Generated password copied into the account form', 'success');
}

function updateGeneratorControls() {
  $('genLengthSlider').value = String(generatorState.length);
  $('genLengthNum').value = String(generatorState.length);
}

function updateAutoLockInfo() {
  const target = $('autoLockInfo');
  if (!vaultKey || !vaultData) {
    target.textContent = 'Auto-lock in 05:00';
    return;
  }

  if (autoLockPaused) {
    target.textContent = 'Auto-lock paused - save changes first';
    return;
  }

  target.textContent = `Auto-lock in ${formatCountdown(autoLockDeadline - Date.now())}`;
}

function stopAutoLock() {
  if (autoLockInterval) {
    clearInterval(autoLockInterval);
    autoLockInterval = null;
  }
  autoLockPaused = false;
  autoLockDeadline = 0;
}

function resetAutoLock() {
  if (!vaultKey || !vaultData) return;
  autoLockPaused = false;
  autoLockDeadline = Date.now() + AUTO_LOCK_MS;
  updateAutoLockInfo();
}

function startAutoLock() {
  stopAutoLock();
  resetAutoLock();
  autoLockInterval = setInterval(() => {
    if (!vaultKey || !vaultData) return;

    const remaining = autoLockDeadline - Date.now();
    if (remaining <= 0) {
      if (isDirty || isFormPending()) {
        autoLockPaused = true;
        updateAutoLockInfo();
        showToast('Auto-lock paused because the vault has unsaved changes', 'warn');
        return;
      }

      forceLockVault('Vault auto-locked after inactivity', 'warn');
      return;
    }

    updateAutoLockInfo();
  }, 1000);
}

function openVaultEditor(salt) {
  vaultSalt = salt;
  clearAuthErrors();
  revealedEntries.clear();
  $('topSaveBar').classList.add('visible');
  showPanel('panelEditor');
  resetSearchUi();
  resetForm();
  setDirty(false);
  renderVault();
  startAutoLock();
}

async function createVault() {
  clearAuthErrors();
  const vaultName = $('vaultNameInput').value.trim() || 'My Vault';
  const password = $('newKey').value;
  const confirmPassword = $('newKeyConfirm').value;

  if (!password) {
    showAuthError('newError', 'Enter a master key');
    return;
  }

  if (password.length < 8) {
    showAuthError('newError', 'Master key must be at least 8 characters');
    return;
  }

  if (password !== confirmPassword) {
    showAuthError('newError', 'Keys do not match');
    return;
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  vaultKey = await deriveKey(password, salt);
  fileHandle = null;
  vaultData = sanitizeVaultPayload({
    meta: { name: vaultName, createdAt: nowISO(), updatedAt: nowISO() },
    entries: []
  });
  openVaultEditor(salt);
  showToast('New vault created - start adding accounts', 'success');
}

async function loadVault() {
  clearAuthErrors();
  const password = $('loadKey').value;

  if (!vaultFile) {
    showAuthError('loadError', 'Upload a JSON vault first');
    return;
  }

  if (!password) {
    showAuthError('loadError', 'Enter your master key');
    return;
  }

  try {
    const text = dec.decode(vaultFile);
    const { key, data, salt } = await deserializeVault(password, text);
    vaultKey = key;
    vaultData = data;
    fileHandle = pickedHandle;
    openVaultEditor(salt);
    showToast(`Vault unlocked - ${data.entries.length} account${data.entries.length === 1 ? '' : 's'} loaded`, 'success');
  } catch {
    showAuthError('loadError', 'Wrong key or corrupted file');
  }
}

function handleFileSelection(input) {
  const file = input.files && input.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = event => {
    vaultFile = event.target.result;
    $('fileDrop').classList.add('loaded');
    $('fileDropText').innerHTML = `<strong translate="no">${escapeHtml(file.name)}</strong> ready to unlock`;
  };
  reader.readAsArrayBuffer(file);
}

function saveEntry() {
  if (!vaultData) return;

  const url = $('entryUrl').value.trim();
  const title = $('entryTitle').value.trim() || (url ? getSiteLabel(url) : '');
  const username = $('entryUser').value.trim();
  const password = $('entryPassword').value;
  const notes = $('entryNotes').value.trim();
  const favorite = $('entryFavorite').checked;
  const has2FA = $('entry2FA').checked;

  if (!title) {
    showToast('Add a name first', 'error');
    return;
  }

  if (!password) {
    showToast('Add or generate a password first', 'error');
    return;
  }

  const timestamp = nowISO();

  if (editingId) {
    const existing = vaultData.entries.find(entry => entry.id === editingId);
    if (!existing) return;

    const passwordChanged = existing.password !== password;
    existing.title = title;
    existing.url = url;
    existing.username = username;
    existing.password = password;
    existing.notes = notes;
    existing.favorite = favorite;
    existing.has2FA = has2FA;
    existing.updatedAt = timestamp;
    if (passwordChanged) existing.passwordUpdatedAt = timestamp;

    vaultData.meta.updatedAt = timestamp;
    setDirty(true);
    closeModals();
    resetForm();
    renderVault();
    showToast('Account updated in memory', 'success');
    return;
  }

  const entry = sanitizeEntry({
    id: createEntryId(),
    title,
    url,
    username,
    password,
    notes,
    favorite,
    has2FA,
    createdAt: timestamp,
    updatedAt: timestamp,
    passwordUpdatedAt: timestamp
  });

  vaultData.entries.push(entry);
  vaultData.meta.updatedAt = timestamp;
  setDirty(true);
  closeModals();
  resetForm();
  renderVault();
  showToast('Account added to the vault', 'success');
}

// True when the editor holds something that is not in the vault yet
function isFormPending() {
  const saved = (vaultData && vaultData.entries.find(entry => entry.id === editingId)) ||
    { title: '', url: '', username: '', password: '', notes: '', favorite: false, has2FA: false };
  return $('entryTitle').value.trim() !== saved.title ||
    $('entryUrl').value.trim() !== saved.url ||
    $('entryUser').value.trim() !== saved.username ||
    $('entryPassword').value !== saved.password ||
    $('entryNotes').value.trim() !== saved.notes ||
    $('entryFavorite').checked !== saved.favorite ||
    $('entry2FA').checked !== saved.has2FA;
}

function deleteCurrentEntry() {
  if (!vaultData || !editingId) return;

  const existing = vaultData.entries.find(entry => entry.id === editingId);
  if (!existing) return;

  if (!window.confirm(I18N.t(`Delete the entry "${existing.title}"?`))) {
    return;
  }

  vaultData.entries = vaultData.entries.filter(entry => entry.id !== editingId);
  vaultData.meta.updatedAt = nowISO();
  revealedEntries.delete(editingId);
  setDirty(true);
  closeModals();
  resetForm();
  renderVault();
  showToast('Account deleted from the vault', 'success');
}

async function downloadVault() {
  if (!vaultKey || !vaultData || !vaultSalt) return;

  // Add what is still in the editor; if it is incomplete, saveEntry explains why and we stop
  if (isFormPending()) {
    saveEntry();
    if (isFormPending()) return;
  }

  try {
    vaultData.meta.updatedAt = nowISO();
    const fileText = await serializeVault(vaultKey, vaultSalt, sanitizeVaultPayload(vaultData));
    const blob = new Blob([fileText], { type: 'application/json' });
    if (window.showSaveFilePicker) {
      fileHandle = fileHandle || await window.showSaveFilePicker({ suggestedName: 'password-vault.json', types: PICKER_TYPES });
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      setDirty(false);
      renderVault();
      showToast('Vault saved to file', 'success');
      return;
    }
    const anchor = document.createElement('a');
    const stamp = new Date().toLocaleString('sv-SE').slice(0, 16).replace(' ', '_').replace(':', '-');
    anchor.href = URL.createObjectURL(blob);
    anchor.download = `password-vault-${stamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 0);
    setDirty(false);
    renderVault();
    showToast('Encrypted vault downloaded', 'success');
  } catch (error) {
    if (error && error.name === 'AbortError') return; // the user closed the file dialog
    fileHandle = null; // ask where to save on the next try
    showToast('Saving failed - try again', 'error');
  }
}

function forceLockVault(message, toastType = '') {
  resetVaultState();
  if (message) showToast(message, toastType);
}

function requestLockVault() {
  if (!vaultKey || !vaultData) return;
  if (isDirty || isFormPending()) {
    const shouldLock = window.confirm(I18N.t('You have unsaved changes. Locking now will discard anything not downloaded. Continue?'));
    if (!shouldLock) return;
  }
  forceLockVault('Vault locked', '');
}

function handleEntryAction(action, id) {
  if (!vaultData) return;
  const entry = vaultData.entries.find(item => item.id === id);
  if (!entry) return;

  if (action === 'edit') {
    populateForm(id);
    return;
  }

  if (action === 'favorite') {
    entry.favorite = !entry.favorite;
    entry.updatedAt = nowISO();
    if (!entry.favorite) {
      // keep passwordUpdatedAt untouched
    }
    vaultData.meta.updatedAt = entry.updatedAt;
    setDirty(true);
    renderVault();
    if (editingId === id) populateForm(id);
    showToast(entry.favorite ? 'Account pinned' : 'Account unpinned', 'success');
    return;
  }

  if (action === 'open') {
    const target = withProtocol(entry.url);
    if (!target) {
      showToast('This entry has no valid URL', 'error');
      return;
    }
    window.open(target, '_blank', 'noopener,noreferrer');
    return;
  }

  if (action === 'copy-user') {
    copyText(entry.username).then(copied => {
      showToast(copied ? 'Username copied' : 'Copy failed', copied ? 'success' : 'error');
    });
    return;
  }

  if (action === 'copy-password') {
    copySecret(entry.password).then(copied => {
      showToast(copied ? 'Password copied' : 'Copy failed', copied ? 'success' : 'error');
    });
    return;
  }

  if (action === 'toggle-password') {
    if (revealedEntries.has(id)) revealedEntries.delete(id);
    else revealedEntries.add(id);
    renderVault();
  }
}

window.addEventListener('beforeunload', event => {
  if (!isDirty && !(vaultData && isFormPending())) return;
  event.preventDefault();
  event.returnValue = '';
});

['pointerdown', 'keydown', 'mousedown', 'touchstart', 'scroll'].forEach(eventName => {
  window.addEventListener(eventName, () => {
    if (!vaultKey || !vaultData) return;
    resetAutoLock();
  }, { passive: true });
});

document.querySelectorAll('[data-open-panel]').forEach(button => {
  button.addEventListener('click', () => {
    clearAuthErrors();
    showPanel(button.dataset.openPanel);
  });
});

$('createVaultBtn').addEventListener('click', createVault);
$('loadVaultBtn').addEventListener('click', loadVault);
$('fileInput').addEventListener('change', event => handleFileSelection(event.target));
$('lockVaultBtn').addEventListener('click', requestLockVault);
$('downloadVaultBtn').addEventListener('click', downloadVault);
$('clearFormBtn').addEventListener('click', resetForm);
$('saveEntryBtn').addEventListener('click', saveEntry);
$('deleteEntryBtn').addEventListener('click', deleteCurrentEntry);
$('entryPassword').addEventListener('input', updateEntryStrength);
$('entrySearch').addEventListener('input', event => {
  viewState.search = event.target.value;
  renderVault();
});
$('sortSelect').addEventListener('change', event => {
  viewState.sort = event.target.value;
  renderVault();
});
$('filterChips').addEventListener('click', event => {
  const chip = event.target.closest('.filter-chip');
  if (!chip) return;
  viewState.filter = chip.dataset.filter;
  document.querySelectorAll('.filter-chip').forEach(item => {
    item.classList.toggle('active', item === chip);
  });
  renderVault();
});
$('entriesList').addEventListener('click', event => {
  const actionButton = event.target.closest('[data-action]');
  if (!actionButton) return;
  handleEntryAction(actionButton.dataset.action, actionButton.dataset.id);
});
$('toggleEditorPasswordBtn').addEventListener('click', () => {
  const input = $('entryPassword');
  const reveal = input.type === 'password';
  input.type = reveal ? 'text' : 'password';
  $('toggleEditorPasswordBtn').textContent = reveal ? 'Hide' : 'Show';
});
$('copyEditorPasswordBtn').addEventListener('click', async () => {
  const copied = await copySecret($('entryPassword').value);
  showToast(copied ? 'Password copied' : 'Copy failed', copied ? 'success' : 'error');
});
$('copyGeneratedBtn').addEventListener('click', async () => {
  if (!generatorState.lastPassword) {
    showToast('Generate a password first', 'error');
    return;
  }
  const copied = await copySecret(generatorState.lastPassword);
  showToast(copied ? 'Generated password copied' : 'Copy failed', copied ? 'success' : 'error');
});
$('useGeneratedBtn').addEventListener('click', useGeneratedPassword);
$('generateBtn').addEventListener('click', generatePassword);
$('genLengthSlider').addEventListener('input', () => {
  generatorState.length = Number($('genLengthSlider').value);
  updateGeneratorControls();
});
$('genLengthNum').addEventListener('input', () => {
  let value = Number.parseInt($('genLengthNum').value, 10);
  if (Number.isNaN(value)) return;
  value = Math.max(4, Math.min(128, value));
  generatorState.length = value;
  updateGeneratorControls();
});
$('genLengthNum').addEventListener('blur', () => {
  let value = Number.parseInt($('genLengthNum').value, 10);
  if (Number.isNaN(value)) value = 20;
  generatorState.length = Math.max(4, Math.min(128, value));
  updateGeneratorControls();
});
$('flagsGrid').addEventListener('click', event => {
  const item = event.target.closest('.flag-item');
  if (!item) return;

  const key = item.dataset.key;
  const charsetKeys = ['lowercase', 'uppercase', 'numbers', 'symbols', 'brackets'];

  if (charsetKeys.includes(key)) {
    const activeCharsetKeys = charsetKeys.filter(flagKey => generatorState.flags[flagKey]);
    if (activeCharsetKeys.length === 1 && activeCharsetKeys[0] === key) return;
  }

  generatorState.flags[key] = !generatorState.flags[key];
  item.classList.toggle('active', generatorState.flags[key]);
});
$('newKeyConfirm').addEventListener('keydown', event => {
  if (event.key === 'Enter') createVault();
});
$('loadKey').addEventListener('keydown', event => {
  if (event.key === 'Enter') loadVault();
});

// ── Modals
function openModal(id) {
  $(id).classList.add('open');
  document.body.classList.add('modal-open');
}

function closeModals() {
  document.querySelectorAll('.vault-modal').forEach(modal => modal.classList.remove('open'));
  document.body.classList.remove('modal-open');
  $('keyForm').reset();
  $('keyError').classList.remove('visible');
}

function dismissModals() {
  const editing = $('entryModal').classList.contains('open');
  if (editing && isFormPending() && !window.confirm(I18N.t('Discard the changes to this account?'))) return;
  closeModals();
  resetForm();
  renderVault();
}

$('newEntryBtn').addEventListener('click', () => {
  resetForm();
  openModal('entryModal');
  $('entryTitle').focus();
});
$('closeEntryBtn').addEventListener('click', dismissModals);
$('cancelKeyBtn').addEventListener('click', dismissModals);
document.querySelectorAll('.vault-modal').forEach(modal => {
  modal.addEventListener('mousedown', event => { if (event.target === modal) dismissModals(); });
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && document.body.classList.contains('modal-open')) dismissModals();
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's' && vaultData) {
    event.preventDefault();
    if (!$('keyModal').classList.contains('open')) downloadVault();
  }
});

// ── Open the file with a handle, so it can be saved in place
if (window.showOpenFilePicker) {
  $('fileInput').addEventListener('click', async event => {
    event.preventDefault();
    try {
      const [handle] = await window.showOpenFilePicker({ types: PICKER_TYPES });
      const file = await handle.getFile();
      vaultFile = await file.arrayBuffer();
      pickedHandle = handle;
      $('fileDrop').classList.add('loaded');
      $('fileDropText').innerHTML = `<strong translate="no">${escapeHtml(file.name)}</strong> ready to unlock`;
    } catch (error) {
      if (error.name !== 'AbortError') showToast('Could not open the file', 'error');
    }
  });
}

// ── Clipboard: passwords are cleared after 30 seconds
async function clearClipboard() {
  if (!clipboardTimer && !clearOnFocus) return;
  clearTimeout(clipboardTimer);
  clipboardTimer = null;
  try {
    await navigator.clipboard.writeText('');
    clearOnFocus = false;
  } catch {
    clearOnFocus = true; // browsers only allow it while the page has focus
  }
}

async function copySecret(text) {
  const copied = await copyText(text);
  if (copied) {
    clearTimeout(clipboardTimer);
    clearOnFocus = false;
    clipboardTimer = setTimeout(clearClipboard, 30000);
  }
  return copied;
}
window.addEventListener('focus', () => { if (clearOnFocus) clearClipboard(); });

// ── Change master key
$('changeKeyBtn').addEventListener('click', () => { openModal('keyModal'); $('oldKey').focus(); });
$('keyForm').addEventListener('submit', async event => {
  event.preventDefault();
  const next = $('nextKey').value;
  if (next !== $('nextKeyConfirm').value) return showAuthError('keyError', 'Keys do not match');
  try {
    // The current key is right if it opens something encrypted with the key in use
    const probe = await encrypt(vaultKey, 'probe');
    await decrypt(await deriveKey($('oldKey').value, vaultSalt), probe.iv, probe.data);
  } catch {
    return showAuthError('keyError', 'The current key is wrong');
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  vaultKey = await deriveKey(next, salt);
  vaultSalt = salt;
  setDirty(true);
  closeModals();
  showToast('Key changed - save the vault to apply it', 'warn');
});

// ── CSV import (Chrome, Edge, Firefox, Bitwarden, LastPass)
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function importCsv(text) {
  const [header, ...rows] = parseCsv(text.replace(/^\uFEFF/, ''));
  const names = (header || []).map(normalizeText);
  const column = (...options) => names.findIndex(name => options.includes(name));
  const cols = {
    title: column('name', 'title'),
    url: column('url', 'login_uri', 'website'),
    username: column('username', 'login_username'),
    password: column('password', 'login_password'),
    notes: column('note', 'notes', 'extra')
  };
  if (cols.password < 0) return showToast('This CSV has no password column', 'error');

  const id = entry => JSON.stringify([entry.url, entry.username, entry.password]);
  const known = new Set(vaultData.entries.map(id));
  let added = 0, skipped = 0;
  rows.filter(row => row.some(Boolean)).forEach(row => {
    const get = key => row[cols[key]] || '';
    const entry = sanitizeEntry({ title: get('title'), url: get('url'), username: get('username'), password: get('password'), notes: get('notes') });
    if (!entry.password || known.has(id(entry))) { skipped += 1; return; }
    known.add(id(entry));
    vaultData.entries.push(entry);
    added += 1;
  });
  if (added) {
    vaultData.meta.updatedAt = nowISO();
    setDirty(true);
    renderVault();
  }
  showToast(`Imported ${added}, skipped ${skipped}. Save the vault, then delete the CSV file.`, 'success');
}

$('importCsvBtn').addEventListener('click', () => $('csvInput').click());
$('csvInput').addEventListener('change', async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (file && vaultData) importCsv(await file.text());
});

updateGeneratorControls();
updateEntryStrength();
generatePassword();
initRevealAnimations();
resetVaultState();

// Dates and dialogs follow the language selector
new MutationObserver(() => { if (vaultData) renderVault(); }).observe(document.documentElement, { attributeFilter: ['lang'] });
