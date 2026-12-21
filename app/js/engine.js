// The timer itself, with no clock and no screen: plain state, moved forward by tick().
// { mode: 'ritam'|'stop', phase: 'uci'|'odmor', on, done (s), len (s, 0 = open end), round, rhythm: { u, o, d } in minutes }

export const ROUNDS = 4; // then a long break
export const PRESETS = [{ u: 25, o: 5, d: 15 }, { u: 50, o: 10, d: 20 }, { u: 90, o: 15, d: 30 }];

const learn = t => Object.assign(t, { phase: 'uci', done: 0, len: t.mode === 'ritam' ? t.rhythm.u * 60 : 0, on: false });
export const fresh = (mode, rhythm) => learn({ mode, rhythm, round: 0 });

// Minutes of rest worth taking now.
export const suggest = t => (t.mode === 'stop' ? Math.min(30, Math.max(3, Math.round(t.done / 300)))
  : (t.round + 1) % ROUNDS === 0 ? t.rhythm.d : t.rhythm.o);

export function rest(t, minutes) {
  return Object.assign(t, { phase: 'odmor', done: 0, len: minutes * 60, on: true });
}

export function back(t) {
  if (t.round >= ROUNDS) t.round = 0;
  return learn(t);
}

// The end of a phase, its own or by skipping. A skipped round of learning is not counted.
export function finish(t, whole) {
  if (t.phase === 'odmor') return back(t);
  const minutes = suggest(t);
  if (whole) t.round++;
  return rest(t, !whole && t.mode === 'ritam' ? t.rhythm.o : minutes);
}

// Moves time by dt seconds. Returns the seconds of learning in it, and the phase that has just begun.
export function tick(t, dt) {
  if (!t.on) return { learned: 0, began: null };
  const step = t.len ? Math.min(dt, t.len - t.done) : dt, learned = t.phase === 'uci' ? step : 0;
  t.done += step;
  if (!t.len || t.done < t.len) return { learned, began: null };
  finish(t, true);
  return { learned, began: t.phase };
}

export const shown = t => (t.len ? Math.ceil(t.len - t.done - 1e-6) : Math.floor(t.done));
// How much candle there is: it burns down while learning (by the hour when open-ended) and grows back during the rest.
export const candle = t => (t.phase === 'odmor' ? t.done / t.len : t.len ? 1 - t.done / t.len : 1 - (t.done % 3600) / 3600);

const two = n => String(n).padStart(2, '0');
export const clock = s => (s >= 3600 ? `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}` : `${two(Math.floor(s / 60))}`) + `:${two(s % 60)}`;
export const hours = s => {
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};

// Days in a row with the goal met. Today counts when met and does not break the row when it is not yet.
export function streak(total, today, before, goal) {
  let n = total(today) >= goal ? 1 : 0;
  for (let k = before(today); total(k) >= goal; k = before(k)) n++;
  return n;
}
