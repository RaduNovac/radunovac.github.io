// Workout plan generator (no DOM: also used by the tests)
(root => {
  const catalog = typeof module !== 'undefined' ? require('./catalog.js') : root.CATALOG;
  const MUSCLES = ['chest', 'back', 'quads', 'hamstrings', 'glutes', 'shoulders', 'biceps', 'triceps', 'calves', 'abs'];
  const SMALL = ['biceps', 'triceps', 'calves', 'abs'];
  // More targeted choices inside some muscles
  const ZONES = {
    chest: { upper: ['incline-bb', 'incline-db', 'incline-machine'], mid: ['bench', 'chest-press', 'pushup', 'db-fly', 'cable-cross'], lower: ['dip', 'decline-db'] },
    back: { lats: ['pulldown', 'pullup', 'straight-pull'], mid: ['inverted-row', 'bb-row', 'db-row', 'seated-row', 'machine-row'] },
    shoulders: { front: ['ohp', 'db-press', 'machine-press', 'pike'], side: ['lateral', 'cable-lateral'], rear: ['rear-fly', 'rear-machine'] }
  };
  const ZONE_KEYS = Object.entries(ZONES).flatMap(([m, z]) => Object.keys(z).map(key => `${m}:${key}`));
  const EQUIPMENT = ['barbell', 'dumbbell', 'machine', 'cable', 'bodyweight'];
  const GOALS = ['strength', 'hypertrophy', 'endurance', 'general'];
  const LEVELS = ['beginner', 'intermediate', 'advanced'];
  const DURATIONS = [30, 45, 60, 75, 90];
  const SPLITS = {
    full: MUSCLES,
    upper: ['chest', 'back', 'shoulders', 'biceps', 'triceps'],
    lower: ['quads', 'hamstrings', 'glutes', 'calves', 'abs'],
    push: ['chest', 'shoulders', 'triceps'],
    pull: ['back', 'biceps', 'abs'],
    legs: ['quads', 'hamstrings', 'glutes', 'calves']
  };
  const WEEK = {
    2: ['full', 'full'], 3: ['full', 'full', 'full'], 4: ['upper', 'lower', 'upper', 'lower'],
    5: ['push', 'pull', 'legs', 'upper', 'lower'], 6: ['push', 'pull', 'legs', 'push', 'pull', 'legs']
  };
  // [sets per muscle per week, reps, rest in seconds, repetitions left in reserve]
  const WEEKLY = { beginner: 8, intermediate: 11, advanced: 14 };
  const SCHEME = {
    strength: { compound: ['4–6', 180, 2], isolation: ['8–10', 90, 2], load: '80–85%' },
    hypertrophy: { compound: ['6–10', 120, 2], isolation: ['10–15', 75, 1], load: '65–80%' },
    endurance: { compound: ['15–20', 60, 2], isolation: ['15–25', 45, 2], load: '40–60%' },
    general: { compound: ['8–12', 90, 3], isolation: ['10–15', 60, 2], load: '60–70%' }
  };
  const WARMUP_MINUTES = 8;

  function random(seed) { // mulberry32: the same seed always gives the same plan
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let x = Math.imul(a ^ (a >>> 15), 1 | a);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  function normalize(s = {}) {
    const pick = (value, list, fallback) => list.includes(value) ? value : fallback;
    const only = (values, list) => list.filter(x => Array.isArray(values) && values.includes(x));
    return {
      days: pick(s.days, [2, 3, 4, 5, 6], 3),
      muscles: only(s.muscles, MUSCLES),
      goal: pick(s.goal, GOALS, 'hypertrophy'),
      level: pick(s.level, LEVELS, 'beginner'),
      duration: pick(s.duration, DURATIONS, 60),
      equipment: only(s.equipment, EQUIPMENT),
      zones: only(s.zones, ZONE_KEYS),
      seed: Number.isInteger(s.seed) && s.seed >= 0 && s.seed < 2 ** 32 ? s.seed : 1
    };
  }

  const usable = (muscle, s) => catalog.filter(x => x.muscle === muscle && s.equipment.includes(x.equipment)
    && x.level <= LEVELS.indexOf(s.level) + 1);
  const chosenZones = (muscle, s) => s.zones.filter(z => z.startsWith(muscle + ':')).map(z => z.split(':')[1]);
  const zoneOf = x => Object.keys(ZONES[x.muscle] || {}).find(z => ZONES[x.muscle][z].includes(x.id));
  // The chosen zones only; the whole muscle if none of them can be trained with these choices
  function available(muscle, s) {
    const all = usable(muscle, s), zones = chosenZones(muscle, s);
    const targeted = all.filter(x => zones.includes(zoneOf(x)));
    return targeted.length ? targeted : all;
  }

  function schedule(s, warnings) {
    let sessions = WEEK[s.days]
      .map(type => ({ type, muscles: SPLITS[type].filter(m => s.muscles.includes(m)) }))
      .filter(x => x.muscles.length);
    // A narrow selection fills only some of the templates: repeat those
    const filled = sessions.length;
    for (let i = 0; filled && sessions.length < s.days; i++) sessions.push({ ...sessions[i % filled], muscles: [...sessions[i % filled].muscles] });
    // No muscle more than three times a week
    const count = {};
    sessions.forEach(x => { x.muscles = x.muscles.filter(m => (count[m] = (count[m] || 0) + 1) <= 3); });
    sessions = sessions.filter(x => x.muscles.length);
    if (sessions.length < s.days) warnings.push({ code: 'fewerDays', days: sessions.length });
    return sessions;
  }

  const exerciseSeconds = x => x.sets * ((x.reps.startsWith('1') || x.reps.startsWith('2') ? 50 : 40) + x.rest) + 60;
  const sessionMinutes = list => Math.round(WARMUP_MINUTES + list.reduce((t, x) => t + exerciseSeconds(x), 0) / 60);

  function prescribe(exercise, s) {
    const [reps, rest, rir] = SCHEME[s.goal][exercise.compound ? 'compound' : 'isolation'];
    const timed = exercise.id === 'plank';
    return {
      id: exercise.id,
      reps: timed ? '30–45 s' : exercise.equipment === 'bodyweight' ? 'max' : reps,
      rest: timed ? 60 : rest,
      rir: timed ? null : s.level === 'beginner' ? Math.max(rir, 2) : rir,
      load: exercise.compound && exercise.equipment !== 'bodyweight' ? SCHEME[s.goal].load : null
    };
  }

  // Bring a session within the time: fewer sets first, then fewer exercises (never a whole muscle)
  function fit(list, duration) {
    const muscleOf = x => catalog.find(c => c.id === x.id).muscle;
    while (sessionMinutes(list) > duration) {
      const most = Math.max(...list.map(x => x.sets));
      if (most > 2) { [...list].reverse().find(x => x.sets === most).sets--; continue; }
      const extra = [...list].reverse().find(x => list.filter(y => muscleOf(y) === muscleOf(x)).length > 1);
      if (!extra) break;
      list.splice(list.indexOf(extra), 1);
    }
  }

  // Still too long: a muscle trained three times a week can skip one of those days
  function spread(days, duration) {
    const muscleOf = x => catalog.find(c => c.id === x.id).muscle;
    const frequency = m => days.filter(d => d.exercises.some(x => muscleOf(x) === m)).length;
    for (let changed = true; changed;) {
      changed = false;
      for (const day of days) {
        if (sessionMinutes(day.exercises) <= duration) continue;
        const extra = [...day.exercises].reverse().find(x => frequency(muscleOf(x)) > 2);
        if (!extra) continue;
        day.exercises.splice(day.exercises.indexOf(extra), 1);
        changed = true;
      }
    }
  }

  // With several zones chosen in a muscle, swap repeated ones until none is left out
  function cover(days, muscles, s) {
    const info = x => catalog.find(c => c.id === x.id);
    for (const m of muscles) {
      const zones = chosenZones(m, s).filter(z => usable(m, s).some(x => zoneOf(x) === z));
      if (zones.length < 2) continue;
      for (const zone of zones) {
        const slots = days.flatMap(d => d.exercises.map((x, i) => ({ d, i, x: info(x) }))).filter(slot => slot.x.muscle === m);
        if (slots.some(slot => zoneOf(slot.x) === zone)) continue;
        const spare = slots.filter(slot => slots.filter(o => zoneOf(o.x) === zoneOf(slot.x)).length > 1).reverse();
        const pool = available(m, s).filter(x => zoneOf(x) === zone);
        for (const slot of spare) {
          const free = pool.filter(x => !slot.d.exercises.some(e => e.id === x.id));
          const exercise = free.find(x => x.compound === slot.x.compound) || free[0];
          if (!exercise) continue;
          const list = slot.d.exercises;
          list[slot.i] = { ...prescribe(exercise, s), sets: list[slot.i].sets };
          while (sessionMinutes(list) > s.duration && list.some(x => x.sets > 2)) {
            [...list].reverse().find(x => x.sets === Math.max(...list.map(y => y.sets))).sets--;
          }
          break;
        }
      }
    }
  }

  function generate(settings) {
    const s = normalize(settings);
    const warnings = [];
    const next = random(s.seed);
    const muscles = s.muscles.filter(m => {
      const ok = available(m, s).length > 0;
      if (!ok) warnings.push({ code: 'noExercise', muscle: m });
      return ok;
    });
    for (const m of muscles) {
      for (const zone of chosenZones(m, s)) if (!usable(m, s).some(x => zoneOf(x) === zone)) warnings.push({ code: 'noZone', muscle: m, zone });
    }
    const sessions = muscles.length ? schedule({ ...s, muscles }, warnings) : [];

    // Each muscle goes through its shuffled exercises, so that different days get different ones
    const queues = {};
    for (const m of muscles) {
      const shuffled = available(m, s).map(x => [next(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      // With several chosen zones, take them in turn so that none is left behind
      if (chosenZones(m, s).length > 1) {
        const rank = new Map(), seen = {};
        shuffled.forEach(x => { seen[zoneOf(x)] = (seen[zoneOf(x)] || 0) + 1; rank.set(x, seen[zoneOf(x)]); });
        shuffled.sort((a, b) => rank.get(a) - rank.get(b));
      }
      // Both lists go through all the exercises, starting from their own kind
      const compound = shuffled.filter(x => x.compound), isolation = shuffled.filter(x => !x.compound);
      queues[m] = { compound: [...compound, ...isolation], isolation: [...isolation, ...compound], used: { compound: 0, isolation: 0 } };
    }
    const take = (m, kind) => {
      const q = queues[m];
      return q[kind][q.used[kind]++ % q[kind].length];
    };

    const days = sessions.map(session => {
      const chosen = [];
      for (const m of session.muscles) {
        const frequency = sessions.filter(x => x.muscles.includes(m)).length;
        const weekly = WEEKLY[s.level] * (SMALL.includes(m) ? 0.7 : 1);
        const sets = Math.min(8, Math.max(2, Math.round(weekly / frequency)));
        const count = sets >= 5 ? 2 : 1;
        for (let i = 0; i < count; i++) {
          const exercise = take(m, i === 0 && !SMALL.includes(m) ? 'compound' : 'isolation');
          if (chosen.some(x => x.id === exercise.id)) continue;
          chosen.push({ ...prescribe(exercise, s), sets: Math.min(4, Math.ceil(sets / count)) });
        }
      }
      // Multi-joint exercises first, abs last
      const rank = x => { const c = catalog.find(e => e.id === x.id); return c.muscle === 'abs' ? 3 : c.compound ? (SMALL.includes(c.muscle) ? 1 : 0) : 2; };
      chosen.sort((a, b) => rank(a) - rank(b));
      fit(chosen, s.duration);
      return { type: session.type, exercises: chosen };
    });
    spread(days, s.duration);
    cover(days, muscles, s);
    days.forEach(d => { d.minutes = sessionMinutes(d.exercises); });

    if (days.some(d => d.minutes > s.duration)) warnings.push({ code: 'time' });
    const has = m => muscles.includes(m);
    for (const [a, b] of [['chest', 'back'], ['quads', 'hamstrings'], ['biceps', 'triceps']]) {
      if (has(a) !== has(b)) warnings.push({ code: 'balance', has: has(a) ? a : b, missing: has(a) ? b : a });
    }
    return { settings: s, days, warnings };
  }

  // Other exercises that can take the place of one in the plan (same muscle, same equipment rules)
  function alternatives(plan, day, index) {
    const current = catalog.find(x => x.id === plan.days[day].exercises[index].id);
    const inDay = plan.days[day].exercises.map(x => x.id);
    return available(current.muscle, plan.settings).filter(x => !inDay.includes(x.id));
  }

  function replace(plan, day, index, id) {
    const exercise = alternatives(plan, day, index).find(x => x.id === id);
    if (!exercise) return false;
    const list = plan.days[day].exercises;
    list[index] = { ...prescribe(exercise, plan.settings), sets: list[index].sets };
    plan.days[day].minutes = sessionMinutes(list);
    return true;
  }

  function weeklySets(plan) {
    const total = {};
    plan.days.forEach(d => d.exercises.forEach(x => {
      const m = catalog.find(c => c.id === x.id).muscle;
      total[m] = (total[m] || 0) + x.sets;
    }));
    return total;
  }

  const api = { MUSCLES, ZONES, EQUIPMENT, GOALS, LEVELS, DURATIONS, normalize, generate, alternatives, replace, weeklySets };
  if (typeof module !== 'undefined') module.exports = api;
  else root.Planner = api;
})(this);
