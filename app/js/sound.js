// Background sounds and the bell, all computed here: no recordings.
export const SOUNDS = { kisa: 'Kiša', vatra: 'Vatra', kafic: 'Kafić', sum: 'Beli šum' };

// One seamless loop of a sound. Pure, so it can be checked without listening.
export function make(kind, rate, seconds, rnd = Math.random) {
  const n = rate * seconds, fade = rate, x = new Float32Array(n + fade), noise = () => rnd() * 2 - 1;
  const lowpass = hz => { const k = 1 - Math.exp(-2 * Math.PI * hz / rate); let y = 0; return v => (y += k * (v - y)); };
  const band = (hz, width) => { const r = Math.exp(-Math.PI * width / rate), a = 2 * r * Math.cos(2 * Math.PI * hz / rate); let p = 0, q = 0; return v => { const y = v * (1 - r) + a * p - r * r * q; q = p; p = y; return y; }; };
  const burst = (at, len, f) => { for (let i = 0; i < len && at + i < x.length; i++) x[at + i] += f(i / rate); };

  if (kind === 'sum') { const lp = lowpass(5500); for (let i = 0; i < x.length; i++) x[i] = lp(noise()); }
  if (kind === 'kisa') {
    const hiss = lowpass(4200), low = lowpass(500), slow = lowpass(0.4);
    for (let i = 0; i < x.length; i++) { const v = hiss(noise()); x[i] = (v - 0.75 * low(v)) * (1 + 14 * slow(noise())); }
    for (let d = 0; d < seconds * 45; d++) {
      const hz = 900 + rnd() * 2600, loud = 0.05 + 0.3 * rnd() ** 3;
      burst(Math.floor(rnd() * x.length), rate * 0.04, s => loud * Math.sin(2 * Math.PI * hz * s * (1 + 3 * s)) * Math.exp(-s * 150));
    }
  }
  if (kind === 'vatra') {
    const deep = lowpass(140), air = lowpass(900), slow = lowpass(1.5);
    for (let i = 0; i < x.length; i++) { const v = noise(); x[i] = (deep(v) * 3 + air(v) * 0.35) * (1 + 10 * slow(noise())); }
    for (let d = 0; d < seconds * 9; d++) {
      const at = Math.floor(rnd() * x.length), pops = 1 + Math.floor(rnd() * 3);
      for (let j = 0; j < pops; j++) { const loud = 0.15 + 0.7 * rnd() ** 3, quick = 250 + rnd() * 900, f = band(1200 + rnd() * 3000, 1500); burst(at + Math.floor(j * rate * 0.03 * rnd()), rate * 0.03, s => loud * 3 * f(noise()) * Math.exp(-s * quick)); }
    }
  }
  if (kind === 'kafic') {
    const room = lowpass(260);
    for (let i = 0; i < x.length; i++) x[i] = room(noise()) * 0.5;
    for (let v = 0; v < 11; v++) { // people talking over each other, too far to understand
      const high = rnd() < 0.5 ? 1.18 : 1, loud = 0.5 + rnd();
      for (let at = Math.floor(rnd() * rate); at < x.length;) {
        const len = Math.floor(rate * (0.1 + rnd() * 0.18)), pitch = (95 + rnd() * 50) * (high > 1 ? 1.8 : 1), a = band((320 + rnd() * 450) * high, 110), b = band((1000 + rnd() * 1100) * high, 190);
        let phase = 0;
        burst(at, len, s => { phase += pitch / rate; if (phase > 1) phase--; const g = phase * 2 - 1 + 0.25 * noise(), e = Math.sin(Math.PI * Math.min(1, s * rate / len)); return loud * e * (a(g) * 1.6 + b(g)); });
        at += len + Math.floor(rate * (rnd() < 0.12 ? 0.4 + rnd() * 1.6 : rnd() * 0.05));
      }
    }
    for (let d = 0; d < seconds / 3; d++) { const hz = 2300 + rnd() * 2400, loud = 0.05 + 0.1 * rnd(); burst(Math.floor(rnd() * x.length), rate * 0.25, s => loud * (Math.sin(2 * Math.PI * hz * s) + 0.5 * Math.sin(2 * Math.PI * hz * 1.52 * s)) * Math.exp(-s * 26)); }
  }
  for (let i = 0; i < fade; i++) { const k = i / fade; x[i] = x[i] * Math.sqrt(k) + x[n + i] * Math.sqrt(1 - k); } // the end flows into the beginning
  const out = x.subarray(0, n);
  let power = 0;
  for (const v of out) power += v * v;
  const gain = 0.13 / Math.sqrt(power / n);
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * gain);
  return out;
}

let ctx, playing = { kind: '', gain: null }, vol = 0;
const buffers = {};
const context = () => { ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };

function loop(kind) {
  const c = context(), gain = c.createGain();
  gain.gain.value = 0;
  gain.connect(c.destination);
  if (!buffers[kind]) { const d = make(kind, 24000, 16); (buffers[kind] = c.createBuffer(1, d.length, 24000)).copyToChannel(d, 0); }
  for (const side of [-0.7, 0.7]) { // the same loop from two places sounds wide
    const src = c.createBufferSource(), pan = c.createStereoPanner();
    src.buffer = buffers[kind];
    src.loop = true;
    pan.pan.value = side;
    src.connect(pan).connect(gain);
    src.start(0, side > 0 ? 7.3 : 0);
  }
  return gain;
}

// Plays `kind` at `v` (0 to 1), or fades out with '' .
export function play(kind, v) {
  if (kind === playing.kind && v === vol) return;
  vol = v;
  if (kind !== playing.kind) {
    const old = playing.gain;
    if (old) { old.gain.setTargetAtTime(0, ctx.currentTime, 0.5); setTimeout(() => old.disconnect(), 4000); }
    playing = { kind, gain: kind ? loop(kind) : null };
  }
  playing.gain?.gain.setTargetAtTime(v * v * 1.4, ctx.currentTime, 0.6);
}

export function bell(rise) { // up: back to work; down: time to rest
  const c = context();
  (rise ? [523.25, 659.25, 783.99] : [783.99, 659.25, 523.25]).forEach((hz, i) => {
    for (const [k, loud] of [[1, 0.22], [2.76, 0.07], [5.4, 0.025]]) {
      const o = c.createOscillator(), g = c.createGain(), at = c.currentTime + 0.05 + i * 0.32;
      o.frequency.value = hz * k;
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 2.2 / k);
      o.connect(g).connect(c.destination);
      o.start(at);
      o.stop(at + 2.4);
    }
  });
}
