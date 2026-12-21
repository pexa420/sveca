// Bridge to Sveca.exe: a call is {id, m, a}; the answer comes back as {id, r} or {id, e}.
const wv = window.chrome.webview;
const waiting = new Map();
let count = 0;

export const call = (m, ...a) => new Promise((ok, no) => {
  waiting.set(++count, { ok, no });
  wv.postMessage({ id: count, m, a });
});

export const hooks = { tick: () => {}, key: () => {}, closing: () => {}, saved: () => {} };

wv.addEventListener('message', async ({ data }) => {
  if (data.tick) return hooks.tick();
  if (data.key) return hooks.key(data.key);
  if (data.close) {
    hooks.closing();
    return call('close', await flush());
  }
  const w = waiting.get(data.id);
  waiting.delete(data.id);
  if (data.e) w.no(new Error(data.e));
  else w.ok(data.r);
});

/* ---------- autosave ---------- */

let dirty = null, timer, chain = Promise.resolve(); // dirty gives the newest text

export function saveLater(text) {
  dirty = text;
  clearTimeout(timer);
  timer = setTimeout(flush, 300);
}

export function flush() {
  clearTimeout(timer);
  return (chain = chain.then(async () => {
    while (dirty) { // a change made while this runs is picked up by the same loop
      const text = dirty;
      dirty = null;
      try { await call('write', 'sveca.json', text()); } catch {
        dirty ??= text;
        timer = setTimeout(flush, 2000);
        hooks.saved(false);
        return false;
      }
    }
    hooks.saved(true);
    return true;
  }));
}
