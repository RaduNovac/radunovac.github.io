const $ = id => document.getElementById(id);
const t = (en, it) => document.documentElement.lang === 'it' ? it : en;

const ERRORS = {
  unsupported: ['This browser does not give access to the device (the page must be opened over HTTPS)', 'Questo browser non permette di accedere al dispositivo (la pagina va aperta in HTTPS)'],
  NotAllowedError: ['Permission denied: allow access from the icon next to the address bar, then try again', 'Permesso negato: consenti l’accesso dall’icona vicino alla barra degli indirizzi, poi riprova'],
  NotFoundError: ['No device found', 'Nessun dispositivo trovato'],
  NotReadableError: ['The device is busy: close the other apps that are using it', 'Il dispositivo è occupato: chiudi le altre app che lo stanno usando'],
  ended: ['The device has been disconnected', 'Il dispositivo è stato scollegato'],
  other: ['The device could not be started', 'Impossibile avviare il dispositivo']
};

/* ── Screen ── */
const COLORS = [['#ff0000', 'Red', 'Rosso'], ['#00ff00', 'Green', 'Verde'], ['#0000ff', 'Blue', 'Blu'],
  ['#ffffff', 'White', 'Bianco'], ['#000000', 'Black', 'Nero'], ['#808080', 'Grey', 'Grigio']];
let screenBox = null, color = 0, hintTimer;

function showColor(step) {
  color = (color + step + COLORS.length) % COLORS.length;
  const [hex, en, it] = COLORS[color];
  screenBox.style.background = hex;
  screenBox.firstChild.textContent = `${t(en, it)} · ${color + 1}/${COLORS.length} · ${t('click or arrows to change, Esc to exit', 'clic o frecce per cambiare, Esc per uscire')}`;
  // The hint disappears so that it does not hide any pixel
  screenBox.classList.add('hint');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => screenBox && screenBox.classList.remove('hint'), 2000);
}

function closeScreen() {
  if (!screenBox) return;
  clearTimeout(hintTimer);
  screenBox.remove();
  screenBox = null;
  if (document.fullscreenElement) document.exitFullscreen();
  $('screenStart').focus();
}

$('screenStart').addEventListener('click', () => {
  closeScreen();
  screenBox = document.createElement('div');
  screenBox.className = 'screen-test';
  screenBox.setAttribute('translate', 'no');
  screenBox.append(document.createElement('p'));
  screenBox.addEventListener('click', () => showColor(1));
  document.body.append(screenBox);
  $('screenStart').blur(); // otherwise space or Enter would restart the test
  color = 0;
  showColor(0);
  // Without fullscreen support the overlay still covers the whole window
  screenBox.requestFullscreen?.().catch(() => {});
});

document.addEventListener('keydown', e => {
  if (!screenBox) return;
  const step = { ArrowRight: 1, ArrowDown: 1, ' ': 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (step) { e.preventDefault(); showColor(step); }
  if (e.key === 'Escape') closeScreen();
});
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) closeScreen(); });

function renderScreenInfo() {
  const ratio = window.devicePixelRatio || 1;
  $('screenInfo').textContent = t('Resolution', 'Risoluzione') + `: ${Math.round(screen.width * ratio)} × ${Math.round(screen.height * ratio)} · ${t('scaling', 'ridimensionamento')} ${Math.round(ratio * 100)}%`;
}
window.addEventListener('resize', renderScreenInfo);

/* ── Webcam and microphone ── */
const devices = {
  cam: { kind: 'video', type: 'videoinput', stream: null, pending: false, error: '' },
  mic: { kind: 'audio', type: 'audioinput', stream: null, pending: false, error: '' }
};
let audio = null, frame = 0, peak = 0, peakAt = 0, recorder = null, recordingUrl = '';

async function listDevices(name) {
  const d = devices[name], select = $(name + 'Select');
  const list = (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === d.type);
  const current = d.stream?.getTracks()[0].getSettings().deviceId;
  select.replaceChildren(...list.map((x, i) => new Option(x.label || `${name === 'cam' ? 'Camera' : t('Microphone', 'Microfono')} ${i + 1}`, x.deviceId)));
  if (current) select.value = current;
  select.hidden = !d.stream || list.length < 2;
}

function stop(name) {
  const d = devices[name];
  d.stream?.getTracks().forEach(track => track.stop());
  d.stream = null;
  if (name === 'cam') $('video').srcObject = null;
  else {
    cancelAnimationFrame(frame);
    if (recorder?.state === 'recording') { recorder.onstop = null; recorder.stop(); }
    recorder = null;
    audio?.close();
    audio = null;
    peak = 0;
  }
  render();
}

