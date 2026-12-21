// Hours by day and by subject.
import { add, dan, date, DAYS3, monday } from './dates.js';
import { hours } from './engine.js';
import { adjust, bySubject, row, S, save, subjects, total } from './store.js';
import { button, h, icon, popover, toast } from './ui.js';

let week = null; // Monday of the shown week

// For the times when the candle was not lit.
function byHand(anchor, box) {
  const field = (label, props) => { const el = h('input', props); return [h('label', { class: 'line' }, h('span', {}, label), el), el]; };
  const [whenEl, day] = field('Dan', { type: 'date', value: S.day, min: '2020-01-01', max: S.day, required: true });
  const [whatEl, what] = field('Predmet', { type: 'text', value: S.data.subject, placeholder: 'Bez predmeta', maxlength: 80, list: 'predmeti' });
  const [hEl, hh] = field('Sati', { type: 'number', min: 0, max: 23, value: 0 });
  const [mEl, mm] = field('Minuti', { type: 'number', min: 0, max: 59, value: 0 });
  const form = h('form', { onsubmit: e => {
    e.preventDefault();
    const s = (Math.round(+hh.value) || 0) * 3600 + (Math.round(+mm.value) || 0) * 60, k = day.value;
    if (!s) { mm.focus(); mm.select(); return; }
    const r = adjust(k, what.value.trim(), e.submitter?.value === 'minus' ? -s : s), done = Math.abs(r.change);
    pop.hidePopover();
    week = monday(k);
    drawStats(box);
    if (!done) return toast(r.change === 0 && e.submitter?.value === 'minus' ? 'Za taj predmet tog dana nema upisanog učenja.' : 'Taj dan je već pun, ima 24 sata.');
    toast(`${r.change > 0 ? 'Dodato' : 'Oduzeto'}: ${hours(done)}, ${r.subject || 'bez predmeta'}, ${k === S.day ? 'danas' : date(k)}.`, 'Vrati', () => { adjust(k, r.subject, -r.change); drawStats(box); });
  } }, whenEl, whatEl, h('datalist', { id: 'predmeti' }, subjects().map(v => h('option', { value: v }))), h('div', { class: 'two' }, hEl, mEl),
  h('button', { class: 'solid wide', value: 'plus' }, 'Dodaj'), h('button', { class: 'ghost wide', value: 'minus' }, 'Oduzmi'));
  const pop = popover(anchor, true, h('h3', {}, 'Učenje bez tajmera'), form);
  if (!pop) return;
  pop.classList.add('hand');
  hh.focus();
  hh.select();
}

export function drawStats(box) {
  const now = monday(S.day);
  week ??= now;
  const goal = S.data.set.goal * 60, days = DAYS3.map((name, i) => ({ name, k: add(week, i) })).map(d => ({ ...d, s: total(d.k) }));
  const top = Math.max(goal * 1.15, ...days.map(d => d.s)), all = days.reduce((n, d) => n + d.s, 0), end = add(week, 6), list = bySubject(week, end), most = list[0]?.[1] ?? 1, n = row();
  const go = v => { week = add(week, 7 * v); drawStats(box); };
  box.replaceChildren(
    h('div', { class: 'byhand' }, h('button', { type: 'button', class: 'ghost small', html: icon('plus'), onclick: e => byHand(e.currentTarget, box) }, 'Dodaj učenje')),
    h('div', { class: 'sum' },
      h('div', {}, h('b', {}, hours(total(S.day))), h('span', {}, 'danas')),
      h('div', {}, h('b', {}, n), h('span', {}, `${dan(n)} zaredom sa ispunjenim ciljem`)),
      h('label', { class: 'goal' }, h('span', {}, 'Dnevni cilj'), h('span', {}, h('input', { type: 'number', min: 0.5, max: 16, step: 0.5, value: S.data.set.goal / 60, onchange: e => {
        const v = +e.target.value;
        if (v >= 0.5 && v <= 16) { S.data.set.goal = Math.round(v * 60); save(); }
        drawStats(box);
      } }), 'h'))),
    h('div', { class: 'weekhead' }, h('h2', {}, `${date(week)} – ${date(end)}`), h('span', {}, hours(all)), button('back', 'Prethodna nedelja', () => go(-1)), button('next', 'Sledeća nedelja', () => go(1), { disabled: week >= now })),
    h('div', { class: 'bars', role: 'img', 'aria-label': days.map(d => `${d.name} ${hours(d.s)}`).join(', ') },
      h('i', { class: 'line', style: `--y:${goal / top}` }, h('small', {}, `cilj ${hours(goal)}`)),
      days.map(d => h('div', { class: `day${d.k === S.day ? ' now' : ''}`, 'data-tip': [hours(d.s), ...Object.entries(S.data.days[d.k] ?? {}).map(([s, v]) => `${s || 'Bez predmeta'}: ${hours(v)}`)].join('\n') },
        h('div', { class: 'col' }, d.s ? h('b', { style: `--y:${d.s / top}` }) : null), h('span', {}, d.name)))),
    h('h2', {}, 'Po predmetima'),
    list.length ? h('table', {}, h('tbody', {}, list.map(([s, v]) => h('tr', {}, h('th', { scope: 'row' }, s || 'Bez predmeta'), h('td', { class: 'fill' }, h('i', { style: `--x:${v / most}` })), h('td', {}, hours(v))))))
      : h('p', { class: 'none' }, 'Ove nedelje još nema sati. Upali sveću i skupljaće se sami.'));
}
