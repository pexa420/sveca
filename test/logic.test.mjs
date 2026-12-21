// node --test sveca/test/logic.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { candle, clock, finish, fresh, hours, PRESETS, rest, shown, streak, suggest, tick } from '../app/js/engine.js';
import { make, SOUNDS } from '../app/js/sound.js';

const run = (t, s) => { let learned = 0; const began = []; for (let i = 0; i < s; i++) { const r = tick(t, 1); learned += r.learned; if (r.began) began.push(r.began); } return { learned, began }; };

test('ritam: cetiri kruga, pa duza pauza', () => {
  const t = fresh('ritam', PRESETS[0]);
  assert.equal(run(t, 5).learned, 0, 'stoji dok ne krene');
  for (let i = 1; i <= 4; i++) {
    t.on = true;
    assert.deepEqual(run(t, 1500), { learned: 1500, began: ['odmor'] });
    assert.deepEqual([t.phase, t.on, t.len, t.round], ['odmor', true, (i === 4 ? 15 : 5) * 60, i]);
    assert.deepEqual(run(t, t.len), { learned: 0, began: ['uci'] });
    assert.equal(t.on, false, 'posle odmora ceka klik');
  }
  assert.equal(t.round, 0);
});

test('preskakanje, odmor kad hoces, stoperica', () => {
  const t = fresh('ritam', PRESETS[1]);
  t.on = true;
  assert.equal(tick(t, 9999).learned, 3000, 'ne racuna se preko kraja');
  finish(t, false);
  assert.deepEqual([t.phase, t.done, t.len, t.round], ['uci', 0, 3000, 1]);
  finish(t, false);
  assert.deepEqual([t.phase, t.round], ['odmor', 1], 'preskocen krug se ne broji');
  rest(t, 7);
  assert.equal(t.len, 420);
  const s = fresh('stop', PRESETS[0]);
  s.on = true;
  assert.deepEqual(run(s, 3000), { learned: 3000, began: [] });
  assert.equal(suggest(s), 10);
  assert.equal(shown(s), 3000);
  finish(s, false);
  assert.deepEqual([s.phase, s.len], ['odmor', 600]);
  assert.equal(suggest(fresh('stop', PRESETS[0])), 3);
});

test('sveca gori na ucenju, raste na odmoru', () => {
  const t = fresh('ritam', PRESETS[0]);
  t.on = true;
  assert.equal(candle(t), 1);
  run(t, 750);
  assert.equal(candle(t), 0.5);
  run(t, 750 + 150);
  assert.equal(candle(t), 0.5);
});

test('ispis i niz dana', () => {
  assert.deepEqual([0, 65, 1500, 3661].map(clock), ['00:00', '01:05', '25:00', '1:01:01']);
  assert.deepEqual([0, 1500, 3600, 5400].map(hours), ['0 min', '25 min', '1 h', '1 h 30 min']);
  const d = { 5: 10, 4: 10, 3: 10, 2: 1, 1: 10 }, n = k => streak(v => d[v] ?? 0, k, v => v - 1, 10);
  assert.deepEqual([n(5), n(6), n(7), n(2)], [3, 3, 0, 1]);
});

test('spotify linkovi', async () => {
  globalThis.window = { chrome: { webview: { postMessage() {}, addEventListener() {} } } };
  globalThis.localStorage = { getItem: () => null };
  globalThis.document = { getElementById: () => ({ replaceChildren() {} }), createElement: () => ({ setAttribute() {}, addEventListener() {}, append() {} }) };
  const { parseLink, readEmbed } = await import('../app/js/music.js');
  const id = '37i9dQZF1DXcBWIGoYBM5M';
  for (const s of [`https://open.spotify.com/playlist/${id}?si=abc`, `https://open.spotify.com/intl-sr/playlist/${id}`, `spotify:playlist:${id}`, `slušaj ovo https://open.spotify.com/playlist/${id}`]) assert.equal(parseLink(s)?.uri, `spotify:playlist:${id}`, s);
  for (const s of ['', 'pesma', 'https://open.spotify.com/artist/' + id, 'https://open.spotify.com/track/kratko']) assert.equal(parseLink(s), null, s);
  const wrap = entity => JSON.stringify({ props: { pageProps: { state: { data: { entity } } } } });
  const l = readEmbed(wrap({ type: 'playlist', name: 'Učenje', uri: 'x', trackList: [{ uri: `spotify:track:${id}`, title: 'A', subtitle: 'B,\u00a0C', duration: 1000, isPlayable: true }, { uri: 'spotify:episode:x', title: 'podkast' }] }));
  assert.deepEqual(l.tracks, [{ uri: `spotify:track:${id}`, title: 'A', by: 'B, C', ms: 1000 }]);
  assert.deepEqual(readEmbed(wrap({ type: 'track', name: 'P', uri: 'u', artists: [{ name: 'X' }, { name: 'Y' }] })), { uri: 'u', name: 'P', by: 'X, Y', tracks: [] });
});

test('zvuci: ne krce, jednako glasni, bez skoka na spoju', () => {
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const k of Object.keys(SOUNDS)) {
    const x = make(k, 12000, 6, rnd), rms = Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
    let step = 0;
    for (let i = 1; i < x.length; i++) step = Math.max(step, Math.abs(x[i] - x[i - 1]));
    assert.ok(x.every(v => Math.abs(v) <= 1), k);
    assert.ok(rms > 0.09 && rms < 0.14, `${k} ${rms}`);
    assert.ok(Math.abs(x[0] - x.at(-1)) <= step, k);
  }
});
