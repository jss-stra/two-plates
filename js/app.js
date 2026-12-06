import { renderPrep, setupPrepEvents } from './prep.js';
import { renderExtrasCard, renderPartiesCard, setupGroceryEvents } from './grocery-ui.js';
import { RECIPES, RECIPE_BY_ID, GROUPS, INGREDIENTS, DIET_LABEL, PROTEIN_LABEL, youtubeUrl, isVeg, kindOf, DATA_ERRORS, exclusionHits, ALLERGEN_CATS, DISPLAY_GROUPS, displayKind } from './data.js';
import { getState, update, onChange, defaultState, replaceState } from './state.js';
import { generateSlots, slotKind, planRecipes, alternatives, randomSwap, removeSlot, mealFor, perMealGoal, dailyEstimate, weekStart, ratingOf, targetDishes, localISO, weekRelation, weekRangeLabel, arrangeDays, rollOverPastWeek, currentWeekStart, plannedOnDay, nextWeekStart, isShopWindow, asNextWeek, planNextWeek, ensureNextPlan, swapNextDay, surpriseDish, lockedSlots, mixOf, dinnerOn, searchDishes, searchWords, dishMatchScore, WEEK_DAYS, dayISO, isWeekendISO, weekendMisses, cookFrom } from './planner.js';
import { renderLog, shiftDay, shiftMonth, applyQuickMeal, plannedValue } from './log.js';
import { buildGrocery, weeklyNoteText, scaleFactor, formatQty, qtyText } from './grocery.js';
import { exportExcel } from './export.js';
import { renderBought, loadReceipts, onReceipts, addReceipt, removeReceipt, rereadReceipt, shiftWeek } from './receipts.js';
import { startSync, connect, disconnect, flushSync, getConfig, newHouseholdCode, onSyncStatus, syncStatus } from './sync.js';
import { waterGoal, pendingWaterSlot, recordWaterAnswer, waterAnswer, slotLabel, dismissWaterSlot, WATER_SLOTS } from './water.js';
import { renderHome } from './home.js';
import { pushStatus, enablePush, disablePush } from './push.js';
import { initAuth, signInWithGoogle, signOut, onAuth, authUser, authReady } from './auth.js';
import { cb, bindCookbook, initCookbook, renderCookbook, renderCbSheet, cbActions, cbOnChange, renderFeed, renderPeople, refreshFeed, SHARING_ENABLED } from './cookbook-ui.js';
import { IMPORTED, importedList, importedAddStatus, isImported, importedMatches } from './imported.js';
import { dishById, customDishList, customMatches, makeCustomDish, parseIngredientLines, customId } from './custom.js';
import { IDEAS, IDEA_BY_ID, ideaMatches } from './ideas.js';
import { recordEvent, clearJournal } from './journal.js';
import { startJournalSync, syncJournal } from './journal-sync.js';
import { answerGoal } from './goalcheck.js';
import { FIXED_MEAL_PRESETS, fixedMealsOf, fixedTotals, blankFixedMeal, presetItems, syncFixedTotals } from './fixed-meals.js';
import { SUPPLEMENT_PRESETS, supplementsOf, presetSupplements, blankSupplement } from './supplements.js';
import { addMealPhoto, removeMealPhoto, loadMealPhotos, onMealPhotos } from './meal-photos.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
};

// Per-device view preferences (not synced).
const ui = {
  tab: 'home', // Home is the default landing screen on every open
  logDetails: false, // Today: the per-person details panel is closed until asked for
  search: '', group: 'All', vegOnly: false, quick: false, sort: 'smart', expanded: null,
  sheet: null, // { index, filter, query }
  imported: null, // imported recipe id while its detail sheet is open
  idea: null, // dish-idea id while its detail sheet is open
  showAmounts: store.get('twoplates.amounts', '0') === '1',
  logBought: false,
  checkin: false,
  logDate: localISO(),
  logPerson: Number(store.get('twoplates.me', '0')) || 0, // whose phone this is
  logView: 'day',
  pushStatus: 'off',
  waterPrompt: null, // { slot, person } while a water check-in question is on screen
  logMonth: localISO().slice(0, 7),
  boughtWeek: null, // null = the week being planned
  uploading: false,
  gview: 'tobuy', // groceries filter: tobuy | have | bought
  gsection: '', // groceries sub-screen: '' | extras | parties
  calDay: null, // Week tab calendar: the selected date (null = today)
  gweek: null, // groceries: 'this' | 'next' week's list; null = next week's on Fri-Sun when it's planned
  noteSlot: null, // week slot index whose note sheet is open
  wiz: null, // Plan next week flow: { step, count, ids } while it's open (see renderWizard)
  wizSearch: null, // { i, query, filter } while that flow's search sheet is open
  monthDay: null, // Month tab: the selected date
  prepWeek: null, // 'next' when the prep plan is for next week's locked menu
  showAll: false, // recipes: show every match instead of the first page
  xq: { allergies: '', dislikes: '' }, // settings: ingredient search text for exclusions
};

// ---------- Icons ----------
const ICONS = {
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  unlock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/>',
  list: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>',
  share: '<path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  hide: '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>',
  cart: '<circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>',
  search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  camera: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>',
  note: '<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>',
  dots: '<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v2.6M12 18.9v2.6M2.5 12h2.6M18.9 12h2.6M5.2 5.2l1.8 1.8M17 17l1.8 1.8M18.8 5.2 17 7M7 17l-1.8 1.8"/>',
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

// ---------- Helpers ----------
const fmtTime = (m) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} m` : ''}` : `${m} min`);
function fmtWeek(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
}
const fmtDate = (ts) => new Date(ts).toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
const dietDot = (r) => `<span class="dot diet-${r.diet}" title="${DIET_LABEL[r.diet]}"></span>`;

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (const k of keys.slice(0, -1)) o = o[k];
  o[keys[keys.length - 1]] = value;
}

const kindCounts = (s) => {
  const c = { chicken: 0, veg: 0 };
  s.plan.slots.forEach((slot) => { const r = dishById(s, slot.id); if (r) { const k = slotKind(slot, r, s.rules); c[k] = (c[k] || 0) + 1; } });
  return c;
};

// Grow or shrink the week to match the chicken/veg counts without reshuffling
// the dishes already there (unlocked ones are dropped first when shrinking).
function resizePlan(d) {
  const locked = new Map(d.plan.slots.map((s) => [s.id, s.locked]));
  const ordered = [...d.plan.slots.filter((s) => s.locked), ...d.plan.slots.filter((s) => !s.locked)];
  const asLocked = { ...d, plan: { ...d.plan, slots: ordered.map((s) => ({ ...s, locked: true })) } };
  d.plan.slots = arrangeDays(d, generateSlots(asLocked).map((s) => ({ ...s, locked: locked.get(s.id) ?? false })));
}

function ensurePlan() {
  const s = getState();
  const c = kindCounts(s);
  // Egg dishes only belong in the week if you added/locked them yourself
  // (or count eggs as veg) — otherwise they'd take a chicken slot.
  const fits = (x, rules) => {
    const r = dishById(s, x.id);
    return r && (x.locked || r.diet !== 'egg' || rules.eggsCountAsVeg);
  };
  const valid = s.plan.slots.every((x) => fits(x, s.rules));
  const undated = s.plan.slots.some((x) => !Number.isInteger(x.day));
  if (!valid || undated || c.chicken !== s.rules.chickenDishes || c.veg !== s.rules.vegDishes) {
    update((d) => {
      d.plan.slots = d.plan.slots.filter((x) => fits(x, d.rules));
      resizePlan(d);
      d.plan.weekOf ||= weekStart(d.rules.startDay);
    });
  }
}

// Older saves used hearts; turn each favourite into 5 stars from both of you.
// An old week's plan (e.g. 2-8 Nov still showing on 24 Nov) moves on to the
// current week by itself, with the old week saved to history.
function rollOver() {
  const s = getState();
  if (!s.plan.weekOf || weekRelation(s.plan.weekOf, s.rules.startDay ?? 0) !== 'past') return false;
  update((d) => { rollOverPastWeek(d); });
  return true;
}

// From Friday, suggest next week's menu (once) so it's ready for shopping.
// Runs after migrate(), so it plans with the current chicken/veg targets.
function ensureNext() {
  const s2 = getState();
  const nw = nextWeekStart(s2.rules.startDay ?? 0);
  if ((s2.nextPlan && s2.nextPlan.weekOf !== nw) || (!s2.nextPlan && isShopWindow() && s2.plan.weekOf && s2.plan.weekOf < nw)) {
    update((d) => { ensureNextPlan(d); });
  }
}

// Which week the grocery list is for: next week's from Friday to Sunday when
// it's planned (that's when you shop), unless you picked one.
function groceryWeek(s) {
  const want = ui.gweek ?? (SIMPLE ? (s.nextPlan?.finalizedAt ? 'next' : 'this') : s.nextPlan && isShopWindow() ? 'next' : 'this');
  return want === 'next' && s.nextPlan ? 'next' : 'this';
}
const groceryView = (s) => (groceryWeek(s) === 'next' ? asNextWeek(s) : s);
// Where grocery ticks are saved: next week's list keeps its own.
const tickTarget = (d) => (groceryWeek(d) === 'next' && d.nextPlan ? d.nextPlan : d);

function finalizeNextWeek() {
  update((d) => {
    if (!d.nextPlan) return;
    d.nextPlan.finalizedAt = Date.now();
    d.nextPlan.slots = d.nextPlan.slots.map((x) => ({ ...x, locked: true }));
  });
  flushSync().catch(() => {});
}

// Next week's menu, at the end of the Week tab.
function renderNextWeek(s) {
  const nw = nextWeekStart(s.rules.startDay ?? 0);
  const range = weekRangeLabel(nw);
  const n = s.nextPlan?.weekOf === nw ? s.nextPlan : null;
  if (s.plan.weekOf && s.plan.weekOf >= nw) return '';
  if (!n) {
    return `<section class="card next-week"><h2>Next week <span class="muted">· ${range}</span></h2>
      <p class="fine">Next week’s menu is suggested here on Friday, in time for Friday or Saturday shopping.</p>
      <button class="btn" data-act="wiz-open">${icon('list')} Plan next week now</button></section>`;
  }
  const final = !!n.finalizedAt;
  const rows = [...Array(WEEK_DAYS).keys()].map((d) => {
    const slot = n.slots.find((x) => x.day === d);
    const r = slot && dishById(s, slot.id);
    const date = new Date(`${dayISO(nw, d)}T12:00:00`);
    const label = `${date.toLocaleDateString('en-AU', { weekday: 'short' })} ${date.getDate()}`;
    if (!r) return `<div class="next-row"><span class="nd">${label}</span><span class="nn muted">Nothing planned</span></div>`;
    const who = s.people.map((p) => { const m = mealFor(r, p, s.rules); return m.protein == null ? '' : `${esc(p.name)} ${servingsText(m.portion)} · ${m.protein} g`; }).filter(Boolean).join(' · ');
    return `<div class="next-row"><span class="nd">${label}</span>
      <span class="nn">${dietDot(r)} ${esc(r.name)}<br><span class="fine">${r.time} min${who ? ` · ${who}` : ''}</span></span>
      ${final ? '' : `<button class="act icon-only" data-act="next-swap" data-day="${d}" aria-label="Swap ${esc(r.name)}">${icon('shuffle')}</button>`}</div>`;
  }).join('');
  return `<section class="card next-week"><h2>Next week <span class="muted">· ${range}</span></h2>
    <p class="fine">${final ? 'Finalized - this is the menu you shop for. It becomes this week’s plan on Monday.' : 'Suggested for shopping on Friday or Saturday. Swap any dish, then finalize before you shop. It becomes this week’s plan on Monday.'}</p>
    ${rows}
    <div class="btnrow">
      <button class="btn primary" data-act="next-shop">${icon('cart')} Shop for next week</button>
      ${final ? '<button class="link" data-act="wiz-edit">Change the menu</button>' : `<button class="btn small" data-act="next-shuffle">${icon('shuffle')} Shuffle</button><button class="link" data-act="wiz-open">Pick it myself</button>`}
    </div>
  </section>`;
}

// ---------- Plan next week, step by step ----------
// How many meals -> pick the food for each (Surprise me, or search) -> lock.
// Locking saves the menu as next week's (finalized), so its grocery list and
// prep plan are built from exactly these dishes. The draft lives in ui.wiz
// until it's locked: { step: 'count'|'pick'|'done', count, ids: [id|null] }.
// When the plan itself is already next week's (after "Finish week") the flow
// edits that plan instead of the separate next-week menu.
function wizTarget(s) {
  const nw = nextWeekStart(s.rules.startDay ?? 0);
  if (s.plan.weekOf && s.plan.weekOf >= nw) return { target: 'plan', weekOf: s.plan.weekOf, slots: s.plan.slots, finalizedAt: s.plan.finalizedAt || 0 };
  const n = s.nextPlan?.weekOf === nw ? s.nextPlan : null;
  return { target: 'next', weekOf: nw, slots: n?.slots || [], finalizedAt: n?.finalizedAt || 0 };
}
const byDayIds = (slots) => [...slots].sort((a, b) => (a.day ?? 99) - (b.day ?? 99)).map((x) => x.id);
const mealsWord = (n) => `${n} meal${n === 1 ? '' : 's'}`;
const proteinText = (r) => (r.protein != null ? `${r.protein} g protein` : 'protein unknown');
const dishMeta = (r) => [r.cuisine, r.time ? `${r.time} min` : '', proteinText(r)].filter(Boolean).map(esc).join(' · ');

function openWizard({ edit = false } = {}) {
  const t = wizTarget(getState());
  if (t.finalizedAt && t.slots.length) {
    const ids = byDayIds(t.slots);
    ui.wiz = { step: edit ? 'pick' : 'done', count: ids.length, ids, weekOf: t.weekOf };
  } else if (!ui.wiz) {
    ui.wiz = { step: 'count', count: 5, ids: [null, null, null, null, null], weekOf: t.weekOf };
  } else if (ui.wiz.step === 'done') {
    ui.wiz.step = 'pick';
  }
  window.scrollTo(0, 0);
  render();
}

function wizResize(n) {
  const w = ui.wiz;
  w.count = Math.max(1, Math.min(WEEK_DAYS, n));
  const ids = w.ids.slice(0, w.count);
  while (ids.length < w.count) ids.push(null);
  w.ids = ids;
}

// Ids to steer away from: this week's dishes, so next week differs.
const wizAvoid = (s) => (wizTarget(s).target === 'next' ? s.plan.slots.map((x) => x.id) : []);

function wizSurprise(i) {
  const s = getState();
  const w = ui.wiz;
  const current = w.ids[i];
  const r = surpriseDish(s, { chosen: w.ids.filter((id, j) => id && j !== i), total: w.count, avoid: wizAvoid(s), exclude: current ? [current] : [] });
  if (!r) { toast('Nothing else fits your settings - try Search'); return; }
  w.ids[i] = r.id;
  render();
}

function wizFillAll() {
  const s = getState();
  const w = ui.wiz;
  for (let i = 0; i < w.ids.length; i++) {
    if (w.ids[i]) continue;
    const r = surpriseDish(s, { chosen: w.ids.filter(Boolean), total: w.count, avoid: wizAvoid(s) });
    if (r) w.ids[i] = r.id;
  }
  if (w.ids.some((id) => !id)) toast('Not enough dishes fit your settings - pick the rest with Search');
  render();
}

function wizLock() {
  const w = ui.wiz;
  if (!w || w.ids.some((id) => !id)) return;
  const t = wizTarget(getState());
  update((d) => {
    if (t.target === 'plan') {
      d.plan.slots = lockedSlots(d, d.plan.weekOf, w.ids, d.plan.slots);
      d.plan.finalizedAt = Date.now();
      Object.assign(d.rules, mixOf(d, d.plan.slots));
    } else {
      const prev = d.nextPlan?.weekOf === t.weekOf ? d.nextPlan : null;
      const slots = lockedSlots(d, t.weekOf, w.ids, prev?.slots || []);
      d.nextPlan = { weekOf: t.weekOf, slots, finalizedAt: Date.now(), mix: mixOf(d, slots),
        checked: prev?.checked || {}, bought: prev?.bought || {} };
    }
  });
  flushSync().catch(() => {});
  w.step = 'done';
  window.scrollTo(0, 0);
  render();
}

function renderWizard(s) {
  const w = ui.wiz;
  const t = wizTarget(s);
  if (w.step === 'done' && !t.finalizedAt) w.step = 'pick';
  const isNext = t.target === 'next' || weekRelation(t.weekOf, s.rules.startDay ?? 0) === 'next';
  const kicker = `<div class="wiz-kicker">${isNext ? 'Next week' : 'Week'} · ${esc(weekRangeLabel(t.weekOf))}</div>`;
  const close = SIMPLE ? '' : `<button class="link wiz-back" data-act="wiz-close">‹ Week</button>`;
  if (w.step === 'count') {
    return `<section class="wiz">
      ${close}
      <div class="wiz-head">${kicker}
        <h1 class="wiz-title">How many meals do you want to plan?</h1>
        <p class="muted">You’ll pick the food for each one next.</p></div>
      <div class="wiz-stepper">
        <button class="wiz-round" data-act="wiz-step" data-d="-1" ${w.count <= 1 ? 'disabled' : ''} aria-label="Fewer meals">${icon('minus')}</button>
        <b class="wiz-count" aria-live="polite">${w.count}</b>
        <button class="wiz-round" data-act="wiz-step" data-d="1" ${w.count >= WEEK_DAYS ? 'disabled' : ''} aria-label="More meals">${icon('plus')}</button>
      </div>
      <div class="wiz-chips">${[3, 4, 5, 6, 7].map((n) => `<button class="wiz-chip ${n === w.count ? 'on' : ''}" data-act="wiz-n" data-n="${n}" aria-pressed="${n === w.count}">${n}</button>`).join('')}</div>
      <button class="btn primary wide wiz-go" data-act="wiz-start">Plan ${mealsWord(w.count)}</button>
    </section>`;
  }
  if (w.step === 'pick') {
    const filled = w.ids.filter(Boolean).length;
    const ready = filled === w.count;
    const cards = w.ids.map((id, i) => {
      const r = id && dishById(s, id);
      const head = `<div class="wiz-label">Food ${i + 1}</div>`;
      if (!r) {
        return `<div class="wiz-slot">${head}<div class="wiz-two">
          <button class="btn wiz-surprise" data-act="wiz-surprise" data-i="${i}">${icon('shuffle')} Surprise me</button>
          <button class="btn" data-act="wiz-search" data-i="${i}">${icon('search')} Search</button></div></div>`;
      }
      return `<div class="wiz-slot">${head}<div class="wiz-dish">
        <div class="wiz-dish-text"><b>${esc(r.name)}</b><span class="fine">${dietDot(r)} ${dishMeta(r)}</span></div>
        <button class="act icon-only" data-act="wiz-surprise" data-i="${i}" aria-label="Swap ${esc(r.name)} for another dish">${icon('shuffle')}</button>
        <button class="act icon-only" data-act="wiz-clear" data-i="${i}" aria-label="Clear food ${i + 1}">${icon('x')}</button>
      </div></div>`;
    }).join('');
    return `<section class="wiz">
      <button class="link wiz-back" data-act="wiz-count">‹ ${mealsWord(w.count)}</button>
      <div class="wiz-head">${kicker}<h1 class="wiz-title small">Pick your food</h1></div>
      <div class="wiz-progress-row"><span class="muted">${filled} of ${w.count} chosen</span>
        ${ready ? '' : `<button class="btn small" data-act="wiz-fill">${icon('shuffle')} Surprise me for the rest</button>`}</div>
      <div class="wiz-bar"><span style="width:${Math.round((filled / w.count) * 100)}%"></span></div>
      <div class="wiz-slots">${cards}</div>
      <div class="wiz-lockbar">
        <button class="btn primary wide wiz-go" data-act="wiz-lock" ${ready ? '' : 'disabled'}>${icon('lock')} Lock menu</button>
        <p class="fine">${ready ? 'Locks the menu and builds groceries + prep' : `Choose ${w.count - filled} more to lock the menu`}</p>
      </div>
    </section>`;
  }
  const slots = [...t.slots].sort((a, b) => (a.day ?? 99) - (b.day ?? 99));
  const rows = slots.map((x) => {
    const r = dishById(s, x.id);
    if (!r) return '';
    const day = Number.isInteger(x.day) ? new Date(`${dayISO(t.weekOf, x.day)}T12:00:00`) : null;
    return `<div class="wiz-row"><span class="wiz-day">${day ? `${day.toLocaleDateString('en-AU', { weekday: 'short' })} ${day.getDate()}` : ''}</span>
      <span class="wiz-row-name">${dietDot(r)} ${esc(r.name)}</span><span class="fine">${r.protein != null ? `${r.protein} g` : ''}</span></div>`;
  }).join('');
  return `<section class="wiz">
    ${close}
    <div class="wiz-head"><div class="wiz-tick">${icon('check')}</div>${kicker}
      <h1 class="wiz-title small">${isNext ? 'Next week is set' : 'Your menu is set'}</h1>
      <p class="muted">${mealsWord(slots.length)}, locked. Groceries and prep are built from exactly these. Each is that day’s dinner, and the leftovers are the next day’s lunch.</p></div>
    <div class="card wiz-list">${rows}</div>
    <div class="wiz-two big">
      <button class="btn primary" data-act="wiz-shop">${icon('cart')} Groceries</button>
      <button class="btn" data-act="wiz-prep">${icon('clock')} Prep plan</button>
    </div>
    <button class="link wiz-change" data-act="wiz-edit">Change the menu</button>
  </section>`;
}

