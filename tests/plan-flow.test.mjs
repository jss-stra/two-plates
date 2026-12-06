// The "Plan next week" flow: how many meals -> Surprise me / Search -> lock.
import assert from 'node:assert/strict';
import { defaultState } from '../js/state.js';
import { RECIPES, kindOf } from '../js/data.js';
import { alternatives, searchDishes, surpriseDish, lockedSlots, mixOf, nextWeekStart, rollOverPastWeek, dinnerOn, WEEK_DAYS } from '../js/planner.js';

let n = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { console.error(`✗ ${name}`); throw e; } };
const veg = (s, r) => kindOf(r, s.rules.eggsCountAsVeg) === 'veg';

t('surprise picks an eligible dish that is not already chosen', () => {
  const s = defaultState();
  for (let k = 0; k < 30; k++) {
    const chosen = [RECIPES[0].id, RECIPES[1].id];
    const r = surpriseDish(s, { chosen, total: 5 });
    assert.ok(r, 'a dish');
    assert.ok(!chosen.includes(r.id));
    assert.ok(Number.isFinite(r.protein) && r.protein >= s.rules.minProtein, 'meets the protein floor');
    assert.ok(!s.hidden.includes(r.id));
  }
});

t('filling every spot keeps the chicken/veg split in proportion to Settings', () => {
  const s = defaultState();
  s.rules.chickenDishes = 4; s.rules.vegDishes = 3;
  for (let k = 0; k < 20; k++) {
    const ids = [];
    for (let i = 0; i < 5; i++) ids.push(surpriseDish(s, { chosen: ids, total: 5 }).id);
    assert.equal(new Set(ids).size, 5, 'no repeats');
    const vegCount = ids.filter((id) => veg(s, RECIPES.find((r) => r.id === id))).length;
    assert.equal(vegCount, Math.round((5 * 3) / 7), 'two veg out of five');
  }
});

t('a swap never returns the dish being replaced, and avoid is soft', () => {
  const s = defaultState();
  const first = surpriseDish(s, { total: 1 });
  for (let k = 0; k < 20; k++) assert.notEqual(surpriseDish(s, { total: 1, exclude: [first.id] }).id, first.id);
  // Avoiding everything still returns a dish (avoid is a preference)...
  const all = RECIPES.map((r) => r.id);
  assert.ok(surpriseDish(s, { total: 1, avoid: all }));
  // ...but excluding everything leaves nothing.
  assert.equal(surpriseDish(s, { total: 1, exclude: all }), null);
});

t('locking puts every chosen dish on its own day, locked', () => {
  const s = defaultState();
  const weekOf = nextWeekStart(s.rules.startDay ?? 0, new Date('2026-12-04T10:00:00'));
  const ids = [];
  for (let i = 0; i < 5; i++) ids.push(surpriseDish(s, { chosen: ids, total: 5 }).id);
  const slots = lockedSlots(s, weekOf, ids);
  assert.equal(slots.length, 5);
  assert.deepEqual(new Set(slots.map((x) => x.id)), new Set(ids));
  assert.ok(slots.every((x) => x.locked && Number.isInteger(x.day) && x.day >= 0 && x.day < WEEK_DAYS));
  assert.equal(new Set(slots.map((x) => x.day)).size, 5, 'one dish per day');
  // Changing one dish later keeps the others on their days.
  const again = lockedSlots(s, weekOf, [...ids.slice(0, 4), surpriseDish(s, { chosen: ids, total: 5 }).id], slots);
  for (const x of slots.filter((y) => ids.slice(0, 4).includes(y.id))) assert.equal(again.find((y) => y.id === x.id).day, x.day);
});

t('a locked 5-meal next week stays 5 meals when that week starts', () => {
  const s = defaultState();
  s.rules.chickenDishes = 4; s.rules.vegDishes = 3;
  const fri = new Date('2026-12-04T10:00:00');
  s.plan.weekOf = '2026-11-30';
  const weekOf = nextWeekStart(s.rules.startDay ?? 0, fri);
  const ids = [];
  for (let i = 0; i < 5; i++) ids.push(surpriseDish(s, { chosen: ids, total: 5 }).id);
  const slots = lockedSlots(s, weekOf, ids);
  s.nextPlan = { weekOf, slots, finalizedAt: 1, mix: mixOf(s, slots), checked: {}, bought: {} };
  assert.equal(s.nextPlan.mix.chickenDishes + s.nextPlan.mix.vegDishes, 5);
  assert.ok(rollOverPastWeek(s, new Date('2026-12-08T10:00:00')));
  assert.equal(s.plan.weekOf, weekOf);
  assert.equal(s.plan.slots.length, 5);
  assert.equal(s.rules.chickenDishes + s.rules.vegDishes, 5, 'targets follow the chosen menu');
});

