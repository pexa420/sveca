import { dan, fold, today, when } from './dates.js';
import { call, hooks } from './host.js';
import { back, candle, clock, finish, fresh, hours, PRESETS, rest, ROUNDS, shown, suggest, tick } from './engine.js';
import { draw as drawCandle } from './candle.js';
import { bell, play, SOUNDS } from './sound.js';
import { pollMusic } from './music.js';
import { drawStats } from './stats.js';
import { emit, load, loadExams, log, nextExam, on, row, S, save, spent, subjects, total, until } from './store.js';
import { button, h, icon, popover, setTheme, toast } from './ui.js';

const $ = id => document.getElementById(id);
const t = () => S.t;

/* ---------- actions ---------- */

function changed() { save(); draw(); }
function toggle() { t().on = !t().on; last = Date.now(); changed(); }
function skip() { finish(t(), false); last = Date.now(); changed(); }
function takeRest(minutes) { rest(t(), minutes); last = Date.now(); changed(); }
function restart(set) {
  Object.assign(S.data.set, set);
  S.t = fresh(S.data.set.mode, S.data.set.rhythm);
  changed();
}
function mini(v) {
  S.mini = v;
  document.body.classList.toggle('mini', v);
  call('mini', v);
  draw();
}
function setSubject(name) {
  S.data.subject = subjects().find(s => fold(s) === fold(name)) ?? name;
  changed();
}

/* ---------- time ---------- */

let last = Date.now(), saved = 0;
function beat() { // twice a second, sent by the program so that it also comes while the window is minimized
  const now = Date.now(), dt = (now - last) / 1000;
  last = now;
  if (today() !== S.day) { S.day = today(); loadExams().then(draw); }
  if (!t() || !t().on) return;
  if (dt > 30 || dt < 0) { // the laptop slept; that was not learning
    t().on = false;
    changed();
    return void toast('Tajmer je pauziran jer je laptop spavao.');
  }
  const { learned, began } = tick(t(), dt);
  if (learned) log(learned);
  if (began) {
    if (S.data.set.chime) bell(began === 'uci');
    call('attention');
    changed();
  } else if (now - saved > 15000) { saved = now; save(); }
  if (S.view === 'sati' && Math.floor(total(S.day) / 60) !== minute) { minute = Math.floor(total(S.day) / 60); if (!$('sati').contains(document.activeElement)) drawStats($('sati')); }
  drawTime();
}
let minute = 0;
let polled = 0;
hooks.tick = () => { beat(); if (S.t && Date.now() - polled > 1500) { polled = Date.now(); pollMusic(); } };
hooks.key = k => (k === 'pauza' ? toggle() : k === 'odmor' ? (t().phase === 'uci' ? takeRest(suggest(t())) : skip()) : mini(!S.mini));

/* ---------- drawing ---------- */

let title = '';
function drawTime() {
  const s = clock(shown(t()));
  for (const el of document.querySelectorAll('.time')) if (el.textContent !== s) el.textContent = s;
  const rested = t().phase === 'odmor', name = `${s} ${rested ? 'odmor' : S.data.subject || 'učenje'}`, today = total(S.day), goal = S.data.set.goal * 60;
  const tell = t().on ? name : 'Sveća';
  if (tell !== title) call('title', title = tell);
  const meter = $('meter');
  meter.style.setProperty('--p', Math.min(1, today / goal));
  const text = `Danas ${hours(today)} od ${hours(goal)}${row() > 1 ? `, niz ${row()} ${dan(row())}` : ''}`;
  if (meter.textContent !== text) meter.querySelector('span').textContent = text;
}

