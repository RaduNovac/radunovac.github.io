document.getElementById('year').textContent = new Date().getFullYear();

  /* ── STATE ─────────────────────────────────────────── */
  let diaryKey   = null;   // CryptoKey
  let diaryData  = null;   // { entries: [...] }
  let diaryFile  = null;   // ArrayBuffer of loaded file
  let pendingEntry = null; // entry staged but not yet saved to file

  /* ── TODAY'S DATE ──────────────────────────────────── */
  function todayISO() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  function formatDate(iso) {
    return new Date(iso + 'T00:00:00').toLocaleDateString(document.documentElement.lang === 'it' ? 'it-IT' : 'en-US', { year:'numeric', month:'long', day:'numeric' });
  }
  function formatShortDate(iso) {
    return new Date(iso + 'T00:00:00').toLocaleDateString(document.documentElement.lang === 'it' ? 'it-IT' : 'en-US', { month:'short', day:'numeric' });
  }
  function formatMonthYear(monthKey) {
    return new Date(monthKey + '-01T00:00:00').toLocaleDateString(document.documentElement.lang === 'it' ? 'it-IT' : 'en-US', { month:'long', year:'numeric' });
  }
  function toISODate(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  function addDaysISO(iso, days) {
    const date = new Date(iso + 'T00:00:00');
    date.setDate(date.getDate() + days);
    return toISODate(date);
  }
  function getWeekStartISO(iso) {
    const date = new Date(iso + 'T00:00:00');
    const offset = (date.getDay() + 6) % 7;
    date.setDate(date.getDate() - offset);
    return toISODate(date);
  }
  function getISOWeekInfo(iso) {
    const date = new Date(iso + 'T00:00:00');
    const target = new Date(date.valueOf());
    const dayNumber = (target.getDay() + 6) % 7;
    target.setDate(target.getDate() - dayNumber + 3);
    const firstThursday = new Date(target.getFullYear(), 0, 4);
    const firstDayNumber = (firstThursday.getDay() + 6) % 7;
    firstThursday.setDate(firstThursday.getDate() - firstDayNumber + 3);
    const week = 1 + Math.round((target - firstThursday) / 604800000);
    return { week, year: target.getFullYear() };
  }
  function normalizeText(value) {
    return String(value || '').toLowerCase().trim();
  }
  function matchesSearch(entry, query) {
    if (!query) return true;
    const haystack = [
      entry.title,
      entry.body,
      entry.date,
      formatDate(entry.date),
      formatShortDate(entry.date)
    ].map(normalizeText).join(' ');
    return haystack.includes(query);
  }
  function compareEntriesDesc(a, b) {
    const dateDiff = b.date.localeCompare(a.date);
    if (dateDiff !== 0) return dateDiff;
    return Number(b.id || 0) - Number(a.id || 0);
  }
  function resetArchiveSearch() {
    const search = document.getElementById('entrySearch');
    if (search) search.value = '';
  }
  function resetDraft() {
    pendingEntry = null;
    document.getElementById('newTitle').value = '';
    document.getElementById('newBody').value = '';
    document.getElementById('charCount').textContent = '0 characters';
    document.getElementById('entryDateDisplay').textContent = formatDate(todayISO());
    // restore insert button, hide pending hint
    const insertBtn   = document.getElementById('insertBtn');
    const pendingHint = document.getElementById('pendingHint');
    if (insertBtn)   { insertBtn.disabled = false; insertBtn.style.display = ''; }
    if (pendingHint) pendingHint.style.display = 'none';
  }

  /* ── PANEL NAVIGATION ──────────────────────────────── */
  function showPanel(id) {
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    document.getElementById(id).classList.add('active');
  }

  /* ── CRYPTO HELPERS ────────────────────────────────── */
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  // PBKDF2 rounds for new saves. Files without "iter" were written with 100,000.
  const KDF_ITERATIONS = 600000;
  const LEGACY_ITERATIONS = 100000;
  const MAX_ITERATIONS = 2000000;

  async function deriveKey(password, salt, iterations = KDF_ITERATIONS) {
    const raw = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name:'PBKDF2', salt, iterations, hash:'SHA-256' },
      raw,
      { name:'AES-GCM', length:256 },
      false,
      ['encrypt','decrypt']
    );
  }

  function toBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }
  function fromBase64(b64) {
    return Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer;
  }

  async function encrypt(key, plaintext) {
    const iv   = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt({ name:'AES-GCM', iv }, key, enc.encode(plaintext));
    return { iv: toBase64(iv), data: toBase64(data) };
  }

  async function decrypt(key, ivB64, dataB64) {
    const iv   = fromBase64(ivB64);
    const data = fromBase64(dataB64);
    const plain = await crypto.subtle.decrypt({ name:'AES-GCM', iv }, key, data);
    return dec.decode(plain);
  }

  /* ── SERIALIZE / DESERIALIZE DIARY FILE ────────────── */
  // File format (JSON): { v:1, iter, salt, iv, data }
  // where data = encrypted JSON string of { entries:[...] }

  async function serializeDiary(key, salt, diaryObj) {
    const plaintext = JSON.stringify(diaryObj);
    const { iv, data } = await encrypt(key, plaintext);
    return JSON.stringify({ v:1, iter:KDF_ITERATIONS, salt: toBase64(salt), iv, data });
  }

  async function deserializeDiary(password, fileText) {
    const file = JSON.parse(fileText);
    if (file.v !== 1) throw new Error('Unknown diary format');
    const salt = fromBase64(file.salt);
    const iterations = file.iter === undefined ? LEGACY_ITERATIONS : file.iter;
    if (!Number.isInteger(iterations) || iterations < LEGACY_ITERATIONS || iterations > MAX_ITERATIONS) throw new Error('Unknown diary format');
    const key = await deriveKey(password, salt, iterations);
    const plain = await decrypt(key, file.iv, file.data);
    const data = JSON.parse(plain);
    if (!data || !Array.isArray(data.entries)) throw new Error('Invalid diary payload');
    if (iterations === KDF_ITERATIONS) return { key, data, salt: new Uint8Array(salt) };

    // Older file: switch to a stronger key now, so the next save upgrades it.
    const newSalt = crypto.getRandomValues(new Uint8Array(16));
    return { key: await deriveKey(password, newSalt), data, salt: newSalt };
  }

  /* ── CREATE NEW DIARY ──────────────────────────────── */
  async function createDiary() {
    const pw  = document.getElementById('newKey').value;
    const pw2 = document.getElementById('newKeyConfirm').value;
    const err = document.getElementById('newError');

    err.classList.remove('visible');
    if (!pw)        { showAuthError('newError', 'Enter a secret key'); return; }
    if (pw.length < 8) { showAuthError('newError', 'Key must be at least 8 characters'); return; }
    if (pw !== pw2) { showAuthError('newError', 'Keys do not match'); return; }

    const salt = crypto.getRandomValues(new Uint8Array(16));
    diaryKey   = await deriveKey(pw, salt);
    diaryData  = { entries: [] };

    openEditor(salt);
    showToast('New diary created — start writing!', 'success');
  }

  /* ── LOAD DIARY ────────────────────────────────────── */
  async function loadDiary() {
    const pw  = document.getElementById('loadKey').value;
    const err = document.getElementById('loadError');
    err.classList.remove('visible');

    if (!diaryFile)  { showAuthError('loadError', 'Upload a .json diary file first'); return; }
    if (!pw)         { showAuthError('loadError', 'Enter your secret key'); return; }

    try {
      const text = new TextDecoder().decode(diaryFile);
      const { key, data, salt } = await deserializeDiary(pw, text);
      diaryKey  = key;
      diaryData = data;
      openEditor(salt);
      showToast(`Diary unlocked — ${data.entries.length} entries loaded`, 'success');
    } catch {
      showAuthError('loadError', 'Wrong key or corrupted file');
    }
  }

  /* ── FILE UPLOAD ───────────────────────────────────── */
  function handleFile(input) {
    const file = input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      diaryFile = e.target.result;
      document.getElementById('fileDrop').classList.add('loaded');
      document.getElementById('fileDropText').innerHTML = `<strong translate="no">${escapeHtml(file.name)}</strong> ready to unlock`;
    };
    reader.readAsArrayBuffer(file);
  }

  /* ── OPEN EDITOR ───────────────────────────────────── */
  function openEditor(salt) {
    window._diarySalt = salt;
    resetArchiveSearch();
    renderEntries();
    resetDraft();
    showPanel('panelEditor');
    document.getElementById('topSaveBar').classList.add('visible');
    document.getElementById('newEntryPanel').classList.add('visible');
    updateEntryCount();
  }

  function updateEntryCount() {
    const n = diaryData.entries.length;
    document.getElementById('topEntryInfo').textContent = `${n} entr${n===1?'y':'ies'}`;
    document.getElementById('editorEntryCount').textContent = n === 0 ? 'No previous entries' : `${n} previous entr${n===1?'y':'ies'}`;
  }

  /* ── RENDER PAST ENTRIES ───────────────────────────── */
  function updateSearchSummary(visibleCount, totalCount, query) {
    const summary = document.getElementById('searchSummary');
    if (!summary) return;

    if (!totalCount) {
      summary.textContent = 'No saved entries yet';
      return;
    }

    if (!query) {
      summary.textContent = `Showing all ${totalCount} saved entr${totalCount===1?'y':'ies'}`;
      return;
    }

    if (!visibleCount) {
      summary.textContent = `No results for "${query}"`;
      return;
    }

    summary.textContent = `Showing ${visibleCount} of ${totalCount} saved entr${totalCount===1?'y':'ies'}`;
  }

  function buildEntryArchive(entries) {
    const years = new Map();

    entries.forEach(entry => {
      const yearKey = entry.date.slice(0, 4);
      const monthKey = entry.date.slice(0, 7);
      const weekStart = getWeekStartISO(entry.date);
      const weekInfo = getISOWeekInfo(entry.date);

      if (!years.has(yearKey)) years.set(yearKey, new Map());
      const months = years.get(yearKey);

      if (!months.has(monthKey)) months.set(monthKey, new Map());
      const weeks = months.get(monthKey);

      if (!weeks.has(weekStart)) {
        weeks.set(weekStart, { week: weekInfo.week, entries: [] });
      }

      weeks.get(weekStart).entries.push(entry);
    });

    return years;
  }

  // Dates follow the language selector
  new MutationObserver(() => {
    if (!diaryData) return;
    renderEntries();
    document.getElementById('entryDateDisplay').textContent = formatDate(pendingEntry ? pendingEntry.date : todayISO());
  }).observe(document.documentElement, { attributeFilter: ['lang'] });

  function renderEntryCard(entry) {
    return `
      <article class="entry-item">
        <div class="entry-header">
          <span class="entry-title"${entry.title ? ' translate="no"' : ''}>${escapeHtml(entry.title) || '(untitled)'}</span>
          <span class="entry-date">${formatDate(entry.date)}</span>
        </div>
        <div class="entry-body" translate="no">${escapeHtml(entry.body)}</div>
        <div class="entry-readonly-badge">
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none"><rect x="2" y="4.5" width="6" height="5" rx="1" stroke="currentColor" stroke-width="1"/><path d="M3 4.5V3.5a2 2 0 014 0v1" stroke="currentColor" stroke-width="1" stroke-linecap="round"/></svg>
          Read-only
        </div>
      </article>`;
  }

  function renderEntries() {
    const list = document.getElementById('entriesList');
    const totalEntries = diaryData.entries.length;
    const query = normalizeText(document.getElementById('entrySearch')?.value);
    if (!totalEntries) {
      updateSearchSummary(0, 0, query);
      list.innerHTML = `
        <div class="entries-empty">
          <div class="entries-empty-icon">
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none"><rect x="8" y="6" width="32" height="36" rx="4" stroke="currentColor" stroke-width="1.5"/><path d="M15 16h18M15 23h18M15 30h12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
          </div>
          <p>No past entries — this is your first page.</p>
        </div>`;
      return;
    }
    const visibleEntries = [...diaryData.entries]
      .sort(compareEntriesDesc)
      .filter(entry => matchesSearch(entry, query));

    updateSearchSummary(visibleEntries.length, totalEntries, query);

    if (!visibleEntries.length) {
      list.innerHTML = `
        <div class="entries-empty">
          <div class="entries-empty-icon">
            <svg width="48" height="48" viewBox="0 0 48 48" fill="none"><circle cx="22" cy="22" r="12" stroke="currentColor" stroke-width="1.5"/><path d="M31 31l9 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
          </div>
          <p>No saved entries match <strong translate="no">${escapeHtml(query)}</strong>.</p>
        </div>`;
      return;
    }

    const archive = buildEntryArchive(visibleEntries);
    const yearKeys = [...archive.keys()].sort((a, b) => b.localeCompare(a));

    list.innerHTML = yearKeys.map(yearKey => {
      const months = archive.get(yearKey);
      const monthKeys = [...months.keys()].sort((a, b) => b.localeCompare(a));
      const yearCount = monthKeys.reduce((sum, monthKey) => {
        const weeks = months.get(monthKey);
        return sum + [...weeks.values()].reduce((acc, weekData) => acc + weekData.entries.length, 0);
      }, 0);

      return `
        <section class="year-group">
          <div class="year-header">
            <h3 class="year-title">${yearKey}</h3>
            <span class="year-meta">${yearCount} entr${yearCount===1?'y':'ies'}</span>
          </div>
          ${monthKeys.map(monthKey => {
            const weeks = months.get(monthKey);
            const weekKeys = [...weeks.keys()].sort((a, b) => b.localeCompare(a));
            const monthCount = weekKeys.reduce((sum, weekKey) => sum + weeks.get(weekKey).entries.length, 0);

            return `
              <section class="month-group">
                <div class="month-header">
                  <h4 class="month-title">${formatMonthYear(monthKey)}</h4>
                  <span class="month-meta">${monthCount} entr${monthCount===1?'y':'ies'}</span>
                </div>
                ${weekKeys.map(weekKey => {
                  const weekData = weeks.get(weekKey);
                  const weekEnd = addDaysISO(weekKey, 6);

                  return `
                    <section class="week-group">
                      <div class="week-header">
                        <span class="week-tag">Week ${weekData.week}</span>
                        <span class="week-range">${formatShortDate(weekKey)} - ${formatShortDate(weekEnd)} | ${weekData.entries.length} entr${weekData.entries.length===1?'y':'ies'}</span>
                      </div>
                      <div class="week-entries">
                        ${weekData.entries.map(renderEntryCard).join('')}
                      </div>
                    </section>`;
                }).join('')}
              </section>`;
          }).join('')}
        </section>`;
    }).join('');
  }

  function escapeHtml(str) {
    return String(str||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  async function saveDiary() {
    if (!diaryKey || !diaryData) return;

    const title = document.getElementById('newTitle').value.trim();
    const body  = document.getElementById('newBody').value.trim();
    const entryDate = pendingEntry ? pendingEntry.date : todayISO();

    let entriesToSave = [...diaryData.entries];
    let savedNewEntry = false;

    // Whatever is written on the page goes into the file, inserted or not
    if (title || body) {
      entriesToSave.push({
        id: pendingEntry ? pendingEntry.id : Date.now(),
        date: entryDate,
        title: title || '(untitled)',
        body
      });
      savedNewEntry = true;
    }

    const saveObj = { entries: entriesToSave };
    const salt    = window._diarySalt;

    try {
      const fileText = await serializeDiary(diaryKey, salt, saveObj);
      const blob = new Blob([fileText], { type:'application/json' });
      const a    = document.createElement('a');
      a.href     = URL.createObjectURL(blob);
      a.download = `secret-diary-${entryDate}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(a.href);
      diaryData = saveObj;
      renderEntries();
      updateEntryCount();
      if (savedNewEntry) resetDraft();
      showToast(savedNewEntry ? 'Entry saved and locked in your diary' : 'Encrypted diary downloaded', 'success');
    } catch (e) {
      showToast('Save failed — try again', 'error');
    }
  }

  /* ── INSERT ENTRY ───────────────────────────────────── */
  function insertEntry() {
    const title = document.getElementById('newTitle').value.trim();
    const body  = document.getElementById('newBody').value.trim();

    if (!title && !body) {
      showToast('Write something before inserting', 'error');
      return;
    }

    pendingEntry = { id: Date.now(), date: todayISO() };

    // hide insert button, show pending hint
    const insertBtn   = document.getElementById('insertBtn');
    const pendingHint = document.getElementById('pendingHint');
    insertBtn.disabled = true;
    insertBtn.style.display = 'none';
    pendingHint.style.display = 'flex';

    showToast('Entry staged — edit freely, then save and download', 'success');
  }

  /* ── LOCK DIARY ────────────────────────────────────── */
  function hasDraft() {
    return Boolean(diaryData && (document.getElementById('newTitle').value.trim() || document.getElementById('newBody').value.trim()));
  }
  window.addEventListener('beforeunload', event => {
    if (!hasDraft()) return;
    event.preventDefault();
    event.returnValue = '';
  });

  function lockDiary() {
    if (hasDraft() && !window.confirm(I18N.t('The page you are writing is not saved. Locking now will delete it. Continue?'))) return;
    diaryKey  = null;
    diaryData = null;
    diaryFile = null;
    pendingEntry = null;
    window._diarySalt = null;
    document.getElementById('topSaveBar').classList.remove('visible');
    document.getElementById('newEntryPanel').classList.remove('visible');
    document.getElementById('newKey').value = '';
    document.getElementById('newKeyConfirm').value = '';
    document.getElementById('loadKey').value = '';
    resetArchiveSearch();
    resetDraft();
    // Nothing decrypted must stay in the page
    document.getElementById('entriesList').innerHTML = '';
    document.getElementById('searchSummary').textContent = '';
    document.getElementById('fileInput').value = '';
    document.getElementById('fileDrop').classList.remove('loaded');
    document.getElementById('fileDropText').innerHTML = '<strong>Click to upload</strong> your encrypted .json diary file';
    showPanel('panelSetup');
    showToast('Diary locked', '');
  }

  /* ── CHAR COUNT ────────────────────────────────────── */
  document.getElementById('newBody').addEventListener('input', function() {
    document.getElementById('charCount').textContent = `${this.value.length} characters`;
  });
  document.getElementById('entrySearch').addEventListener('input', function() {
    if (diaryData) renderEntries();
  });

  /* ── AUTH ERROR ────────────────────────────────────── */
  function showAuthError(id, msg) {
    const el = document.getElementById(id);
    el.textContent = msg;
    el.classList.add('visible');
  }

  /* ── ENTER key on auth ─────────────────────────────── */
  document.getElementById('newKeyConfirm').addEventListener('keydown', e => { if (e.key==='Enter') createDiary(); });
  document.getElementById('loadKey').addEventListener('keydown', e => { if (e.key==='Enter') loadDiary(); });

  /* ── TOAST ─────────────────────────────────────────── */
  let toastTimer;
  function showToast(msg, type='') {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.className = `toast${type ? ' '+type : ''}`;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
  }

  /* ── REVEAL ────────────────────────────────────────── */
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold:0.06 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));