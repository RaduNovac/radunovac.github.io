const $ = id => document.getElementById(id);
const isIt = () => document.documentElement.lang === 'it';
const t = (en, it) => isIt() ? it : en;
const tr = pair => pair[isIt() ? 1 : 0];
const STORE = 'workoutPlan';
const API = 'https://oss.exercisedb.dev/api/v1/exercises';
const byId = Object.fromEntries(CATALOG.map(x => [x.id, x]));

const LABELS = {
  muscle: { chest: ['Chest', 'Petto'], back: ['Back', 'Schiena'], quads: ['Quadriceps', 'Quadricipiti'], hamstrings: ['Hamstrings', 'Femorali'],
    glutes: ['Glutes', 'Glutei'], shoulders: ['Shoulders', 'Spalle'], biceps: ['Biceps', 'Bicipiti'], triceps: ['Triceps', 'Tricipiti'], calves: ['Calves', 'Polpacci'], abs: ['Abs', 'Addominali'] },
  equipment: { barbell: ['Barbell', 'Bilanciere'], dumbbell: ['Dumbbells', 'Manubri'], machine: ['Machines', 'Macchine'], cable: ['Cables', 'Cavi'], bodyweight: ['Bodyweight', 'Corpo libero'] },
  goal: { strength: ['Strength', 'Forza'], hypertrophy: ['Muscle growth', 'Massa muscolare'], endurance: ['Endurance', 'Resistenza'], general: ['General fitness', 'Forma generale'] },
  level: { beginner: ['Beginner', 'Principiante'], intermediate: ['Intermediate', 'Intermedio'], advanced: ['Advanced', 'Avanzato'] },
  type: { full: ['Full body', 'Full body'], upper: ['Upper body', 'Parte superiore'], lower: ['Lower body', 'Parte inferiore'], push: ['Push', 'Spinta'], pull: ['Pull', 'Trazione'], legs: ['Legs', 'Gambe'] }
};

const NOTES = [
  [['Warm-up', 'Riscaldamento'], ['5 minutes of easy cardio, then 1–2 light sets of the first exercise for each muscle.', '5 minuti di cardio leggero, poi 1–2 serie leggere del primo esercizio di ogni muscolo.']],
  [['Progression', 'Progressione'], ['When you reach the top of the rep range in every set, add a little weight and start again from the bottom.', 'Quando arrivi al massimo delle ripetizioni in tutte le serie, aumenta di poco il carico e riparti dal minimo.']],
  [['Reps in reserve', 'Ripetizioni di riserva'], ['How many more reps you could still do with good form when you stop the set.', 'Quante ripetizioni potresti ancora fare con buona tecnica quando chiudi la serie.']],
  [['Cool-down', 'Defaticamento'], ['A few minutes of walking and gentle stretching.', 'Qualche minuto di camminata e stretching leggero.']],
  [['Please note', 'Attenzione'], ['This plan is a general guide, not medical advice. With pain or health problems ask a doctor or a qualified trainer.', 'La scheda è indicativa e non è un parere medico. In caso di dolori o problemi di salute chiedi a un medico o a un istruttore qualificato.']]
];

let plan = null;
let swaps = {}; // "day-index" → exercise id chosen by hand

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/* ── Form ── */
const form = {
  days: 3, goal: 'hypertrophy', level: 'beginner', duration: 60,
  muscles: [...Planner.MUSCLES], equipment: [...Planner.EQUIPMENT]
};

function renderForm() {
  const selects = {
    days: [2, 3, 4, 5, 6].map(n => [n, t(`${n} days a week`, `${n} giorni a settimana`)]),
    goal: Planner.GOALS.map(g => [g, tr(LABELS.goal[g])]),
    level: Planner.LEVELS.map(l => [l, tr(LABELS.level[l])]),
    duration: Planner.DURATIONS.map(n => [n, `${n} ${t('minutes', 'minuti')}`])
  };
  for (const [name, options] of Object.entries(selects)) {
    $(name).replaceChildren(...options.map(([value, label]) => new Option(label, value)));
    $(name).value = form[name];
  }
  for (const [name, list] of [['muscles', Planner.MUSCLES], ['equipment', Planner.EQUIPMENT]]) {
    $(name).replaceChildren(...list.map(value => {
      const label = el('label', undefined, 'pill'), box = el('input');
      box.type = 'checkbox';
      box.value = value;
      box.checked = form[name].includes(value);
      box.addEventListener('change', () => { form[name] = [...$(name).querySelectorAll('input:checked')].map(x => x.value); });
      label.append(box, el('span', tr(LABELS[name === 'muscles' ? 'muscle' : 'equipment'][value])));
      return label;
    }));
  }
}

