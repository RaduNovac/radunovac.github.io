document.getElementById('year').textContent = new Date().getFullYear();

  /* ── FISCAL DATA ──────────────────────────────────── */
  const fiscalData = {
    "Abruzzo":          { aliq:1.73, prov:["L'Aquila","Chieti","Pescara","Teramo"] },
    "Basilicata":       { aliq:1.23, prov:["Potenza","Matera"] },
    "Calabria":         { aliq:2.03, prov:["Catanzaro","Cosenza","Crotone","Reggio Calabria","Vibo Valentia"] },
    "Campania":         { aliq:2.03, prov:["Napoli","Avellino","Benevento","Caserta","Salerno"] },
    "Emilia-Romagna":   { aliq:1.33, prov:["Bologna","Ferrara","Forlì-Cesena","Modena","Parma","Piacenza","Ravenna","Reggio Emilia","Rimini"] },
    "Friuli-VG":        { aliq:1.23, prov:["Trieste","Gorizia","Pordenone","Udine"] },
    "Lazio":            { aliq:3.33, prov:["Roma","Frosinone","Latina","Rieti","Viterbo"] },
    "Liguria":          { aliq:1.23, prov:["Genova","Imperia","La Spezia","Savona"] },
    "Lombardia":        { aliq:1.23, prov:["Milano","Bergamo","Brescia","Como","Cremona","Lecco","Lodi","Mantova","Monza","Pavia","Sondrio","Varese"] },
    "Marche":           { aliq:1.53, prov:["Ancona","Ascoli Piceno","Fermo","Macerata","Pesaro-Urbino"] },
    "Molise":           { aliq:2.03, prov:["Campobasso","Isernia"] },
    "Piemonte":         { aliq:2.03, prov:["Torino","Alessandria","Asti","Biella","Cuneo","Novara","Verbania","Vercelli"] },
    "Puglia":           { aliq:2.03, prov:["Bari","BAT","Brindisi","Foggia","Lecce","Taranto"] },
    "Sardegna":         { aliq:1.23, prov:["Cagliari","Nuoro","Oristano","Sassari","Sud Sardegna"] },
    "Sicilia":          { aliq:1.23, prov:["Palermo","Agrigento","Caltanissetta","Catania","Enna","Messina","Ragusa","Siracusa","Trapani"] },
    "Toscana":          { aliq:1.42, prov:["Firenze","Arezzo","Grosseto","Livorno","Lucca","Massa-Carrara","Pisa","Pistoia","Prato","Siena"] },
    "Trentino-AA":      { aliq:1.23, prov:["Trento","Bolzano"] },
    "Umbria":           { aliq:1.23, prov:["Perugia","Terni"] },
    "Valle d'Aosta":    { aliq:1.23, prov:["Aosta"] },
    "Veneto":           { aliq:1.23, prov:["Venezia","Belluno","Padova","Rovigo","Treviso","Verona","Vicenza"] },
  };

  /* ── INIT SELECTS ─────────────────────────────────── */
  function init() {
    ['regioneAtN','regioneNtA'].forEach(id => {
      const sel = document.getElementById(id);
      Object.keys(fiscalData).sort().forEach(r => {
        const o = document.createElement('option');
        o.value = r; o.textContent = r;
        sel.appendChild(o);
      });
    });
  }
  init();

  function populateProv(regId, provId) {
    const reg  = document.getElementById(regId).value;
    const pSel = document.getElementById(provId);
    pSel.innerHTML = '';
    pSel.disabled  = false;
    fiscalData[reg].prov.forEach(p => {
      const o = document.createElement('option');
      o.value = p; o.textContent = p;
      pSel.appendChild(o);
    });
  }

  /* ── CORE CALC ────────────────────────────────────── */
  function getNettoFromRal(ral, reg, mens) {
    const inps       = ral * 0.0919;
    const imponibile = ral - inps;

    // IRPEF 2026
    let irpef = 0;
    if      (imponibile <= 28000) irpef = imponibile * 0.23;
    else if (imponibile <= 50000) irpef = (28000 * 0.23) + ((imponibile - 28000) * 0.33);
    else                          irpef = (28000 * 0.23) + (22000 * 0.33) + ((imponibile - 50000) * 0.43);

    // Detrazione lavoro dipendente (art. 13 TUIR)
    let detrazione = 0;
    if      (imponibile <= 15000) detrazione = 1955;
    else if (imponibile <= 28000) detrazione = 1910 + 1190 * (28000 - imponibile) / 13000;
    else if (imponibile <= 50000) detrazione = 1910 * (50000 - imponibile) / 22000;
    if (imponibile > 25000 && imponibile <= 35000) detrazione += 65;

    // Taglio del cuneo fiscale: somma esente fino a 20k, ulteriore detrazione fino a 40k
    let sommaEsente = 0;
    if      (imponibile <= 8500)  sommaEsente = imponibile * 0.071;
    else if (imponibile <= 15000) sommaEsente = imponibile * 0.053;
    else if (imponibile <= 20000) sommaEsente = imponibile * 0.048;
    else if (imponibile <= 32000) detrazione += 1000;
    else if (imponibile <= 40000) detrazione += 1000 * (40000 - imponibile) / 8000;

    // Trattamento integrativo: 1.200 euro fino a 15k, se l'imposta supera la detrazione meno 75
    const integrativo = imponibile <= 15000 && irpef > detrazione - 75 ? 1200 : 0;

    const addizionale  = imponibile * (fiscalData[reg].aliq / 100);
    const nettoAnnuale = imponibile - Math.max(0, irpef - detrazione) - addizionale + sommaEsente + integrativo;
    return nettoAnnuale / mens;
  }

  /* ── CALCULATE NETTO ──────────────────────────────── */
  function calculateNetto() {
    const ral  = parseFloat(document.getElementById('ralInput').value);
    const reg  = document.getElementById('regioneAtN').value;
    const mens = parseInt(document.getElementById('mensAtN').value);
    if (!ral || !reg) { showError('Compila tutti i campi'); return; }
    if (ral < 0 || ral > 10000000) { showError('Inserisci un importo valido'); return; }

    const netto = getNettoFromRal(ral, reg, mens);
    const box   = document.getElementById('resNetto');
    box.classList.add('visible');
    animateValue('valNetto', netto, '€ ');
  }

  /* ── CALCULATE RAL ────────────────────────────────── */
  function calculateRal() {
    const targetNetto = parseFloat(document.getElementById('nettoInput').value);
    const reg         = document.getElementById('regioneNtA').value;
    const mens        = parseInt(document.getElementById('mensNtA').value);
    if (!targetNetto || !reg) { showError('Compila tutti i campi'); return; }
    if (targetNetto < 0 || targetNetto > 400000) { showError('Inserisci un importo valido'); return; }

    // With the low-income bonuses the net can exceed the gross, so start below it
    let estimatedRal = Math.floor(targetNetto * mens * 0.7 / 100) * 100;
    let currentNetto = 0;
    while (currentNetto < targetNetto) {
      estimatedRal += 100;
      currentNetto  = getNettoFromRal(estimatedRal, reg, mens);
    }

    const box = document.getElementById('resRal');
    box.classList.add('visible');
    animateValue('valRal', estimatedRal, '€ ');
  }

  /* ── ANIMATE ──────────────────────────────────────── */
  function animateValue(id, value, prefix) {
    const el  = document.getElementById(id);
    const end = value;
    const dur = 900;
    let t0    = null;
    function step(ts) {
      if (!t0) t0 = ts;
      const p = Math.min((ts - t0) / dur, 1);
      const e = p < .5 ? 2*p*p : -1+(4-2*p)*p;
      el.textContent = prefix + Math.floor(e * end).toLocaleString('it-IT');
      p < 1 ? requestAnimationFrame(step) : (el.textContent = prefix + Math.floor(end).toLocaleString('it-IT'));
    }
    requestAnimationFrame(step);
  }

  /* ── ERROR ────────────────────────────────────────── */
  function showError(msg) {
    const t = document.createElement('div');
    t.style.cssText = 'position:fixed;bottom:32px;left:50%;transform:translateX(-50%);background:#e05c5c;color:#fff;padding:14px 28px;border-radius:100px;font-size:14px;font-weight:500;z-index:1000;white-space:nowrap;box-shadow:0 12px 40px rgba(0,0,0,.2);';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2500);
  }

  /* ── REVEAL ───────────────────────────────────────── */
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.08 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));