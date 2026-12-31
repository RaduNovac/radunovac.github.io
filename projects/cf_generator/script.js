document.getElementById('year').textContent = new Date().getFullYear();

  /* ── ALGORITHM (unchanged from original) ──────────────────── */
  // Accented letters count as their base letter (ò is an O)
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const getC = s => plain(s).replace(/[^BCDFGHJKLMNPQRSTVWXYZ]/gi,'').toUpperCase();
  const getV = s => plain(s).replace(/[^AEIOU]/gi,'').toUpperCase();

  function calcCog(s) { return (getC(s) + getV(s) + 'XXX').substring(0,3); }
  function calcNom(s) {
    const c = getC(s);
    return (c.length >= 4 ? c[0]+c[2]+c[3] : (c + getV(s) + 'XXX')).substring(0,3);
  }

  function getCheck(cf15) {
    const disp = {'0':1,'1':0,'2':5,'3':7,'4':9,'5':13,'6':15,'7':17,'8':19,'9':21,'A':1,'B':0,'C':5,'D':7,'E':9,'F':13,'G':15,'H':17,'I':19,'J':21,'K':2,'L':4,'M':18,'N':20,'O':11,'P':3,'Q':6,'R':8,'S':12,'T':14,'U':16,'V':10,'W':22,'X':25,'Y':24,'Z':23};
    const pari  = {'0':0,'1':1,'2':2,'3':3,'4':4,'5':5,'6':6,'7':7,'8':8,'9':9,'A':0,'B':1,'C':2,'D':3,'E':4,'F':5,'G':6,'H':7,'I':8,'J':9,'K':10,'L':11,'M':12,'N':13,'O':14,'P':15,'Q':16,'R':17,'S':18,'T':19,'U':20,'V':21,'W':22,'X':23,'Y':24,'Z':25};
    let sum = 0;
    for (let i = 0; i < 15; i++) sum += ((i+1)%2 !== 0) ? disp[cf15[i].toUpperCase()] : pari[cf15[i].toUpperCase()];
    return String.fromCharCode(65 + (sum % 26));
  }

  /* ── GENERATE ─────────────────────────────────────────────── */
  document.getElementById('generateBtn').addEventListener('click', () => {
    const cog  = document.getElementById('cog').value.trim();
    const nom  = document.getElementById('nom').value.trim();
    const data = document.getElementById('data').value;
    const sex  = document.getElementById('sex').value;
    const com  = document.getElementById('com').value.trim();

    if (!cog || !nom || !data || !com) { showToast('Compila tutti i campi'); return; }
    if (!/^[A-Z]\d{3}$/i.test(com)) { showToast('Il codice comune è una lettera seguita da tre cifre (es. H501)'); return; }
    if (![cog, nom].every(v => /[a-z]/i.test(plain(v)))) { showToast('Nome e cognome devono contenere lettere'); return; }

    // Read the parts of the text: new Date("yyyy-mm-dd") shifts a day west of Greenwich
    const [year, month, day] = data.split('-').map(Number);
    const mesi = ['A','B','C','D','E','H','L','M','P','R','S','T'];
    let cf = calcCog(cog) + calcNom(nom);
    cf += String(year).slice(-2) + mesi[month - 1];
    const gg = day + (sex === 'F' ? 40 : 0);
    cf += gg.toString().padStart(2,'0') + com.toUpperCase();
    cf += getCheck(cf);

    document.getElementById('finalCF').textContent = cf;
    document.getElementById('resultPlaceholder').style.display = 'none';
    document.getElementById('resultBox').classList.add('visible');
  });

  /* ── ENTER key ────────────────────────────────────────────── */
  ['cog','nom','data','com'].forEach(id => {
    document.getElementById(id).addEventListener('keydown', e => {
      if (e.key === 'Enter') document.getElementById('generateBtn').click();
    });
  });

  /* ── COPY ─────────────────────────────────────────────────── */
  document.getElementById('copyBtn').addEventListener('click', function() {
    const text = document.getElementById('finalCF').textContent;
    if (!text) return;
    navigator.clipboard.writeText(text).then(() => {
      this.classList.add('success');
      this.textContent = '✓ Copiato!';
      setTimeout(() => {
        this.classList.remove('success');
        this.innerHTML = '<svg width="14" height="14" viewBox="0 0 14 14" fill="none"><rect x="5" y="5" width="7" height="7" rx="1.5" stroke="currentColor" stroke-width="1.3"/><path d="M2 9V2h7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg> Copia codice';
      }, 2000);
    });
  });

  /* ── ACCORDION ────────────────────────────────────────────── */
  function toggleAccordion() {
    const body = document.getElementById('accBody');
    const head = document.getElementById('accHead');
    const open = body.classList.toggle('open');
    head.classList.toggle('open', open);
  }

  /* ── COUNTRY TABLE ────────────────────────────────────────── */
  const paesi = [
    {n:"Afghanistan",c:"Z200"},{n:"Albania",c:"Z100"},{n:"Algeria",c:"Z301"},
    {n:"Andorra",c:"Z101"},{n:"Angola",c:"Z302"},{n:"Argentina",c:"Z600"},
    {n:"Australia",c:"Z700"},{n:"Austria",c:"Z102"},{n:"Belgio",c:"Z103"},
    {n:"Brasile",c:"Z602"},{n:"Bulgaria",c:"Z104"},{n:"Canada",c:"Z401"},
    {n:"Cina",c:"Z210"},{n:"Colombia",c:"Z604"},{n:"Corea del Sud",c:"Z213"},
    {n:"Croazia",c:"Z149"},{n:"Cuba",c:"Z504"},{n:"Danimarca",c:"Z107"},
    {n:"Egitto",c:"Z311"},{n:"Francia",c:"Z110"},{n:"Germania",c:"Z112"},
    {n:"Giappone",c:"Z219"},{n:"Grecia",c:"Z115"},{n:"India",c:"Z222"},
    {n:"Irlanda",c:"Z116"},{n:"Marocco",c:"Z330"},{n:"Messico",c:"Z403"},
    {n:"Moldavia",c:"Z140"},{n:"Nigeria",c:"Z335"},{n:"Olanda",c:"Z126"},
    {n:"Pakistan",c:"Z236"},{n:"Perù",c:"Z611"},{n:"Polonia",c:"Z127"},
    {n:"Portogallo",c:"Z128"},{n:"Regno Unito",c:"Z114"},{n:"Repubblica Ceca",c:"Z156"},
    {n:"Romania",c:"Z129"},{n:"Russia",c:"Z154"},{n:"Senegal",c:"Z343"},
    {n:"Serbia",c:"Z158"},{n:"Spagna",c:"Z131"},{n:"Stati Uniti",c:"Z404"},
    {n:"Svizzera",c:"Z133"},{n:"Tunisia",c:"Z352"},{n:"Turchia",c:"Z243"},
    {n:"Ucraina",c:"Z138"},{n:"Ungheria",c:"Z134"},{n:"Venezuela",c:"Z614"}
  ];

  function renderCountries(list) {
    const grid = document.getElementById('countryGrid');
    const noRes = document.getElementById('noResults');
    grid.innerHTML = '';

    if (!list.length) { noRes.style.display = 'block'; return; }
    noRes.style.display = 'none';

    // split into two columns
    const half = Math.ceil(list.length / 2);
    const col1 = list.slice(0, half);
    const col2 = list.slice(half);
    const rows = Math.max(col1.length, col2.length);

    for (let i = 0; i < rows; i++) {
      const a = col1[i], b = col2[i];
      if (a) {
        grid.innerHTML += `<div class="c-cell c-name">${a.n}</div><div class="c-cell c-code">${a.c}</div>`;
      } else {
        grid.innerHTML += `<div class="c-cell"></div><div class="c-cell"></div>`;
      }
      if (b) {
        grid.innerHTML += `<div class="c-cell c-name">${b.n}</div><div class="c-cell c-code">${b.c}</div>`;
      } else {
        grid.innerHTML += `<div class="c-cell"></div><div class="c-cell"></div>`;
      }
    }
  }

  renderCountries(paesi);

  document.getElementById('searchInput').addEventListener('input', function() {
    const q = this.value.toLowerCase().trim();
    renderCountries(q ? paesi.filter(p => p.n.toLowerCase().includes(q) || p.c.toLowerCase().includes(q)) : paesi);
  });

  /* ── TOAST ────────────────────────────────────────────────── */
  function showToast(msg) {
    const t = document.createElement('div');
    t.style.cssText = 'position:fixed;bottom:32px;left:50%;transform:translateX(-50%);background:#e05c5c;color:#fff;padding:14px 28px;border-radius:100px;font-size:14px;font-weight:500;z-index:1000;white-space:nowrap;box-shadow:0 12px 40px rgba(0,0,0,.2);font-family:DM Sans,sans-serif;';
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2500);
  }

  /* ── REVEAL ───────────────────────────────────────────────── */
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.06 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));