['days', 'goal', 'level', 'duration'].forEach(name => $(name).addEventListener('change', e => {
  form[name] = name === 'days' || name === 'duration' ? Number(e.target.value) : e.target.value;
}));
document.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => {
  const upper = ['chest', 'back', 'shoulders', 'biceps', 'triceps'];
  form.muscles = Planner.MUSCLES.filter(m => ({ all: true, upper: upper.includes(m), lower: !upper.includes(m), none: false })[button.dataset.preset]);
  renderForm();
}));

/* ── Plan state: saved in the browser and in the shareable link ── */
function encodeState() {
  return btoa(JSON.stringify({ s: plan.settings, r: swaps })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function restore(code) {
  try {
    const { s, r } = JSON.parse(atob(code.replace(/-/g, '+').replace(/_/g, '/')));
    const restored = Planner.generate(s);
    if (!restored.days.length) return false;
    const applied = {};
    for (const [key, id] of Object.entries(r || {})) {
      const [day, index] = key.split('-').map(Number);
      if (restored.days[day]?.exercises[index] && Planner.replace(restored, day, index, id)) applied[key] = id;
    }
    plan = restored;
    swaps = applied;
    Object.assign(form, plan.settings);
    return true;
  } catch {
    return false;
  }
}

function save() {
  try {
    if (plan?.days.length) localStorage.setItem(STORE, encodeState());
  } catch { /* storage not available: the plan stays on screen */ }
}

function generate() {
  const seed = crypto.getRandomValues(new Uint32Array(1))[0];
  plan = Planner.generate({ ...form, seed });
  swaps = {};
  // A link opened earlier must not come back over the new plan after a reload
  if (location.hash.startsWith('#p=')) history.replaceState(null, '', location.pathname);
  save();
  renderPlan();
}

/* ── Plan ── */
const warningText = w => ({
  noExercise: () => t(`No exercise for ${LABELS.muscle[w.muscle]?.[0].toLowerCase()} with this equipment and level: left out.`, `Nessun esercizio per ${LABELS.muscle[w.muscle]?.[1].toLowerCase()} con questa attrezzatura e questo livello: escluso.`),
  fewerDays: () => t(`With so few muscles, ${w.days} days are enough: more would not leave time to recover.`, `Con così pochi muscoli bastano ${w.days} giorni: di più non lascerebbero recuperare.`),
  time: () => t('Some sessions are longer than the time chosen: add days, choose fewer muscles or allow more time.', 'Alcune sedute superano il tempo scelto: aggiungi giorni, scegli meno muscoli o concedi più tempo.'),
  balance: () => t(`You train ${LABELS.muscle[w.has][0].toLowerCase()} but not ${LABELS.muscle[w.missing][0].toLowerCase()}: consider adding it to keep the body balanced.`, `Alleni ${LABELS.muscle[w.has][1].toLowerCase()} ma non ${LABELS.muscle[w.missing][1].toLowerCase()}: valuta di aggiungerlo per un fisico equilibrato.`)
})[w.code]();

const dayTitle = (day, i) => `${t('Day', 'Giorno')} ${String.fromCharCode(65 + i)} · ${tr(LABELS.type[day.type])} · ${t('about', 'circa')} ${day.minutes} min`;
const repsText = x => x.reps === 'max' ? t('max reps', 'ripetizioni massime') : x.reps;
const facts = x => [
  [t('Sets × reps', 'Serie × ripetizioni'), `${x.sets} × ${repsText(x)}`],
  [t('Rest', 'Recupero'), `${x.rest} s`],
  [t('Reps in reserve', 'Ripetizioni di riserva'), x.rir === null ? '—' : String(x.rir)],
  [t('Load', 'Carico'), x.load ? `${x.load} ${t('of 1RM', 'del massimale')}` : t('by feel', 'a sensazione')]
];
const summary = () => {
  const s = plan.settings;
  return `${tr(LABELS.goal[s.goal])} · ${tr(LABELS.level[s.level])} · ${s.duration} min`;
};
const volume = () => Object.entries(Planner.weeklySets(plan)).map(([m, n]) => `${tr(LABELS.muscle[m])} ${n}`).join(' · ');

function renderPlan() {
  $('planError').textContent = plan && !plan.days.length ? t('Choose at least one muscle and the equipment to train it.', 'Scegli almeno un muscolo e l’attrezzatura per allenarlo.') : '';
  $('output').hidden = !plan?.days.length;
  $('warnings').replaceChildren(...(plan?.warnings || []).map(w => el('li', warningText(w))));
  if ($('output').hidden) return;

  $('summary').textContent = summary();
  $('volume').textContent = t('Sets per week: ', 'Serie a settimana: ') + volume();
  $('days_').replaceChildren(...plan.days.map((day, d) => {
    const card = el('div', undefined, 'sn-card');
    card.append(el('h2', dayTitle(day, d)));
    day.exercises.forEach((x, i) => {
      const info = byId[x.id], row = el('article', undefined, 'exercise');
      const head = el('h3', `${i + 1}. ${tr(info.name)}`);
      const tag = el('small', `${tr(LABELS.muscle[info.muscle])} · ${tr(LABELS.equipment[info.equipment])}`);
      const list = el('dl');
      facts(x).forEach(([label, value]) => {
        const box = el('div');
        box.append(el('dt', label), el('dd', value));
        list.append(box);
      });
      const actions = el('div', undefined, 'sn-actions');
      const show = el('button', t('▶ Animation', '▶ Animazione'));
      show.type = 'button';
      show.addEventListener('click', () => openAnimation(x.id));
      actions.append(show);
      const others = Planner.alternatives(plan, d, i);
      if (others.length) {
        const select = el('select');
        select.setAttribute('aria-label', t('Swap exercise', 'Sostituisci esercizio') + ': ' + tr(info.name));
        select.append(new Option(t('Swap exercise…', 'Sostituisci esercizio…'), ''), ...others.map(o => new Option(tr(o.name), o.id)));
        select.addEventListener('change', () => {
          if (!Planner.replace(plan, d, i, select.value)) return;
          swaps[`${d}-${i}`] = select.value;
          save();
          renderPlan();
        });
        actions.append(select);
      }
      row.append(head, tag, el('p', tr(info.cue)), list, actions);
      card.append(row);
    });
    return card;
  }));
  $('notes').replaceChildren(...NOTES.flatMap(([title, text]) => [el('dt', tr(title)), el('dd', tr(text))]));
}

/* ── Animations: asked to ExerciseDB only when needed, never stored ── */
const found = new Map();
const words = name => new Set(name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' '));
function similarity(a, b) {
  const x = words(a), y = words(b);
  const common = [...x].filter(w => y.has(w)).length;
  return common / (x.size + y.size - common);
}
const safeUrl = url => {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && (u.hostname === 'exercisedb.dev' || u.hostname.endsWith('.exercisedb.dev'));
  } catch { return false; }
};