// The Week tab's way in: a short card at the top.
function renderPlanCta(s) {
  const t = wizTarget(s);
  const range = esc(weekRangeLabel(t.weekOf));
  if (t.finalizedAt && t.slots.length) {
    return `<section class="card plan-cta set"><div><b>${icon('check', 'sm')} Next week is set</b><div class="muted">${range} · ${mealsWord(t.slots.length)}, locked</div></div>
      <div class="btnrow"><button class="btn small primary" data-act="wiz-shop">${icon('cart')} Groceries</button><button class="btn small" data-act="wiz-open">See menu</button></div></section>`;
  }
  const draft = ui.wiz && ui.wiz.step !== 'done' ? ui.wiz.ids.filter(Boolean).length : 0;
  return `<section class="card plan-cta"><div><b>Plan next week</b><div class="muted">${range} · ${draft ? `${draft} of ${ui.wiz.count} chosen so far` : 'choose how many meals, then the food'}</div></div>
    <button class="btn primary" data-act="wiz-open">${draft ? 'Continue' : 'Start'}</button></section>`;
}

function renderWizSheet(el, s) {
  const ws = ui.wizSearch;
  el.hidden = false;
  document.body.classList.add('sheet-open');
  if (ws.form) {
    const f = ws.form;
    el.innerHTML = `<div class="backdrop" data-act="close-sheet"></div>
    <div class="sheet" role="dialog" aria-label="Add your own dish">
      <header><div><div class="fine">Food ${ws.i + 1}</div><h2>Add your own dish</h2></div>
        <button class="act icon-only" data-act="close-sheet" aria-label="Close">${icon('x')}</button></header>
      <div class="sheet-body">
        <label class="field"><span>Dish name</span><input id="wn" type="text" value="${esc(f.name)}" autocomplete="off"></label>
        <div class="chips" role="group" aria-label="Veg or non-veg">
          ${[['veg', 'Veg'], ['nonveg', 'Non-veg'], ['unknown', 'Not sure']].map(([v, l]) => `<button class="chip ${f.diet === v ? 'on' : ''}" data-act="wiz-diet" data-v="${v}">${l}</button>`).join('')}
        </div>
        <label class="field"><span>Ingredients <span class="fine">- optional, one per line. They go on the grocery list exactly as you write them.</span></span>
          <textarea id="wing" rows="4" placeholder="chicken thighs 500g
pesto
sourdough"></textarea></label>
        <p class="fine">Saved for next time. The app can't work out its protein or check it against allergies.</p>
        <button class="btn primary wide" data-act="wiz-own-save">Add to food ${ws.i + 1}</button>
        <button class="link" data-act="wiz-own-back">‹ Back to search</button>
      </div>
    </div>`;
    if (f.ingredients) $('#wing').value = f.ingredients;
    return;
  }
  el.innerHTML = `<div class="backdrop" data-act="close-sheet"></div>
  <div class="sheet" role="dialog" aria-label="Choose food ${ws.i + 1}">
    <header><div><div class="fine">Food ${ws.i + 1}</div><h2>Search your recipes</h2></div>
      <button class="act icon-only" data-act="close-sheet" aria-label="Close">${icon('x')}</button></header>
    <div class="chips">${[['any', 'Anything'], ['veg', 'Veg'], ['chicken', 'Chicken & turkey']].map(([v, l]) => `<button class="chip ${ws.filter === v ? 'on' : ''}" data-act="wiz-filter" data-v="${v}">${l}</button>`).join('')}</div>
    <div class="searchbar">${icon('search')}<input id="wq" type="search" placeholder="Dish, cuisine or ingredient" value="${esc(ws.query)}" autocomplete="off" aria-label="Search dishes"></div>
    <div id="wiz-list" class="sheet-list"></div>
  </div>`;
  renderWizList(s);
}

function renderWizList(s) {
  const el = $('#wiz-list');
  const ws = ui.wizSearch;
  if (!el || !ws || !ui.wiz || ws.form) return;
  const taken = ui.wiz.ids.filter(Boolean);
  const kind = ws.filter === 'veg' || ws.filter === 'chicken' ? ws.filter : null;
  const q = ws.query.trim();
  const words = searchWords(q);
  const found = searchDishes(s, q, { kind, taken });
  const wantDiet = kind === 'veg' ? 'veg' : kind === 'chicken' ? 'nonveg' : null;
  const cust = customDishList(s)
    .filter((r) => !taken.includes(r.id) && (!wantDiet || r.diet === wantDiet) && dishMatchScore(r, words, [], { typos: true }));
  const row = (r, note) => note === 'excluded'
    ? `<div class="pick disabled"><span class="rname">${dietDot(r)} ${esc(r.name)}</span>
        <span class="meta">Has an ingredient you excluded (allergies & dislikes in Settings)</span></div>`
    : `<button class="pick" data-act="wiz-choose" data-id="${r.id}">
        <span class="rname">${dietDot(r)} ${esc(r.name)}</span>
        <span class="badges">${r.custom ? '' : ratingBadge(s, r)}</span>
        <span class="meta">${r.custom ? 'Your dish' : dishMeta(r)}${note === 'hidden' ? ' · you hid this one' : ''}</span></button>`;
  const exact = words.length && [...found.map((x) => x.r), ...cust].some((r) => searchWords(r.name).join(' ') === words.join(' '));
  const addOwn = q && !exact ? `<button class="pick custom-create" data-act="wiz-own">
      <span class="rname">${icon('plus')} Add “${esc(q)}” as your own dish</span>
      <span class="meta">Not what you meant? Add it, and it's saved for next time</span></button>` : '';
  const results = [...cust.map((r) => row(r)), ...found.slice(0, 50).map((x) => row(x.r, x.note))].join('');
  el.innerHTML = results
    ? `${results}${addOwn}`
    : `<p class="empty">“${esc(q)}” isn't in your recipes yet.</p>${addOwn}`;
}

// ---------- Simple mode: Plan, Groceries, Month ----------
// For now the app shows only three screens: Plan (the step-by-step flow), the
// saved grocery list and Month. Every other screen (Home, Week, Today,
// Recipes, Feed...) and its data stay in the code and in sync, just not
// reachable - set SIMPLE to false to bring them all back.
const SIMPLE = true;
const SIMPLE_TABS = ['plan', 'groceries', 'month', 'prep', 'settings'];

// The Plan tab is the flow itself, always open on the week it's planning.
function syncWiz(s) {
  const t = wizTarget(s);
  if (ui.wiz && ui.wiz.weekOf === t.weekOf) return;
  if (t.finalizedAt && t.slots.length) {
    const ids = byDayIds(t.slots);
    ui.wiz = { step: 'done', count: ids.length, ids, weekOf: t.weekOf };
  } else {
    ui.wiz = { step: 'count', count: 5, ids: [null, null, null, null, null], weekOf: t.weekOf };
  }
}
function renderPlanTab(s) {
  syncWiz(s);
  return renderWizard(s);
}

// Month: this week's locked menu day by day, and a month calendar of what's
// planned for dinner. Only locked menus show - nothing the app suggested on
// its own. Tap a day for its dinner and lunch.
function renderMonthTab(s) {
  const startDay = s.rules.startDay ?? 0;
  const today = localISO();
  const ym = ui.logMonth;
  const thisMonth = today.slice(0, 7);
  const sel = ui.monthDay && ui.monthDay.startsWith(ym) ? ui.monthDay : today.startsWith(ym) ? today : `${ym}-01`;
  const dish = (iso) => { const id = dinnerOn(s, iso, { lockedOnly: true }); return id ? dishById(s, id) : null; };
  const dayName = (iso, opts) => new Date(`${iso}T12:00:00`).toLocaleDateString('en-AU', opts);

  // This week, day by day.
  const cur = currentWeekStart(startDay);
  const weekRows = [...Array(WEEK_DAYS).keys()].map((i) => {
    const iso = dayISO(cur, i);
    const r = dish(iso);
    return `<div class="mrow ${iso === today ? 'today' : ''} ${iso < today ? 'past' : ''}">
      <span class="mday">${dayName(iso, { weekday: 'short' })} ${Number(iso.slice(8))}</span>
      <span class="mname">${r ? `${dietDot(r)} ${esc(r.name)}` : '<span class="muted">Nothing planned</span>'}</span>
      ${iso === today ? '<span class="badge">Today</span>' : ''}</div>`;
  }).join('');
  const weekCount = [...Array(WEEK_DAYS).keys()].filter((i) => dish(dayISO(cur, i))).length;
  const doneSoFar = [...Array(WEEK_DAYS).keys()].filter((i) => dayISO(cur, i) <= today && dish(dayISO(cur, i))).length;

  // The month grid.
  const n = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate();
  const firstDow = (new Date(`${ym}-01T12:00:00`).getDay() + 6) % 7; // Monday first
  let planned = 0;
  const cells = Array.from({ length: firstDow }, () => '<span class="mcell blank"></span>').join('')
    + Array.from({ length: n }, (_, i) => {
      const iso = `${ym}-${String(i + 1).padStart(2, '0')}`;
      const r = dish(iso);
      if (r) planned++;
      return `<button class="mcell ${r ? 'has' : ''} ${iso === today ? 'today' : ''} ${iso === sel ? 'on' : ''}" data-act="month-day" data-date="${iso}" aria-pressed="${iso === sel}" aria-label="${dayName(iso, { weekday: 'long', day: 'numeric', month: 'long' })}${r ? `: ${esc(r.name)}` : ''}">
        <span>${i + 1}</span>${r ? `<i class="diet-${r.diet}"></i>` : ''}</button>`;
    }).join('');
  const prevIso = (() => { const d = new Date(`${sel}T12:00:00`); d.setDate(d.getDate() - 1); return localISO(d); })();
  const selDinner = dish(sel);
  const selLunch = dish(prevIso);
  const line = (label, r, extra = '') => `<div class="mmeal"><span class="muted">${label}</span>${r
    ? `<span>${dietDot(r)} <b>${esc(r.name)}</b>${extra}${r.protein != null ? `<br><span class="fine">${r.protein} g protein a serving</span>` : ''}</span>`
    : '<span class="muted">Nothing planned</span>'}</div>`;

  return `<section class="card">
    <div class="month-head"><div><h2>This week</h2><div class="muted">${esc(weekRangeLabel(cur))}</div></div>
      ${weekCount ? `<div class="month-stat"><b>${doneSoFar}</b><span>of ${weekCount} meals so far</span></div>` : ''}</div>
    ${weekCount ? weekRows : `<p class="muted">No menu locked for this week.</p><button class="btn primary" data-act="tab" data-tab="plan">Plan a menu</button>`}
  </section>
  <section class="card">
    <div class="day-nav">
      <button class="act icon-only" data-act="log-month" data-d="-1" aria-label="Previous month">${icon('up', 'rot-l')}</button>
      <div class="day-title"><b>${new Date(`${ym}-01T12:00:00`).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' })}</b>
        <div class="fine">${planned} dinner${planned === 1 ? '' : 's'} planned</div></div>
      <button class="act icon-only" data-act="log-month" data-d="1" ${ym > thisMonth ? 'disabled' : ''} aria-label="Next month">${icon('up', 'rot-r')}</button>
    </div>
    <div class="mgrid-head">${['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x) => `<span>${x}</span>`).join('')}</div>
    <div class="mgrid">${cells}</div>
    <h3 class="cal-title">${dayName(sel, { weekday: 'long', day: 'numeric', month: 'short' })}${sel === today ? ' · today' : ''}</h3>
    ${line('Dinner', selDinner)}
    ${line('Lunch', selLunch, selLunch ? ' <span class="fine">(leftovers)</span>' : '')}
  </section>`;
}

function migrate() {
  // 7-day week (one dish a day): older saves planned 5. Scale the chicken/veg
  // targets up to 7 in the same proportion - but never under a finalized week,
  // whose grocery list is already fixed; that waits for the next week.
  const s0 = getState();
  if (!s0.migrations?.sevenDay && !s0.plan.finalizedAt) {
    update((d) => {
      d.migrations ||= {};
      const c = d.rules.chickenDishes, v = d.rules.vegDishes, t = c + v;
      if (t < WEEK_DAYS) {
        const nc = t ? Math.round((WEEK_DAYS * c) / t) : 4;
        d.rules.chickenDishes = nc;
        d.rules.vegDishes = WEEK_DAYS - nc;
      }
      d.migrations.sevenDay = true;
    });
  }
  const s = getState();
  if (!s.favourites?.length) return;
  update((d) => {
    for (const id of d.favourites) d.ratings[id] ||= { r: [5, 5], note: '' };
    d.favourites = [];
  });
}

// ---------- Ratings ----------
function starsFor(s, r) {
  const rating = s.ratings[r.id] || { r: [] };
  return `<div class="rating">
    ${s.people.map((p, pi) => `<div class="rate-row"><span class="rate-name">${esc(p.name)}</span>
      ${[1, 2, 3, 4, 5].map((v) => `<button class="star ${v <= (rating.r[pi] || 0) ? 'on' : ''}" data-act="rate" data-id="${r.id}" data-p="${pi}" data-v="${v}" aria-label="${v} star${v > 1 ? 's' : ''} from ${esc(p.name)}">★</button>`).join('')}
    </div>`).join('')}
    <button class="link note-btn" data-act="note" data-id="${r.id}">${icon('note', 'sm')} ${rating.note ? esc(rating.note) : 'Add a note'}</button>
  </div>`;
}

function ratingBadge(s, r) {
  const avg = ratingOf(s, r.id);
  return [
    r.regular ? '<span class="badge reg">Regular</span>' : '',
    avg !== null ? `<span class="badge star-b">★ ${avg.toFixed(1)}</span>` : '',
  ].join('');
}

// Warning badges for dishes containing excluded ingredients (Settings → Allergies & dislikes).
function exclBadge(s, r) {
  if (r.imported) return (s.exclusions?.allergies?.length || s.exclusions?.dislikes?.length)
    ? '<span class="badge allerg">⚠ not allergy-checked</span>' : '';
  const h = exclusionHits(r, s.exclusions);
  const names = (ids) => ids.map((id) => esc(exclName(id))).join(', ');
  return [
    h.allergies.length ? `<span class="badge allerg">⚠ ${names(h.allergies)}</span>` : '',
    h.allergiesPossible.length ? `<span class="badge allerg">⚠ may contain: ${names(h.allergiesPossible)}</span>` : '',
    h.dislikes.length ? `<span class="badge disl">${names(h.dislikes)}</span>` : '',
  ].join('');
}

// ---------- Week ----------
function meter(value, min, max) {
  const top = Math.max(max * 1.35, value * 1.05);
  const pct = (x) => `${Math.min(100, (x / top) * 100).toFixed(1)}%`;
  return `<div class="meter"><span class="band" style="left:${pct(min)};width:calc(${pct(max)} - ${pct(min)})"></span><span class="mark" style="left:${pct(value)}"></span></div>`;
}

function status(value, min, max, kind) {
  if (value < min) return { cls: 'warn', text: kind === 'protein' ? `${min - value} g short` : `${min - value} under` };
  if (value > max) return kind === 'protein' ? { cls: 'info', text: 'above range' } : { cls: 'warn', text: `${value - max} over` };
  return { cls: 'ok', text: 'on target' };
}

function personSummary(d, rules) {
  const p = d.person;
  const goal = perMealGoal(p, rules);
  if (d.protein == null || d.kcal == null) {
    return `<div class="person">
    <div class="person-name">${esc(p.name)}</div>
    <div class="stat"><div class="stat-line">Day estimate unavailable</div>
      <div class="fine">${d.unknownCount ? d.unknownCount + ' of ' : ''}this week's dishes have unknown nutrition, so no day estimate is shown.</div></div>
    <div class="goal">Per meal: <b>${goal.min}–${goal.max} g</b> protein</div>
  </div>`;
  }
  const ps = status(d.protein, p.proteinMin, p.proteinMax, 'protein');
  const ks = status(d.kcal, p.kcalMin, p.kcalMax, 'kcal');
  return `<div class="person">
    <div class="person-name">${esc(p.name)}</div>
    <div class="stat">
      <div class="stat-line"><b>${d.protein} g</b> protein</div>
      ${meter(d.protein, p.proteinMin, p.proteinMax)}
      <div class="fine">${p.proteinMin}–${p.proteinMax} g · <span class="st ${ps.cls}">${ps.text}</span></div>
    </div>
    <div class="stat">
      <div class="stat-line"><b>${d.kcal.toLocaleString()}</b> kcal</div>
      ${meter(d.kcal, p.kcalMin, p.kcalMax)}
      <div class="fine">${p.kcalMin.toLocaleString()}–${p.kcalMax.toLocaleString()} · <span class="st ${ks.cls}">${ks.text}</span></div>
    </div>
    ${d.carbs != null ? `<div class="stat"><div class="stat-line"><b>${d.carbs} g</b> carbs · <b>${d.fibre} g</b> fibre</div>
      <div class="fine">Fibre goal ${p.fibreTarget || 30} g · <span class="st ${d.fibre >= (p.fibreTarget || 30) ? 'ok' : 'warn'}">${d.fibre >= (p.fibreTarget || 30) ? 'on target' : `${(p.fibreTarget || 30) - d.fibre} g short`}</span></div></div>`
      : '<div class="fine">Carbs and fibre: add carbs and fibre to your fixed meals in Settings to see a day estimate.</div>'}
    <div class="goal">Per meal: <b>${goal.min}–${goal.max} g</b> protein</div>
  </div>`;
}

