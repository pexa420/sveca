// What is kept on disk: learned seconds by day and subject, goals, settings, and the timer as it was left.
import { call, saveLater } from './host.js';
import { add, fold, left, today } from './dates.js';
import { fresh, PRESETS, streak } from './engine.js';

export const S = {
  data: { days: {}, goals: [], set: { mode: 'ritam', rhythm: PRESETS[0], goal: 120, sound: '', vol: 0.5, chime: true }, subject: '', run: null },
  t: null,        // the timer, see engine.js
  exams: [],      // what the planner (Rokovnik) has ahead: { name, label, date }
  view: 'tajmer', // tajmer, sati
  mini: false,
  dark: false,
  day: today(),
};

const heard = {};
export const on = (name, fn) => { (heard[name] ??= []).push(fn); };
export const emit = (name, ...a) => heard[name]?.forEach(fn => fn(...a));
export const save = () => saveLater(() => JSON.stringify({ ...S.data, run: { ...S.t, on: false } }, null, 1));

const FILE = 'sveca.json', SPARE = 'rezerva.json';
// Returns a message when the file was damaged.
export async function load() {
  const text = await call('read', FILE);
  let note = '';
  if (text !== null) {
    try { take(JSON.parse(text)); await call('write', SPARE, text); } catch {
      await call('copy', FILE, `sveca-ostecena-${Date.now()}.json`);
      note = 'Fajl sa satima je bio oštećen, pa je vraćena poslednja ispravna verzija.';
      try { take(JSON.parse(await call('read', SPARE))); } catch { note = 'Fajl sa satima je oštećen. Njegova kopija je sačuvana u istom folderu.'; }
    }
  }
  const r = S.data.run, { mode, rhythm } = S.data.set;
  S.t = r && ['uci', 'odmor'].includes(r.phase) && r.done >= 0 && r.rhythm && !(r.phase === 'odmor' && !r.len) ? { ...r, on: false } : fresh(mode, rhythm);
  S.data.goals = S.data.goals.filter(g => !g.d || g.day === S.day); // what was done on earlier days is gone, the rest waits
  return note;
}
const take = d => { S.data = { ...S.data, ...d, set: { ...S.data.set, ...d.set } }; };

const LABELS = { ispit: 'ispit', kolokvijum: 'kolokvijum', test: 'test', usmeni: 'usmeni', domaci: 'domaći', projekat: 'projekat', vezbe: 'vežbe', prijava: 'prijava', ostalo: '' };
export async function loadExams() {
  try {
    const d = JSON.parse(await call('rokovnik') ?? '{}');
    S.exams = (d.events ?? []).filter(e => e.name && !e.done && e.date >= S.day).map(e => ({ name: e.name.split(',')[0], label: LABELS[e.type] ?? '', date: e.date })).sort((a, b) => (a.date < b.date ? -1 : 1));
  } catch { S.exams = []; } // without the planner there is simply nothing to show
}

export function log(seconds) {
  const d = (S.data.days[S.day] ??= {});
  d[S.data.subject] = (d[S.data.subject] ?? 0) + seconds;
}
// Adds (or with a minus takes away) time by hand. A day holds 24 hours and never less than none; returns what really changed.
export function adjust(k, subject, seconds) {
  const name = subjects().find(s => fold(s) === fold(subject)) ?? subject, d = { ...S.data.days[k] }, old = d[name] ?? 0;
  const now = Math.max(0, Math.min(old + seconds, old + 86400 - sum(d)));
  d[name] = now;
  if (!now) delete d[name];
  S.data.days[k] = d;
  if (!Object.keys(d).length) delete S.data.days[k];
  save();
  emit('hours');
  return { subject: name, change: now - old };
}
const sum = o => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
export const total = k => sum(S.data.days[k]);
export const row = () => streak(total, S.day, k => add(k, -1), S.data.set.goal * 60);
export const spent = subject => Object.values(S.data.days).reduce((n, d) => n + Object.entries(d).reduce((m, [s, v]) => m + (fold(s) === fold(subject) ? v : 0), 0), 0);
export function bySubject(from, to) {
  const out = new Map();
  for (const [k, d] of Object.entries(S.data.days)) if (k >= from && k <= to) for (const [s, v] of Object.entries(d)) out.set(s, (out.get(s) ?? 0) + v);
  return [...out].sort((a, b) => b[1] - a[1]);
}
// The planner's subjects first, then everything learned so far, each once.
export const subjects = () => [...new Map([...S.exams.map(e => e.name), ...bySubject('', '9').map(v => v[0]), S.data.subject].filter(Boolean).reverse().map(s => [fold(s), s])).values()].reverse();
export const nextExam = subject => S.exams.find(e => !subject || fold(e.name) === fold(subject));
export const until = e => left(e.date, S.day);