async function lookup(q) {
  if (found.has(q)) return found.get(q);
  let failure = null;
  for (const url of [`${API}?name=${encodeURIComponent(q)}&limit=25`, `${API}/search?search=${encodeURIComponent(q)}&limit=25`]) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (response.status === 429) throw new Error('busy');
      if (!response.ok) continue;
      const body = await response.json();
      const list = Array.isArray(body) ? body : Array.isArray(body.data) ? body.data : [];
      const best = list
        .filter(x => typeof x?.name === 'string' && safeUrl(x.gifUrl))
        .map(x => ({ name: x.name, gif: x.gifUrl, score: similarity(q, x.name) }))
        .sort((a, b) => b.score - a.score)[0];
      // Better no animation than the animation of another exercise
      if (best && best.score >= 0.6) {
        found.set(q, best);
        return best;
      }
    } catch (error) {
      failure = error;
      if (error.message === 'busy') break;
    }
  }
  if (failure) throw failure;
  return null;
}

let opened = 0;

async function openAnimation(id) {
  const info = byId[id], request = ++opened;
  $('animTitle').textContent = tr(info.name);
  $('animImage').hidden = true;
  $('animImage').removeAttribute('src');
  $('animCue').textContent = tr(info.cue);
  $('animStatus').textContent = t('Loading…', 'Caricamento…');
  $('animation').showModal();
  try {
    const match = await lookup(info.q);
    if (request !== opened) return;
    if (!match) {
      $('animStatus').textContent = t('No animation found for this exercise.', 'Nessuna animazione trovata per questo esercizio.');
      return;
    }
    $('animImage').alt = tr(info.name);
    $('animImage').onload = () => { if (request === opened) $('animStatus').textContent = `ExerciseDB: ${match.name}`; };
    $('animImage').onerror = () => { if (request === opened) { $('animImage').hidden = true; $('animStatus').textContent = t('The animation could not be loaded.', 'Impossibile caricare l’animazione.'); } };
    $('animImage').src = match.gif;
    $('animImage').hidden = false;
  } catch (error) {
    if (request !== opened) return;
    $('animStatus').textContent = error.message === 'busy'
      ? t('Too many requests to ExerciseDB: try again later.', 'Troppe richieste a ExerciseDB: riprova più tardi.')
      : t('ExerciseDB is not reachable right now.', 'ExerciseDB al momento non è raggiungibile.');
  }
}
$('animClose').addEventListener('click', () => $('animation').close());
$('animation').addEventListener('click', e => { if (e.target === $('animation')) $('animation').close(); });

/* ── Export ── */
const fileName = extension => t('workout-plan', 'scheda-allenamento') + '.' + extension;

