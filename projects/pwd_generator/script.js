document.getElementById('current-year').textContent = new Date().getFullYear();

  /* ── CHARACTER SETS ─────────────────────────────────────────────────── */
  const SETS = {
    lowercase: 'abcdefghijklmnopqrstuvwxyz',
    uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    numbers:   '0123456789',
    symbols:   '!@#$%^&*-_=+;:,.<>?/',
    brackets:  '[]{}()|`~',
  };
  const SIMILAR = /[0OlI1]/g;

  /* ── STATE ──────────────────────────────────────────────────────────── */
  const state = {
    length: 16,
    flags: { lowercase: true, uppercase: true, numbers: true, symbols: false, brackets: false, similar: false }
  };

  /* ── DOM REFS ───────────────────────────────────────────────────────── */
  const display      = document.getElementById('passwordDisplay');
  const lengthSlider = document.getElementById('lengthSlider');
  const lengthNum    = document.getElementById('lengthNum');
  const strengthFill = document.getElementById('strengthFill');
  const strengthWord = document.getElementById('strengthWord');
  const copyBtn      = document.getElementById('copyBtn');
  const generateBtn  = document.getElementById('generateBtn');

  /* ── GENERATE ───────────────────────────────────────────────────────── */
  function buildPool() {
    let pool = '';
    if (state.flags.lowercase) pool += SETS.lowercase;
    if (state.flags.uppercase) pool += SETS.uppercase;
    if (state.flags.numbers)   pool += SETS.numbers;
    if (state.flags.symbols)   pool += SETS.symbols;
    if (state.flags.brackets)  pool += SETS.brackets;
    if (state.flags.similar)   pool = pool.replace(SIMILAR, '');
    return pool;
  }

  function secureRandom(max) {
    const arr = new Uint32Array(1);
    let result;
    do {
      crypto.getRandomValues(arr);
      result = arr[0];
    } while (result >= Math.floor(0xFFFFFFFF / max) * max); // reject bias
    return result % max;
  }

  function generate() {
    const pool = buildPool();
    if (!pool.length) return;

    // guarantee at least one char from each active set
    let password = '';
    const required = [];
    if (state.flags.lowercase) required.push(SETS.lowercase.replace(state.flags.similar ? SIMILAR : /(?!)/g, ''));
    if (state.flags.uppercase) required.push(SETS.uppercase.replace(state.flags.similar ? SIMILAR : /(?!)/g, ''));
    if (state.flags.numbers)   required.push(SETS.numbers.replace(state.flags.similar ? SIMILAR : /(?!)/g, ''));
    if (state.flags.symbols)   required.push(SETS.symbols);
    if (state.flags.brackets)  required.push(SETS.brackets);

    required.forEach(s => {
      if (s.length) password += s[secureRandom(s.length)];
    });

    while (password.length < state.length) {
      password += pool[secureRandom(pool.length)];
    }

    // shuffle
    const arr = password.split('');
    for (let i = arr.length - 1; i > 0; i--) {
      const j = secureRandom(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    password = arr.slice(0, state.length).join('');

    // animate
    display.classList.add('refreshing');
    setTimeout(() => {
      display.textContent = password;
      display.classList.remove('refreshing');
      updateStrength(pool.length, state.length);
    }, 120);
  }

  /* ── STRENGTH ───────────────────────────────────────────────────────── */
  function updateStrength(poolSize, length) {
    if (!poolSize) { strengthFill.style.width = '0%'; strengthWord.textContent = '—'; return; }
    const entropy = length * Math.log2(poolSize);
    let pct, word, color;

    if      (entropy < 28) { pct = 10; word = 'Terrible';    color = '#e05c5c'; }
    else if (entropy < 36) { pct = 25; word = 'Weak';        color = '#e07a3a'; }
    else if (entropy < 60) { pct = 50; word = 'Fair';        color = '#d4a935'; }
    else if (entropy < 80) { pct = 70; word = 'Good';        color = '#6db07a'; }
    else if (entropy < 100){ pct = 88; word = 'Strong';      color = '#4caf7a'; }
    else                   { pct = 100;word = 'Unbreakable'; color = '#3d9e68'; }

    strengthFill.style.width    = pct + '%';
    strengthFill.style.background = color;
    strengthWord.style.color    = color;
    strengthWord.textContent    = word;
  }

  /* ── EVENTS ─────────────────────────────────────────────────────────── */
  lengthSlider.addEventListener('input', () => {
    state.length = +lengthSlider.value;
    lengthNum.value = state.length;
  });

  lengthNum.addEventListener('input', () => {
    let v = parseInt(lengthNum.value, 10);
    if (isNaN(v)) return;
    v = Math.max(4, Math.min(128, v));
    state.length = v;
    lengthSlider.value = v;
  });

  lengthNum.addEventListener('blur', () => {
    let v = parseInt(lengthNum.value, 10);
    if (isNaN(v) || v < 4)  v = 4;
    if (v > 128) v = 128;
    state.length = v;
    lengthNum.value = v;
    lengthSlider.value = v;
  });

  lengthNum.addEventListener('keydown', e => {
    if (e.key === 'Enter') { lengthNum.blur(); generate(); }
  });

  document.getElementById('flagsGrid').addEventListener('click', e => {
    const item = e.target.closest('.flag-item');
    if (!item) return;
    const key = item.dataset.key;

    // prevent unchecking all character sets (keep at least one)
    const charKeys = ['lowercase','uppercase','numbers','symbols','brackets'];
    if (charKeys.includes(key)) {
      const activeCharKeys = charKeys.filter(k => state.flags[k]);
      if (activeCharKeys.length === 1 && activeCharKeys[0] === key) return;
    }

    state.flags[key] = !state.flags[key];
    item.classList.toggle('active', state.flags[key]);
  });

  generateBtn.addEventListener('click', generate);

  copyBtn.addEventListener('click', async () => {
    const pwd = display.textContent;
    if (!pwd || pwd === I18N.t('Click generate to start')) return;
    await navigator.clipboard.writeText(pwd);
    copyBtn.classList.add('copied');
    copyBtn.innerHTML = `<svg width="18" height="18" viewBox="0 0 18 18" fill="none"><path d="M3 9l5 5 7-8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    setTimeout(() => {
      copyBtn.classList.remove('copied');
      copyBtn.innerHTML = `<svg id="copyIcon" width="18" height="18" viewBox="0 0 18 18" fill="none"><rect x="6" y="6" width="9" height="9" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M3 12V3h9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }, 1500);
  });

  /* ── REVEAL ─────────────────────────────────────────────────────────── */
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.1 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));

  /* ── INIT ───────────────────────────────────────────────────────────── */
  generate();