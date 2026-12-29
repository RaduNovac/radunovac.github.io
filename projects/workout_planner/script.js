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

const ZONE_LABELS = {
  upper: ['Upper', 'Alto'], mid: ['Middle', 'Medio'], lower: ['Lower', 'Basso'], lats: ['Lats (width)', 'Dorsali (ampiezza)'],
  front: ['Front', 'Anteriori'], side: ['Side', 'Laterali'], rear: ['Rear', 'Posteriori']
};
const zoneLabel = (muscle, zone) => muscle === 'back' && zone === 'mid' ? ['Mid back (thickness)', 'Centro schiena (spessore)'] : ZONE_LABELS[zone];

// Line icons for the equipment (32 × 32)
const ICONS = {
  barbell: '<path d="M2 16h28M7 8v16M11 11v10M25 8v16M21 11v10"/>',
  dumbbell: '<path d="M11 16h10M7 9v14M11 11v10M25 9v14M21 11v10M3 13v6M29 13v6"/>',
  machine: '<path d="M6 29V3h16v4M3 29h26M16 7v6M22 7v13h-4M10 13h12M10 17h12M10 21h12"/>',
  cable: '<circle cx="21" cy="8" r="4"/><path d="M27 2v27M27 8h-2M17 8v13M13 27l4-6 4 6z"/>',
  bodyweight: '<circle cx="16" cy="6" r="3.5"/><path d="M4 9l7 5h10l7-5M16 14v7M16 21l-6 9M16 21l6 9"/>'
};

// Front and back figure: the left half of each muscle, mirrored for the right one
const BODY = '<circle class="skin" cx="100" cy="30" r="21"/>'
  + '<path class="skin" d="M91 48h18v14l30 9q13 5 15 22l8 40 12 62 4 26q-3 11-11 6l-9-30-17-58-6-25-4 42 8 34q3 40-6 76l-4 26q3 30-4 56l-2 24 7 9q-4 6-18 3l-3-40-2-50-6-46h-4l-6 46-2 50-3 40q-14 3-18-3l7-9-2-24q-7-26-4-56l-4-26q-9-36-6-76l8-34-4-42-6 25-17 58-9 30q-8 5-11-6l4-26 12-62 8-40q2-17 15-22l30-9z"/>';
const SHAPES = {
  front: {
    shoulders: 'M70 72q-20 2-23 26l1 10q14-3 22-16l8-16z',
    chest: 'M98 80q-18-6-28 6-7 12-3 24 8 11 22 8 8-3 9-12z',
    biceps: 'M50 110q-10 12-10 32l2 14q10 2 14-14l4-22q-3-10-10-10z',
    abs: 'M84 124h14v17H84zM84 144h14v17H84zM85 164h13v17H85zM87 184h11v18q-10-4-11-18z',
    quads: 'M72 218q-9 34-3 68l8 24q11 6 15-4l5-44-1-32q-12-2-24-12z'
  },
  back: {
    back: 'M99 62l-13 12-16 8q4 12 1 22 1 36 16 58l12 12z',
    shoulders: 'M68 74q-18 4-21 25l1 9q14-2 21-15l5-14z',
    triceps: 'M48 108q-10 12-10 34l3 16q11 0 14-18l2-24q-3-9-9-8z',
    glutes: 'M98 192q-20-6-28 12-6 18 6 30 12 8 22-2z',
    hamstrings: 'M71 238q-5 30 2 60l6 14q12 4 15-8l4-44v-20q-13 10-27-2z',
    calves: 'M76 318q-10 22-4 44l8 18q8 2 10-12l3-30q-6-24-17-20z'
  }
};