async function start(name, deviceId) {
  const d = devices[name];
  if (d.pending) return;
  stop(name);
  d.error = '';
  if (!navigator.mediaDevices?.getUserMedia) {
    d.error = 'unsupported';
    return render();
  }
  d.pending = true;
  render();
  try {
    const wanted = deviceId ? { deviceId: { exact: deviceId } } : {};
    if (name === 'cam') Object.assign(wanted, { width: { ideal: 1920 }, height: { ideal: 1080 } });
    d.stream = await navigator.mediaDevices.getUserMedia({ [d.kind]: Object.keys(wanted).length ? wanted : true });
    d.stream.getTracks()[0].addEventListener('ended', () => { stop(name); d.error = 'ended'; render(); });
    if (name === 'cam') $('video').srcObject = d.stream;
    else startMeter(d.stream);
    await listDevices(name);
  } catch (error) {
    stop(name);
    const alias = { SecurityError: 'NotAllowedError', OverconstrainedError: 'NotFoundError', AbortError: 'NotReadableError' }[error.name] || error.name;
    d.error = ERRORS[alias] ? alias : 'other';
  }
  d.pending = false;
  render();
}

function startMeter(stream) {
  audio = new AudioContext();
  audio.resume();
  const analyser = audio.createAnalyser();
  analyser.fftSize = 2048;
  audio.createMediaStreamSource(stream).connect(analyser); // not connected to the speakers: no feedback
  const samples = new Float32Array(analyser.fftSize);
  const draw = now => {
    analyser.getFloatTimeDomainData(samples);
    const rms = Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length);
    const level = Math.max(0, Math.min(100, (20 * Math.log10(rms || 1e-8) + 60) / 60 * 100)); // -60 dB … 0 dB
    if (level >= peak || now - peakAt > 1500) { peak = level; peakAt = now; }
    $('level').style.width = level + '%';
    $('peak').style.left = `calc(${peak}% - 2px)`;
    $('level').parentElement.setAttribute('aria-valuenow', Math.round(level));
    const text = peak < 8 ? t('Silence: speak, or check that the microphone is not muted', 'Silenzio: parla, o controlla che il microfono non sia disattivato')
      : peak > 95 ? t('Very loud: the sound may be distorted', 'Volume molto alto: l’audio potrebbe distorcere')
      : t('The microphone picks up sound', 'Il microfono rileva il suono');
    if ($('micInfo').textContent !== text) $('micInfo').textContent = text;
    frame = requestAnimationFrame(draw);
  };
  frame = requestAnimationFrame(draw);
}

$('record').addEventListener('click', () => {
  const stream = devices.mic.stream;
  if (!stream || recorder?.state === 'recording') return;
  const chunks = [];
  const current = recorder = new MediaRecorder(stream);
  current.ondataavailable = e => chunks.push(e.data);
  current.onstop = () => {
    URL.revokeObjectURL(recordingUrl);
    recordingUrl = URL.createObjectURL(new Blob(chunks, { type: current.mimeType }));
    $('playback').src = recordingUrl;
    $('playback').hidden = false;
    render();
  };
  current.start();
  setTimeout(() => current.state === 'recording' && current.stop(), 5000);
  render();
});

function render() {
  for (const [name, d] of Object.entries(devices)) {
    $(name + 'Start').textContent = d.pending ? t('Waiting for permission…', 'In attesa del permesso…')
      : d.stream ? t('Stop', 'Ferma')
      : name === 'cam' ? t('Turn on the webcam', 'Attiva la webcam') : t('Turn on the microphone', 'Attiva il microfono');
    $(name + 'Start').disabled = d.pending;
    $(name + 'Error').textContent = d.error ? t(...ERRORS[d.error]) : '';
    if (!d.stream) $(name + 'Select').hidden = true;
  }
  const cam = !!devices.cam.stream, mic = !!devices.mic.stream;
  $('video').hidden = $('mirrorBox').hidden = !cam;
  $('video').classList.toggle('mirror', $('mirror').checked);
  if (!cam) $('camInfo').textContent = '';
  else renderCamInfo();
  $('micPanel').hidden = $('record').hidden = !mic;
  const recording = recorder?.state === 'recording';
  $('record').textContent = recording ? t('Recording…', 'Registrazione…') : t('Record 5 seconds', 'Registra 5 secondi');
  $('record').disabled = recording;
  renderScreenInfo();
}

function renderCamInfo() {
  const { videoWidth: w, videoHeight: h } = $('video');
  const rate = devices.cam.stream?.getVideoTracks()[0].getSettings().frameRate;
  $('camInfo').textContent = w ? `${w} × ${h}` + (rate ? ` · ${Math.round(rate)} fps` : '') : '';
}

['cam', 'mic'].forEach(name => {
  $(name + 'Start').addEventListener('click', () => devices[name].stream ? stop(name) : start(name));
  $(name + 'Select').addEventListener('change', e => start(name, e.target.value));
});
$('video').addEventListener('resize', () => { if (devices.cam.stream) renderCamInfo(); });
$('mirror').addEventListener('change', render);
window.addEventListener('pagehide', () => { stop('cam'); stop('mic'); });

render();
new MutationObserver(render).observe(document.documentElement, { attributeFilter: ['lang'] });

const obs = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('visible')), { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
