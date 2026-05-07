document.getElementById('year').textContent = new Date().getFullYear();

  /* ── STATE ─────────────────────────────────────────── */
  let aCount = 1, dCount = 3;

  /* ── PICKER ─────────────────────────────────────────── */
  document.querySelectorAll('.d-opt').forEach(el => {
    el.addEventListener('click', function() {
      const side  = this.dataset.side;
      const cls   = side === 'atk' ? 'active-atk' : 'active-def';
      this.closest('.dice-picker').querySelectorAll('.d-opt').forEach(o => o.classList.remove('active-atk','active-def'));
      this.classList.add(cls);
      if (side === 'atk') aCount = +this.dataset.v;
      else                dCount = +this.dataset.v;
    });
  });

  /* ── DIE FACE ────────────────────────────────────────── */
  const DOT_POS = {
    1:[4], 2:[0,8], 3:[0,4,8],
    4:[0,2,6,8], 5:[0,2,4,6,8], 6:[0,2,3,5,6,8]
  };
  function dieFace(v, cls) {
    const cells = Array.from({length:9}, (_,i) =>
      DOT_POS[v].includes(i) ? '<div class="dot"></div>' : '<div></div>'
    ).join('');
    return `<div class="die ${cls}">${cells}</div>`;
  }

  /* ── ROLL ────────────────────────────────────────────── */
  document.getElementById('rollBtn').addEventListener('click', async () => {
    const btn       = document.getElementById('rollBtn');
    const resultArea = document.getElementById('resultArea');
    const container  = document.getElementById('clashContainer');

    // shake + hide old result
    btn.classList.add('rolling');
    resultArea.classList.remove('visible');
    container.innerHTML = '';

    await new Promise(r => setTimeout(r, 600));
    btn.classList.remove('rolling');

    /* roll & sort desc */
    const aRolls = Array.from({length:aCount}, () => Math.floor(Math.random()*6)+1).sort((a,b)=>b-a);
    const dRolls = Array.from({length:dCount}, () => Math.floor(Math.random()*6)+1).sort((a,b)=>b-a);

    const rounds  = Math.min(aCount, dCount);
    const totalRows = Math.max(aCount, dCount);
    let aLost = 0, dLost = 0;

    for (let i = 0; i < totalRows; i++) {
      const hasAtk = i < aCount;
      const hasDef = i < dCount;
      const isClash = hasAtk && hasDef;

      let atkWins = false;
      if (isClash) {
        atkWins = aRolls[i] > dRolls[i];
        if (atkWins) dLost++; else aLost++;
      }

      const row = document.createElement('div');
      row.className = 'clash-row';
      row.style.animationDelay = `${i * 0.18}s`;

      // attacker side
      const atkCell = hasAtk
        ? `<div class="die-wrap">${dieFace(aRolls[i], 'atk')}</div>`
        : `<div class="die-wrap"><div class="die-empty"></div></div>`;

      // middle
      let midCell;
      if (isClash) {
        midCell = `
          <div class="clash-mid">
            <div class="clash-arrow ${atkWins ? 'w-atk' : 'w-def'}">${atkWins ? '→' : '←'}</div>
            <div class="clash-verdict">${atkWins ? 'wins' : 'holds'}</div>
          </div>`;
      } else {
        midCell = `
          <div class="clash-mid">
            <div class="clash-arrow unused">—</div>
            <div class="clash-verdict">not used</div>
          </div>`;
      }

      // defender side
      const defCell = hasDef
        ? `<div class="die-wrap">${dieFace(dRolls[i], 'def')}</div>`
        : `<div class="die-wrap"><div class="die-empty"></div></div>`;

      row.innerHTML = atkCell + midCell + defCell;
      container.appendChild(row);
      setTimeout(() => row.classList.add('show'), i * 180);
    }

    /* outcome */
    document.getElementById('scoreAtk').textContent  = `-${aLost}`;
    document.getElementById('scoreDef').textContent  = `-${dLost}`;

    let title;
    if (aLost === 0 && dLost > 0)       title = `Attacker wins`;
    else if (dLost === 0 && aLost > 0)  title = `Defender wins`;
    else if (aLost === dLost)            title = `Draw — both sides lose troops`;
    else if (aLost > dLost)             title = `Defense prevails`;
    else                                 title = `Attack prevails`;

    document.getElementById('outcomeTitle').textContent = title;

    setTimeout(() => resultArea.classList.add('visible'), totalRows * 180 + 100);
  });

  /* ── REVEAL ──────────────────────────────────────────── */
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.06 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
