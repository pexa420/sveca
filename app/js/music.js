// Spotify from here, without signing in: Windows tells what plays and passes on the buttons,
// links start songs, and the public embed page of a playlist names its songs.
import { call } from './host.js';
import { clock } from './engine.js';
import { S, save } from './store.js';
import { button, h, icon, popover, toast } from './ui.js';

export function parseLink(text) {
  const x = /(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?|spotify:)(track|playlist|album)[/:]([A-Za-z0-9]{22})/.exec(text);
  return x && { type: x[1], id: x[2], uri: `spotify:${x[1]}:${x[2]}` };
}

// What Spotify's embed page says: { uri, name, by, tracks: [{ uri, title, by, ms }] }
export function readEmbed(json) {
  const e = JSON.parse(json).props.pageProps.state.data.entity, people = l => (l ?? []).map(a => a.name).join(', ');
  return { uri: e.uri, name: e.name ?? e.title, by: e.type === 'track' ? people(e.artists) : e.subtitle ?? '',
    tracks: e.type === 'track' ? [] : e.trackList.filter(t => /^spotify:track:\w{22}$/.test(t.uri) && t.isPlayable !== false).map(t => ({ uri: t.uri, title: t.title, by: (t.subtitle ?? '').replaceAll(' ', ' '), ms: t.duration })) };
}

const lists = () => (S.data.music ??= []);
const start = (uri, context) => call('musicOpen', context ? `${uri}?context=${context}` : uri).catch(() => toast('Spotify se ne otvara. Proveri da li je instaliran.'));

/* ---------- what plays now ---------- */

const box = document.getElementById('music');
let now = null, shown = '', cover = '';
export async function pollMusic() {
  if (document.hidden || S.mini) return;
  try { now = await call('music'); } catch { now = null; }
  const key = now ? [now.title, now.by, now.on].join('\n') : '';
  if (key === shown) return;
  const same = shown.split('\n').slice(0, 2).join() === key.split('\n').slice(0, 2).join();
  shown = key;
  if (!same) cover = now ? await call('cover').catch(() => '') : '';
  draw();
}
async function press(cmd) { await call('musicDo', cmd).catch(() => {}); setTimeout(pollMusic, 350); }
function draw() {
  box.replaceChildren(
    h('button', { type: 'button', class: 'chip', html: icon('note'), onclick: e => open(e.currentTarget) }, 'Muzika'),
    ...(now ? [cover ? h('img', { src: `data:${cover}`, alt: '' }) : null,
      h('div', { class: 'song', title: `${now.title}, ${now.by}` }, h('b', {}, now.title), h('span', {}, now.by)),
      h('div', {}, button('prev', 'Prethodna', () => press('prev'), { 'data-tip': null }), button(now.on ? 'pause' : 'play', now.on ? 'Pauziraj muziku' : 'Pusti muziku', () => press(now.on ? 'pause' : 'play'), { 'data-tip': null }), button('skip', 'Sledeća', () => press('next'), { 'data-tip': null }))].filter(Boolean) : []));
}
draw();

/* ---------- saved songs and playlists ---------- */

async function open(anchor) {
  const pop = popover(anchor, true);
  if (!pop) return;
  pop.classList.add('music-pop');
  const link = h('input', { type: 'text', placeholder: 'Nalepi Spotify link pesme ili plejliste', 'aria-label': 'Spotify link', maxlength: 300 });
  const find = h('input', { type: 'text', placeholder: 'Traži pesmu u Spotifyju', 'aria-label': 'Pretraga', maxlength: 100 });
  const status = h('p', { class: 'hint', role: 'status' });

  async function fetchList(p) {
    const e = readEmbed(await call('musicList', p.type, p.id));
    const old = lists().find(l => l.uri === p.uri);
    if (old) Object.assign(old, e, { uri: p.uri });
    else lists().push({ ...e, uri: p.uri });
    save();
    return lists().find(l => l.uri === p.uri);
  }
  async function add(ev) {
    ev.preventDefault();
    const p = parseLink(link.value);
    if (!p) { status.textContent = 'To nije link pesme, albuma ili plejliste. U Spotifyju: Podeli (Share) → Copy link.'; return; }
    status.textContent = 'Učitavam…';
    try {
      const l = await fetchList(p);
      link.value = status.textContent = '';
      if (l.tracks.length) songs(l);
      else home();
    } catch { status.textContent = 'Ne mogu da pročitam taj link. Plejlista mora da bude javna i treba internet.'; }
  }
  function home() {
    pop.replaceChildren(
      h('div', { class: 'subjects' }, lists().map(l => h('div', { class: 'musicrow' },
        h('button', { type: 'button', class: 'item', onclick: () => (l.tracks.length ? songs(l) : (start(l.uri), pop.hidePopover())) }, h('span', {}, l.name), h('small', {}, l.tracks.length ? `${l.tracks.length}` : l.by)),
        button('close', 'Ukloni', () => { S.data.music = lists().filter(v => v !== l); save(); home(); }, { class: 'ib tiny', 'data-tip': null })))),
      h('form', { class: 'own', onsubmit: add }, link, h('button', { class: 'ghost small' }, 'Dodaj')), status,
      h('form', { class: 'own', onsubmit: ev => { ev.preventDefault(); if (find.value.trim()) { call('musicOpen', `spotify:search:${encodeURIComponent(find.value.trim())}`); pop.hidePopover(); } } }, find, h('button', { class: 'ghost small' }, 'Otvori')));
    if (!lists().length) link.focus();
  }
  function songs(l) {
    const rows = h('div', { class: 'subjects' }, l.tracks.map(t => h('button', { type: 'button', class: 'item', onclick: () => start(t.uri, l.uri) }, h('span', {}, t.title, h('small', {}, t.by)), h('small', {}, clock(Math.round(t.ms / 1000))))));
    pop.replaceChildren(h('div', { class: 'weekhead' }, button('back', 'Nazad', home, { 'data-tip': null }), h('b', {}, l.name),
      h('button', { type: 'button', class: 'solid small', html: icon('play'), onclick: () => start(l.tracks[0].uri, l.uri) }, 'Pusti'),
      button('reset', 'Osveži spisak', async () => { try { songs(await fetchList(parseLink(l.uri))); } catch { toast('Spisak nije osvežen.'); } }, { 'data-tip': null })), rows);
  }
  home();
}