function draw() {
  const { phase, on: run, done, mode, round } = t(), rested = phase === 'odmor', set = S.data.set, exam = nextExam(S.data.subject);
  document.body.dataset.phase = phase;
  document.body.classList.toggle('running', run);
  $('head').replaceChildren(
    seg([['tajmer', 'Tajmer'], ['sati', 'Sati']], S.view, v => { S.view = v; draw(); }),
    h('span', { class: 'gap' }),
    button('mini', 'Mali prozor u uglu', () => mini(true), { 'data-key': 'Ctrl Alt U' }),
    button(S.dark ? 'sun' : 'moon', S.dark ? 'Svetla tema' : 'Tamna tema', () => setTheme(!S.dark)),
    button('more', 'Podešavanja', e => settings(e.currentTarget)));
  $('tajmer').hidden = S.view !== 'tajmer';
  $('sati').hidden = S.view !== 'sati';
  if (S.view === 'sati') drawStats($('sati'));

  $('subject').replaceChildren(S.data.subject || 'Izaberi predmet', h('span', { html: icon('down') }));
  const past = S.data.subject && spent(S.data.subject);
  $('exam').textContent = [exam && `${S.data.subject ? '' : `${exam.name}: `}${exam.label || 'obaveza'} ${when(until(exam))}`, past > 59 && `učeno ${hours(past)}`].filter(Boolean).join(', ');
  $('phase').textContent = rested ? (run ? 'Odmor' : 'Odmor, pauzirano') : run ? 'Učenje' : done ? 'Pauzirano' : 'Spremno';
  $('controls').replaceChildren(
    h('button', { type: 'button', class: 'solid big', html: icon(run ? 'pause' : 'play'), onclick: toggle }, run ? 'Pauza' : done ? 'Nastavi' : rested ? 'Nastavi' : 'Upali sveću'),
    ...(rested ? [h('button', { type: 'button', class: 'ghost', onclick: () => { t().len += 300; changed(); } }, '+5 min'), h('button', { type: 'button', class: 'ghost', html: icon('flame'), onclick: skip }, 'Nazad na učenje')]
      : [h('button', { type: 'button', class: 'ghost', html: icon('cup'), onclick: e => restMenu(e.currentTarget) }, 'Odmor'),
        done ? button('reset', 'Krug iz početka', () => { back(t()); changed(); }) : null].filter(Boolean)));
  $('dots').replaceChildren(...(mode === 'ritam' ? Array.from({ length: ROUNDS }, (_, i) => h('i', { class: i < round ? 'full' : i === round && !rested ? 'now' : '' })) : []));
  $('dots').setAttribute('aria-label', mode === 'ritam' ? `${Math.min(round, ROUNDS)} od ${ROUNDS} kruga` : '');
  $('mode').replaceChildren(seg([['ritam', 'Ritam'], ['stop', 'Štoperica']], mode, v => v !== mode && restart({ mode: v })),
    mode === 'ritam' ? h('button', { type: 'button', class: 'ghost small', onclick: e => rhythms(e.currentTarget) }, `${t().rhythm.u} / ${t().rhythm.o} min`, h('span', { html: icon('down') })) : h('span', { class: 'hint' }, 'učiš dok ti se uči'));
  $('sounds').replaceChildren(...Object.entries(SOUNDS).map(([k, label]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(set.sound === k), html: icon(k), onclick: () => { set.sound = set.sound === k ? '' : k; changed(); } }, label)),
    h('input', { type: 'range', min: 0, max: 1, step: 0.02, value: set.vol, 'aria-label': 'Jačina zvuka', disabled: !set.sound, oninput: e => { set.vol = +e.target.value; sound(); save(); } }));
  drawGoals();
  $('mname').textContent = rested ? 'Odmor' : S.data.subject || 'Učenje';
  $('mbuttons').replaceChildren(
    button(run ? 'pause' : 'play', run ? 'Pauza' : 'Nastavi', toggle, { 'data-tip': null }),
    button(rested ? 'flame' : 'cup', rested ? 'Nazad na učenje' : 'Odmor', () => hooks.key('odmor'), { 'data-tip': null }),
    button('expand', 'Veliki prozor', () => mini(false), { 'data-tip': null }));
  sound();
  drawTime();
  wake();
}
const sound = () => play(t().on && t().phase === 'uci' ? S.data.set.sound : '', S.data.set.vol);
const seg = (list, now, pick) => h('div', { class: 'seg', role: 'tablist' }, list.map(([k, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(k === now), onclick: () => pick(k) }, label)));