// 1.25 -> "1¼ servings", 0.75 -> "¾ serving".
function servingsText(x) {
  const whole = Math.floor(x + 1e-9);
  const frac = { 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' }[Math.round((x - whole) * 4) / 4] ?? '';
  const n = `${whole || (frac ? '' : '0')}${frac}`;
  return `${n} serving${x > 1 ? 's' : ''}`;
}

function dishCard(r, i, slot, s) {
  const final = !!s.plan.finalizedAt;
  const xActive = (s.exclusions?.allergies?.length || 0) + (s.exclusions?.dislikes?.length || 0) > 0;
  // The card sits in a swipe wrap: swipe left reveals Remove, swipe right
  // reveals Note, long-press toggles the lock (see the gesture handlers).
  return `<li class="dish-wrap" data-i="${i}">
    <div class="swipe-under" aria-hidden="true">
      <button class="swipe-act note-side" data-act="note-slot" data-i="${i}" tabindex="-1">${icon('note')}<span>Note</span></button>
      ${final ? '' : `<button class="swipe-act remove-side" data-act="remove-slot" data-i="${i}" tabindex="-1">${icon('x')}<span>Remove</span></button>`}
    </div>
    <div class="dish ${slot.locked && !final ? 'locked' : ''}">
    <div class="dish-top">
      <span class="badges">${ratingBadge(s, r)}${exclBadge(s, r)}${r.custom && xActive ? ' <span class="badge allerg">⚠ not allergy-checked</span>' : ''}</span>
      ${slot.locked && !final ? `<span class="locked-tag">${icon('lock')} Locked</span>` : ''}
    </div>
    <h3>${esc(r.name)}</h3>
    <div class="meta">${dietDot(r)} ${esc(r.cuisine)}${r.custom ? ' · nutrition unknown' : r.imported ? ` · fixed ${r.baseServings}-serving batch${r.diet === 'unknown' ? ' · diet not classified' : ''}${r.limitation ? ` · ${esc(r.limitation.summary)}` : ''} · ${nutritionLabel(r)}` : ` · ${icon('clock', 'sm')} ${r.time} min · ${PROTEIN_LABEL[r.mainProtein] || ''}`}</div>
    <div class="macros">${s.people.map((p) => {
      const m = mealFor(r, p, s.rules);
      if (m.protein == null) return `<span><b>${esc(p.name)}</b> <span class="fine">${nutritionLabel(r)}</span></span>`;
      const g = perMealGoal(p, s.rules);
      const cls = m.protein < g.min ? 'warn' : 'ok';
      const ap = r.nutritionApproximate ? '~' : '';
      return `<span><b>${esc(p.name)}</b> ${servingsText(m.portion)} · <span class="st ${cls}">${ap}${m.protein} g protein</span>${m.carbs != null ? ` · ${ap}${m.carbs} g carbs` : ''}${m.fibre != null ? ` · ${ap}${m.fibre} g fibre` : ''} · ${ap}${m.kcal} kcal</span>`;
    }).join('')}</div>
    ${slot.note ? `<div class="slot-note">${icon('note', 'sm')} ${esc(slot.note)}</div>` : ''}
    <div class="actions">
      ${final ? (r.imported
        ? `<button class="act" data-act="open-imported" data-id="${r.id}">${icon('play')}<span>Recipe</span></button>`
        : `<a class="act yt" href="${youtubeUrl(r)}" target="_blank" rel="noopener">${icon('play')}<span>YouTube</span></a>`) : r.custom ? `
      <button class="act primary-act" data-act="open-sheet" data-i="${i}">${icon('list')}<span>Pick…</span></button>
      <span class="act-spacer"></span>
      <details class="dish-more"><summary class="act icon-only" aria-label="More actions for ${esc(r.name)}">${icon('dots')}</summary>
        <button class="act ${slot.locked ? 'on' : ''}" data-act="lock" data-i="${i}">${icon(slot.locked ? 'lock' : 'unlock')}<span>${slot.locked ? 'Unlock' : 'Lock'}</span></button>
        <a class="act yt" href="${youtubeUrl(r)}" target="_blank" rel="noopener">${icon('play')}<span>YouTube</span></a>
      </details>` : `
      <button class="act primary-act" data-act="swap-random" data-i="${i}" ${slot.locked ? 'disabled' : ''}>${icon('shuffle')}<span>Swap</span></button>
      <span class="act-spacer"></span>
      <details class="dish-more"><summary class="act icon-only" aria-label="More actions for ${esc(r.name)}">${icon('dots')}</summary>
        <button class="act ${slot.locked ? 'on' : ''}" data-act="lock" data-i="${i}">${icon(slot.locked ? 'lock' : 'unlock')}<span>${slot.locked ? 'Unlock' : 'Lock'}</span></button>
        <button class="act" data-act="open-sheet" data-i="${i}">${icon('list')}<span>Pick…</span></button>
        ${r.imported
          ? `<button class="act" data-act="open-imported" data-id="${r.id}">${icon('play')}<span>Recipe</span></button>`
          : `<a class="act yt" href="${youtubeUrl(r)}" target="_blank" rel="noopener">${icon('play')}<span>YouTube</span></a>`}
      </details>`}
    </div>
    ${r.custom && r.customIngredients?.length ? `<details class="rate-wrap"><summary>Ingredients (as you wrote them)</summary><ul class="ings">${r.customIngredients.map((l) => `<li><span>${esc(l)}</span></li>`).join('')}</ul></details>` : ''}
    <details class="rate-wrap" ${s.ratings[r.id] ? 'open' : ''}><summary>Cooked it? Rate it</summary>${starsFor(s, r)}</details>
    </div>
  </li>`;
}

function counter(label, key, value, max) {
  return `<div class="counter"><span>${label}</span>
    <button data-act="count" data-k="${key}" data-d="-1" ${value <= 0 ? 'disabled' : ''} aria-label="Fewer ${label}">${icon('minus')}</button>
    <b>${value}</b>
    <button data-act="count" data-k="${key}" data-d="1" ${value >= max ? 'disabled' : ''} aria-label="More ${label}">${icon('plus')}</button></div>`;
}

function glanceChip(d) {
  const p = d.person;
  if (d.protein == null) return `<span class="pill">${esc(p.name)} · day estimate n/a</span>`;
  const ps = status(d.protein, p.proteinMin, p.proteinMax, 'protein');
  return `<span class="pill ${ps.cls}">${esc(p.name)} · ${ps.text}</span>`;
}

// "Cook from what we have": ingredients at home -> dishes that use them most.
function renderOnHand(s) {
  const have = s.onHand || [];
  const matches = have.length ? cookFrom(s, have).slice(0, 8) : [];
  const names = Object.values(INGREDIENTS).filter((i) => i.aisle !== 'spices').map((i) => i.name).sort();
  return `<section class="card onhand">
    <details ${have.length ? 'open' : ''}><summary><b>Cook from what we have</b> <span class="muted">· ${have.length ? `${have.length} ingredient${have.length === 1 ? '' : 's'} at home` : 'tell it what’s in the fridge'}</span></summary>
      <p class="fine">Add what you already have (say paneer and spinach) and see the dishes that use the most of it. Tap one to put it on a day.</p>
      <div class="chips wrapchips">${have.map((id) => `<span class="chip on">${esc(INGREDIENTS[id]?.name || id)} <button class="x" data-act="onhand-del" data-id="${id}" aria-label="Remove">×</button></span>`).join('')}</div>
      <div class="searchbar">${icon('search')}<input id="oh-q" list="oh-list" placeholder="Add an ingredient, e.g. paneer" autocomplete="off"></div>
      <datalist id="oh-list">${names.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>
      ${have.length && !matches.length ? '<p class="empty">No dishes use these yet. Try adding a protein like paneer, chicken or dal.</p>' : ''}
      <div class="sheet-list">${matches.map(({ r, used }) => `<button class="pick" data-act="onhand-pick" data-id="${r.id}">
        <span class="rname">${dietDot(r)} ${esc(r.name)}</span>
        <span class="meta">Uses ${used.map((id) => esc(INGREDIENTS[id]?.name || id)).join(', ')} · ${r.time} min · ${r.protein} g protein</span>
      </button>`).join('')}</div>
      ${have.length ? '<button class="link" data-act="onhand-clear">Clear the list</button>' : ''}
    </details>
  </section>`;
}

// Calendar for the current week: pick a day to see what's planned (lunch is
// the day before's dish, dinner that day's), what each of you logged, and
// change it or log what you ate.
function renderCalendar(s) {
  const startDay = s.rules.startDay ?? 0;
  const cur = currentWeekStart(startDay);
  const today = localISO();
  const end = dayISO(cur, WEEK_DAYS);
  const sel = ui.calDay && ui.calDay >= cur && ui.calDay < end ? ui.calDay : today;
  const planIsThis = s.plan.weekOf === cur;
  const pills = [...Array(WEEK_DAYS).keys()].map((i) => {
    const iso = dayISO(cur, i);
    const d = new Date(`${iso}T12:00:00`);
    return `<button class="cal-day ${iso === sel ? 'on' : ''} ${iso === today ? 'today' : ''}" data-act="cal-day" data-date="${iso}" aria-pressed="${iso === sel}">
      <span>${d.toLocaleDateString('en-AU', { weekday: 'short' })}</span><b>${d.getDate()}</b></button>`;
  }).join('');
  const selDate = new Date(`${sel}T12:00:00`);
  const selLabel = `${selDate.toLocaleDateString('en-AU', { weekday: 'long' })} ${selDate.getDate()} ${selDate.toLocaleDateString('en-AU', { month: 'short' })}${sel === today ? ' · today' : ''}`;
  let body;
  if (!planIsThis) {
    const rel = weekRelation(s.plan.weekOf, startDay);
    body = rel === 'past' || !s.plan.weekOf
      ? `<p class="fine">Your plan is still for ${esc(weekRangeLabel(s.plan.weekOf) || 'an old week')}.</p>
         <button class="btn primary" data-act="start-this-week">${icon('list')} Plan this week (${esc(weekRangeLabel(cur))})</button>`
      : `<p class="fine">The plan below is for ${esc(weekRangeLabel(s.plan.weekOf))}. This week wasn’t planned in the app - log what you eat each day.</p>
         <button class="btn" data-act="week-log-day" data-date="${sel}">${sel <= today ? 'Log what you ate' : 'Open the log'}</button>`;
  } else {
    const idx = Math.round((selDate - new Date(`${cur}T12:00:00`)) / 86400000);
    const on = plannedOnDay(s, sel);
    const meal = (label, id) => {
      const r = id && dishById(s, id);
      if (!r) return `<div class="cal-meal"><span class="muted">${label}</span><span class="muted">Nothing planned</span></div>`;
      const who = s.people.map((p) => { const m = mealFor(r, p, s.rules); return m.protein == null ? esc(p.name) : `${esc(p.name)} ${servingsText(m.portion)} · ${m.protein} g`; }).join(' · ');
      return `<div class="cal-meal"><span class="muted">${label}</span><span>${dietDot(r)} <b>${esc(r.name)}</b><br><span class="fine">${who}</span></span></div>`;
    };
    const logged = s.people.map((p, pi) => {
      const e = s.days?.[sel]?.[pi] || {};
      const name = (v, field) => (!v ? null : v === 'skipped' ? 'skipped' : v === 'other' ? (e[`${field}Text`] || 'something else') : dishById(s, v)?.name || 'a dish');
      const parts = [['Lunch', name(e.lunch, 'lunch')], ['Dinner', name(e.dinner, 'dinner')]].filter(([, v]) => v);
      return parts.length ? `<div class="fine">${esc(p.name)} logged: ${parts.map(([k, v]) => `${k} ${esc(v)}`).join(' · ')}</div>` : '';
    }).join('');
    body = `${meal('Lunch', on.lunch)}${meal('Dinner', on.dinner)}${logged}
      <div class="btnrow">
        ${sel <= today ? `<button class="btn small primary" data-act="week-log-day" data-date="${sel}">${sel === today ? 'Log what I’m eating' : 'Log what I ate'}</button>` : ''}
        ${s.plan.finalizedAt ? '' : `<button class="btn small" data-act="add-day" data-day="${idx}">${icon('search')} ${on.dinner ? 'Change dinner' : 'Add a dinner'}</button>`}
      </div>`;
  }
  return `<section class="card calendar">
    <h2>What we’re eating</h2>
    <div class="cal-strip">${pills}</div>
    <h3 class="cal-title">${selLabel}</h3>
    ${body}
  </section>`;
}

function renderWeek(s) {
  const recipes = planRecipes(s);
  const totalTime = recipes.reduce((a, r) => a + (r.time || 0), 0);
  const noTimeCount = recipes.filter((r) => r.time == null).length;
  const timeLabel = noTimeCount
    ? `${fmtTime(totalTime)} cooking for the dishes with listed times · time not listed for ${noTimeCount}`
    : `${fmtTime(totalTime)} cooking in total`;
  const lockedCount = s.plan.slots.filter((x) => x.locked).length;
  const weekOf = s.plan.weekOf || weekStart(s.rules.startDay ?? 0);
  const byDay = new Map(s.plan.slots.map((slot, i) => [slot.day, { slot, i, r: dishById(s, slot.id) }]));
  const kinds = [...Array(WEEK_DAYS).keys()].map((d) => { const x = byDay.get(d); return x?.r ? slotKind(x.slot, x.r, s.rules) : null; });
  const weekendWarn = s.plan.slots.length && weekendMisses(kinds, weekOf)
    ? `<p class="fine st warn day-warn">Saturday and Sunday should each have exactly one non-veg meal. Shuffle, or change the chicken/veg mix, to fix it.</p>` : '';
  const dayBlock = (d) => {
    const iso = dayISO(weekOf, d);
    const date = new Date(`${iso}T12:00:00`);
    const wd = date.toLocaleDateString('en-AU', { weekday: 'long' });
    const label = `${wd} ${date.getDate()} ${date.toLocaleDateString('en-AU', { month: 'short' })}`;
    const x = byDay.get(d);
    const prev = byDay.get(d - 1)?.r;
    const lunch = prev ? `Lunch: ${esc(prev.name)} (leftovers)` : d === 0 ? 'Lunch: your call' : 'Lunch: nothing planned';
    const today = iso === localISO();
    const logLink = iso <= localISO() ? ` <button class="link" data-act="week-log-day" data-date="${iso}">${today ? 'Log what you’re eating' : 'Log what you ate'}</button>` : '';
    const head = `<div class="day-head"><b>${label}</b>${today ? ' <span class="badge">Today</span>' : ''}${isWeekendISO(iso) ? ' <span class="badge">Weekend</span>' : ''}${x?.slot.pinned ? ` <span class="badge">${icon('lock', 'sm')} Pinned</span>` : ''}${logLink}<div class="fine">${lunch} · Dinner below, leftovers are tomorrow's lunch</div></div>`;
    if (x?.r) return `<section class="day-block">${head}<ol class="dishes">${dishCard(x.r, x.i, x.slot, s)}</ol></section>`;
    return `<section class="day-block">${head}<div class="dish empty-day"><p class="muted">No dinner planned</p>
      ${s.plan.finalizedAt ? '' : `<button class="btn small" data-act="add-day" data-day="${d}">${icon('plus')} Add a dish for ${wd}</button>`}</div></section>`;
  };
  if (ui.checkin) return renderCheckin(s);
  if (ui.wiz) return renderWizard(s);
  // Name the week the plan is actually for (it's next week's after "Finish week"), with dates.
  const rel = weekRelation(s.plan.weekOf, s.rules.startDay ?? 0);
  const range = weekRangeLabel(s.plan.weekOf);
  const heading = rel === 'this' ? 'This week' : rel === 'next' ? 'Next week' : `Week of ${fmtWeek(s.plan.weekOf)}`;
  return `${renderPlanCta(s)}
  ${renderCalendar(s)}
  <section class="card summary">
    <div class="summary-head"><div><h2>${heading}</h2>
      <div class="muted">${range ? `${range} · ` : ''}${recipes.length} dishes · ${timeLabel}</div></div></div>
    <div class="glance-chips">${daily(s).map(glanceChip).join('')}</div>
    <details class="nutrition-detail"><summary>Nutrition details <span class="chev" aria-hidden="true">›</span></summary>
      <div class="people">${daily(s).map((d) => personSummary(d, s.rules)).join('')}</div>
      <p class="fine">Average day: ${s.rules.mealsPerDish === 2 ? 'lunch + dinner from these dishes' : 'dinner from these dishes'}, plus shake, breakfast &amp; snacks from Settings. ${s.rules.autoPortion === false ? 'Portions come from the sliders in Settings.' : 'Each person’s portion of every dish is sized to their protein goal.'}</p>
    </details>
  </section>

  ${s.plan.finalizedAt ? `<section class="card final-card">
    <div><b>${icon('check')} Week ${s.history.length + 1} · finalized ${fmtDate(s.plan.finalizedAt)}</b>
      <div class="muted">${range ? `These are the dishes for ${range}.` : "These are this week's dishes."} The grocery list and Friday check-in use exactly these.</div></div>
    <div class="final-actions">
      <button class="btn small primary" data-act="share-menu">${icon('share')} Share menu</button>
      <a class="btn small" href="${menuUrl(s.history.length + 1, s.plan.weekOf, s.plan.slots.map((x) => x.id))}" target="_blank" rel="noopener">Menu page</a>
      <button class="link" data-act="unfinalize">Edit week</button>
    </div>
  </section>` : ''}

  ${!s.plan.slots.length ? '' : s.plan.finalizedAt
    ? `<p class="fine gesture-hint">Week finalized — tap “Edit week” above to change dishes · swipe right on a dish for a note</p>`
    : `<p class="fine gesture-hint">Long-press a dish to lock it · swipe left to remove · swipe right for a note</p>`}

  ${weekendWarn}
  ${[...Array(WEEK_DAYS).keys()].map(dayBlock).join('')}

  ${s.plan.finalizedAt ? '' : `<div class="remix-row">
    <span class="mix-count">Planner target: ${s.rules.chickenDishes} chicken · ${s.rules.vegDishes} veg</span>
    <button class="btn small" data-act="search-week">${icon('search')} Search</button>
    <button class="btn small" data-act="shuffle">${icon('shuffle')} Shuffle${lockedCount ? ` (keeps ${lockedCount} locked)` : ''}</button>
    <details class="mix-detail"><summary>Change the mix</summary>
      <div class="toolbar">
        ${counter('Chicken', 'chickenDishes', s.rules.chickenDishes, 7 - s.rules.vegDishes)}
        ${counter('Veg', 'vegDishes', s.rules.vegDishes, 7 - s.rules.chickenDishes)}
      </div>
    </details>
  </div>`}

  ${s.plan.finalizedAt ? '' : renderOnHand(s)}

  <div class="stack">
    ${s.plan.finalizedAt
      ? `<button class="btn primary wide" data-act="tab" data-tab="groceries">${icon('cart')} Grocery list</button>`
      : `<button class="btn primary wide" data-act="finalize">${icon('check')} Finalize these ${recipes.length} dishes → grocery list</button>`}
    <button class="btn wide ghost" data-act="tab" data-tab="prep">${icon('clock')} Plan my prep</button>
    <button class="btn wide ghost" data-act="checkin-open">${icon('check')} Weekly check-in</button>
  </div>
  ${renderNextWeek(s)}
  ${pastWeeks(s)}`;
}

// Every finalized week (this one included) with each dish's recipe link, newest first.
function pastWeeks(s) {
  const weeks = s.history.map((h, i) => ({ ...h, no: i + 1 }));
  if (s.plan.finalizedAt) {
    weeks.push({ weekOf: s.plan.weekOf, finalizedAt: s.plan.finalizedAt, ids: s.plan.slots.map((x) => x.id),
      cooked: s.plan.cooked, no: s.history.length + 1, current: true });
  }
  if (!weeks.length) return '';
  return `<details class="card past" ${s.history.length ? '' : 'open'}>
    <summary><b>Saved weeks</b> <span class="muted">(${weeks.length})</span></summary>
    ${weeks.reverse().map((h) => `<div class="past-week">
      <div class="past-head"><span>Week ${h.no} · ${fmtWeek(h.weekOf)}${h.current ? ' <span class="badge reg">This week</span>' : ''}${h.finalizedAt ? '' : ' <span class="fine">(not finalized)</span>'}</span>
        <a class="link" href="${menuUrl(h.no, h.weekOf, h.ids)}" target="_blank" rel="noopener">Menu page</a></div>
      <ul>${h.ids.map((id) => dishById(s, id)).filter(Boolean).map((r) => {
        const c = h.cooked?.[r.id];
        const avg = ratingOf(s, r.id);
        return `<li><span>${c === true ? '✓' : c === false ? '✗' : '·'} ${esc(r.name)}${avg !== null ? ` <span class="badge star-b">★ ${avg.toFixed(1)}</span>` : ''}</span>
          <a class="link" href="${youtubeUrl(r)}" target="_blank" rel="noopener">Recipe</a></li>`;
      }).join('')}</ul>
    </div>`).join('')}
  </details>`;
}

function renderCheckin(s) {
  const recipes = planRecipes(s);
  const cooked = s.plan.cooked || {};
  const carry = s.plan.carry || {};
  const answered = recipes.filter((r) => cooked[r.id] !== undefined).length;
  return `
  <section class="card">
    <h2>Weekly check-in</h2>
    <p class="muted">For each dish: did you cook it, and how much did you each like it? Your stars decide how often it comes back. Anything you didn't cook can move to next week.</p>
    <div class="fine">${answered} of ${recipes.length} answered</div>
  </section>
  <ol class="dishes">${recipes.map((r) => {
    const c = cooked[r.id];
    return `<li class="dish">
      <h3>${esc(r.name)}</h3>
      <div class="meta">${dietDot(r)} ${esc(r.cuisine)}${r.time == null ? ' · time not listed' : ` · ${r.time} min`}</div>
      <div class="seg yesno">
        <button class="${c === true ? 'on' : ''}" data-act="cooked" data-id="${r.id}" data-v="1">Cooked it</button>
        <button class="${c === false ? 'on' : ''}" data-act="cooked" data-id="${r.id}" data-v="0">Didn't cook</button>
      </div>
      ${c === true ? starsFor(s, r) : ''}
      ${c === false ? `<label class="toggle small carry"><input type="checkbox" data-act="carry" data-id="${r.id}" ${carry[r.id] !== false ? 'checked' : ''}><span>Move it to next week (you may already have the groceries)</span></label>` : ''}
    </li>`;
  }).join('')}</ol>
  <div class="stack">
    <button class="btn primary wide" data-act="finish-week" ${answered < recipes.length ? 'disabled' : ''}>Finish week &amp; plan next week</button>
    <button class="btn ghost wide" data-act="checkin-close">Back to this week</button>
  </div>`;
}
const daily = (s) => dailyEstimate(s);

// ---------- Recipes ----------
function filteredRecipes(s) {
  const q = ui.search.trim().toLowerCase();
  const list = RECIPES.filter((r) => {
    if (ui.group === 'Hidden') { if (!s.hidden.includes(r.id)) return false; }
    else {
      if (s.hidden.includes(r.id)) return false;
      if (ui.group === 'Our regulars' && !r.regular) return false;
      if (ui.group === 'Top rated' && !((ratingOf(s, r.id) ?? 0) >= 4)) return false;
      if (ui.group === 'Rated' && ratingOf(s, r.id) === null) return false;
      if (GROUPS.includes(ui.group) && r.group !== ui.group) return false;
    }
    if (ui.vegOnly && !isVeg(r, s.rules.eggsCountAsVeg)) return false;
    if (ui.quick && r.time > 30) return false;
    if (q && !(r.name.toLowerCase().includes(q) || (r.cuisine || '').toLowerCase().includes(q)
      || r.items.some((it) => INGREDIENTS[it.id].name.toLowerCase().includes(q)))) return false;
    return true;
  });
  // Dishes with unknown nutrition can't be ranked on it - they sort last.
  const nn = (x) => (x == null ? null : x);
  const nullLast = (va, vb) => (va == null ? 1 : 0) - (vb == null ? 1 : 0);
  const sorters = {
    smart: (a, b) => nullLast(nn(a.protein) == null || nn(a.kcal) == null ? null : 1, nn(b.protein) == null || nn(b.kcal) == null ? null : 1) || (b.protein * 4) / b.kcal - (a.protein * 4) / a.kcal,
    rating: (a, b) => (ratingOf(s, b.id) ?? (b.regular ? 3.5 : 0)) - (ratingOf(s, a.id) ?? (a.regular ? 3.5 : 0)),
    protein: (a, b) => nullLast(a.protein, b.protein) || b.protein - a.protein,
    kcal: (a, b) => nullLast(a.kcal, b.kcal) || a.kcal - b.kcal,
    time: (a, b) => a.time - b.time,
    name: (a, b) => a.name.localeCompare(b.name),
  };
  return list.sort(sorters[ui.sort]);
}

function ingredientList(r, s) {
  const factor = scaleFactor(s, r);
  const xa = new Set(s.exclusions?.allergies || []);
  const xd = new Set(s.exclusions?.dislikes || []);
  return `<ul class="ings">${r.items.map(({ id, qty }) => {
    const ing = INGREDIENTS[id];
    const cls = xa.has(id) ? 'xa' : xd.has(id) ? 'xd' : '';
    return `<li${cls ? ` class="${cls}"` : ''}><span>${esc(ing.name)}</span><span>${esc(qtyText(formatQty(ing, qty * factor)))}</span></li>`;
  }).join('')}</ul>`;
}

function recipeRow(r, s) {
  const inWeek = s.plan.slots.some((x) => x.id === r.id);
  const hidden = s.hidden.includes(r.id);
  const open = ui.expanded === r.id;
  return `<div class="rrow ${open ? 'open' : ''}">
    <button class="rrow-main" data-act="expand" data-id="${r.id}">
      <span class="rname">${dietDot(r)} ${esc(r.name)}</span>
      <span class="badges">${ratingBadge(s, r)}${exclBadge(s, r)}</span>
      <span class="meta">${esc(r.cuisine)} · ${r.time} min · ${r.tags.includes('ip') ? 'Instant Pot · ' : ''}${r.tags.includes('af') ? 'air fryer · ' : ''}${PROTEIN_LABEL[r.mainProtein] || ''}</span>
      <span class="per">${r.protein == null
        ? `<span class="fine">nutrition unknown</span>`
        : `<b>${r.nutritionApproximate ? '~' : ''}${r.protein} g</b> protein · ${r.nutritionApproximate ? '~' : ''}${r.kcal} kcal${r.nutritionApproximate ? ' <span class="fine">approx.</span>' : ''} <span class="fine">per standard serving</span>`}</span>
    </button>
    <div class="rrow-actions">
      <button class="act icon-only ${hidden ? 'on' : ''}" data-act="hide" data-id="${r.id}" aria-label="${hidden ? 'Unhide' : 'Never suggest'}">${icon('hide')}</button>
      <button class="act add ${inWeek ? 'on' : ''}" data-act="add" data-id="${r.id}" ${inWeek ? 'disabled' : ''}>${icon(inWeek ? 'check' : 'plus')}<span>${inWeek ? 'In week' : 'Add'}</span></button>
    </div>
    ${open ? `<div class="rrow-detail">
      ${starsFor(s, r)}
      <div class="fine">Rough ingredients for your household (${s.rules.mealsPerDish === 2 ? 'dinner + lunch' : 'dinner'}):</div>
      ${ingredientList(r, s)}
      <a class="btn small" href="${youtubeUrl(r)}" target="_blank" rel="noopener">${icon('play')} Find it on YouTube</a>
    </div>` : ''}
  </div>`;
}

const RECIPE_PAGE = 30;
function ideaRow(idea) {
  return `<div class="rrow">
    <button class="rrow-main" data-act="open-idea" data-id="${esc(idea.id)}">
      <span class="rname">${esc(idea.name)}</span>
      <span class="badges"><span class="badge">idea</span></span>
      <span class="meta">${esc(idea.countries.join(' · '))}</span>
      <span class="per"><span class="fine">${esc(idea.blurb)}</span></span>
    </button>
  </div>`;
}

const IDEA_PAGE = 40;
function renderIdeaList(s) {
  const el = $('#recipe-list');
  if (!el) return;
  const q = ui.search.toLowerCase();
  const list = IDEAS.filter((i) => ideaMatches(i, q));
  const shown = ui.showAll ? list : list.slice(0, IDEA_PAGE);
  el.innerHTML = `<div class="fine count">Showing ${shown.length} of ${list.length} dish ideas</div>
    <p class="fine">Ideas to explore, not recipes - they can't go into your week or shopping list.</p>`
    + (list.length ? shown.map(ideaRow).join('') : '<p class="empty">Nothing matches - try fewer words.</p>')
    + (!ui.showAll && list.length > IDEA_PAGE
      ? `<button class="btn wide show-more" data-act="recipes-more">Show all ${list.length} ideas</button>` : '');
}

function renderRecipeList(s) {
  if (ui.group === 'Dish ideas') { renderIdeaList(s); return; }
  const list = filteredRecipes(s);
  const el = $('#recipe-list');
  if (!el) return;
  const shown = ui.showAll ? list : list.slice(0, RECIPE_PAGE);
  el.innerHTML = `<div class="fine count">Showing ${shown.length} of ${list.length} dishes</div>`
    + (list.length ? shown.map((r) => recipeRow(r, s)).join('') : '<p class="empty">Nothing matches — try fewer filters.</p>')
    + (!ui.showAll && list.length > RECIPE_PAGE
      ? `<button class="btn wide show-more" data-act="recipes-more">Show all ${list.length} dishes</button>` : '');
  const q = ui.search.toLowerCase();
  const imp = ui.group === 'All' ? importedList().filter(r => importedMatches(r, s, { query: q, vegOnly: ui.vegOnly, quick: ui.quick })) : [];
  if (imp.length) {
    el.innerHTML += `<h3 class="fine count">Imported (not allergy-checked)</h3>` + imp.map((r) => `<div class="rrow">
    <button class="rrow-main" data-act="open-imported" data-id="${r.id}">
      <span class="rname">${dietDot(r)} ${esc(r.name)}</span>
      <span class="badges">${exclBadge(s, r)}</span>
      <span class="meta">${esc(r.cuisine)} · fixed ${r.baseServings}-serving batch${r.diet === 'unknown' ? ' · diet not classified' : ''}${r.limitation ? ` · ${esc(r.limitation.summary)}` : ''}</span>
      <span class="per"><span class="fine">${nutritionLabel(r)}</span></span>
    </button>
  </div>`).join('');
  }
}

function renderRecipes(s) {
  const ideaMode = ui.group === 'Dish ideas';
  const groups = ['All', 'Dish ideas', 'Our regulars', 'Top rated', 'Rated', ...GROUPS, ...(s.hidden.length ? ['Hidden'] : [])];
  return `
  <div class="searchbar">${icon('search')}<input id="q" type="search" placeholder="${ideaMode ? 'Search dish ideas…' : 'Search dishes or ingredients…'}" value="${esc(ui.search)}" autocomplete="off"></div>
  <div class="chips">${groups.map((g) => `<button class="chip ${ui.group === g ? 'on' : ''}" data-act="group" data-g="${esc(g)}">${esc(g)}${g === 'Hidden' ? ` (${s.hidden.length})` : ''}</button>`).join('')}
    ${ideaMode ? '' : `<button class="chip ${ui.vegOnly ? 'on' : ''}" data-act="rtoggle" data-k="vegOnly">Veg only</button>
    <button class="chip ${ui.quick ? 'on' : ''}" data-act="rtoggle" data-k="quick">≤ 30 min</button>`}</div>
  ${ideaMode ? '' : `<div class="filters">
    <select data-ui="sort" aria-label="Sort">
      ${[['smart', 'Most protein per calorie'], ['rating', 'Highest rated'], ['protein', 'Most protein'], ['kcal', 'Fewest calories'], ['time', 'Quickest'], ['name', 'A–Z']]
        .map(([v, l]) => `<option value="${v}" ${ui.sort === v ? 'selected' : ''}>${l}</option>`).join('')}
    </select>
  </div>`}
  <div id="recipe-list"></div>`;
}

// ---------- Groceries ----------
function gItem(i, pantry) {
  const habit = i.text.startsWith('usually');
  const qty = (ui.showAmounts || habit || i.extraId || i.key.startsWith('p:') || i.key.startsWith('src:')) && i.text ? `<span class="qty">${esc(i.text)}</span>` : '';
  return `<div class="gitem ${i.checked ? 'done' : ''}">
    ${pantry ? '' : `<label class="check"><input type="checkbox" data-act="check" data-key="${esc(i.key)}" ${i.checked ? 'checked' : ''}><span class="box">${icon('check')}</span></label>`}
    <div class="gtext">
      <div class="gname">${esc(i.name)} ${qty}</div>
      ${i.dishes.length ? `<div class="fine">${esc([...new Set(i.dishes)].join(' · '))}</div>` : ''}
      ${ui.logBought && !pantry ? `<input class="bought" data-bought="${esc(i.key)}" value="${esc(i.bought)}" placeholder="How much did you get? e.g. 1 kg, 2 packs" autocomplete="off">` : ''}
    </div>
    ${i.id ? `<button class="link" data-act="pantry" data-id="${i.id}" data-v="${pantry ? 'false' : 'true'}">${pantry ? 'Need to buy' : 'Have it'}</button>`
      : i.extraId ? `<button class="link" data-grocery-action="edit-extra" data-id="${esc(i.extraId)}">Edit</button><button class="act icon-only" data-act="del-extra" data-id="${esc(i.extraId)}" aria-label="Remove">${icon('x')}</button>` : ''}
  </div>${i.extraId ? `<div data-extra-editor="${esc(i.extraId)}" hidden class="card"></div>` : ''}`;
}

function groceryNavRows(s) {
  return `<section class="card navrows">
    <button class="navrow" data-act="gsection" data-v="extras"><span><b>Beyond the recipes</b><small>Drinks, snacks, breakfast, household — kept between weeks</small></span><span class="chev">›</span></button>
    <button class="navrow" data-act="gsection" data-v="parties"><span><b>Guests &amp; parties</b><small>Extra dishes when people come over${s.occasions?.length ? ` · ${s.occasions.length} planned` : ''}</small></span><span class="chev">›</span></button>
    <button class="navrow" data-act="tab" data-tab="bought"><span><b>Receipts &amp; spend</b><small>Photos of receipts, prices and shopping habits</small></span><span class="chev">›</span></button>
  </section>`;
}

function renderGroceries(s0) {
  if (ui.gsection === 'extras') return renderExtrasCard(s0);
  if (ui.gsection === 'parties') return renderPartiesCard(s0);
  const next = groceryWeek(s0) === 'next';
  const s = next ? asNextWeek(s0) : s0;
  const weekSwitch = s0.nextPlan ? `<div class="chips gview week-switch">${[['this', `This week · ${fmtWeek(s0.plan.weekOf)}`], ['next', `Next week · ${fmtWeek(s0.nextPlan.weekOf)}`]]
    .map(([v, l]) => `<button class="chip ${(next ? 'next' : 'this') === v ? 'on' : ''}" data-act="gweek" data-v="${v}">${l}</button>`).join('')}</div>` : '';
  const g = buildGrocery(s);
  const done = g.shop.filter((i) => i.checked).length;
  const logged = g.shop.filter((i) => i.bought).length;
  const draft = s.plan.finalizedAt ? '' : SIMPLE ? `<section class="card banner"><div><b>Not locked yet</b>
    <div class="muted">${next ? 'Next' : 'This'} week's menu hasn't been locked, so this list may change. Plan and lock the menu first.</div></div>
    <button class="btn primary" data-act="tab" data-tab="plan">Plan</button></section>` : `<section class="card banner"><div><b>Draft list</b>
    <div class="muted">Finalize ${next ? 'next' : 'this'} week's dishes so the list doesn't change after you shop.</div></div>
    <button class="btn primary" data-act="finalize" ${next ? 'data-week="next"' : ''}>Finalize</button></section>`;
  const view = ui.gview;
  const shopGroups = g.shopGroups
    .map((grp) => ({ ...grp, items: grp.items.filter((i) => view === 'bought' ? i.checked : !i.checked) }))
    .filter((grp) => grp.items.length);
  const listBody = view === 'have'
    ? (g.pantry.length
      ? `<p class="fine" style="margin:0 4px 10px">Staples you usually have — not on the shopping list. Tap “Need to buy” if you're out.</p>
        ${g.pantryGroups.map((grp) => `<section class="gsec"><h3>${esc(grp.label)}</h3>${grp.items.map((i) => gItem(i, true)).join('')}</section>`).join('')}`
      : '<p class="empty">No pantry staples listed.</p>')
    : (shopGroups.length
      ? shopGroups.map((grp) => `<section class="gsec"><h3>${esc(grp.label)}</h3>${grp.items.map((i) => gItem(i, false)).join('')}</section>`).join('')
      : `<p class="empty">${view === 'bought' ? 'Nothing ticked off yet.' : 'Everything is ticked off — nice one.'}</p>`);
  return `${weekSwitch}${draft}
  <section class="card">
    <h2>Shopping list${next ? ' · next week' : ''}</h2>
    <div class="muted">${planRecipes(s).length} dishes · ${done} of ${g.shop.length} ticked${logged ? ` · ${logged} amount${logged === 1 ? '' : 's'} logged` : ''}</div>
    ${g.pricedCount ? `<div class="fine">About $${Math.round(g.cost)} for the ${g.pricedCount} items with prices from your receipts</div>` : ''}
    <div class="chips gview">${[['tobuy', 'To buy'], ['have', 'Already have'], ['bought', `Bought${done ? ` (${done})` : ''}`]]
      .map(([v, l]) => `<button class="chip ${view === v ? 'on' : ''}" data-act="gview" data-v="${v}">${l}</button>`).join('')}</div>
    <div class="btnrow share-row">
      <button class="btn primary" data-act="share">${icon('share')} Share</button>
      <details class="share-more"><summary class="btn">More</summary>
        <div class="share-more-body">
          <div class="btnrow">
            <button class="btn" data-act="export">${icon('download')} Excel</button>
            <button class="btn" data-act="copy">${icon('copy')} Copy</button>
          </div>
          <p class="fine">“Share” opens your phone's share sheet. Pick Google Keep to get one note with this week's dishes and the shopping list. In Keep, tap ⋮ → Show checkboxes to tick items off.</p>
          <div class="gtoggles">
            <label class="toggle"><input type="checkbox" data-act="toggle-amounts" ${ui.showAmounts ? 'checked' : ''}><span>Show rough amounts</span></label>
            <label class="toggle"><input type="checkbox" data-act="toggle-log" ${ui.logBought ? 'checked' : ''}><span>Log what we bought</span></label>
          </div>
          ${ui.logBought ? '<p class="fine">Type roughly how much you got of each item. It’s saved with this week, and over time it lets the app suggest amounts that match how you actually shop.</p>' : ''}
        </div>
      </details>
    </div>
  </section>
  ${listBody}
  ${view === 'bought' && done ? `<button class="btn ghost wide" data-act="uncheck-all">Untick everything</button>` : ''}
  ${SIMPLE ? '' : groceryNavRows(s)}`;
}

// ---------- Settings ----------
const num = (path, value, attrs = '') => `<input type="number" inputmode="decimal" data-set="${path}" value="${value}" ${attrs}>`;
function segSet(path, value, options) {
  return `<div class="seg">${options.map(([v, l]) => `<button class="${value === v ? 'on' : ''}" data-act="set" data-path="${path}" data-value="${v}">${l}</button>`).join('')}</div>`;
}

function pushUi(s) {
  const name = s.people[ui.logPerson]?.name || 'this person';
  if (ui.pushStatus === 'unsupported') return "<p class='fine'>This browser can't do push notifications. On iPhone, use the installed app (Share → Add to Home Screen).</p>";
  if (ui.pushStatus === 'blocked') return "<p class='fine'>Notifications are blocked for this app in the browser settings.</p>";
  if (!getConfig()?.url) return "<p class='fine'>Set up Sync between phones below first — reminders are sent through your household.</p>";
  if (ui.pushStatus === 'on') return `<p class="fine">Reminders are on for ${esc(name)} on this phone — they arrive even when the app is closed.</p>
    <button class="btn ghost" data-act="push-disable">Stop reminders on this phone</button>`;
  return `<button class="btn wide wrap" data-act="push-enable">Remind ${esc(name)} on this phone, even when the app is closed</button>
    <p class="fine">Sends a \"Did you drink water?\" check-in at noon and 6pm — tap it and answer Yes or No — plus a 10pm check-in asking how many coffees, teas, milks and shakes you had. Nothing after 10pm.</p>`;
}

// ---------- Exclusions (allergies & dislikes) ----------
// Quick-add suggestions, filtered to ids that actually exist in the catalog.
const X_SUGGEST = ['peanuts', 'peanut_butter', 'cashews', 'sesame_seeds', 'sesame_oil', 'egg', 'soy_sauce', 'tofu', 'soya_chunks', 'fish_sauce', 'coconut_milk', 'mushrooms', 'coriander', 'capsicum', 'eggplant', 'okra', 'olives', 'halloumi'];

// ALLERGEN_CATS lives in data.js (shared with tests).
const catToken = (c) => `cat:${c}`;
const exclName = (id) => id.startsWith('cat:') ? (ALLERGEN_CATS[id.slice(4)] || id) : (INGREDIENTS[id]?.name || id);

function renderXResults(s, kind) {
  const el = $(`#xres-${kind}`);
  if (!el) return;
  const q = (ui.xq[kind] || '').trim().toLowerCase();
  const taken = new Set([...(s.exclusions?.allergies || []), ...(s.exclusions?.dislikes || [])]);
  const ids = (q
    ? Object.keys(INGREDIENTS).filter((id) => !taken.has(id) && INGREDIENTS[id].name.toLowerCase().includes(q)).slice(0, 8)
    : X_SUGGEST.filter((id) => INGREDIENTS[id] && !taken.has(id)).slice(0, 8));
  const catIds = kind === 'allergies'
    ? Object.keys(ALLERGEN_CATS).filter((c) => !taken.has(catToken(c)) && (!q || ALLERGEN_CATS[c].toLowerCase().includes(q)))
    : [];
  const catRow = catIds.length
    ? `<div class="chips wrapchips">${catIds.map((c) => `<button class="chip" data-act="xadd" data-k="${kind}" data-id="${catToken(c)}">${esc(ALLERGEN_CATS[c])} <span class="fine">(any)</span></button>`).join('')}</div>
      <p class="fine">Broad categories - match tagged ingredients and known made-from forms like tahini for sesame.</p>` : '';
  el.innerHTML = (catIds.length || ids.length)
    ? `${catRow}<div class="chips wrapchips">${ids.map((id) => `<button class="chip" data-act="xadd" data-k="${kind}" data-id="${id}">${esc(INGREDIENTS[id].name)}</button>`).join('')}</div>
      ${q ? '' : '<p class="fine">Suggestions — search above for anything else.</p>'}`
    : '<p class="fine">No matching ingredients.</p>';
}

function renderExclusions(s) {
  const section = (kind, title, hint) => {
    const ids = s.exclusions?.[kind] || [];
    const chips = ids.length
      ? ids.map((id) => `<span class="chip x${kind === 'allergies' ? 'a' : 'd'}">${esc(exclName(id))}<button class="x" data-act="xdel" data-k="${kind}" data-id="${id}" aria-label="Remove ${esc(exclName(id))}">×</button></span>`).join('')
      : '<span class="fine">None added.</span>';
    return `<h3 class="xtitle">${title} <span class="fine">${hint}</span></h3>
      <div class="chips wrapchips">${chips}</div>
      <div class="searchbar">${icon('search')}<input id="xq-${kind}" type="search" placeholder="Add an ingredient…" value="${esc(ui.xq[kind])}" autocomplete="off"></div>
      <div id="xres-${kind}"></div>`;
  };
  return `<section class="card">
    <h2>Allergies &amp; dislikes</h2>
    <p class="fine">Dishes listing these ingredients are skipped when you shuffle, and don't come up as swaps or in the dish picker. Dishes already in this week's plan get a warning badge so you can swap them out.</p>
    ${section('allergies', 'Allergies', 'skipped by the planner')}
    ${section('dislikes', 'Dislikes', 'also skipped')}
    <p class="fine"><b>Worth knowing:</b> Two Plates checks the ingredients written into its own recipes, plus direct forms of the same food (e.g. peanut butter counts as peanuts) and, for allergies, things made from an excluded food (e.g. tahini counts as sesame). Broad categories cover items whose exact variety is unknown. Where a packaged sauce or paste traditionally contains an allergen but recipes vary by brand, dishes are conservatively skipped and marked "may contain" rather than treated as confirmed or cleared. Cross-contact isn't tracked and no filter can guarantee safety. For a serious allergy, always check labels yourself.</p>
  </section>`;
}

function renderAccount() {
  if (!authReady()) return `<section class="card"><h2>Account</h2><p class="fine">Checking sign-in…</p></section>`;
  const u = authUser();
  if (!u) return `<section class="card"><h2>Account</h2>
    <p class="fine">Sign in to save dishes to your own cookbook. Optional — everything else works without it.</p>
    <button class="btn primary" data-act="google-signin">Sign in with Google</button></section>`;
  const name = u.user_metadata?.full_name || u.user_metadata?.name || u.email || 'Signed in';
  return `<section class="card"><h2>Account</h2>
    <p><b>${esc(name)}</b><br><span class="fine">${esc(u.email || '')}</span></p>
    <button class="btn" data-act="signout">Sign out</button></section>`;
}

// Fixed meals editor: breakfast, shakes and snacks with quantities. Its totals
// replace the typed "outside plan" numbers (see js/fixed-meals.js).
function renderFixedMeals(p, i) {
  const items = fixedMealsOf(p);
  const t = fixedTotals(p);
  const txt = (k, v, ph) => `<input type="text" data-set="people.${i}.fixedMeals.${k}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" autocomplete="off">`;
  return `<details class="fixed-meals" ${items.length ? 'open' : ''}>
    <summary>Fixed meals <span class="muted">· ${items.length ? `${items.length} item${items.length === 1 ? '' : 's'}, ${t.protein} g protein · ${t.kcal} kcal a day` : 'breakfast, shakes and snacks with amounts'}</span></summary>
    <p class="fine">List what ${esc(p.name)} has every day outside lunch and dinner. The totals become “outside plan”, and the Today tab shows the list with amounts.</p>
    ${items.map((m, j) => `<div class="fixed-item">
      <div class="grid2">
        <label class="field"><span>When</span>${txt(`${j}.time`, m.time, 'e.g. 10:30 am')}</label>
        <label class="field"><span>What</span>${txt(`${j}.name`, m.name, 'e.g. Boiled eggs')}</label>
      </div>
      <label class="field"><span>Amount</span>${txt(`${j}.qty`, m.qty, 'e.g. 2 eggs + 30 g oats')}</label>
      <div class="grid2">
        <label class="field"><span>Protein (g)</span>${num(`people.${i}.fixedMeals.${j}.protein`, m.protein ?? 0)}</label>
        <label class="field"><span>Calories</span>${num(`people.${i}.fixedMeals.${j}.kcal`, m.kcal ?? 0)}</label>
      </div>
      <label class="field"><span>Note</span>${txt(`${j}.note`, m.note, 'Optional, e.g. rest-day swap')}</label>
      <button class="btn ghost small" data-act="fixed-remove" data-p="${i}" data-i="${j}">Remove</button>
    </div>`).join('')}
    <div class="btnrow">
      <button class="btn small" data-act="fixed-add" data-p="${i}">Add item</button>
      ${items.length ? '' : Object.entries(FIXED_MEAL_PRESETS).map(([k, pr]) => `<button class="btn ghost small" data-act="fixed-preset" data-p="${i}" data-preset="${k}">Load ${esc(pr.label)}</button>`).join('')}
    </div>
  </details>`;
}

// Vitamins & supplements list (ticked off on the Today tab).
function renderSupplementsEditor(p, i) {
  const items = supplementsOf(p);
  const txt = (k, v, ph) => `<input type="text" data-set="people.${i}.supplements.${k}" value="${esc(v ?? '')}" placeholder="${esc(ph)}" autocomplete="off">`;
  return `<details class="fixed-meals" ${items.length ? 'open' : ''}>
    <summary>Vitamins &amp; supplements <span class="muted">· ${items.length ? `${items.length} to tick off on Today` : 'track what you take each day'}</span></summary>
    ${items.map((m, j) => `<div class="fixed-item">
      <div class="grid2">
        <label class="field"><span>Name</span>${txt(`${j}.name`, m.name, 'e.g. Omega-3')}</label>
        <label class="field"><span>Dose</span>${txt(`${j}.dose`, m.dose, 'e.g. 1 capsule')}</label>
        <label class="field"><span>When</span>${txt(`${j}.when`, m.when, 'e.g. with lunch')}</label>
        <label class="field"><span>Every (days)</span>${num(`people.${i}.supplements.${j}.every`, m.every ?? 1, 'min="1"')}</label>
      </div>
      <button class="btn ghost small" data-act="supp-remove" data-p="${i}" data-i="${j}">Remove</button>
    </div>`).join('')}
    <div class="btnrow">
      <button class="btn small" data-act="supp-add" data-p="${i}">Add one</button>
      ${items.length ? '' : Object.entries(SUPPLEMENT_PRESETS).map(([k, pr]) => `<button class="btn ghost small" data-act="supp-preset" data-p="${i}" data-preset="${k}">Load ${esc(pr.label)}</button>`).join('')}
    </div>
  </details>`;
}

function renderSettings(s) {
  const recipes = planRecipes(s);
  const cfg = getConfig() || {};
  const st = syncStatus();
  const pantryIds = Object.keys(INGREDIENTS).filter((id) => s.pantry[id] !== undefined || INGREDIENTS[id].pantry)
    .sort((a, b) => INGREDIENTS[a].name.localeCompare(INGREDIENTS[b].name));
  const rated = Object.keys(s.ratings).filter((id) => ratingOf(s, id) !== null).length;
  return `
  ${renderAccount()}
  ${renderCookbook()}
  ${renderPeople()}
  <section class="card">
    <h2>People</h2>
    ${s.people.map((p, i) => {
      const knownRecipes = recipes.filter((r) => r.protein != null && r.kcal != null);
      const avgPartial = knownRecipes.length > 0 && knownRecipes.length < recipes.length;
      const avgP = knownRecipes.length ? knownRecipes.reduce((a, r) => a + r.protein, 0) / knownRecipes.length : (recipes.length ? null : 0);
      const avgK = knownRecipes.length ? knownRecipes.reduce((a, r) => a + r.kcal, 0) / knownRecipes.length : (recipes.length ? null : 0);
      const goal = perMealGoal(p, s.rules);
      return `<div class="pblock">
        <label class="field"><span>Name</span><input type="text" data-set="people.${i}.name" value="${esc(p.name)}"></label>
        <div class="grid2">
          <label class="field"><span>Protein min (g/day)</span>${num(`people.${i}.proteinMin`, p.proteinMin)}</label>
          <label class="field"><span>Protein max</span>${num(`people.${i}.proteinMax`, p.proteinMax)}</label>
          <label class="field"><span>Calories min</span>${num(`people.${i}.kcalMin`, p.kcalMin)}</label>
          <label class="field"><span>Calories max</span>${num(`people.${i}.kcalMax`, p.kcalMax)}</label>
          ${fixedMealsOf(p).length ? `<div class="field"><span>Outside plan (from fixed meals)</span><b>${fixedTotals(p).protein} g · ${fixedTotals(p).kcal} kcal</b></div>` : `<label class="field"><span>Protein outside plan</span>${num(`people.${i}.outsideProtein`, p.outsideProtein)}</label>
          <label class="field"><span>Calories outside plan</span>${num(`people.${i}.outsideKcal`, p.outsideKcal)}</label>`}
          <label class="field"><span>Water goal (glasses/day)</span>${num(`people.${i}.waterGlasses`, waterGoal(p))}</label>
          <label class="field"><span>Fibre goal (g/day)</span>${num(`people.${i}.fibreTarget`, p.fibreTarget ?? 30)}</label>
        </div>
        <p class="fine">“Outside plan” = shake, breakfast and snacks on a normal day. What's left is split across lunch and dinner: <b>${goal.min}–${goal.max} g protein per meal</b>.</p>
        ${renderFixedMeals(p, i)}
        ${renderSupplementsEditor(p, i)}
        <label class="field"><span><span>${s.rules.autoPortion === false ? 'Portion size' : 'Portion when a dish’s protein is unknown'}: <b>${p.portion.toFixed(2)}×</b> a standard serving</span>
          <span class="fine">${avgP == null ? 'Meal average unknown - this week includes dishes with unknown nutrition.' : `≈ ${Math.round(avgP * p.portion)} g protein · ${Math.round(avgK * p.portion)} kcal per meal this week${avgPartial ? ' (known dishes only)' : ''}`}</span></span>
          <input type="range" min="0.5" max="2" step="0.05" data-set="people.${i}.portion" value="${p.portion}">
        </label>
      </div>`;
    }).join('')}
  </section>

  <section class="card">
    <h2>Portions</h2>
    <label class="rule toggle"><span>Size each person’s portion of every dish to their protein goal (Week tab shows how many servings each of you eats)</span><input type="checkbox" data-set="rules.autoPortion" ${s.rules.autoPortion !== false ? 'checked' : ''}></label>
    <p class="fine">Off: everyone eats the same portion of every dish, set by the sliders above. Groceries scale either way.</p>
  </section>

  ${renderExclusions(s)}

  <section class="card">
    <h2>Water reminders</h2>
    <label class="rule toggle"><span>Ask \"Did you drink water?\" at noon and 6pm while the app is open</span><input type="checkbox" data-set="rules.waterRemind" ${s.rules.waterRemind !== false ? 'checked' : ''}></label>
    <label class="rule toggle"><span>Keep a private on-this-phone log of which screens and buttons get used - never typed text, answers or dish names. Turning it off deletes what is on this phone</span><input type="checkbox" data-set="rules.usageJournal" ${s.rules.usageJournal !== false ? 'checked' : ''}></label>
    ${pushUi(s)}
  </section>

  <section class="card">
    <h2>Planning rules</h2>
    <div class="rule"><span>Indian dishes among the veg</span>${segSet('rules.indianVeg', s.rules.indianVeg, [[0, '0'], [1, '1'], [2, '2'], [3, '3']])}</div>
    <div class="rule"><span>Each dish covers</span>${segSet('rules.mealsPerDish', s.rules.mealsPerDish, [[2, 'Dinner + lunch'], [1, 'Dinner only']])}</div>
    <label class="rule toggle"><span>Egg dishes count as veg</span><input type="checkbox" data-set="rules.eggsCountAsVeg" ${s.rules.eggsCountAsVeg ? 'checked' : ''}></label>
    <div class="rule"><span>Weeknight time limit</span>${segSet('rules.maxTime', s.rules.maxTime, [[30, '30m'], [45, '45m'], [60, '60m'], [90, 'Any']])}</div>
    <div class="rule"><span>Longer dishes allowed / week</span>${segSet('rules.longPerWeek', s.rules.longPerWeek, [[0, '0'], [1, '1'], [2, '2']])}</div>
    <div class="rule"><span>Min protein per serving</span>${segSet('rules.minProtein', s.rules.minProtein, [[15, '15g'], [20, '20g'], [25, '25g'], [30, '30g']])}</div>
    <p class="fine">Set how many chicken and veg dishes you want on the Week tab.</p>
  </section>

  <section class="card">
    <h2>How often each cuisine comes up</h2>
    <p class="fine">Your star ratings matter more than these: 5★ dishes come up about 3× as often, 1★ almost never.</p>
    ${GROUPS.map((g) => `<div class="rule"><span>${esc(g)}</span>${segSet(`rules.cuisineWeights.${g}`, s.rules.cuisineWeights[g] ?? 1, [[0, 'Never'], [1, 'Rarely'], [2, 'Often'], [3, 'Lots']])}</div>`).join('')}
  </section>

  <section class="card">
    <h2>Sync between phones</h2>
    <p class="sync-status ${st.state}"><span class="dot"></span>${esc(st.message)}</p>
    <form data-form="sync" class="stack">
      <label class="field"><span>Supabase project URL</span><input name="url" placeholder="https://xxxx.supabase.co" value="${esc(cfg.url || '')}" autocomplete="off"></label>
      <label class="field"><span>Supabase publishable (anon) key</span><input name="key" placeholder="sb_publishable_… or eyJ…" value="${esc(cfg.key || '')}" autocomplete="off"></label>
      <label class="field"><span>Household code (same on both phones)</span>
        <div class="inline"><input name="household" value="${esc(cfg.household || '')}" autocomplete="off"><button class="btn" type="button" data-act="gen-code">New</button></div></label>
      <div class="btnrow"><button class="btn primary" type="submit">Connect</button>${cfg.url ? '<button class="btn ghost" type="button" data-act="disconnect">Disconnect</button>' : ''}</div>
    </form>
  </section>

  <section class="card">
    <h2>Pantry staples</h2>
    <p class="fine">Ticked = always at home, so it goes under “Pantry check” instead of the shopping list.</p>
    <div class="pantry-grid">${pantryIds.map((id) => `<label class="toggle small"><input type="checkbox" data-act="pantry-toggle" data-id="${id}" ${(s.pantry[id] ?? INGREDIENTS[id].pantry) ? 'checked' : ''}><span>${esc(INGREDIENTS[id].name)}</span></label>`).join('')}</div>
  </section>

  <section class="card">
    <h2>Data</h2>
    <p class="fine">${RECIPES.length} dishes · ${RECIPES.filter((r) => r.regular).length} regulars · ${rated} rated · ${s.hidden.length} hidden · ${s.history.length} past weeks${DATA_ERRORS.length ? ` · <b>${DATA_ERRORS.length} data errors (see console)</b>` : ''}</p>
    <div class="btnrow">
      <button class="btn" data-act="backup">Download backup</button>
      <label class="btn">Restore backup<input type="file" accept="application/json" data-act="restore" hidden></label>
      <button class="btn ghost" data-act="reset">Reset everything</button>
    </div>
  </section>`;
}

// ---------- Swap sheet ----------
// Source-stated nutrition: some records carry per-serving values stated by
// their source, not computed or validated by Two Plates. Planner math keeps
// nulls; these helpers are display-only.
function nutritionLabel(r) {
  const nss = r?.src?.nutritionSourceStated;
  if (!nss) return 'nutrition unknown';
  const year = nss.publication?.match(/\((\d{4})\)/)?.[1];
  return `nutrition stated by source${year ? ` (${year})` : ''}`;
}
function srcNutritionPanel(nss) {
  const rows = [['Calories','calories'],['Total fat','totalFat'],['Saturated fat','saturatedFat'],['Cholesterol','cholesterol'],['Sodium','sodium'],['Total fiber','totalFiber'],['Protein','protein'],['Carbohydrates','carbohydrates'],['Potassium','potassium']];
  const dl = rows.filter(([,k]) => nss.perServing[k] != null).map(([label,k]) => `<div><dt>${label}</dt><dd>${esc(nss.perServing[k])}</dd></div>`).join('');
  const variantHtml = (nss.variants || []).map(v => {
    const vals = rows.filter(([,k]) => v.perServing[k] != null).map(([label,k]) => `${label} ${esc(v.perServing[k])}`).join(' · ');
    return `<p class="fine"><b>${esc(v.label)}:</b> ${vals}</p>`;
  }).join('');
  const yieldDisp = /^\d+$/.test(nss.yield) ? `${nss.yield} servings` : nss.yield;
  const linkLabel = /\.pdf(\?|#|$)/i.test(nss.url) ? 'Source (PDF)' : 'Source';
  return `<section class="nutrition-src"><h3>Nutrition per serving <span class="fine">(${esc(nss.servingSize)}; ${esc(yieldDisp)})</span></h3><dl>${dl}</dl>${variantHtml}<p class="fine">${esc(nss.basis)}. ${esc(nss.publication)} · <a href="${esc(nss.url)}" target="_blank" rel="noopener">${linkLabel}</a></p></section>`;
}
function renderImportedSheet(el, s) {
  const r = IMPORTED.get(ui.imported);
  if (!r) { ui.imported = null; el.innerHTML = ''; el.hidden = true; document.body.classList.remove('sheet-open'); return; }
  el.hidden = false;
  document.body.classList.add('sheet-open');
  const src = r.src;
  const gate = importedAddStatus(s, r.id);
  const rights = src.rights || {};
  const sourceLabel = src.sourceLabel || 'UniTools';
  const tagLine = (src.sourceDietClaims?.length) ? `<p class="fine">Source diet claims (not verified by Two Plates): ${esc(src.sourceDietClaims.join(', '))}</p>` : '';
  const ings = src.lines.map((l) => `<li><span>${esc(l.name)}</span><span>${l.unit === 'toTaste' ? 'to taste' : l.unit === 'unstated' ? 'quantity not stated' : `${esc(String(l.quantity))} ${esc(l.unit)}`}${l.note?.en ? ` <span class="fine">(${esc(l.note.en)})</span>` : ''}</span></li>`).join('');
  const sourceSteps = src.steps.map(st => `<li>${esc(st.text.en)}${st.minutes ? ` <span class="fine">(~${st.minutes} min)</span>` : ''}</li>`).join('');
  const steps = src.steps.map((st, i) => {
    const adapted = r.safety?.replacements?.[i + 1];
    return `<li>${adapted ? '<b>Adapted:</b> ' : ''}${esc(adapted || st.text.en)}${!adapted && st.minutes ? ` <span class="fine">(~${st.minutes} min)</span>` : ''}</li>`;
  }).join('');
  el.innerHTML = `<div class="backdrop" data-act="close-sheet"></div>
  <div class="sheet" role="dialog" aria-label="Imported recipe">
    <header><div><div class="fine">Imported recipe</div><h2>${esc(r.name)}</h2></div>
      <button class="act icon-only" data-act="close-sheet" aria-label="Close">${icon('x')}</button></header>
    <div class="sheet-body">
      <p class="meta">${dietDot(r)} ${esc(r.cuisine)}${r.country ? ` · ${esc(r.country)}` : ''} · fixed ${r.baseServings}-serving batch${r.diet === 'unknown' ? ' · diet not classified' : ''}${r.limitation ? ` · ${esc(r.limitation.summary)}` : ''}</p>
      <p><span class="badge">${nutritionLabel(r)}</span>${s.exclusions?.allergies?.length || s.exclusions?.dislikes?.length ? ' <span class="badge allerg">⚠ not allergy-checked</span>' : ''}</p>
      ${src.sourceTimes?.prepMinutes != null || src.sourceTimes?.cookMinutes != null ? `<p class="fine">Prep ${src.sourceTimes.prepMinutes ?? '?'} min · cook ${src.sourceTimes.cookMinutes ?? '?'} min (source times, not added to weekly totals)</p>` : ''}
      ${src.sourceTimes?.totalMinutes != null && src.sourceTimes?.prepMinutes == null && src.sourceTimes?.cookMinutes == null ? `<p class="fine">About ${src.sourceTimes.totalMinutes} min total (source time, not added to weekly totals)</p>` : ''}
      ${tagLine}
      ${src.nutritionSourceStated ? srcNutritionPanel(src.nutritionSourceStated) : ''}
      ${r.safety ? (r.safety.guidanceOnly
        ? `<section class="safety-note"><div class="fine">Two Plates food-safety note, separate from the original ${esc(sourceLabel)} method</div><h3>${esc(r.safety.title)}</h3><p>${esc(r.safety.note)}</p><p class="fine">Sources: ${r.safety.sources.map(([label,url]) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`).join(' · ')}</p></section>`
        : `<section class="safety-note"><div class="fine">Two Plates editorial adaptation, separate from the original ${esc(sourceLabel)} method</div><h3>${esc(r.safety.title)}</h3><p>${esc(r.safety.note)}</p><p class="fine">Sources: ${r.safety.sources.map(([label,url]) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`).join(' · ')}</p><p><b>Use the adapted cooking steps below.</b></p><p class="fine">Cooking adaptation by Two Plates, shared under <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a>. The original source method is preserved separately below.</p></section>`) : ''}
      ${r.limitation ? `<p class="import-limit fine"><b>Before you start:</b> ${esc(r.limitation.detail)}</p>` : ''}
      ${r.limitation?.handling ? `<p class="import-limit fine">${esc(r.limitation.handling)} <a href="${esc(r.limitation.handlingUrl)}" target="_blank" rel="noopener">${esc(r.limitation.handlingLabel || 'FSANZ handling guidance')}</a>${r.limitation.handlingExtraUrl ? ` · <a href="${esc(r.limitation.handlingExtraUrl)}" target="_blank" rel="noopener">${esc(r.limitation.handlingExtraLabel)}</a>` : ''}</p>` : ''}
      ${gate.allowed ? '' : `<p class="fine">${esc(gate.reason)}</p>`}
      <h3>Ingredients (exact source amounts)</h3>
      <ul class="ings">${ings}</ul>
      <h3>${r.safety && !r.safety.guidanceOnly ? 'Cooking steps (Two Plates adaptation)' : 'Steps'}</h3>
      <p class="fine">Minute tags are source metadata. They may differ from times in the instructions and are not tested elapsed times.</p>
      <ol class="steps">${steps}</ol>
      ${r.safety && !r.safety.guidanceOnly ? `<details class="source-original"><summary>Original ${esc(sourceLabel)} method (reference only, not cooking directions)</summary><p class="fine">This is unchanged source text for attribution. It may contain endpoints superseded by the Two Plates adaptation above. Do not use it in place of the adapted cooking steps.</p><ol class="steps">${sourceSteps}</ol></details>` : ''}
      <p class="fine">Recipe: ${esc(rights.credit || 'source')}${rights.landingPage ? ` — <a href="${esc(rights.landingPage)}" target="_blank" rel="noopener">source</a>` : ''}${rights.license ? ` · <a href="${esc(rights.licenseUrl || '#')}" target="_blank" rel="noopener">${esc(rights.license)}</a>` : ''}${rights.changes ? `<br>Source-record changes: ${esc(rights.changes)}` : ''}</p>
    </div>
  </div>`;
}

function renderIdeaSheet(el) {
  const idea = IDEA_BY_ID.get(ui.idea);
  if (!idea) { ui.idea = null; el.innerHTML = ''; el.hidden = true; document.body.classList.remove('sheet-open'); return; }
  el.hidden = false;
  document.body.classList.add('sheet-open');
  el.innerHTML = `<div class="backdrop" data-act="close-sheet"></div>
  <div class="sheet" role="dialog" aria-label="Dish idea">
    <header><div><div class="fine">Dish idea - not a recipe</div><h2>${esc(idea.name)}</h2></div>
      <button class="act icon-only" data-act="close-sheet" aria-label="Close">${icon('x')}</button></header>
    <div class="sheet-body">
      <p class="meta">${esc(idea.countries.join(' · '))}</p>
      <p>${esc(idea.blurb)}</p>
      <p class="fine">An idea to explore, not cooking directions - Two Plates has no ingredients, steps or nutrition for it. Find a trusted recipe elsewhere; it can't go into your week or shopping list.</p>
      <p class="fine">Name and description: <a href="${esc(idea.source.url)}" target="_blank" rel="noopener">${esc(idea.source.label)}</a> · <a href="${esc(idea.source.licenseUrl)}" target="_blank" rel="noopener">${esc(idea.source.license)}</a></p>
    </div>
  </div>`;
}

function renderSheet(s) {
  const el = $('#sheet');
  if (cb.sheet) { renderCbSheet(el); return; }
  if (ui.idea) { renderIdeaSheet(el); return; }
  if (ui.imported) { renderImportedSheet(el, s); return; }
  // Note sheet for a week dish (swipe right → Note). The note lives on the
  // slot, so it syncs with the plan and disappears with the dish or the week.
  if (ui.noteSlot != null) {
    const i = ui.noteSlot;
    const slot = s.plan.slots[i];
    const r = slot && dishById(s, slot.id);
    if (!r) { ui.noteSlot = null; el.innerHTML = ''; el.hidden = true; document.body.classList.remove('sheet-open'); return; }
    el.hidden = false;
    document.body.classList.add('sheet-open');
    el.innerHTML = `<div class="backdrop" data-act="close-sheet"></div>
    <div class="sheet" role="dialog" aria-label="Note for ${esc(r.name)}">
      <header><div><div class="fine">${esc(r.name)}</div><h2>Note</h2></div>
        <button class="act icon-only" data-act="close-sheet" aria-label="Close">${icon('x')}</button></header>
      <div class="sheet-body">
        <label class="field"><span>Note for this week <span class="fine">- e.g. which day, “make extra”, “less spice”</span></span>
          <textarea id="slotnote" rows="3" placeholder="e.g. cook Thursday">${esc(slot.note || '')}</textarea></label>
        <button class="btn primary wide" data-act="note-save">Save note</button>
        ${slot.note ? `<button class="link" data-act="note-clear">Remove note</button>` : ''}
      </div>
    </div>`;
    return;
  }
  if (ui.wizSearch && ui.wiz) { renderWizSheet(el, s); return; }
  if (!ui.sheet) { el.innerHTML = ''; el.hidden = true; document.body.classList.remove('sheet-open'); return; }
  el.hidden = false;
  document.body.classList.add('sheet-open');
  // Week-level search (opened from the Week tab's Search button) has no slot
  // yet: index null. ui.sheet.pick = the chosen dish, waiting for the user to
  // say which current dish it replaces.
  const addMode = ui.sheet.index == null;
  // Creating your own dish: name + ingredients as you write them + type.
  if (addMode && ui.sheet.customForm) {
    const cf = ui.sheet.customForm;
    el.innerHTML = `<div class="backdrop" data-act="close-sheet"></div>
    <div class="sheet" role="dialog" aria-label="Add your own dish">
      <header><div><div class="fine">Not in the catalog</div><h2>Your own dish</h2></div>
        <button class="act icon-only" data-act="close-sheet" aria-label="Close">${icon('x')}</button></header>
      <div class="sheet-body">
        <label class="field"><span>Dish name</span><input id="cn" type="text" value="${esc(cf.name)}" autocomplete="off"></label>
        <label class="field"><span>Ingredients <span class="fine">- optional, one per line, exactly how you'd shop for them</span></span><textarea id="cing" rows="5" placeholder="chicken thighs 500g
greek yogurt 200g
garam masala"></textarea></label>
        <div class="chips" role="group" aria-label="Dish type">
          ${[['veg', 'Veg'], ['nonveg', 'Non-veg'], ['unknown', 'Not sure']].map(([v, l]) => `<button class="chip ${cf.diet === v ? 'on' : ''}" data-act="cdiet" data-v="${v}">${l}</button>`).join('')}
        </div>
        <p class="fine">Saved under Your dishes. We can't check it against your allergies/dislikes or estimate its nutrition.</p>
        <button class="btn primary wide" data-act="custom-save">Save & add to the week</button>
        <button class="link" data-act="custom-back">‹ Back to search</button>
      </div>
    </div>`;
    if (cf.ingredients) $('#cing').value = cf.ingredients;
    return;
  }
  if (addMode && ui.sheet.pick != null) {
    const picked = dishById(s, ui.sheet.pick);
    if (!picked) { ui.sheet = null; renderSheet(s); return; }
    const weekOf = s.plan.weekOf || weekStart(s.rules.startDay ?? 0);
    el.innerHTML = `<div class="backdrop" data-act="close-sheet"></div>
  <div class="sheet" role="dialog" aria-label="Choose a day">
    <header><div><div class="fine">Adding ${esc(picked.name)}</div><h2>Which day?</h2></div>
      <button class="act icon-only" data-act="close-sheet" aria-label="Close">${icon('x')}</button></header>
    <div class="sheet-list">
      <p class="fine">It’s that day’s dinner, and the leftovers are the next day’s lunch. Pinned to the day, so Shuffle keeps it.</p>
      ${[...Array(WEEK_DAYS).keys()].map((d) => {
        const slot = s.plan.slots.find((x) => x.day === d);
        const cur = slot && dishById(s, slot.id);
        const date = new Date(`${dayISO(weekOf, d)}T12:00:00`);
        const free = !cur;
        const blocked = free && picked.imported;
        return `<button class="pick" data-act="pick-day" data-day="${d}" ${blocked ? 'disabled' : ''}>
        <span class="rname">${date.toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short' })}</span>
        <span class="meta">${cur ? `Replaces ${dietDot(cur)} ${esc(cur.name)}${slot.locked ? ' (locked)' : ''}` : blocked ? 'Free day - imported batches can only replace a dish' : 'Free day'}</span>
      </button>`;
      }).join('')}
      <button class="link" data-act="pick-back">&lsaquo; Back to search</button>
    </div>
  </div>`;
    return;
  }
  const current = addMode ? null : dishById(s, s.plan.slots[ui.sheet.index]?.id);
  const kind = current ? slotKind(s.plan.slots[ui.sheet.index], current, s.rules) : 'chicken';
  const filters = addMode
    ? [['any', 'Anything'], ['veg', 'Veg'], ['chicken', 'Chicken & turkey'], ['regulars', 'Our regulars']]
    : [['kind', kind === 'veg' ? 'Veg' : 'Chicken & turkey'], ['same', `Same cuisine${current ? ` (${current.group})` : ''}`], ['regulars', 'Our regulars'], ['any', 'Anything']];
  el.innerHTML = `<div class="backdrop" data-act="close-sheet"></div>
  <div class="sheet" role="dialog" aria-label="Choose a dish">
    <header><div><div class="fine">${addMode ? 'Decided what you want?' : `Replacing ${esc(current?.name || '')}`}</div><h2>${addMode ? 'Search &amp; add to the week' : 'Choose a dish'}</h2></div>
      <button class="act icon-only" data-act="close-sheet" aria-label="Close">${icon('x')}</button></header>
    <div class="chips">${filters.map(([v, l]) => `<button class="chip ${ui.sheet.filter === v ? 'on' : ''}" data-act="sheet-filter" data-v="${v}">${esc(l)}</button>`).join('')}</div>
    <div class="searchbar">${icon('search')}<input id="sq" type="search" placeholder="${addMode ? 'Search dishes or ingredients…' : 'Search…'}" value="${esc(ui.sheet.query)}" autocomplete="off"></div>
    ${addMode ? '' : `<button class="btn wide" data-act="swap-random" data-i="${ui.sheet.index}">${icon('shuffle')} Surprise me</button>`}
    <div id="sheet-list" class="sheet-list"></div>
  </div>`;
  renderSheetList(s);
}

function renderSheetList(s) {
  const el = $('#sheet-list');
  if (!el || !ui.sheet || ui.sheet.pick != null) return;
  const addMode = ui.sheet.index == null;
  const current = addMode ? null : dishById(s, s.plan.slots[ui.sheet.index]?.id);
  const kind = current ? slotKind(s.plan.slots[ui.sheet.index], current, s.rules) : null;
  const f = ui.sheet.filter;
  const kindArg = addMode ? (f === 'veg' || f === 'chicken' ? f : null) : (f === 'any' ? null : kind);
  let list = alternatives(s, addMode ? -1 : ui.sheet.index, {
    kind: kindArg,
    group: f === 'same' ? current?.group : null,
    query: ui.sheet.query,
  });
  if (f === 'regulars') list = list.filter((r) => r.regular);
  el.innerHTML = list.slice(0, 60).map((r) => `<button class="pick" data-act="choose" data-id="${r.id}">
      <span class="rname">${dietDot(r)} ${esc(r.name)}</span>
      <span class="badges">${ratingBadge(s, r)}</span>
      <span class="meta">${esc(r.cuisine)} · ${r.time} min · <b>${r.protein} g</b> · ${r.kcal} kcal</span>
    </button>`).join('') || '<p class="empty">No matches.</p>';
  const q = (ui.sheet.query || '').toLowerCase();
  const imp = f === 'regulars' ? [] : importedList().filter(r => importedMatches(r, s, { query: q, kind: kindArg, group: f === 'same' ? current?.group : null }));
  if (imp.length) {
    el.innerHTML += `<div class="fine count">Imported (not allergy-checked)</div>` + imp.map((r) => {
      const gate = importedAddStatus(s, r.id);
      return `<div class="pick imported-pick">
      <button class="rrow-main" data-act="open-imported" data-id="${r.id}">
        <span class="rname">${dietDot(r)} ${esc(r.name)}</span>
        <span class="meta">${esc(r.cuisine)} · fixed ${r.baseServings}-serving batch${r.diet === 'unknown' ? ' · diet not classified' : ''}${r.limitation ? ` · ${esc(r.limitation.summary)}` : ''} · ${nutritionLabel(r)}</span>
      </button>
      ${gate.allowed
        ? `<button class="act add" data-act="choose-imported" data-id="${r.id}">${icon('plus')}<span>Add</span></button>`
        : `<span class="fine" title="${esc(gate.reason)}">not allergy-checked</span>`}
    </div>`;
    }).join('');
  }
  if (addMode) {
    const q2 = (ui.sheet.query || '').trim();
    const inWeek = new Set(s.plan.slots.map((x) => x.id));
    const cust = f === 'regulars' ? [] : customDishList(s).filter((r) => customMatches(r, q2) && !inWeek.has(r.id));
    if (cust.length) {
      el.innerHTML += `<div class="fine count">Your dishes</div>` + cust.map((r) => `<button class="pick" data-act="choose-custom" data-id="${r.id}">
        <span class="rname">${dietDot(r)} ${esc(r.name)}</span>
        <span class="meta">Your dish${r.customIngredients?.length ? ` · ${r.customIngredients.length} ingredient${r.customIngredients.length > 1 ? 's' : ''} as written` : ''} · nutrition unknown</span>
      </button>`).join('');
    }
    if (q2) {
      const exact = q2.toLowerCase();
      const already = list.some((r) => r.name.toLowerCase() === exact)
        || cust.some((r) => r.name.toLowerCase() === exact)
        || customDishList(s).some((r) => r.name.toLowerCase() === exact)
        || imp.some((r) => r.name.toLowerCase() === exact);
      if (!already) {
        el.innerHTML += `<button class="pick custom-create" data-act="custom-new">
          <span class="rname">${icon('plus')} Add “${esc(q2)}” as your own dish</span>
          <span class="meta">Write the name and ingredients yourself - added locked, Shuffle keeps it</span>
        </button>`;
      }
    }
  }
}

// ---------- Render ----------
function render() {
  const s = getState();
  const main = $('#main');
  // Ship gate: while sharing is gated off, the Feed tab is hidden and its
  // route falls back to home.
  const feedBtn = document.querySelector('.tabbar [data-tab="feed"]');
  if (feedBtn) feedBtn.hidden = !SHARING_ENABLED;
  if (!SHARING_ENABLED && ui.tab === 'feed') ui.tab = 'home';
  if (SIMPLE && !SIMPLE_TABS.includes(ui.tab)) ui.tab = 'plan';
  document.querySelectorAll('.tabbar [data-tab]').forEach((b) => {
    if (SIMPLE) b.hidden = !SIMPLE_TABS.includes(b.dataset.tab);
    else if (b.dataset.tab !== 'feed') b.hidden = b.hasAttribute('data-simple');
  });
  const views = { prep: (st) => renderPrep(ui.prepWeek === 'next' && st.nextPlan ? asNextWeek(st) : st, ui), home: (st) => renderHome(st, ui), week: renderWeek, plan: renderPlanTab, month: renderMonthTab, today: (st) => renderLog(st, ui, icon), recipes: renderRecipes, groceries: renderGroceries, bought: (st) => renderBought(st, ui, icon), settings: renderSettings, feed: () => renderFeed() };
  const scroll = window.scrollY;
  main.innerHTML = (views[ui.tab] || renderWeek)(s);
  if (ui.tab === 'recipes') renderRecipeList(s);
  if (ui.tab === 'settings') { renderXResults(s, 'allergies'); renderXResults(s, 'dislikes'); }
  const tabAlias = { bought: 'groceries', prep: SIMPLE ? 'plan' : 'week', settings: '' };
  const active = tabAlias[ui.tab] ?? ui.tab;
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === active));
  renderHeader();
  renderSheet(s);
  window.scrollTo(0, scroll);
}

function renderHeader() {
  const st = syncStatus();
  $('#sync-dot').className = `sync-dot ${st.state}`;
  $('#sync-dot').title = st.message;
  $('#settings-btn')?.classList.toggle('on', ui.tab === 'settings');
}

// ---------- Actions ----------
function setTab(tab) {
  recordEvent('tab', { t: tab });
  ui.tab = tab;
  if (tab === 'groceries') ui.gsection = '';
  if (tab !== 'prep') ui.prepWeek = null;
  store.set('twoplates.tab', tab);
  window.scrollTo(0, 0);
  render();
  if (tab === 'bought') loadReceipts();
  if (tab === 'today') loadMealPhotos();
  if (tab === 'feed' && authUser()) refreshFeed();
}

// Public read-only menu page link for a week (dish ids live in the link itself).
function menuUrl(no, weekOf, ids) {
  const base = new URL('menu.html', location.href);
  base.search = `?n=${no}&w=${weekOf || ''}&d=${ids.join(',')}`; // ids are url-safe slugs
  const s = getState();
  const cn = {};
  for (const id of ids) if (s.customDishes?.[id]) cn[id] = { n: s.customDishes[id].name, d: s.customDishes[id].diet };
  if (Object.keys(cn).length) base.search += `&cn=${encodeURIComponent(JSON.stringify(cn))}`;
  return base.toString();
}

function menuMessage(s, no, weekOf, ids) {
  const recipes = ids.map((id) => dishById(s, id)).filter(Boolean);
  const line = (r) => r.custom
    ? `• ${r.name} (your dish)\n  Ingredients: in the app, as you wrote them`
    : r.imported
    ? `• ${r.name} (${r.cuisine}, fixed ${r.baseServings}-serving batch, ${nutritionLabel(r)})\n  Recipe: in the app`
    : `• ${r.name} (${r.cuisine}, ${r.time} min)\n  ${youtubeUrl(r)}`;
  return [`🍽️ Week ${no} menu - week of ${fmtWeek(weekOf)}`, '',
    ...DISPLAY_GROUPS.flatMap(([kind,label]) => {
      const dishes = recipes.filter(r => displayKind(r, s.rules.eggsCountAsVeg) === kind);
      return dishes.length ? [`*${label}*`, ...dishes.map(line), ''] : [];
    }),
    `Full menu: ${menuUrl(no, weekOf, ids)}`].join('\n');
}

async function shareMenu(no, weekOf, ids) {
  const s = getState();
  const text = menuMessage(s, no, weekOf, ids);
  if (navigator.share) { try { await navigator.share({ text }); } catch { /* cancelled */ } return; }
  try { await navigator.clipboard.writeText(text); toast('Menu copied — paste it into WhatsApp'); } catch { toast('Couldn’t copy on this browser'); }
}

function finalizeWeek() {
  update((d) => {
    d.plan.finalizedAt = Date.now();
    d.plan.slots = d.plan.slots.map((x) => ({ ...x, locked: true }));
  });
  flushSync().catch(() => {});
}

// Edit one person's log entry for the day being viewed; 'at' lets sync merge
// both people's evening logs instead of one overwriting the other.
function setEntry(fn) {
  if (getState().days?.[ui.logDate]?.[ui.logPerson]?.done) { toast('This day is saved and locked - tap Edit to change it'); return; }
  update((d) => {
    d.days ||= {};
    const day = (d.days[ui.logDate] ||= {});
    const e = (day[ui.logPerson] ||= {});
    fn(e);
    e.at = Date.now();
  });
}

function replaceSlot(i, id) {
  update((d) => {
    const old = d.plan.slots[i];
    const planKind = slotKind(old, dishById(d, old.id), d.rules);
    d.plan.slots[i] = { id, locked: false, ...(Number.isInteger(old.day) ? { day: old.day } : {}), ...(old.pinned ? { pinned: true } : {}), ...(IMPORTED.has(id) ? { planKind } : {}) };
    d.plan.slots = arrangeDays(d);
  });
}

// Put a chosen dish on a day: replaces that day's dish, or fills a free day.
// Pinned + locked, so Shuffle and re-arranging leave it there. The chicken/veg
// targets follow, so the next load doesn't drop or refill anything.
function placeOnDay(id, day) {
  const s = getState();
  const picked = dishById(s, id);
  if (!picked) return;
  ui.sheet = null;
  const weekOf = s.plan.weekOf || weekStart(s.rules.startDay ?? 0);
  const wd = new Date(`${dayISO(weekOf, day)}T12:00:00`).toLocaleDateString('en-AU', { weekday: 'long' });
  update((d) => {
    const i = d.plan.slots.findIndex((x) => x.day === day);
    const bump = (kind, by) => { if (kind === 'veg' || kind === 'chicken') { const k = kind === 'veg' ? 'vegDishes' : 'chickenDishes'; d.rules[k] = Math.max(0, d.rules[k] + by); } };
    if (i >= 0) {
      const old = d.plan.slots[i];
      const planKind = slotKind(old, dishById(d, old.id), d.rules);
      d.plan.slots[i] = { id, locked: true, pinned: true, day, ...(picked.imported ? { planKind } : {}) };
      if (!picked.imported) {
        const newKind = kindOf(picked, d.rules.eggsCountAsVeg);
        if (newKind !== planKind) { bump(planKind, -1); bump(newKind, 1); }
      }
    } else {
      d.plan.slots.push({ id, locked: true, pinned: true, day });
      bump(kindOf(picked, d.rules.eggsCountAsVeg), 1);
    }
    d.plan.slots = arrangeDays(d);
  });
  render();
  toast(`${picked.name} is ${wd}’s dinner - pinned, so Shuffle keeps it`);
}

// A deliberate pick from the Week tab search ("I've decided what I want to
// eat"). While the week has room it joins as a new locked dish; once full, or
// for an imported fixed batch (which keeps the replaced slot's quota
// bookkeeping), the sheet asks which current dish it replaces.
function startWeekPick(id) {
  const s = getState();
  const r = dishById(s, id);
  if (!r) return;
  if (s.plan.finalizedAt) { ui.sheet = null; renderSheet(s); toast('This week is finalized — tap “Edit week” first'); return; }
  if (r.imported) {
    const gate = importedAddStatus(s, id);
    if (!gate.allowed) { toast(gate.reason); return; }
  }
  if (ui.sheet?.day != null) { placeOnDay(id, ui.sheet.day); return; }
  ui.sheet = { ...ui.sheet, pick: id };
  renderSheet(s);
}

const actions = {
  tab: (el) => setTab(el.dataset.tab),
  'goal-answer': (el) => { answerGoal(el.dataset.g, el.dataset.v); ui.goalGoal = null; ui.goalPick = false; render(); },
  'goal-wrong': () => { ui.goalPick = true; render(); },
  'goal-pick': (el) => { ui.goalGoal = el.dataset.g; ui.goalPick = false; render(); },
  'goal-skip': (el) => { answerGoal(el.dataset.g, 'skip'); ui.goalGoal = null; ui.goalPick = false; render(); },
  shuffle: () => {
    if (getState().plan.finalizedAt) return;
    update((d) => { d.plan.slots = generateSlots(d); });
    toast('New dishes picked — locked ones kept');
  },
  count: (el) => {
    const key = el.dataset.k;
    update((d) => {
      d.rules[key] = Math.max(0, Math.min(7, d.rules[key] + Number(el.dataset.d)));
      if (targetDishes(d.rules) > 7) d.rules[key]--;
      resizePlan(d);
    });
  },
  lock: (el) => update((d) => { const x = d.plan.slots[el.dataset.i]; x.locked = !x.locked; }),
  'swap-random': (el) => {
    const i = Number(el.dataset.i);
    const r = randomSwap(getState(), i);
    if (r) { replaceSlot(i, r.id); toast(`Swapped in ${r.name}`); } else toast('No other dish fits — try Pick');
    ui.sheet = null; render();
  },
  'open-sheet': (el) => { ui.sheet = { index: Number(el.dataset.i), filter: 'kind', query: '', pick: null }; renderSheet(getState()); $('#sq')?.focus(); },
  'search-week': () => {
    if (getState().plan.finalizedAt) { toast('This week is finalized — tap “Edit week” first'); return; }
    ui.sheet = { index: null, filter: 'any', query: '', pick: null };
    renderSheet(getState());
    $('#sq')?.focus();
  },
  'close-sheet': () => { ui.wizSearch = null; ui.sheet = null; ui.imported = null; ui.idea = null; ui.noteSlot = null; renderSheet(getState()); },
  'open-imported': (el) => { ui.imported = el.dataset.id; renderSheet(getState()); },
  'open-idea': (el) => { ui.idea = el.dataset.id; renderSheet(getState()); },
  'choose-imported': (el) => {
    const s = getState();
    const gate = importedAddStatus(s, el.dataset.id);
    if (!gate.allowed) { toast(gate.reason); return; }
    const i = ui.sheet?.index;
    if (i == null) { startWeekPick(el.dataset.id); return; }
    ui.sheet = null;
    replaceSlot(i, el.dataset.id);
    toast(`Added ${IMPORTED.get(el.dataset.id).name} (fixed batch)`);
  },
  ...cbActions,
  'sheet-filter': (el) => { ui.sheet.filter = el.dataset.v; renderSheet(getState()); },
  choose: (el) => {
    const sh = ui.sheet;
    if (!sh) return;
    if (sh.index == null) { startWeekPick(el.dataset.id); return; }
    ui.sheet = null;
    replaceSlot(sh.index, el.dataset.id);
  },
  'choose-custom': (el) => startWeekPick(el.dataset.id),
  'custom-new': () => {
    if (!ui.sheet) return;
    ui.sheet.customForm = { name: (ui.sheet.query || '').trim(), ingredients: '', diet: 'unknown' };
    renderSheet(getState());
    $('#cn')?.focus();
  },
  cdiet: (el) => {
    document.querySelectorAll('[data-act="cdiet"]').forEach((b) => b.classList.toggle('on', b === el));
  },
  'custom-back': () => {
    if (!ui.sheet) return;
    ui.sheet.customForm = null;
    renderSheet(getState());
    $('#sq')?.focus();
  },
  'custom-save': () => {
    const sh = ui.sheet;
    if (!sh?.customForm) return;
    const name = $('#cn')?.value.trim();
    if (!name) { toast('Give the dish a name first'); $('#cn')?.focus(); return; }
    const ingredients = parseIngredientLines($('#cing')?.value || '');
    const diet = document.querySelector('[data-act="cdiet"].on')?.dataset.v || 'unknown';
    const rec = makeCustomDish({ name, ingredients, diet });
    update((d) => { d.customDishes[rec.id] = rec; });
    ui.sheet = { index: null, filter: 'any', query: '', pick: null };
    startWeekPick(rec.id);
  },
  // Week-level search, full week or imported pick: the dish takes the place
  // of a current dish the user names, locked so Shuffle keeps it. The
  // chicken/veg targets follow the pick so it also survives the next load.
  'pick-replace': (el) => {
    const sh = ui.sheet;
    const id = sh?.pick;
    if (id == null) return;
    const i = Number(el.dataset.i);
    const s = getState();
    const old = s.plan.slots[i];
    const picked = dishById(s, id);
    if (!old || !picked) { ui.sheet = null; renderSheet(s); return; }
    ui.sheet = null;
    update((d) => {
      const planKind = slotKind(old, dishById(d, old.id), d.rules);
      d.plan.slots[i] = { id, locked: true, ...(picked.imported ? { planKind } : {}) };
      if (!picked.imported) {
        const newKind = kindOf(picked, d.rules.eggsCountAsVeg);
        if ((newKind === 'veg' || newKind === 'chicken') && newKind !== planKind) {
          const up = newKind === 'veg' ? 'vegDishes' : 'chickenDishes';
          const down = planKind === 'veg' ? 'vegDishes' : 'chickenDishes';
          if (d.rules[down] > 0) { d.rules[down]--; d.rules[up]++; }
        }
      }
    });
    toast(`Swapped in ${picked.name} — locked, so Shuffle keeps it`);
  },
  'pick-back': () => { if (ui.sheet) { ui.sheet.pick = null; renderSheet(getState()); $('#sq')?.focus(); } },
  // Swipe-right on a week card → note sheet; swipe-left → take the dish out
  // of the week (its chicken/veg target goes with it, so Shuffle won't refill).
  'note-slot': (el) => {
    const i = Number(el.dataset.i);
    if (!getState().plan.slots[i]) return;
    ui.noteSlot = i;
    renderSheet(getState());
    $('#slotnote')?.focus();
  },
  'note-save': () => {
    const i = ui.noteSlot;
    ui.noteSlot = null;
    if (i == null) return;
    const text = ($('#slotnote')?.value || '').trim();
    update((d) => {
      const x = d.plan.slots[i];
      if (!x) return;
      if (text) x.note = text; else delete x.note;
    });
    renderSheet(getState());
    toast(text ? 'Note saved' : 'Note removed');
  },
  'note-clear': () => {
    const i = ui.noteSlot;
    ui.noteSlot = null;
    if (i == null) return;
    update((d) => { const x = d.plan.slots[i]; if (x) delete x.note; });
    renderSheet(getState());
    toast('Note removed');
  },
  'remove-slot': (el) => {
    const s = getState();
    if (s.plan.finalizedAt) { toast('This week is finalized — tap “Edit week” first'); return; }
    let name = '';
    update((d) => { name = removeSlot(d, Number(el.dataset.i))?.name || ''; });
    toast(name ? `Removed ${name} — re-add it any time from Search` : 'Removed');
  },
  rate: (el) => update((d) => {
    const id = el.dataset.id, p = Number(el.dataset.p), v = Number(el.dataset.v);
    const entry = d.ratings[id] || { r: [null, null], note: '' };
    entry.r[p] = entry.r[p] === v ? null : v; // tap the same star again to clear
    d.ratings[id] = entry;
  }),
  note: (el) => {
    const id = el.dataset.id;
    const current = getState().ratings[id]?.note || '';
    const text = prompt('Note for next time (e.g. “more spice”, “use thigh not breast”)', current);
    if (text === null) return;
    update((d) => { d.ratings[id] = { r: [null, null], ...d.ratings[id], note: text.trim() }; });
  },
  hide: (el) => {
    const id = el.dataset.id;
    const hiding = !getState().hidden.includes(id);
    update((d) => { d.hidden = hiding ? [...d.hidden, id] : d.hidden.filter((x) => x !== id); });
    toast(hiding ? 'Won’t be suggested again (see “Hidden” to undo)' : 'Back in the mix');
  },
  add: (el) => {
    const s = getState();
    const r = RECIPE_BY_ID[el.dataset.id];
    const kind = kindOf(r, s.rules.eggsCountAsVeg);
    const key = kind === 'veg' ? 'vegDishes' : 'chickenDishes';
    if (s.plan.finalizedAt) { toast('This week is finalized — tap “Edit week” on the Week tab first'); return; }
    if (targetDishes(s.rules) >= 7) { toast('Week is full — use “Pick” on a dish in the Week tab to replace it'); return; }
    update((d) => { d.plan.slots.push({ id: r.id, locked: true }); d.rules[key]++; resizePlan(d); });
    const dk = displayKind(r, s.rules.eggsCountAsVeg);
    const dkLabel = dk === 'unknown' ? 'diet not classified' : (DISPLAY_GROUPS.find((g) => g[0] === dk)?.[1]?.toLowerCase() || dk);
    toast(`Added to this week (${dkLabel}, locked)`);
  },
  expand: (el) => { ui.expanded = ui.expanded === el.dataset.id ? null : el.dataset.id; renderRecipeList(getState()); },
  rtoggle: (el) => { ui[el.dataset.k] = !ui[el.dataset.k]; ui.showAll = false; render(); },
  'recipes-more': () => { ui.showAll = true; renderRecipeList(getState()); },
  gview: (el) => { ui.gview = el.dataset.v; render(); },
  gsection: (el) => { ui.gsection = el.dataset.v; window.scrollTo(0, 0); render(); },
  group: (el) => { ui.group = el.dataset.g; ui.showAll = false; render(); },
  check: (el) => update((d) => { const t = tickTarget(d); t.checked = { ...(t.checked || {}), [el.dataset.key]: el.checked }; }),
  'toggle-amounts': (el) => { ui.showAmounts = el.checked; store.set('twoplates.amounts', el.checked ? '1' : '0'); render(); },
  'toggle-log': (el) => { ui.logBought = el.checked; render(); },
  pantry: (el) => update((d) => { d.pantry[el.dataset.id] = el.dataset.v === 'true'; }),
  'pantry-toggle': (el) => update((d) => { d.pantry[el.dataset.id] = el.checked; }),
  xadd: (el) => {
    const id = el.dataset.id, kind = el.dataset.k;
    const isCat = id.startsWith('cat:') && !!ALLERGEN_CATS[id.slice(4)];
    if ((!INGREDIENTS[id] && !isCat) || !['allergies', 'dislikes'].includes(kind)) return;
    if (isCat && kind !== 'allergies') return; // categories are allergy-only
    ui.xq[kind] = '';
    update((d) => {
      d.exclusions ||= { allergies: [], dislikes: [] };
      d.exclusions.allergies = (d.exclusions.allergies || []).filter((x) => x !== id);
      d.exclusions.dislikes = (d.exclusions.dislikes || []).filter((x) => x !== id);
      d.exclusions[kind].push(id);
    });
    const inWeek = planRecipes(getState()).some((r) => {
      const h = exclusionHits(r, { allergies: [], dislikes: [], [kind]: [id] });
      return h.allergies.length + h.allergiesPossible.length + h.dislikes.length > 0;
    });
    toast(`${exclName(id)} added to ${kind === 'allergies' ? 'allergies' : 'dislikes'}${inWeek ? ' — check this week’s dishes for warnings' : ''}`);
  },
  xdel: (el) => update((d) => {
    const kind = el.dataset.k;
    if (d.exclusions?.[kind]) d.exclusions[kind] = d.exclusions[kind].filter((x) => x !== el.dataset.id);
  }),
  'del-extra': (el) => update((d) => { d.extras = d.extras.filter((x) => x.id !== el.dataset.id); }),
  'uncheck-all': () => update((d) => { tickTarget(d).checked = {}; }),
  export: async () => {
    try { toast('Preparing Excel file…'); await exportExcel(groceryView(getState())); } catch (e) { toast(e.message); }
  },
  'google-signin': async () => {
    try { await signInWithGoogle(); } catch (e) { toast(e.message); }
  },
  signout: async () => {
    try { await signOut(); toast('Signed out'); } catch (e) { toast(e.message); }
  },
  share: async () => {
    // Sending the list means these are the week's dishes: finalize and save first,
    // so nothing can change them while the share sheet is open.
    const nextList = ui.tab === 'groceries' && groceryWeek(getState()) === 'next';
    if (!groceryView(getState()).plan.finalizedAt) { if (nextList) finalizeNextWeek(); else finalizeWeek(); toast('Week finalized'); }
    await flushSync().catch(() => {});
    const s = nextList ? asNextWeek(getState()) : getState();
    const title = `Two Plates — week of ${fmtWeek(s.plan.weekOf)}`;
    const text = weeklyNoteText(s, { amounts: ui.showAmounts });
    if (navigator.share) { try { await navigator.share({ title, text }); } catch { /* cancelled */ } }
    else actions.copy();
  },
  copy: async () => {
    const s = ui.tab === 'groceries' ? groceryView(getState()) : getState();
    const text = `Two Plates — week of ${fmtWeek(s.plan.weekOf)}\n\n${weeklyNoteText(s, { amounts: ui.showAmounts })}`;
    try { await navigator.clipboard.writeText(text); toast('Copied — paste it into a new Keep note'); } catch { toast('Couldn’t copy on this browser'); }
  },
  finalize: (el) => {
    if (el?.dataset?.week === 'next') { finalizeNextWeek(); render(); toast('Next week finalized — shop from this list'); return; }
    finalizeWeek();
    setTab('groceries');
    toast('Week finalized — here’s your grocery list');
  },
  unfinalize: () => {
    if (!confirm('Edit this week? Changing dishes also changes the grocery list — fine if you haven’t shopped yet.')) return;
    update((d) => { d.plan.finalizedAt = 0; });
  },
  // Week-tab calendar.
  'cal-day': (el) => { ui.calDay = el.dataset.date; render(); },
  'start-this-week': () => {
    if (rollOver()) { migrate(); ensurePlan(); }
    ensureNext();
    render();
    toast('This week planned: Monday to Sunday');
  },
  // Next week's menu.
  'month-day': (el) => { ui.monthDay = el.dataset.date; render(); },
  'wiz-open': () => openWizard(),
  'wiz-edit': () => openWizard({ edit: true }),
  'wiz-close': () => { ui.wiz = null; ui.wizSearch = null; render(); },
  'wiz-n': (el) => { wizResize(Number(el.dataset.n)); render(); },
  'wiz-step': (el) => { wizResize(ui.wiz.count + Number(el.dataset.d)); render(); },
  'wiz-start': () => { ui.wiz.step = 'pick'; window.scrollTo(0, 0); render(); },
  'wiz-count': () => { ui.wiz.step = 'count'; render(); },
  'wiz-surprise': (el) => wizSurprise(Number(el.dataset.i)),
  'wiz-fill': () => wizFillAll(),
  'wiz-clear': (el) => { ui.wiz.ids[Number(el.dataset.i)] = null; render(); },
  'wiz-search': (el) => { ui.wizSearch = { i: Number(el.dataset.i), query: '', filter: 'any' }; renderSheet(getState()); $('#wq')?.focus(); },
  'wiz-filter': (el) => { ui.wizSearch.filter = el.dataset.v; renderSheet(getState()); },
  'wiz-choose': (el) => { ui.wiz.ids[ui.wizSearch.i] = el.dataset.id; ui.wizSearch = null; render(); },
  'wiz-own': () => { const ws = ui.wizSearch; if (!ws) return; ws.form = { name: ws.query.trim(), diet: ws.filter === 'veg' ? 'veg' : ws.filter === 'chicken' ? 'nonveg' : 'unknown', ingredients: '' }; renderSheet(getState()); },
  'wiz-diet': (el) => { const f = ui.wizSearch?.form; if (!f) return; f.name = $('#wn')?.value ?? f.name; f.ingredients = $('#wing')?.value ?? f.ingredients; f.diet = el.dataset.v; renderSheet(getState()); },
  'wiz-own-back': () => { if (ui.wizSearch) { ui.wizSearch.form = null; renderSheet(getState()); $('#wq')?.focus(); } },
  'wiz-own-save': () => {
    const ws = ui.wizSearch;
    if (!ws?.form || !ui.wiz) return;
    const name = $('#wn')?.value.trim();
    if (!name) { toast('Give the dish a name first'); $('#wn')?.focus(); return; }
    const rec = makeCustomDish({ name, ingredients: parseIngredientLines($('#wing')?.value || ''), diet: ws.form.diet });
    update((d) => { d.customDishes ||= {}; d.customDishes[rec.id] = { ...(d.customDishes[rec.id] || {}), ...rec }; });
    ui.wiz.ids[ws.i] = rec.id;
    ui.wizSearch = null;
    render();
    toast(`Added ${rec.name} - it's saved for next time`);
  },
  'wiz-lock': () => wizLock(),
  'wiz-shop': () => { const t = wizTarget(getState()); ui.wiz = null; ui.gweek = t.target === 'next' ? 'next' : 'this'; ui.gsection = ''; setTab('groceries'); },
  'wiz-prep': () => {
    const t = wizTarget(getState());
    ui.wiz = null;
    ui.prepSelected = t.slots.map((x) => x.id);
    ui.prepWeek = t.target === 'next' ? 'next' : null;
    setTab('prep');
  },
  'plan-next': () => { update((d) => { planNextWeek(d); }); toast('Next week planned — swap anything you like'); },
  'next-shuffle': () => update((d) => { planNextWeek(d); }),
  'next-swap': (el) => {
    let pick = null;
    update((d) => { pick = swapNextDay(d, Number(el.dataset.day)); });
    toast(pick ? `Swapped in ${pick.name}` : 'No other dish fits that day');
  },
  'next-shop': () => { ui.gweek = 'next'; ui.gsection = ''; setTab('groceries'); },
  'next-unfinalize': () => {
    if (!confirm('Edit next week? Changing dishes also changes its grocery list — fine if you haven’t shopped yet.')) return;
    update((d) => { if (d.nextPlan) d.nextPlan.finalizedAt = 0; });
  },
  gweek: (el) => { ui.gweek = el.dataset.v; render(); },
  'week-log-day': (el) => { ui.logDate = el.dataset.date; ui.logView = 'day'; setTab('today'); },
  // Week by day: add a dish to an empty day / choose a day for a picked dish.
  'add-day': (el) => {
    if (getState().plan.finalizedAt) { toast('This week is finalized — tap “Edit week” first'); return; }
    ui.sheet = { index: null, filter: 'any', query: '', pick: null, day: Number(el.dataset.day) };
    renderSheet(getState());
    $('#sq')?.focus();
  },
  'pick-day': (el) => {
    const id = ui.sheet?.pick;
    if (id == null) return;
    placeOnDay(id, Number(el.dataset.day));
  },
  // Cook from what we have.
  'onhand-del': (el) => update((d) => { d.onHand = (d.onHand || []).filter((x) => x !== el.dataset.id); }),
  'onhand-clear': () => update((d) => { d.onHand = []; }),
  'onhand-pick': (el) => {
    if (getState().plan.finalizedAt) { toast('This week is finalized — tap “Edit week” first'); return; }
    ui.sheet = { index: null, filter: 'any', query: '', pick: null };
    startWeekPick(el.dataset.id);
  },
  // Vitamins & supplements list (Settings → People).
  'supp-add': (el) => update((d) => { const p = d.people[Number(el.dataset.p)]; p.supplements = [...supplementsOf(p), blankSupplement()]; }),
  'supp-remove': (el) => update((d) => { const p = d.people[Number(el.dataset.p)]; p.supplements = supplementsOf(p).filter((_, j) => j !== Number(el.dataset.i)); }),
  'supp-preset': (el) => {
    update((d) => { d.people[Number(el.dataset.p)].supplements = presetSupplements(el.dataset.preset); });
    toast('Loaded - edit any line to match what you take');
  },
  // Today: tick a supplement, and log foods eaten instead of / besides the plan.
  'supp-toggle': (el) => setEntry((e) => { e.supps = { ...(e.supps || {}) }; if (e.supps[el.dataset.id]) delete e.supps[el.dataset.id]; else e.supps[el.dataset.id] = true; }),
  'food-add': (el) => {
    const field = el.dataset.field;
    const food = document.getElementById(`ff-${field}`)?.value;
    if (!food) { toast('Pick a food first'); return; }
    setEntry((e) => {
      const list = [...(e[`${field}Foods`] || [])];
      const hit = list.find((x) => x.food === food);
      if (hit) hit.n += 1; else list.push({ food, n: 1 });
      e[`${field}Foods`] = list;
    });
  },
  'food-n': (el) => setEntry((e) => {
    const list = [...(e[`${el.dataset.field}Foods`] || [])];
    const it = list[Number(el.dataset.i)];
    if (!it) return;
    it.n = Math.max(0, Math.round((it.n + Number(el.dataset.d)) * 2) / 2);
    e[`${el.dataset.field}Foods`] = list.filter((x) => x.n > 0);
  }),
  'meal-photo-remove': (el) => {
    const field = el.dataset.field;
    const id = getState().days?.[ui.logDate]?.[ui.logPerson]?.[`${field}Photo`];
    setEntry((e) => { delete e[`${field}Photo`]; });
    if (id) removeMealPhoto(id).catch(() => {});
  },
  'meallog-later': () => { ui.mealLogSnooze = localISO(); render(); },
  // Fixed meals (Settings → People). Totals are copied into outsideProtein/outsideKcal.
  'fixed-add': (el) => {
    update((d) => { const p = d.people[Number(el.dataset.p)]; p.fixedMeals = [...fixedMealsOf(p), blankFixedMeal()]; syncFixedTotals(d); });
  },
  'fixed-remove': (el) => {
    update((d) => {
      const p = d.people[Number(el.dataset.p)];
      const keep = fixedMealsOf(p).filter((_, j) => j !== Number(el.dataset.i));
      // Removing the last item hands control back to the typed numbers, starting from the current totals.
      p.fixedMeals = keep;
      syncFixedTotals(d);
    });
  },
  'fixed-preset': (el) => {
    update((d) => { d.people[Number(el.dataset.p)].fixedMeals = presetItems(el.dataset.preset); syncFixedTotals(d); });
    toast('Loaded - edit any item to match what you really have');
  },
  // Done/Edit: save and lock one person's day entry; the flag lives on the
  // entry so it rides the existing per-person-per-day merge to other devices.
  'log-done': () => {
    update((d) => {
      d.days ||= {};
      const day = (d.days[ui.logDate] ||= {});
      const e = (day[ui.logPerson] ||= {});
      if (e.done) { delete e.done; toast('Unlocked - edit away, it saves automatically'); }
      else { e.done = Date.now(); toast('Saved and locked'); }
      e.at = Date.now();
    });
  },
  'log-set': (el) => setEntry((e) => {
    const f = el.dataset.field;
    const v = f === 'rating' ? Number(el.dataset.value) : el.dataset.value;
    e[f] = e[f] === v ? null : v; // tap again to clear
  }),
  'log-day': (el) => { const next = shiftDay(ui.logDate, Number(el.dataset.d)); if (next <= localISO()) { ui.logDate = next; render(); } },
  'log-person': (el) => { ui.logPerson = Number(el.dataset.p); store.set('twoplates.me', String(ui.logPerson)); render(); },
  'bought-week': (el) => {
    const s = getState();
    const next = shiftWeek(ui.boughtWeek || s.plan.weekOf, Number(el.dataset.d));
    if (next <= s.plan.weekOf) { ui.boughtWeek = next === s.plan.weekOf ? null : next; render(); }
  },
  'receipt-remove': (el) => {
    if (!confirm('Remove this receipt?')) return;
    removeReceipt(el.dataset.id).then(() => toast('Receipt removed'), (e) => toast(e.message));
  },
  'receipt-reread': (el) => { rereadReceipt(el.dataset.id).then(() => toast('Claude will read it again'), (e) => toast(e.message)); },
  'log-view': (el) => { ui.logView = el.dataset.v; render(); },
  // One tap logs a meal for everyone: "had it" = the planned dish (or the usual breakfast).
  'quick-meal': (el) => {
    const iso = el.dataset.date || ui.logDate;
    const meal = el.dataset.meal;
    const choice = el.dataset.choice;
    const value = choice === 'had' ? plannedValue(meal, plannedOnDay(getState(), iso)) : choice;
    if (!value) { toast('Nothing is planned for this meal - tap Something else'); return; }
    let n = 0;
    update((d) => { n = applyQuickMeal(d, iso, meal, value); });
    if (!n) { toast('This day is locked - open Details and tap Edit'); return; }
    if (choice === 'other') { ui.logDetails = true; render(); toast('What did you have? Add it under Details'); }
    else toast(`${meal[0].toUpperCase()}${meal.slice(1)} saved`);
  },
  'log-details': () => { ui.logDetails = !ui.logDetails; render(); },
  'water-add': (el) => {
    const d = Number(el.dataset.d);
    setEntry((e) => {
      e.water = Math.max(0, (e.water || 0) + d);
      e.waterTs ||= [];
      if (d > 0) e.waterTs.push(Date.now()); else e.waterTs.pop();
      if (e.waterTs.length > 40) e.waterTs = e.waterTs.slice(-40);
    });
  },
  // Water check-ins: answer the on-screen prompt, or tap a slot chip on the
  // Today card to set/change/clear that slot's answer (cycles yes - no - clear).
  'water-answer': (el) => {
    const slot = Number(el.dataset.slot);
    if (!WATER_SLOTS.includes(slot)) return;
    const p = el.dataset.p != null ? Number(el.dataset.p) : ui.logPerson;
    recordCheckin(slot, el.dataset.answer === 'yes' ? 'yes' : 'no', p);
    ui.waterPrompt = null;
    render();
  },
  'water-later': (el) => {
    const slot = Number(el.dataset.slot);
    const p = el.dataset.p != null ? Number(el.dataset.p) : ui.logPerson;
    dismissWaterSlot(localISO(), p, slot);
    ui.waterPrompt = null;
    render();
  },
  'water-chip': (el) => {
    const slot = Number(el.dataset.slot);
    if (!WATER_SLOTS.includes(slot)) return;
    const cur = waterAnswer(getState().days?.[ui.logDate]?.[ui.logPerson] || {}, slot);
    const next = cur === 'yes' ? 'no' : cur === 'no' ? null : 'yes';
    setEntry((e) => {
      if (next) recordWaterAnswer(e, slot, next);
      else if (e.waterCheck) delete e.waterCheck[String(slot)];
    });
  },
  'push-enable': async () => {
    try { await enablePush(ui.logPerson); ui.pushStatus = 'on'; toast('Water reminders on for this phone'); }
    catch (err) { toast(err.message || 'Could not turn on reminders'); ui.pushStatus = await pushStatus(); }
    render();
  },
  'push-disable': async () => {
    await disablePush(ui.logPerson);
    ui.pushStatus = 'off';
    toast('Reminders stopped on this phone');
    render();
  },
  'log-month': (el) => { ui.logMonth = shiftMonth(ui.logMonth, Number(el.dataset.d)); render(); },
  'log-goto': (el) => { ui.logDate = el.dataset.date; ui.logPerson = Number(el.dataset.p); ui.logView = 'day'; window.scrollTo(0, 0); render(); },
  'log-cheatday': (el) => setEntry((e) => { e.cheatDay = el.checked; }),
  'log-uncheat': (el) => setEntry((e) => { e.cheats = (e.cheats || []).filter((_, i) => i !== Number(el.dataset.i)); }),
  'share-menu': () => {
    const s = getState();
    shareMenu(s.history.length + 1, s.plan.weekOf, s.plan.slots.map((x) => x.id));
  },
  'checkin-open': () => { ui.checkin = true; ui.tab = 'week'; window.scrollTo(0, 0); render(); },
  'checkin-close': () => { ui.checkin = false; render(); },
  cooked: (el) => update((d) => { d.plan.cooked = { ...d.plan.cooked, [el.dataset.id]: el.dataset.v === '1' }; }),
  carry: (el) => update((d) => { d.plan.carry = { ...d.plan.carry, [el.dataset.id]: el.checked }; }),
  'finish-week': () => {
    update((d) => {
      const cooked = d.plan.cooked || {};
      const carry = d.plan.carry || {};
      d.history = [...d.history, {
        weekOf: d.plan.weekOf, finalizedAt: d.plan.finalizedAt || null,
        ids: d.plan.slots.map((x) => x.id), days: d.plan.slots.map((x) => x.day ?? null), cooked, bought: d.bought,
      }].slice(-26);
      // Uncooked dishes you chose to keep start next week locked in place.
      const kept = d.plan.slots.filter((x) => cooked[x.id] === false && carry[x.id] !== false)
        .map((x) => ({ id: x.id, locked: true }));
      const nw = weekStart(d.rules.startDay);
      if (d.nextPlan?.weekOf === nw && d.nextPlan.slots?.length) {
        // Next week's menu (and its shopping ticks) was already planned: use it.
        d.plan = { weekOf: nw, slots: d.nextPlan.slots, cooked: {}, carry: {}, startedAt: Date.now(), finalizedAt: d.nextPlan.finalizedAt || 0 };
        if (d.nextPlan.mix) Object.assign(d.rules, d.nextPlan.mix);
        d.checked = d.nextPlan.checked || {};
        d.bought = d.nextPlan.bought || {};
      } else {
        d.plan = { weekOf: nw, slots: kept, cooked: {}, carry: {}, startedAt: Date.now(), finalizedAt: 0 };
        d.plan.slots = generateSlots(d);
        d.checked = {};
        d.bought = {};
      }
      d.nextPlan = null;
      // Extras and occasions survive a new meal plan. Remove them explicitly in Groceries.
    });
    ui.checkin = false;
    window.scrollTo(0, 0);
    render();
    toast('Week saved — here’s next week');
  },
  set: (el) => {
    const path = el.dataset.path;
    update((d) => setPath(d, path, Number(el.dataset.value)));
    if (path.startsWith('rules.') && path !== 'rules.mealsPerDish') toast('Saved — applies next time you shuffle');
  },
  'gen-code': () => { $('input[name="household"]').value = newHouseholdCode(); },
  disconnect: async () => { await disconnect(); render(); },
  backup: () => {
    const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `two-plates-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },
  reset: () => {
    if (!confirm('Reset all settings, ratings and the current plan to the defaults? This also resets the other phone if sync is on.')) return;
    update((d) => Object.assign(d, defaultState()));
    ensurePlan();
    toast('Reset to defaults');
  },
};

// ---------- Week dish gestures ----------
// Long-press a week card to lock/unlock it; swipe left to reveal Remove,
// swipe right to reveal Note. Pointer events cover touch and mouse; the
// cards are touch-action: pan-y so vertical scrolling stays native.
const GEST = { longMs: 550, thresh: 56, reveal: 92, overdrag: 24 };
let gest = null;
let suppressClick = false;

// The click a gesture ends with must not fire, but a real tap right after
// must — so the suppression lapses on its own instead of waiting for a click.
function armSuppressClick() {
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 350);
}

function gestTarget(e) {
  const dish = e.target.closest?.('.dishes .dish');
  if (!dish) return null;
  const wrap = dish.closest('.dish-wrap');
  return wrap ? { wrap, dish } : null;
}

function revealCard(wrap, dish, x, cls) {
  dish.style.transform = `translateX(${x}px)`;
  wrap.classList.add(cls);
}

function closeReveals(except = null) {
  document.querySelectorAll('.dish-wrap.open-left, .dish-wrap.open-right').forEach((w) => {
    if (w === except) return;
    w.classList.remove('open-left', 'open-right');
    const d = w.querySelector('.dish');
    if (d) d.style.transform = '';
  });
}

function cancelGest() {
  if (!gest) return;
  clearTimeout(gest.timer);
  gest.dish.classList.remove('swiping');
  if (gest.swiping) { gest.dish.style.transform = ''; armSuppressClick(); }
  gest = null;
}

document.addEventListener('pointerdown', (e) => {
  const g = gestTarget(e);
  if (!g) {
    // Tapping anywhere outside a card closes a revealed one — but not when
    // the tap is on the revealed Remove/Note button itself.
    if (!e.target.closest?.('.swipe-under')) closeReveals();
    return;
  }
  closeReveals(g.wrap);
  gest = {
    wrap: g.wrap, dish: g.dish, i: Number(g.wrap.dataset.i),
    x0: e.clientX, y0: e.clientY, dx: 0, rawDx: 0, swiping: false, done: false, timer: 0,
    interactive: !!e.target.closest('button, a, input, textarea, select, summary'),
  };
  if (!gest.interactive) {
    const final = !!getState().plan.finalizedAt;
    gest.timer = setTimeout(() => {
      if (!gest || gest.done || gest.swiping) return;
      gest.done = true;
      if (final) {
        // Locking is meaningless once the week is finalized (no more
        // shuffles) - say so instead of failing silently.
        recordEvent('gesture', { g: 'long-press', result: 'blocked' });
        toast('This week is finalized — tap “Edit week” first');
      } else {
        const cur = getState().plan.slots[gest.i];
        if (!cur) return;
        update((d) => { const x = d.plan.slots[gest.i]; if (x) x.locked = !x.locked; });
        recordEvent('gesture', { g: 'long-press', result: 'toggled' });
        toast(cur.locked ? 'Unlocked — Shuffle can swap it' : 'Locked — Shuffle keeps it');
      }
      armSuppressClick();
      try { navigator.vibrate?.(10); } catch { /* no haptics here */ }
    }, GEST.longMs);
  }
});

document.addEventListener('pointermove', (e) => {
  if (!gest || gest.done) return;
  const dx = e.clientX - gest.x0, dy = e.clientY - gest.y0;
  gest.rawDx = dx; // unclamped travel, so a blocked swipe can still explain itself
  if (!gest.swiping) {
    if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx)) { cancelGest(); return; } // vertical scroll
    if (Math.abs(dx) > 14 || Math.abs(dy) > 14) clearTimeout(gest.timer); // moved too far for a long-press
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
      gest.swiping = true;
      try { gest.dish.setPointerCapture?.(e.pointerId); } catch { /* capture unsupported */ }
    } else return;
  }
  const final = !!getState().plan.finalizedAt;
  const lim = GEST.reveal + GEST.overdrag;
  let x = Math.max(-lim, Math.min(lim, dx));
  if (final && x < 0) x = Math.max(x / 3, -24); // finalized: small nudge, then it snaps back (no Remove) - release uses rawDx to say why
  gest.dx = x;
  gest.dish.classList.add('swiping');
  gest.dish.style.transform = `translateX(${x}px)`;
});

document.addEventListener('pointerup', () => {
  if (!gest) return;
  clearTimeout(gest.timer);
  const { wrap, dish, dx, swiping, done, rawDx = 0 } = gest;
  gest = null;
  dish.classList.remove('swiping');
  if (done) return;
  if (!swiping) {
    if (!wrap.classList.contains('open-left') && !wrap.classList.contains('open-right')) dish.style.transform = '';
    return;
  }
  armSuppressClick();
  const final = !!getState().plan.finalizedAt;
  // On a finalized week the drag is clamped to a nudge, so judge the left
  // swipe by its raw travel: far enough means "tried to remove" - explain it.
  if (final && rawDx <= -GEST.thresh) { dish.style.transform = ''; recordEvent('gesture', { g: 'swipe-left', result: 'blocked' }); toast('This week is finalized — tap “Edit week” first'); }
  else if (dx <= -GEST.thresh) { recordEvent('gesture', { g: 'swipe-left', result: 'revealed' }); revealCard(wrap, dish, -GEST.reveal, 'open-left'); }
  else if (dx >= GEST.thresh) { recordEvent('gesture', { g: 'swipe-right', result: 'revealed' }); revealCard(wrap, dish, GEST.reveal, 'open-right'); }
  else { recordEvent('gesture', { g: rawDx < 0 ? 'swipe-left' : 'swipe-right', result: 'cancelled' }); dish.style.transform = ''; }
});

document.addEventListener('pointercancel', cancelGest);

// No browser context menu on week cards - it fights the long-press lock.
document.addEventListener('contextmenu', (e) => { if (gestTarget(e)) e.preventDefault(); });

// Capture-phase click guard: swallow the click that follows a long-press or
// swipe, and close a revealed card when its body (not its buttons) is tapped.
document.addEventListener('click', (e) => {
  if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); return; }
  const g = gestTarget(e);
  if (g && (g.wrap.classList.contains('open-left') || g.wrap.classList.contains('open-right'))) {
    closeReveals();
    e.stopPropagation();
    e.preventDefault();
  }
}, true);

// Actions the journal never records: health logging (the boundary excludes
// meal/water answers, and even these occurrences would reveal health habits)
// and the goal-check controls themselves (captured as goal-check events).
const JOURNAL_SKIP_ACTS = new Set([
  'water-answer', 'water-chip', 'water-add', 'water-later',
  'log-set', 'log-cheatday', 'log-uncheat', 'quick-meal', 'log-details',
  'log-done', // not in the server-side act vocabulary; recording it would fail the upload batch
  'fixed-add', 'fixed-remove', 'fixed-preset', // diet items are health habits, and not in the server act vocabulary
  'supp-add', 'supp-remove', 'supp-preset', 'supp-toggle', 'food-add', 'food-n', 'meal-photo-remove', 'meallog-later', // health logging
  'add-day', 'pick-day', 'onhand-del', 'onhand-clear', 'onhand-pick', // not in the server act vocabulary yet
  'wiz-open', 'wiz-edit', 'wiz-close', 'wiz-n', 'wiz-step', 'wiz-start', 'wiz-count', 'wiz-surprise', 'wiz-fill', 'wiz-clear', // not in the server act vocabulary yet
  'month-day', 'wiz-own', 'wiz-diet', 'wiz-own-back', 'wiz-own-save', 'wiz-search', 'wiz-filter', 'wiz-choose', 'wiz-lock', 'wiz-shop', 'wiz-prep',
  'plan-next', 'next-shuffle', 'next-swap', 'next-shop', 'next-unfinalize', 'gweek', 'week-log-day', 'cal-day', 'start-this-week',
  'goal-answer', 'goal-wrong', 'goal-pick', 'goal-skip',
  'tab', // tab switches are recorded as tab events by setTab, not as acts
]);
// Checkbox changes worth recording (occurrence only, never the value):
const JOURNAL_CHANGE_ACTS = new Set(['check', 'carry', 'pantry-toggle']);

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT' || el.disabled) return;
  const fn = actions[el.dataset.act];
  if (fn) { e.preventDefault(); if (!JOURNAL_SKIP_ACTS.has(el.dataset.act)) recordEvent('act', { a: el.dataset.act }); fn(el, e); }
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.act && actions[el.dataset.act] && el.type === 'checkbox') { if (JOURNAL_CHANGE_ACTS.has(el.dataset.act)) recordEvent('act', { a: el.dataset.act }); actions[el.dataset.act](el); return; }
  if (cbOnChange(el)) return;
  if (el.dataset.receipt !== undefined && el.files?.length) {
    const files = [...el.files];
    ui.uploading = true; render();
    addReceipt(files, { by: ui.logPerson, weekOf: getState().plan.weekOf })
      .then(() => toast('Receipt saved — Claude will read it'), (err) => toast(`Not saved: ${err.message}`))
      .finally(() => { ui.uploading = false; render(); });
    return;
  }
  if (el.id === 'oh-q') {
    const q = el.value.trim().toLowerCase();
    if (!q) return;
    const entries = Object.entries(INGREDIENTS).filter(([, i]) => i.aisle !== 'spices');
    const hit = entries.find(([, i]) => i.name.toLowerCase() === q) || entries.find(([, i]) => i.name.toLowerCase().startsWith(q)) || entries.find(([, i]) => i.name.toLowerCase().includes(q));
    if (!hit) { toast('Not in the ingredient list - try a simpler name'); return; }
    update((d) => { d.onHand = [...new Set([...(d.onHand || []), hit[0]])]; });
    return;
  }
  if (el.dataset.mealphoto && el.files?.[0]) {
    const field = el.dataset.mealphoto;
    const iso = ui.logDate, person = ui.logPerson;
    const e0 = getState().days?.[iso]?.[person] || {};
    ui.uploading = true; render();
    addMealPhoto(el.files[0], { iso, person, meal: field, note: e0[`${field}Text`] || '', foods: e0[`${field}Foods`] || [] })
      .then((id) => { setEntry((e) => { e[`${field}Photo`] = id; }); toast('Photo saved - Claude will estimate it'); },
        (err) => toast(`Not saved: ${err.message}`))
      .finally(() => { ui.uploading = false; render(); });
    return;
  }
  if (el.dataset.log) {
    setEntry((e) => { e[el.dataset.log] = el.value.trim(); });
    return;
  }
  if (el.dataset.bought !== undefined) {
    update((d) => { const t = tickTarget(d); t.bought = { ...(t.bought || {}), [el.dataset.bought]: el.value.trim() }; });
    return;
  }
  if (el.dataset.act === 'restore' && el.files?.[0]) {
    el.files[0].text().then((t) => {
      try { const data = JSON.parse(t); replaceState({ ...data, updatedAt: Date.now() }); update(() => {}); toast('Backup restored'); }
      catch { toast('That file isn’t a Two Plates backup'); }
    });
    return;
  }
  if (el.dataset.ui) {
    ui[el.dataset.ui] = el.type === 'checkbox' ? el.checked : el.value;
    ui.showAll = false;
    renderRecipeList(getState());
    return;
  }
  if (el.dataset.set) {
    const path = el.dataset.set;
    const value = el.type === 'checkbox' ? el.checked : el.type === 'text' ? el.value.trim() : Number(el.value);
    if (typeof value === 'number' && !Number.isFinite(value)) return;
    update((d) => { setPath(d, path, value); if (path.includes('.fixedMeals.')) syncFixedTotals(d); });
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'xq-allergies' || e.target.id === 'xq-dislikes') {
    const kind = e.target.id.slice(3);
    ui.xq[kind] = e.target.value;
    renderXResults(getState(), kind);
  }
  if (e.target.id === 'q') { ui.search = e.target.value; ui.showAll = false; renderRecipeList(getState()); }
  if (e.target.id === 'wq' && ui.wizSearch) { ui.wizSearch.query = e.target.value; renderWizList(getState()); }
  if (e.target.id === 'sq' && ui.sheet) { ui.sheet.query = e.target.value; renderSheetList(getState()); }
  // Live label for portion sliders without re-rendering mid-drag.
  if (e.target.type === 'range') {
    const b = e.target.closest('.field')?.querySelector('b');
    if (b) b.textContent = `${Number(e.target.value).toFixed(2)}×`;
  }
});

document.addEventListener('submit', (e) => {
  const form = e.target;
  e.preventDefault();
  if (form.dataset.form === 'extra') {
    const name = form.extra.value.trim();
    if (!name) return;
    update((d) => { d.extras.push({ id: Math.random().toString(36).slice(2, 9), name }); });
  }
  if (form.dataset.form === 'cheat') {
    const c = form.cheat.value.trim();
    if (!c) return;
    setEntry((e) => { e.cheats = [...(e.cheats || []), c]; });
  }
  if (form.dataset.form === 'sync') {
    const cfg = { url: form.url.value.trim(), key: form.key.value.trim(), household: form.household.value.trim() };
    if (!cfg.url || !cfg.key || !cfg.household) { toast('Fill in all three fields'); return; }
    connect(cfg, { join: true }).then(render);
  }
});

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if (ui.sheet || ui.wizSearch || ui.noteSlot != null) actions['close-sheet'](); else if (cb.sheet) actions['cb-close'](); } });
window.addEventListener('cb-toast', (e) => toast(e.detail));

// ---------- Boot ----------
setupGroceryEvents();
setupPrepEvents(ui, render, getState);
if (DATA_ERRORS.length) console.warn('Recipe data problems:', DATA_ERRORS);
onChange(() => render());
let receiptsTried = false;
onSyncStatus((st) => {
  renderHeader();
  if (ui.tab === 'settings') render();
  if (st.state === 'on' && !receiptsTried) { receiptsTried = true; loadReceipts(); loadMealPhotos(); }
});
onReceipts(() => { if (ui.tab === 'bought' || ui.tab === 'groceries') render(); });
onMealPhotos(() => { if (ui.tab === 'today' || ui.tab === 'home') render(); });
// Re-check the plan whenever the shared state arrives from the other phone.
// A phone still on an older version can send back an old week's plan; this
// moves it on to the current week again instead of showing the old one.
onChange(() => {
  const s = getState();
  if (s.plan.weekOf && weekRelation(s.plan.weekOf, s.rules.startDay ?? 0) === 'past') {
    queueMicrotask(() => { if (rollOver()) { migrate(); ensurePlan(); } ensureNext(); });
    return;
  }
  const c = kindCounts(s);
  if (c.chicken !== s.rules.chickenDishes || c.veg !== s.rules.vegDishes || s.plan.slots.some((x) => !Number.isInteger(x.day))) queueMicrotask(ensurePlan);
});
function openFromLink() {
  const h = location.hash.slice(1);
  if (h === 'checkin') { ui.tab = 'week'; ui.checkin = true; }
  else if (h === 'today') { ui.tab = 'today'; ui.logView = 'day'; ui.logDate = localISO(); }
  else if (['home', 'week', 'prep', 'recipes', 'groceries', 'bought', 'settings'].includes(h)) { ui.tab = h; ui.checkin = false; }
  else return;
  history.replaceState(null, '', location.pathname);
  render();
}
window.addEventListener('hashchange', openFromLink);
let lastDay = localISO();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (localISO() !== lastDay) {
    ui.logDate = lastDay = localISO();
    if (rollOver()) { migrate(); ensurePlan(); }
    ensureNext();
    render();
  }
  if (ui.tab === 'bought') loadReceipts();
  if (ui.tab === 'today') loadMealPhotos();
  checkWaterReminder();
});
// Water check-ins: record a yes/no answer for a slot on a person's today entry.
function recordCheckin(slot, answer, person, iso = localISO()) {
  const s = getState();
  const p = Math.min(Math.max(0, Number(person) || 0), (s.people.length || 1) - 1);
  if (s.days?.[iso]?.[p]?.done) { toast('This day is saved and locked - tap Edit on the Today tab to change it'); return; }
  update((d) => {
    d.days ||= {};
    const day = (d.days[iso] ||= {});
    const e = (day[p] ||= {});
    recordWaterAnswer(e, slot, answer);
    e.at = Date.now();
  });
  toast(`${slotLabel(slot)} check-in saved: ${answer === 'yes' ? 'yes, had water' : 'no water'}`);
}

// Launch params from a notification tap: ?water=yes|no&slot=15&p=0 records the
// answer; ?waterPrompt=15&p=0 opens the question. Both land on the Today tab.
function applyLaunchParams() {
  let q;
  try { q = new URLSearchParams(location.search); } catch { return; }
  const answer = q.get('water');
  const slot = Number(q.get('slot') || q.get('waterPrompt'));
  if (!WATER_SLOTS.includes(slot)) return;
  const s = getState();
  const rawP = q.get('p');
  const p = rawP != null && Number(rawP) >= 0 && Number(rawP) < s.people.length ? Number(rawP) : ui.logPerson;
  if (answer === 'yes' || answer === 'no') {
    recordCheckin(slot, answer, p);
  } else if (q.get('waterPrompt')) {
    ui.waterPrompt = { slot, person: p };
  } else {
    return;
  }
  ui.tab = 'today'; ui.logView = 'day'; ui.logDate = localISO(); ui.logPerson = p;
  history.replaceState(null, '', location.pathname);
}

// Water check-in prompts: while the app is open, surface the latest unanswered
// slot as an in-app Yes/No question (push covers the app-closed case). Answering
// either one clears the other, because both record the same slot.
function checkWaterReminder() {
  const s = getState();
  if (s.rules.waterRemind === false || ui.waterPrompt) return;
  const slot = pendingWaterSlot(s, ui.logPerson);
  if (slot == null) return;
  ui.waterPrompt = { slot, person: ui.logPerson };
  render();
}
setInterval(checkWaterReminder, 15 * 60 * 1000);

// Check-in answers and prompts tapped on a notification while the app is open.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (ev) => {
    const m = ev.data || {};
    const slot = Number(m.slot);
    if (!WATER_SLOTS.includes(slot)) return;
    if (m.type === 'water-checkin') {
      recordCheckin(slot, m.answer === 'yes' ? 'yes' : 'no', m.person);
      ui.waterPrompt = null;
      render();
    } else if (m.type === 'water-prompt') {
      ui.waterPrompt = { slot, person: Number(m.person) || 0 };
      ui.tab = 'today'; ui.logView = 'day'; ui.logDate = localISO();
      render();
    }
  });
}

const rolled = rollOver();
migrate();
ensurePlan();
ensureNext();
if (rolled) queueMicrotask(() => toast('New week planned: Monday to Sunday'));
applyLaunchParams();
render();
checkWaterReminder();
openFromLink();
bindCookbook(render);
initCookbook();
initAuth().then(() => { if (ui.tab === 'settings') render(); });
onAuth(() => { if (ui.tab === 'settings') render(); });
// Turning the journal off in Settings forgets the on-phone backlog too, so
// nothing queued uploads later. Already-uploaded rows stay in his own table.
let journalWasOn = true;
onChange((s) => {
  const on = s.rules?.usageJournal !== false;
  if (journalWasOn && !on) clearJournal();
  journalWasOn = on;
});
startSync();
startJournalSync();
syncJournal();
recordEvent('app-open');
pushStatus().then((st) => { const changed = ui.pushStatus !== st; ui.pushStatus = st; if (changed && ui.tab === 'settings') render(); });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => reg.update()).catch(() => {});
  // A new version taking over (it installs in the background) reloads the app
  // once, so the update shows now rather than on the next open. Not on the very
  // first install, when there was no older version on screen.
  const hadWorker = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadWorker || reloading) return;
    reloading = true;
    location.reload();
  });
}