t('Month finds the dinner for a date in the plan, next week or a saved week', () => {
  const s = defaultState();
  const [a, b, c] = RECIPES.slice(0, 3).map((r) => r.id);
  s.plan = { weekOf: '2026-11-30', slots: [{ id: a, day: 2 }], finalizedAt: 1 };
  s.nextPlan = { weekOf: '2026-12-07', slots: [{ id: b, day: 0 }], finalizedAt: 0 };
  s.history = [{ weekOf: '2026-11-23', ids: [c, a], days: [6, 1], finalizedAt: 1 }, { weekOf: '2026-11-16', ids: [c], finalizedAt: 1 }];
  assert.equal(dinnerOn(s, '2026-12-02'), a);
  assert.equal(dinnerOn(s, '2026-12-03'), null);
  assert.equal(dinnerOn(s, '2026-12-07'), b);
  assert.equal(dinnerOn(s, '2026-12-07', { lockedOnly: true }), null, 'unlocked suggestion hidden');
  assert.equal(dinnerOn(s, '2026-11-29'), c);
  assert.equal(dinnerOn(s, '2026-11-24'), a);
  assert.equal(dinnerOn(s, '2026-11-16'), null, 'old saved week without days');
});

t('finishing a week keeps which day each dish was on', () => {
  const s = defaultState();
  const [a, b] = RECIPES.slice(0, 2).map((r) => r.id);
  s.plan = { weekOf: '2026-11-23', slots: [{ id: a, day: 3 }, { id: b, day: 5 }], finalizedAt: 1, cooked: {} };
  rollOverPastWeek(s, new Date('2026-12-02T10:00:00'));
  const h = s.history.at(-1);
  assert.deepEqual(h.days, [3, 5]);
  assert.equal(dinnerOn(s, '2026-11-26'), a);
});

t('search matches every word in any order, plurals optional', () => {
  const s = defaultState(); s.plan.slots = [];
  const names = (q) => alternatives(s, -1, { query: q }).map((r) => r.name);
  assert.ok(names('mexican chicken bowl').includes('Chicken Burrito Bowl'));
  assert.ok(names('pesto chicken sandwich').includes('Grilled Chicken Pesto Sandwiches'));
  assert.ok(names('paneer bhurji').includes('Paneer Bhurji, Roti & Raita'));
  assert.deepEqual(names('bhurji paneer'), names('paneer bhurji'));
  assert.equal(names('paneer pizza unicorn').length, 0);
});

t('Pick-your-food search forgives typos and ranks name matches first', () => {
  const s = defaultState();
  const top = (q) => searchDishes(s, q)[0]?.r.name;
  assert.equal(top('mexican chicken bowl'), 'Chicken Burrito Bowl');
  assert.equal(top('paneer burji'), 'Paneer Bhurji, Roti & Raita');
  assert.equal(top('pesto chiken sandwhich'), 'Grilled Chicken Pesto Sandwiches');
  assert.equal(top('palak panir'), 'Palak Paneer');
  assert.equal(top('channa masala'), 'Chana Masala & Jeera Rice');
  assert.equal(top('BUTTER   chicken!'), 'Butter Chicken (lighter)');
  assert.ok(searchDishes(s, 'pasta').length < 40, 'exact matches only when there are some');
  assert.equal(searchDishes(s, 'zzzz qqqq').length, 0);
  // A dish you hid still turns up when you search for it, marked.
  const id = searchDishes(s, 'rajma')[0].r.id;
  s.hidden.push(id);
  assert.equal(searchDishes(s, 'rajma')[0].note, 'hidden');
  // Taken dishes are left out.
  assert.equal(searchDishes(s, 'rajma', { taken: [id] }).length, 0);
});

console.log(`plan-flow: ${n} passed`);