const figure = view => `<svg viewBox="0 0 200 440" class="figure">${BODY}${Object.entries(SHAPES[view]).map(([muscle, d]) =>
  `<g class="muscle" data-muscle="${muscle}" role="checkbox"><path d="${d}"/><path d="${d}" transform="matrix(-1 0 0 1 200 0)"/></g>`).join('')}</svg>`;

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
  muscles: [...Planner.MUSCLES], equipment: [...Planner.EQUIPMENT], zones: []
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
      const gear = name === 'equipment';
      const label = el('label', undefined, gear ? 'gear' : 'pill'), box = el('input');
      box.type = 'checkbox';
      box.value = value;
      box.addEventListener('change', () => toggle(name, value, box.checked));
      const text = el('span', tr(LABELS[gear ? 'equipment' : 'muscle'][value]));
      if (gear) text.insertAdjacentHTML('afterbegin', `<svg viewBox="0 0 32 32" aria-hidden="true">${ICONS[value]}</svg>`);
      label.append(box, text);
      return label;
    }));
  }
  const names = { front: t('Front', 'Fronte'), back: t('Back', 'Retro') };
  $('body').replaceChildren(...['front', 'back'].map(view => {
    const box = el('figure');
    box.innerHTML = figure(view);
    box.append(el('figcaption', names[view]));
    box.querySelectorAll('.muscle').forEach(part => {
      const muscle = part.dataset.muscle, label = tr(LABELS.muscle[muscle]);
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'title');
      title.textContent = label;
      part.prepend(title);
      part.setAttribute('aria-label', label);
      // Shoulders are on both figures: one stop is enough for the keyboard
      part.setAttribute('tabindex', view === 'back' && muscle === 'shoulders' ? '-1' : '0');
      const flip = () => toggle('muscles', muscle, !form.muscles.includes(muscle));
      part.addEventListener('click', flip);
      part.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } });
    });
    return box;
  }));
  updateSelection();
}

function toggle(name, value, on) {
  form[name] = (name === 'muscles' ? Planner.MUSCLES : Planner.EQUIPMENT).filter(x => x === value ? on : form[name].includes(x));
  updateSelection();
}

// Figure, lists, targeted zones and the summary on the button all follow the form
function updateSelection() {
  for (const name of ['muscles', 'equipment']) $(name).querySelectorAll('input').forEach(box => { box.checked = form[name].includes(box.value); });
  $('body').querySelectorAll('.muscle').forEach(part => part.setAttribute('aria-checked', String(form.muscles.includes(part.dataset.muscle))));

  const rows = form.muscles.filter(m => Planner.ZONES[m]).map(muscle => {
    const row = el('div', undefined, 'zone');
    row.append(el('strong', tr(LABELS.muscle[muscle])));
    const chosen = () => form.zones.filter(z => z.startsWith(muscle + ':'));
    const button = (label, pressed, key, action) => {
      const b = el('button', label);
      b.type = 'button';
      b.dataset.zone = key;
      b.setAttribute('aria-pressed', String(pressed));
      b.addEventListener('click', () => {
        action();
        updateSelection();
        $('zones').querySelector(`[data-zone="${key}"]`)?.focus();
      });
      return b;
    };
    row.append(button(t('All', 'Tutto'), !chosen().length, `${muscle}:all`, () => { form.zones = form.zones.filter(z => !z.startsWith(muscle + ':')); }));
    Object.keys(Planner.ZONES[muscle]).forEach(zone => {
      const key = `${muscle}:${zone}`;
      row.append(button(tr(zoneLabel(muscle, zone)), form.zones.includes(key), key, () => {
        form.zones = form.zones.includes(key) ? form.zones.filter(z => z !== key) : [...form.zones, key];
      }));
    });
    return row;
  });
  $('zones').replaceChildren(...rows);
  $('zonesTitle').hidden = !rows.length;

  const count = (n, one, many) => `${n} ${n === 1 ? t(...one) : t(...many)}`;
  $('generateSummary').textContent = [
    count(form.days, ['day', 'giorno'], ['days', 'giorni']),
    count(form.muscles.length, ['muscle', 'muscolo'], ['muscles', 'muscoli']),
    `${form.duration} min`
  ].join(' · ');
}

['days', 'goal', 'level', 'duration'].forEach(name => $(name).addEventListener('change', e => {
  form[name] = name === 'days' || name === 'duration' ? Number(e.target.value) : e.target.value;
  updateSelection();
}));
document.querySelectorAll('[data-preset]').forEach(button => button.addEventListener('click', () => {
  const upper = ['chest', 'back', 'shoulders', 'biceps', 'triceps'];
  form.muscles = Planner.MUSCLES.filter(m => ({ all: true, upper: upper.includes(m), lower: !upper.includes(m), none: false })[button.dataset.preset]);
  updateSelection();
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
  plan = Planner.generate({ ...form, zones: form.zones.filter(z => form.muscles.includes(z.split(':')[0])), seed });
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
  noZone: () => t(`${LABELS.muscle[w.muscle]?.[0]}, ${zoneLabel(w.muscle, w.zone)?.[0].toLowerCase()}: no exercise with this equipment and level.`, `${LABELS.muscle[w.muscle]?.[1]}, ${zoneLabel(w.muscle, w.zone)?.[1].toLowerCase()}: nessun esercizio con questa attrezzatura e questo livello.`),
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
