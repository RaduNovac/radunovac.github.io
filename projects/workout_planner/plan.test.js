// Run with: node --test projects/workout_planner/plan.test.js
const test = require('node:test');
const assert = require('node:assert');
const P = require('./plan.js');
const C = require('./catalog.js');
const byId = Object.fromEntries(C.map(x => [x.id, x]));
const base = { days: 3, muscles: P.MUSCLES, goal: 'hypertrophy', level: 'intermediate', duration: 90, equipment: P.EQUIPMENT, seed: 7 };

test('catalogue is consistent', () => {
  assert.strictEqual(new Set(C.map(x => x.id)).size, C.length);
  for (const x of C) {
    assert.ok(P.MUSCLES.includes(x.muscle) && P.EQUIPMENT.includes(x.equipment), x.id);
    assert.ok([1, 2, 3].includes(x.level) && x.q && x.name.every(Boolean) && x.cue.every(Boolean), x.id);
  }
});

test('every combination respects the choices', () => {
  const subsets = [P.MUSCLES, ['chest'], ['abs'], ['chest', 'back'], ['quads', 'hamstrings', 'glutes', 'calves'], ['biceps', 'triceps', 'shoulders']];
  const gear = [P.EQUIPMENT, ['bodyweight'], ['dumbbell'], ['machine', 'cable'], ['barbell']];
  let plans = 0;
  for (const days of [2, 3, 4, 5, 6]) for (const muscles of subsets) for (const equipment of gear)
    for (const goal of P.GOALS) for (const level of P.LEVELS) for (const duration of P.DURATIONS) {
      const s = { days, muscles, equipment, goal, level, duration, seed: plans++ };
      const plan = P.generate(s);
      assert.ok(plan.days.length <= days);
      const times = {};
      for (const day of plan.days) {
        assert.ok(day.exercises.length);
        assert.strictEqual(new Set(day.exercises.map(x => x.id)).size, day.exercises.length);
        new Set(day.exercises.map(x => byId[x.id].muscle)).forEach(m => { times[m] = (times[m] || 0) + 1; });
        for (const x of day.exercises) {
          const c = byId[x.id];
          assert.ok(muscles.includes(c.muscle) && equipment.includes(c.equipment) && c.level <= P.LEVELS.indexOf(level) + 1, x.id);
          assert.ok(x.sets >= 2 && x.sets <= 4 && x.rest > 0 && x.reps);
        }
        if (day.minutes > duration) assert.ok(plan.warnings.some(w => w.code === 'time'));
      }
      assert.ok(Object.values(times).every(n => n <= 3));
      // every selected muscle is trained, unless a warning says there is no exercise for it
      for (const m of muscles) assert.ok(times[m] || plan.warnings.some(w => w.code === 'noExercise' && w.muscle === m), m);
    }
});

test('each muscle at least twice a week with a complete selection', () => {
  for (const days of [2, 3, 4, 5, 6]) {
    const plan = P.generate({ ...base, days });
    assert.strictEqual(plan.days.length, days);
    for (const m of P.MUSCLES)
      assert.ok(plan.days.filter(d => d.exercises.some(x => byId[x.id].muscle === m)).length >= 2, `${days} days, ${m}`);
  }
});

test('weekly volume is close to the target when there is time', () => {
  const sets = P.weeklySets(P.generate({ ...base, days: 4 }));
  for (const m of ['chest', 'back', 'quads', 'hamstrings', 'glutes', 'shoulders']) assert.ok(sets[m] >= 10 && sets[m] <= 14, `${m} ${sets[m]}`);
});

test('same seed same plan, different seed different plan', () => {
  assert.deepStrictEqual(P.generate(base), P.generate(base));
  assert.notDeepStrictEqual(P.generate(base).days, P.generate({ ...base, seed: 8 }).days);
});

test('goal changes reps and rest; strength rests longer', () => {
  const rest = goal => Math.max(...P.generate({ ...base, goal }).days[0].exercises.map(x => x.rest));
  assert.ok(rest('strength') > rest('hypertrophy') && rest('hypertrophy') > rest('endurance'));
});

