// Draws the candle. `level` is how much of it is left (0 to 1), `lit` how strongly it burns (0 to 1).
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const wave = (t, a, b, c) => Math.sin(t * a) * 0.5 + Math.sin(t * b + 1.7) * 0.3 + Math.sin(t * c + 4.1) * 0.2;
// Fixed drips, as [side, depth below the rim, width], so they do not jump between frames.
const DRIPS = [[-0.86, 0.2, 7], [-0.38, 0.08, 6], [0.3, 0.28, 8], [0.78, 0.13, 6]];

export function draw(canvas, level, lit, time, dark) {
  const ratio = devicePixelRatio, w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w) return;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
  const g = canvas.getContext('2d'), u = h / 560, x = w / 2, t = calm.matches ? 0 : time;
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  const r = 52 * u, foot = h - 62 * u, rim = foot - (26 + 300 * level) * u, sway = wave(t, 1.7, 3.1, 7.3), beat = 1 + 0.06 * wave(t, 5, 9.7, 17);
  const tip = rim - 18 * u;

  // light on the room
  if (lit > 0.01) {
    const R = Math.min(250 * u * beat, x), glow = g.createRadialGradient(x, tip - 34 * u, 0, x, tip - 34 * u, R);
    const k = lit * (dark ? 0.42 : 0.5);
    glow.addColorStop(0, `rgba(255,196,110,${k})`);
    glow.addColorStop(0.35, `rgba(255,170,80,${k * 0.36})`);
    glow.addColorStop(1, 'rgba(255,160,70,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, w, h);
  }

  // dish
  const ellipse = (cx, cy, a, b) => { g.beginPath(); g.ellipse(cx, cy, a, b, 0, 0, 7); };
  g.fillStyle = dark ? 'rgba(0,0,0,.45)' : 'rgba(60,45,20,.16)';
  ellipse(x, foot + 33 * u, 138 * u, 13 * u); g.fill();
  const brass = g.createLinearGradient(x - 122 * u, 0, x + 122 * u, 0);
  for (const [k, c] of [[0, '#6b4d22'], [0.3, '#c39a55'], [0.5, '#e6c683'], [0.72, '#a87f3f'], [1, '#5c411c']]) brass.addColorStop(k, c);
  g.fillStyle = '#4f3917'; ellipse(x, foot + 18 * u, 122 * u, 20 * u); g.fill();
  g.fillStyle = brass; ellipse(x, foot + 11 * u, 122 * u, 20 * u); g.fill();
  g.fillStyle = 'rgba(60,40,12,.55)'; ellipse(x, foot + 11 * u, 104 * u, 15 * u); g.fill();
  g.strokeStyle = brass; g.lineWidth = 9 * u; ellipse(x + 136 * u, foot + 8 * u, 21 * u, 17 * u); g.stroke();

  // body, warm near the flame
  const side = g.createLinearGradient(x - r, 0, x + r, 0);
  for (const [k, c] of dark ? [[0, '#8f7f63'], [0.28, '#d9c9a6'], [0.5, '#eee0c0'], [0.78, '#b9a883'], [1, '#75664b']] : [[0, '#d6c6a2'], [0.28, '#f6ead0'], [0.5, '#fffaea'], [0.78, '#e8d9b8'], [1, '#bfae88']]) side.addColorStop(k, c);
  g.beginPath(); g.moveTo(x - r, rim); g.lineTo(x - r, foot); g.ellipse(x, foot, r, 11 * u, 0, Math.PI, 0, true); g.lineTo(x + r, rim); g.closePath();
  g.fillStyle = side; g.fill();
  const warm = g.createLinearGradient(0, rim, 0, rim + 120 * u);
  warm.addColorStop(0, `rgba(255,170,70,${0.5 * lit})`); warm.addColorStop(1, 'rgba(255,150,60,0)');
  g.fillStyle = warm; g.fill();

  // drips run further as the candle gets shorter
  const melt = 1 - level;
  for (const [s, deep, wide] of DRIPS) {
    const dx = x + s * r * 0.97, y0 = rim + Math.sqrt(1 - s * s) * 9 * u, len = Math.min((40 + 150 * melt) * deep * 4 * u, foot - y0 - 6 * u), a = wide * u;
    if (melt < 0.03 || len < a) continue;
    g.beginPath(); g.moveTo(dx - a, y0 - 4 * u); g.quadraticCurveTo(dx - a * 0.7, y0 + len * 0.6, dx - a * 0.8, y0 + len); g.arc(dx, y0 + len, a * 0.8, Math.PI, 0, true); g.quadraticCurveTo(dx + a * 0.7, y0 + len * 0.6, dx + a, y0 - 4 * u); g.closePath();
    g.fillStyle = dark ? '#dccdaa' : '#fbf2db'; g.fill();
  }

  // pool of wax and the wick
  ellipse(x, rim, r, 13 * u); g.fillStyle = dark ? '#d8c8a4' : '#f7ecd2'; g.fill();
  const pool = g.createRadialGradient(x, rim, 2, x, rim, r * 0.86);
  pool.addColorStop(0, lit > 0.3 ? '#fff0bd' : '#e9dcba'); pool.addColorStop(1, dark ? '#c3a973' : '#e8d3a2');
  ellipse(x, rim + u, r * 0.82, 9.5 * u); g.fillStyle = pool; g.fill();
  g.strokeStyle = '#2b1d12'; g.lineWidth = 4 * u; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, rim + 2 * u); g.quadraticCurveTo(x + u, rim - 10 * u, x + 3 * u, tip); g.stroke();

  if (lit > 0.01) {
    const H = 92 * u * beat * (0.35 + 0.65 * lit), W = 23 * u * lit * (2 - beat);
    const tongue = (k, color, lean) => {
      const bx = x + 3 * u, by = tip + 8 * u, top = by - H * k, tx = bx + sway * lean * u, ww = W * Math.sqrt(k);
      g.beginPath(); g.moveTo(bx, by);
      g.bezierCurveTo(bx - ww * 1.35, by - H * k * 0.1, bx - ww * 0.95, by - H * k * 0.55, tx, top);
      g.bezierCurveTo(bx + ww * 0.95, by - H * k * 0.55, bx + ww * 1.35, by - H * k * 0.1, bx, by);
      g.fillStyle = color; g.fill();
    };
    const by = tip + 8 * u, outer = g.createLinearGradient(0, by - H, 0, by);
    outer.addColorStop(0, 'rgba(255,120,30,.75)'); outer.addColorStop(0.45, '#ffa52e'); outer.addColorStop(0.85, '#ffcf66'); outer.addColorStop(1, 'rgba(90,140,255,.75)');
    g.shadowColor = 'rgba(255,150,40,.9)'; g.shadowBlur = 26 * u * ratio;
    tongue(1, outer, 13);
    g.shadowBlur = 0;
    tongue(0.72, '#ffe08a', 7);
    tongue(0.46, '#fffbe6', 4);
  }
  // a thread of smoke once it is out
  if (lit < 0.6 && !calm.matches) {
    const k = (0.6 - lit) * (dark ? 0.2 : 0.26);
    g.lineWidth = 3 * u;
    for (let i = 0; i < 26; i++) {
      const p = i / 26, at = q => [x + 3 * u + Math.sin(q * 6 - time * 1.4) * 15 * u * q + q * 8 * u, tip - q * 110 * u];
      g.strokeStyle = `rgba(150,145,140,${k * (1 - p)})`;
      g.beginPath(); g.moveTo(...at(p)); g.lineTo(...at(p + 1 / 26)); g.stroke();
    }
  }
}