const newGoal = h('input', { type: 'text', placeholder: 'Šta radiš u ovom krugu? Enter za dodavanje', 'aria-label': 'Novi cilj', maxlength: 160, onkeydown: e => {
  if (e.key !== 'Enter' || !newGoal.value.trim()) return;
  S.data.goals.push({ id: Date.now().toString(36), t: newGoal.value.trim(), d: false, day: S.day });
  newGoal.value = '';
  save();
  drawGoals();
} });
$('goals').append(h('div', { id: 'list' }), h('div', { class: 'goalrow new' }, h('span', { html: icon('plus') }), newGoal));
function drawGoals() {
  $('list').replaceChildren(...S.data.goals.map(g => h('div', { class: `goalrow${g.d ? ' on' : ''}` },
    h('button', { type: 'button', class: 'tickbox', role: 'checkbox', 'aria-checked': String(g.d), 'aria-label': g.t, html: icon('check'), onclick: () => { g.d = !g.d; g.day = S.day; save(); drawGoals(); } }),
    h('span', {}, g.t),
    button('close', 'Ukloni', () => { S.data.goals = S.data.goals.filter(v => v !== g); save(); drawGoals(); }, { class: 'ib tiny', 'data-tip': null }))));
}

/* ---------- candle ---------- */

let lit = 0, level = 1, frame = 0, before = 0;
function wake() { if (!frame) { before = performance.now(); frame = requestAnimationFrame(burn); } }
function burn(now) {
  frame = requestAnimationFrame(burn);
  if (now - before < 31) return; // thirty pictures a second are plenty for a candle that burns all day
  const dt = Math.min(0.1, (now - before) / 1000), want = t().on && t().phase === 'uci' ? 1 : 0, to = candle(t());
  before = now;
  lit += (want - lit) * Math.min(1, dt * 3.5);
  level += (to - level) * Math.min(1, dt * 4);
  drawCandle(S.mini ? $('mcandle') : $('candle'), level, lit, now / 1000, S.dark);
  if (!t().on && lit < 0.004 && Math.abs(to - level) < 0.001 && !document.body.classList.contains('running') && now - stopped > 6000) { cancelAnimationFrame(frame); frame = 0; }
  if (t().on) stopped = now;
}
let stopped = 0;
new ResizeObserver(() => S.t && wake()).observe($('candle'));
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.t) { stopped = performance.now(); wake(); } });

/* ---------- menus ---------- */

const minutes = (value, label, max, set) => h('label', { class: 'num' }, h('span', {}, label), h('input', { type: 'number', min: 1, max, value, 'aria-label': label, onchange: e => { const v = Math.round(+e.target.value); if (v >= 1 && v <= max) set(v); else e.target.value = value; } }), h('span', {}, 'min'));

function restMenu(anchor) {
  const best = suggest(t()), list = [...new Set([5, 10, 15, 20, best])].sort((a, b) => a - b);
  let own = best;
  const go = v => { pop.hidePopover(); takeRest(v); };
  const pop = popover(anchor, true, h('h3', {}, 'Koliko odmaraš?'),
    h('div', { class: 'choices' }, list.map(v => h('button', { type: 'button', class: v === best ? 'chip best' : 'chip', onclick: () => go(v) }, `${v} min`))),
    h('form', { class: 'own', onsubmit: e => { e.preventDefault(); go(own); } }, minutes(best, 'Svoje', 180, v => { own = v; }), h('button', { class: 'ghost small' }, 'Kreni')));
}