test('replacing an exercise keeps muscle and sets and refuses invalid ids', () => {
  const plan = P.generate(base);
  const old = { ...plan.days[0].exercises[0] };
  const other = P.alternatives(plan, 0, 0)[0];
  assert.ok(P.replace(plan, 0, 0, other.id));
  assert.strictEqual(plan.days[0].exercises[0].sets, old.sets);
  assert.strictEqual(byId[other.id].muscle, byId[old.id].muscle);
  assert.strictEqual(P.replace(plan, 0, 0, 'nope'), false);
});

test('bad input is normalised, empty selection gives no days', () => {
  assert.deepStrictEqual(P.generate({}).days, []);
  assert.deepStrictEqual(P.generate({ days: 99, muscles: 'x', seed: -1 }).settings.days, 3);
});

test('warnings for imbalance and missing equipment', () => {
  const w = P.generate({ ...base, muscles: ['chest', 'calves'], equipment: ['barbell'] }).warnings.map(x => x.code);
  assert.ok(w.includes('balance') && w.includes('noExercise'));
});

test('the same exercise is not repeated while others are unused', () => {
  for (let seed = 0; seed < 50; seed++) {
    const plan = P.generate({ ...base, level: 'beginner', duration: 90, muscles: ['hamstrings'], seed });
    const ids = plan.days.map(d => d.exercises[0].id);
    assert.strictEqual(new Set(ids).size, ids.length, ids.join());
  }
});

test('every exercise of a muscle with zones belongs to exactly one zone', () => {
  for (const [muscle, zones] of Object.entries(P.ZONES)) {
    const ids = Object.values(zones).flat();
    assert.strictEqual(new Set(ids).size, ids.length);
    assert.deepStrictEqual([...ids].sort(), C.filter(x => x.muscle === muscle).map(x => x.id).sort(), muscle);
  }
});

test('targeted zones are respected, and all chosen zones are trained', () => {
  for (let seed = 0; seed < 100; seed++) {
    for (const [muscle, zones] of Object.entries(P.ZONES)) for (const zone of Object.keys(zones)) {
      const plan = P.generate({ ...base, seed, muscles: [muscle], zones: [`${muscle}:${zone}`] });
      plan.days.forEach(d => d.exercises.forEach(x => assert.ok(zones[zone].includes(x.id), `${zone} ${x.id}`)));
    }
    const plan = P.generate({ ...base, days: 3, seed, muscles: ['shoulders'], zones: ['shoulders:side', 'shoulders:rear'] });
    const ids = plan.days.flatMap(d => d.exercises.map(x => x.id));
    for (const zone of ['side', 'rear']) assert.ok(ids.some(id => P.ZONES.shoulders[zone].includes(id)), `${seed} ${zone}`);
  }
});

test('a zone that cannot be trained falls back to the whole muscle with a warning', () => {
  const plan = P.generate({ ...base, muscles: ['shoulders'], zones: ['shoulders:side'], equipment: ['barbell'] });
  assert.ok(plan.days.length && plan.warnings.some(w => w.code === 'noZone' && w.zone === 'side'));
  assert.deepStrictEqual(P.normalize({ zones: ['x:y', 'chest:upper'] }).zones, ['chest:upper']);
});

test('with several zones none is left out when there is room for all', () => {
  for (const days of [2, 3, 4, 5, 6]) for (const level of P.LEVELS) for (const duration of P.DURATIONS)
    for (const [muscle, zones] of Object.entries(P.ZONES)) for (let seed = 1; seed <= 20; seed++) {
      const keys = Object.keys(zones).filter(k => C.some(c => zones[k].includes(c.id) && c.level <= P.LEVELS.indexOf(level) + 1));
      const plan = P.generate({ ...base, days, level, duration, seed, zones: keys.map(k => `${muscle}:${k}`) });
      const ids = plan.days.flatMap(d => d.exercises.map(x => x.id)).filter(id => byId[id].muscle === muscle);
      if (ids.length >= keys.length) for (const k of keys) assert.ok(ids.some(id => zones[k].includes(id)), `${muscle}:${k} ${days}d ${level} ${duration}min seed ${seed}`);
      for (const d of plan.days) assert.strictEqual(new Set(d.exercises.map(x => x.id)).size, d.exercises.length);
    }
});