function download(blob, name) {
  const link = el('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

function planText() {
  const lines = [t('WORKOUT PLAN', 'SCHEDA DI ALLENAMENTO'), summary(), ''];
  plan.days.forEach((day, d) => {
    lines.push(dayTitle(day, d).toUpperCase(), '');
    day.exercises.forEach((x, i) => {
      const info = byId[x.id];
      lines.push(`${i + 1}. ${tr(info.name)} (${tr(LABELS.equipment[info.equipment])})`,
        '   ' + facts(x).map(([label, value]) => `${label}: ${value}`).join(' | '),
        `   ${tr(info.cue)}`,
        `   ${t('Weight used', 'Peso usato')}: ________`, '');
    });
  });
  lines.push(t('Sets per week: ', 'Serie a settimana: ') + volume(), '');
  NOTES.forEach(([title, text]) => lines.push(`${tr(title)}: ${tr(text)}`));
  return lines.join('\r\n') + '\r\n';
}

function planPdf() {
  const doc = new jspdf.jsPDF({ unit: 'mm', format: 'a4' });
  const left = 15, width = 180, bottom = 282;
  let y = 18;
  const write = (text, { size = 10, style = 'normal', color = 30, gap = 1.5, x = left } = {}) => {
    doc.setFont('helvetica', style).setFontSize(size).setTextColor(color);
    const lines = doc.splitTextToSize(text, width - (x - left));
    const height = size * 0.42;
    for (const line of lines) {
      if (y + height > bottom) { doc.addPage(); y = 18; }
      doc.text(line, x, y);
      y += height;
    }
    y += gap;
  };
  const room = needed => { if (y + needed > bottom) { doc.addPage(); y = 18; } };

  write(t('Workout plan', 'Scheda di allenamento'), { size: 20, style: 'bold', gap: 2 });
  write(summary(), { color: 100, gap: 5 });
  plan.days.forEach((day, d) => {
    room(34); // never leave a day title alone at the bottom of a page
    write(dayTitle(day, d), { size: 13, style: 'bold', gap: 1 });
    doc.setDrawColor(194, 107, 71).setLineWidth(0.6).line(left, y - 2, left + width, y - 2);
    y += 3;
    day.exercises.forEach((x, i) => {
      const info = byId[x.id];
      room(22);
      write(`${i + 1}. ${tr(info.name)}  (${tr(LABELS.equipment[info.equipment])})`, { size: 11, style: 'bold', gap: 0.5 });
      write(facts(x).map(([label, value]) => `${label}: ${value}`).join('   |   '), { size: 9, gap: 0.5, x: left + 4 });
      write(tr(info.cue), { size: 9, style: 'italic', color: 100, gap: 0.5, x: left + 4 });
      write(t('Weight used:', 'Peso usato:') + '  ______   ______   ______   ______', { size: 9, color: 100, gap: 3, x: left + 4 });
    });
    y += 3;
  });
  room(20);
  write(t('Sets per week: ', 'Serie a settimana: ') + volume(), { size: 9, gap: 4 });
  NOTES.forEach(([title, text]) => write(`${tr(title)}: ${tr(text)}`, { size: 9, color: 80 }));
  return doc;
}

$('generate').addEventListener('click', () => { generate(); if (plan.days.length) $('output').scrollIntoView(); });
$('regenerate').addEventListener('click', generate);
$('pdf').addEventListener('click', () => planPdf().save(fileName('pdf')));
$('txt').addEventListener('click', () => download(new Blob(['\ufeff' + planText()], { type: 'text/plain;charset=utf-8' }), fileName('txt')));

let copied = null;
$('share').addEventListener('click', async () => {
  const url = `${location.origin}${location.pathname}#p=${encodeState()}`;
  try {
    await navigator.clipboard.writeText(url);
    copied = true;
  } catch {
    history.replaceState(null, '', url);
    copied = false;
  }
  renderStatus();
  setTimeout(() => { copied = null; renderStatus(); }, 4000);
});
function renderStatus() {
  $('status').textContent = copied === null ? '' : copied ? t('Link copied.', 'Link copiato.') : t('Copy the link from the address bar.', 'Copia il link dalla barra degli indirizzi.');
}

/* ── Start ── */
let saved = '';
try { saved = localStorage.getItem(STORE) || ''; } catch { /* storage not available */ }
const shared = location.hash.startsWith('#p=') ? location.hash.slice(3) : '';
if (!(shared && restore(shared)) && saved) restore(saved);

function render() { renderForm(); renderPlan(); renderStatus(); $('animation').close(); }
render();
new MutationObserver(render).observe(document.documentElement, { attributeFilter: ['lang'] });

const obs = new IntersectionObserver(es => es.forEach(e => e.isIntersecting && e.target.classList.add('visible')), { threshold: 0.1 });
document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
