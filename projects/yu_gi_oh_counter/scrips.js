document.getElementById('year').textContent = new Date().getFullYear();

  /* ── CONFIG ─────────────────────────────────── */
  const DEFAULT_LP  = 8000;
  const QUICK_DMGS  = [100, 500, 1000, 2000];

  /* ── STATE ──────────────────────────────────── */
  let nPlayers = 2;
  let players  = [];   // { name, lp, startLp }
  let turn     = 1;
  let history  = [];

  function freshPlayer(i) {
    return { name: `Player ${i+1}`, lp: DEFAULT_LP, startLp: DEFAULT_LP };
  }

  function initPlayers(n) {
    players = Array.from({ length: n }, (_, i) => freshPlayer(i));
    turn    = 1;
    history = [];
  }

  /* ── BUILD CARD HTML ────────────────────────── */
  function cardHTML(i) {
    return `
      <div class="player-card" id="card-${i}">
        <div class="card-header">
          <span class="crown">👑</span>
          <input class="player-name-input" id="name-${i}" type="text"
                 value="${I18N.t(`Player ${i+1}`)}" placeholder="${I18N.t(`Player ${i+1}`)}">
        </div>

        <div class="lp-area">
          <div class="lp-label-row">
            <span class="lp-lbl">Life Points</span>
          </div>
          <div class="lp-value" id="lp-${i}">${DEFAULT_LP.toLocaleString()}</div>
        </div>
        <div class="bar-track">
          <div class="bar-fill" id="bar-${i}" style="width:100%;background:#4caf7a"></div>
        </div>

        <div class="card-controls">
          <!-- starting LP -->
          <div class="start-row">
            <span class="start-lbl">Starting LP:</span>
            <input class="start-input" type="number" id="startinp-${i}"
                   placeholder="${DEFAULT_LP}" min="1">
            <button class="start-btn" id="startbtn-${i}">Set</button>
          </div>

          <!-- damage -->
          <div class="dmg-lbl">Damage</div>
          <div class="dmg-row">
            <input class="dmg-input" type="number" id="dmg-${i}" placeholder="0" min="0">
            <button class="apply-btn" id="apply-${i}">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                <path d="M8 3v10M3 8l5 5 5-5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </button>
          </div>
          <div class="quick-row">
            ${QUICK_DMGS.map(v => `<button class="qb" data-p="${i}" data-v="${v}">−${v.toLocaleString()}</button>`).join('')}
          </div>
        </div>
      </div>`;
  }

  /* ── BUILD GRID ─────────────────────────────── */
  function buildGrid() {
    const grid = document.getElementById('playersGrid');
    grid.className = `players-grid n${nPlayers} reveal visible`;
    grid.innerHTML = Array.from({ length: nPlayers }, (_, i) => cardHTML(i)).join('');
    wireListeners();
  }

  /* ── WIRE LISTENERS ─────────────────────────── */
  function wireListeners() {
    for (let i = 0; i < nPlayers; i++) {
      const applyBtn  = document.getElementById(`apply-${i}`);
      const dmgInput  = document.getElementById(`dmg-${i}`);
      const startBtn  = document.getElementById(`startbtn-${i}`);
      const startInp  = document.getElementById(`startinp-${i}`);

      applyBtn.addEventListener('click', () => {
        const v = parseInt(dmgInput.value, 10);
        if (!v || v <= 0) return;
        dealDamage(i, v);
        dmgInput.value = '';
      });
      dmgInput.addEventListener('keydown', e => { if (e.key === 'Enter') applyBtn.click(); });

      startBtn.addEventListener('click', () => {
        const v = parseInt(startInp.value, 10);
        if (isNaN(v) || v < 1) return;
        setStartLP(i, v);
        startInp.value = '';
      });
      startInp.addEventListener('keydown', e => { if (e.key === 'Enter') startBtn.click(); });
    }

    document.querySelectorAll('.qb').forEach(btn => {
      btn.addEventListener('click', () => {
        dealDamage(parseInt(btn.dataset.p), parseInt(btn.dataset.v));
      });
    });
  }

  /* ── ACTIONS ────────────────────────────────── */
  function getName(i) {
    return document.getElementById(`name-${i}`)?.value.trim() || I18N.t(`Player ${i+1}`);
  }

  function dealDamage(i, amount) {
    if (players[i].lp <= 0) return;
    const prev = players[i].lp;
    players[i].lp = Math.max(0, prev - amount);
    history.push({ turn, name: getName(i), action: `took ${amount.toLocaleString()} damage`, display: `−${amount.toLocaleString()}`, pos: false });
    turn++;
    animateLp(i, prev, players[i].lp);
    renderAll();
  }

  function setStartLP(i, value) {
    players[i].startLp = value;
    players[i].lp      = value;
    history.push({ turn, name: getName(i), action: `starting LP set to ${value.toLocaleString()}`, display: `${value.toLocaleString()}`, pos: true });
    turn++;
    animateLp(i, 0, value);
    renderAll();
  }

  /* ── RENDER ─────────────────────────────────── */
  function renderAll() {
    document.getElementById('turnNum').textContent = turn;
    for (let i = 0; i < nPlayers; i++) renderPlayer(i);
    checkWinner();
    renderHistory();
  }

  function renderPlayer(i) {
    const p        = players[i];
    const card     = document.getElementById(`card-${i}`);
    const lpEl     = document.getElementById(`lp-${i}`);
    const barEl    = document.getElementById(`bar-${i}`);
    const defeated = p.lp <= 0;

    lpEl.textContent = Math.max(0, p.lp).toLocaleString();
    card.classList.toggle('defeated', defeated);

    const pct = p.startLp > 0 ? Math.max(0, p.lp / p.startLp * 100) : 0;
    barEl.style.width      = pct + '%';
    barEl.style.background = pct > 60 ? '#4caf7a' : pct > 30 ? '#d4a935' : '#e05c5c';

    const dmgIn   = document.getElementById(`dmg-${i}`);
    const applyBt = document.getElementById(`apply-${i}`);
    dmgIn.disabled  = defeated;
    applyBt.disabled = defeated;
    document.querySelectorAll(`.qb[data-p="${i}"]`).forEach(b => b.disabled = defeated);
  }

  function checkWinner() {
    document.querySelectorAll('.player-card').forEach(c => c.classList.remove('winner'));
    const alive = players.filter(p => p.lp > 0);
    if (alive.length === 1 && nPlayers > 1) {
      const wi = players.findIndex(p => p.lp > 0);
      document.getElementById(`card-${wi}`).classList.add('winner');
      showToast(`👑 ${getName(wi)} wins the duel!`);
    }
  }

  function renderHistory() {
    const log = document.getElementById('historyLog');
    if (!history.length) { log.innerHTML = '<p class="h-empty">No turns played yet.</p>'; return; }
    log.innerHTML = history.slice().reverse().map(h =>
      `<div class="h-item">
        <span class="h-turn">Turn ${h.turn}</span>
        <span class="h-desc"><span${/^(Player|Giocatore) \d+$/.test(h.name) ? '' : ' translate="no"'}>${h.name.replace(/&/g,'&amp;').replace(/</g,'&lt;')}</span> — <span>${h.action}</span></span>
        <span class="h-val ${h.pos ? 'pos' : ''}">${h.display}</span>
      </div>`
    ).join('');
  }

  /* ── ANIMATED LP ────────────────────────────── */
  function animateLp(i, from, to) {
    const el = document.getElementById(`lp-${i}`);
    const dur = 380, t0 = performance.now();
    function step(now) {
      const t = Math.min((now - t0) / dur, 1);
      const e = t < .5 ? 2*t*t : -1+(4-2*t)*t;
      el.textContent = Math.max(0, Math.round(from + (to - from) * e)).toLocaleString();
      t < 1 ? requestAnimationFrame(step) : (el.textContent = Math.max(0, to).toLocaleString());
    }
    requestAnimationFrame(step);
  }

  /* ── PLAYER SELECTOR ────────────────────────── */
  document.querySelectorAll('.pb').forEach(btn => {
    btn.addEventListener('click', () => {
      const n = parseInt(btn.dataset.n);
      if (n === nPlayers) return;
      nPlayers = n;
      document.querySelectorAll('.pb').forEach(b => b.classList.toggle('active', parseInt(b.dataset.n) === n));
      initPlayers(n);
      buildGrid();
      renderAll();
      showToast(`${n} player${n > 1 ? 's' : ''} — let's duel!`);
    });
  });

  /* ── RESET ──────────────────────────────────── */
  document.getElementById('resetBtn').addEventListener('click', () => {
    initPlayers(nPlayers);
    buildGrid();
    renderAll();
    showToast('Duel reset — good luck!');
  });

  /* ── TOAST ──────────────────────────────────── */
  let toastTimer;
  function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
  }

  /* ── REVEAL ─────────────────────────────────── */
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.06 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));

  /* ── INIT ───────────────────────────────────── */
  initPlayers(nPlayers);
  buildGrid();
  renderAll();
  // Default player names follow the language (names typed by hand stay as they are)
  new MutationObserver(() => {
    document.querySelectorAll('.player-name-input').forEach((input, i) => {
      if (/^(Player|Giocatore) \d+$/.test(input.value)) input.value = I18N.t(`Player ${i + 1}`);
      input.placeholder = I18N.t(`Player ${i + 1}`);
    });
    renderHistory();
  }).observe(document.documentElement, { attributeFilter: ['lang'] });
