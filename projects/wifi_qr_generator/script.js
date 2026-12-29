document.getElementById('current-year').textContent = new Date().getFullYear();

  /* ── STATE ─────────────────────────────────────────────────── */
  let security = 'WPA';
  let hidden   = false;
  let currentQrData = null; // high-res canvas data URL

  /* ── SECURITY SEGMENT ──────────────────────────────────────── */
  document.querySelectorAll('.seg-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.seg-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      security = btn.dataset.sec;
      // hide password field if nopass
      const pwWrap = document.querySelector('.pw-wrap');
      const pwLabel = pwWrap.previousElementSibling;
      const noPass = security === 'nopass';
      pwWrap.style.opacity = noPass ? '0.3' : '1';
      pwWrap.style.pointerEvents = noPass ? 'none' : 'auto';
    });
  });

  /* ── HIDDEN TOGGLE ─────────────────────────────────────────── */
  document.getElementById('hiddenToggle').addEventListener('click', function() {
    hidden = !hidden;
    this.classList.toggle('active', hidden);
  });

  /* ── PASSWORD SHOW/HIDE ────────────────────────────────────── */
  document.getElementById('pwToggle').addEventListener('click', () => {
    const inp = document.getElementById('password');
    const showing = inp.type === 'text';
    inp.type = showing ? 'password' : 'text';
    document.getElementById('eyeIcon').innerHTML = showing
      ? `<path d="M1 9s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6z" stroke="currentColor" stroke-width="1.4"/><circle cx="9" cy="9" r="2.5" stroke="currentColor" stroke-width="1.4"/>`
      : `<path d="M1 9s3-6 8-6 8 6 8 6-3 6-8 6-8-6-8-6z" stroke="currentColor" stroke-width="1.4"/><circle cx="9" cy="9" r="2.5" stroke="currentColor" stroke-width="1.4"/><path d="M2 2l14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>`;
  });

  /* ── ESCAPE special chars for WIFI QR string ───────────────── */
  function escapeWifi(str) {
    return str.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/:/g, '\\:');
  }

  /* ── BUILD QR STRING ───────────────────────────────────────── */
  function buildWifiString(ssid, password, sec, isHidden) {
    if (sec === 'nopass') return `WIFI:T:nopass;S:${escapeWifi(ssid)};H:${isHidden};;`;
    return `WIFI:T:${sec};S:${escapeWifi(ssid)};P:${escapeWifi(password)};H:${isHidden};;`;
  }

  /* ── DRAW QR ON CANVAS ─────────────────────────────────────── */
  function drawQR(data, displayCanvas, resolution) {
    const qr = qrcode(0, 'H');
    qr.addData(data);
    qr.make();

    const moduleCount = qr.getModuleCount();
    const margin      = Math.ceil(resolution * 0.04); // 4% quiet zone
    const cellSize    = Math.floor((resolution - margin * 2) / moduleCount);
    const totalSize   = cellSize * moduleCount + margin * 2;

    displayCanvas.width  = totalSize;
    displayCanvas.height = totalSize;
    const ctx = displayCanvas.getContext('2d');

    // background
    ctx.fillStyle = '#fdfaf5';
    ctx.fillRect(0, 0, totalSize, totalSize);

    // modules
    ctx.fillStyle = '#1a1208';
    for (let row = 0; row < moduleCount; row++) {
      for (let col = 0; col < moduleCount; col++) {
        if (qr.isDark(row, col)) {
          ctx.fillRect(
            margin + col * cellSize,
            margin + row * cellSize,
            cellSize, cellSize
          );
        }
      }
    }

    // rounded finder patterns (cosmetic)
    // (standard modules above already draw them; we overdraw for style)

    return displayCanvas.toDataURL('image/png');
  }

  /* ── GENERATE ──────────────────────────────────────────────── */
  document.getElementById('generateBtn').addEventListener('click', () => {
    const ssid = document.getElementById('ssid').value.trim();
    const pass = document.getElementById('password').value;

    if (!ssid) { showToast('Please enter a network name (SSID)'); return; }
    if (security !== 'nopass' && !pass) { showToast('Please enter the WiFi password'); return; }

    const wifiStr = buildWifiString(ssid, pass, security, hidden);

    // draw high-res version (for download/print)
    const hiCanvas = document.createElement('canvas');
    const hiDataUrl = drawQR(wifiStr, hiCanvas, 1200);
    currentQrData = { dataUrl: hiDataUrl, canvas: hiCanvas, ssid };

    // draw display version (240px preview)
    const displayCanvas = document.getElementById('qrCanvas');
    drawQR(wifiStr, displayCanvas, 480);

    // show QR, hide placeholder
    document.getElementById('qrPlaceholder').style.display = 'none';
    displayCanvas.classList.add('visible');
    document.getElementById('qrLabel').classList.add('visible');
    document.getElementById('qrSsidLabel').textContent = ssid;

    // enable actions
    document.getElementById('downloadBtn').disabled = false;
    document.getElementById('printBtn').disabled    = false;

    showToast('QR code generated — ready to scan!');
  });

  /* ── ENTER to generate ─────────────────────────────────────── */
  ['ssid','password'].forEach(id => {
    document.getElementById(id).addEventListener('keydown', e => {
      if (e.key === 'Enter') document.getElementById('generateBtn').click();
    });
  });

  /* ── DOWNLOAD ──────────────────────────────────────────────── */
  document.getElementById('downloadBtn').addEventListener('click', () => {
    if (!currentQrData) return;
    const a = document.createElement('a');
    a.href     = currentQrData.dataUrl;
    a.download = `wifi-qr-${currentQrData.ssid.replace(/\s+/g,'-')}.png`;
    a.click();
    showToast('Downloading high-res PNG…');
  });

  /* ── PRINT ─────────────────────────────────────────────────── */
  document.getElementById('printBtn').addEventListener('click', () => {
    if (!currentQrData) return;
    const dataUrl = currentQrData.dataUrl;
    const ssid    = currentQrData.ssid.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

    const popup = window.open('', '_blank', 'width=800,height=900');
    popup.document.write(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>WiFi QR — ${ssid}</title>
  <link href="https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:wght@300;400;500&display=swap" rel="stylesheet">
  <style>
    @page { margin: 0; size: A4; }
    * { margin: 0; padding: 0; box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      font-family: 'DM Sans', sans-serif;
      background: #f5f0e8;
      display: flex; align-items: center; justify-content: center;
      min-height: 100vh; min-height: 100dvh;
    }
    .card {
      background: #1a1208;
      border-radius: 32px;
      padding: 64px 72px;
      display: flex; flex-direction: column; align-items: center;
      gap: 36px;
      position: relative; overflow: hidden;
      max-width: 480px; width: 90%;
    }
    .card::before {
      content: '';
      position: absolute; top: -120px; right: -120px;
      width: 360px; height: 360px; border-radius: 50%;
      background: radial-gradient(ellipse, rgba(194,107,71,0.18) 0%, transparent 70%);
    }
    .card::after {
      content: '';
      position: absolute; bottom: -80px; left: -80px;
      width: 260px; height: 260px; border-radius: 50%;
      background: radial-gradient(ellipse, rgba(154,122,106,0.12) 0%, transparent 70%);
    }
    .top-label {
      font-size: 11px; font-weight: 500; letter-spacing: 0.16em;
      text-transform: uppercase; color: #c26b47;
      position: relative; z-index: 1;
    }
    .qr-wrap {
      background: #fdfaf5;
      border-radius: 20px;
      padding: 20px;
      position: relative; z-index: 1;
      box-shadow: 0 24px 80px rgba(0,0,0,0.5);
    }
    .qr-wrap img { display: block; width: 280px; height: 280px; border-radius: 8px; }
    .ssid {
      font-family: 'DM Serif Display', Georgia, serif;
      font-size: 30px; color: #fdfaf5;
      letter-spacing: -0.02em; text-align: center;
      position: relative; z-index: 1;
      line-height: 1.15;
    }
    .hint {
      font-size: 12px; color: rgba(245,240,232,0.35);
      letter-spacing: 0.1em; text-transform: uppercase;
      text-align: center; position: relative; z-index: 1;
    }
    /* corner accents */
    .corner { position: absolute; width: 28px; height: 28px; border-color: #c26b47; border-style: solid; z-index: 2; }
    .corner.tl { top: 20px; left: 20px; border-width: 3px 0 0 3px; border-radius: 6px 0 0 0; }
    .corner.br { bottom: 20px; right: 20px; border-width: 0 3px 3px 0; border-radius: 0 0 6px 0; }
  </style>
</head>
<body>
  <div class="card">
    <div class="corner tl"></div>
    <div class="corner br"></div>
    <p class="top-label">${I18N.t('WiFi Access')}</p>
    <div class="qr-wrap">
      <img src="${dataUrl}" alt="WiFi QR Code">
    </div>
    <p class="ssid">${ssid}</p>
    <p class="hint">${I18N.t('Scan with your camera to connect')}</p>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 400);
    };
  <\/script>
</body>
</html>`);
    popup.document.close();
  });

  /* ── TOAST ─────────────────────────────────────────────────── */
  let toastTimer;
  function showToast(msg) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
  }

  /* ── REVEAL ────────────────────────────────────────────────── */
  const obs = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('visible'); });
  }, { threshold: 0.08 });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));