function rhythms(anchor) {
  const r = { ...S.data.set.rhythm }, same = p => p.u === r.u && p.o === r.o && p.d === r.d;
  const pop = popover(anchor, true, h('h3', {}, 'Učenje / odmor'),
    h('div', { class: 'choices' }, PRESETS.map(p => h('button', { type: 'button', class: same(p) ? 'chip best' : 'chip', onclick: () => { pop.hidePopover(); restart({ rhythm: p }); } }, `${p.u} / ${p.o}`))),
    h('h3', {}, 'Svoj ritam'),
    minutes(r.u, 'Učenje', 300, v => { r.u = v; }), minutes(r.o, 'Odmor', 120, v => { r.o = v; }), minutes(r.d, `Duža pauza posle ${ROUNDS} kruga`, 180, v => { r.d = v; }),
    h('button', { type: 'button', class: 'solid wide', onclick: () => { pop.hidePopover(); restart({ rhythm: r }); } }, 'Koristi svoj'));
}

$('subject').onclick = async e => {
  const anchor = e.currentTarget;
  await loadExams();
  const pick = v => { pop.hidePopover(); setSubject(v); };
  const field = h('input', { type: 'text', placeholder: 'Novi predmet', maxlength: 80, 'aria-label': 'Novi predmet' });
  const pop = popover(anchor, true, h('div', { class: 'subjects' }, subjects().map(s => { const x = nextExam(s); return h('button', { type: 'button', class: 'item', onclick: () => pick(s) }, h('span', {}, s), x && h('small', {}, when(until(x)))); }),
    S.data.subject && h('button', { type: 'button', class: 'item', onclick: () => pick('') }, h('span', { class: 'hint' }, 'Bez predmeta'))),
  h('form', { class: 'own', onsubmit: ev => { ev.preventDefault(); if (field.value.trim()) pick(field.value.trim()); } }, field, h('button', { class: 'ghost small' }, 'Dodaj')));
  if (!subjects().length) field.focus();
};

async function settings(anchor) {
  const bad = await call('keys'); // shortcuts another program already holds
  const line = (k, what, id) => h('div', { class: 'keys' }, h('span', {}, what), bad.includes(id) ? h('small', {}, 'zauzeta u drugom programu') : h('kbd', {}, k));
  const set = S.data.set, sw = h('button', { type: 'button', class: 'item', role: 'switch', 'aria-checked': String(set.chime), onclick: () => { set.chime = !set.chime; sw.setAttribute('aria-checked', set.chime); if (set.chime) bell(true); save(); } }, h('span', {}, 'Zvono na kraju'), h('i', { class: 'switch' }));
  popover(anchor, true, sw, h('hr'), h('h3', {}, 'Rade i iz drugih programa'), line('Ctrl Alt P', 'Kreni ili pauziraj', 'pauza'), line('Ctrl Alt O', 'Odmor ili nazad na učenje', 'odmor'), line('Ctrl Alt U', 'Mali prozor', 'ugao'));
}

/* ---------- start ---------- */

on('hours', drawTime);
on('theme', () => S.t && draw());
let failed = null;
hooks.saved = ok => {
  if (ok) { failed?.gone(); failed = null; } else if (!failed) { failed = toast('Čuvanje nije uspelo. Pokušavam ponovo…'); failed.stay(); }
};
hooks.closing = () => S.t && save();
document.addEventListener('keydown', e => {
  if (e.key !== ' ' || e.ctrlKey || e.altKey || e.target.closest('input, button') || document.querySelector(':popover-open')) return;
  e.preventDefault();
  toggle();
});

setTheme((localStorage.getItem('tema') ?? 'dark') === 'dark');
async function start() {
  try {
    const note = await load();
    await loadExams();
    level = candle(t());
    draw();
    if (note) toast(note).stay();
  } catch { // the file is there but cannot be read right now; starting empty would overwrite it
    S.t = null;
    document.body.append(h('div', { class: 'stuck' }, h('b', {}, 'Ne mogu da otvorim fajl sa satima'), h('p', {}, 'Možda ga je OneDrive ili neki drugi program upravo zauzeo.'),
      h('button', { type: 'button', class: 'solid', onclick: e => { e.target.parentNode.remove(); start(); } }, 'Probaj ponovo')));
  }
}
await start();
