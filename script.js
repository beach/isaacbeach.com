/* The videos and contact links live in index.html — edit them there.
   This script reads the video list from the page and adds the timeline,
   the role filters and the in-page player. */

const $ = (sel) => document.querySelector(sel);
const el = (tag, props = {}, kids = []) => {
  const n = Object.assign(document.createElement(tag), props);
  kids.forEach((k) => n.append(k));
  return n;
};
const secs = (t) => t.split(':').reduce((a, b) => a * 60 + Number(b), 0);
const tc = (s) => {
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};
const pad = (n) => String(n).padStart(2, '0');

const grid = document.querySelector('#grid');
const WORK = [...grid.querySelectorAll('.card')].map((li, i) => {
  const a = li.querySelector('.card__btn'), img = li.querySelector('img');
  const vimeo = (a.href.match(/vimeo\.com\/(\d+)/) || [])[1];
  const id = (a.href.match(/[?&]v=([\w-]+)/) || [])[1];
  const w = {
    li, a, vimeo, id, n: i + 1,
    artist: li.querySelector('.card__artist').textContent,
    title: li.querySelector('.card__title').textContent,
    meta: li.querySelector('.card__meta').textContent,
    time: li.dataset.time, secs: secs(li.dataset.time),
    year: Number(li.dataset.year),
    roles: (li.dataset.roles || '').split(/\s+/),
    focus: li.dataset.focus, // which part of the thumbnail the timeline shows
    thumb: img.currentSrc || img.src,
  };
  li.querySelector('.card__n').textContent = pad(w.n);
  // YouTube serves a tiny grey placeholder when the large thumbnail is missing.
  if (id) img.addEventListener('load', () => {
    if (img.naturalWidth <= 120 && !img.src.includes('hqdefault')) img.src = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
  });
  a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; // let "open in new tab" work
    e.preventDefault(); openPlayer(w);
  });
  return w;
});
const TOTAL = WORK.reduce((a, w) => a + w.secs, 0);

/* ---------- Timeline ---------- */

const track = $('#track'), playhead = $('#playhead'), readout = $('#readout'), ruler = $('#ruler');
const idleReadout = `${WORK.length} clips  ·  total running time ${tc(TOTAL)}`;
readout.textContent = idleReadout;

let start = 0;
WORK.forEach((w) => {
  w.start = start; start += w.secs;
  const clip = el('button', { className: 'clip', type: 'button' });
  clip.style.flexGrow = w.secs;
  clip.style.backgroundImage = `url(${w.id ? `https://i.ytimg.com/vi/${w.id}/mqdefault.jpg` : w.thumb})`;
  if (w.focus) clip.style.backgroundPositionX = w.focus;
  clip.setAttribute('aria-label', `Play ${w.artist}, ${w.title}`);
  clip.addEventListener('click', () => openPlayer(w));
  clip.addEventListener('focus', () => describe(w, w.start));
  clip.addEventListener('blur', () => { if (!matchMedia('(hover: none)').matches) readout.textContent = idleReadout; });
  w.clip = clip;
  track.append(clip);
});

ruler.style.setProperty('--minutes', TOTAL / 60);
for (let t = 0; t < TOTAL; t += 600) {
  const tick = el('span', { className: 'tick', textContent: tc(t) });
  tick.style.left = `${(t / TOTAL) * 100}%`;
  ruler.append(tick);
}

function describe(w, at) {
  readout.replaceChildren(
    el('span', { className: 'readout__tc', textContent: tc(at) }),
    `  Clip ${pad(w.n)}  ·  ${w.artist} — ${w.title}  ·  ${w.time}`,
  );
}

function moveHead(at) {
  playhead.style.left = `${(at / TOTAL) * 100}%`;
  playhead.classList.add('is-on');
  const w = WORK.find((x) => at >= x.start && at < x.start + x.secs);
  if (w) describe(w, at);
}

track.addEventListener('pointermove', (e) => {
  const box = track.getBoundingClientRect();
  const f = Math.min(Math.max((e.clientX - box.left) / box.width, 0), 0.9999);
  moveHead(f * TOTAL);
});

// Phones have no hover, so park the playhead on the first CCR clip and leave
// it wherever a touch last put it. With a mouse it shows only while hovering.
const noHover = matchMedia('(hover: none)').matches;
if (noHover) {
  const park = WORK.find((w) => w.artist.startsWith('Creedence')) || WORK[0];
  moveHead(park.start + park.secs / 3);
}
track.addEventListener('pointerleave', () => {
  if (noHover) return;
  playhead.classList.remove('is-on');
  readout.textContent = idleReadout;
});

/* ---------- Work grid ---------- */

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'edit', label: 'Editor' },
  { key: 'direct', label: 'Director' },
  { key: 'camera', label: 'Camera' },
];
let active = 'all';
const filters = $('#filters');

FILTERS.forEach((f) => {
  const count = f.key === 'all' ? WORK.length : WORK.filter((w) => w.roles.includes(f.key)).length;
  const b = el('button', { type: 'button', className: 'chip' }, [
    f.label, el('span', { className: 'chip__n', textContent: count }),
  ]);
  b.setAttribute('aria-pressed', f.key === active);
  b.addEventListener('click', () => {
    active = f.key;
    [...filters.children].forEach((c) => c.setAttribute('aria-pressed', c === b));
    WORK.forEach((w) => { w.li.hidden = active !== 'all' && !w.roles.includes(active); });
  });
  filters.append(b);
});

/* ---------- Player ---------- */

const player = $('#player'), frame = $('#player-frame');
let current = 0; // index in WORK of the video that is playing

function openPlayer(w) {
  current = WORK.indexOf(w);
  const iframe = el('iframe', {
    src: w.vimeo
      ? `https://player.vimeo.com/video/${w.vimeo}?autoplay=1&dnt=1`
      : `https://www.youtube-nocookie.com/embed/${w.id}?autoplay=1&playsinline=1&rel=0`,
    title: `${w.artist} — ${w.title}`,
    allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
    allowFullscreen: true,
    referrerPolicy: 'strict-origin-when-cross-origin',
  });
  frame.replaceChildren(iframe);
  $('#player-count').textContent = `Clip ${pad(w.n)} / ${pad(WORK.length)}`;
  $('#player-title').textContent = `${w.artist} — ${w.title}`;
  $('#player-credit').textContent = w.meta.replace('Dir. ', 'Directed by ');
  $('#player-yt').href = w.vimeo ? `https://vimeo.com/${w.vimeo}` : `https://www.youtube.com/watch?v=${w.id}`;
  $('#player-yt').textContent = `Watch on ${w.vimeo ? 'Vimeo' : 'YouTube'} ↗`;
  if (!player.open) player.showModal();
}

// Next and previous follow timeline order and wrap around at the ends.
const step = (by) => openPlayer(WORK[(current + by + WORK.length) % WORK.length]);
player.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', (e) => {
  step(Number(b.dataset.step));
  if (e.detail) b.blur(); // a mouse click or tap: don't leave a focus ring behind
}));

// Left and right arrow keys on a computer. Once someone clicks into the video itself,
// YouTube keeps the arrow keys for seeking, so the ‹ › buttons still help.
document.addEventListener('keydown', (e) => {
  if (!player.open || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
  if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
});

// Swipe on a phone: up for the next video, down for the previous one. The video
// frame keeps its own touches, so this works anywhere on the screen except the video.
let touch = null;
player.addEventListener('touchstart', (e) => {
  touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
}, { passive: true });
player.addEventListener('touchend', (e) => {
  if (!touch) return;
  const dx = e.changedTouches[0].clientX - touch.x, dy = e.changedTouches[0].clientY - touch.y;
  touch = null;
  if (Math.abs(dy) > 50 && Math.abs(dy) > Math.abs(dx) * 1.5) step(dy < 0 ? 1 : -1);
}, { passive: true });

player.addEventListener('close', () => frame.replaceChildren());
player.addEventListener('click', (e) => { if (e.target === player) player.close(); });

/* ---------- About facts, contact, footer ---------- */

const years = WORK.map((w) => w.year);
const facts = [
  ['Videos', WORK.length],
  ['As editor', WORK.filter((w) => w.roles.includes('edit')).length],
  ['As director', WORK.filter((w) => w.roles.includes('direct')).length],
  ['Years', `${Math.min(...years)}–${Math.max(...years)}`],
];
$('#facts').append(...facts.map(([k, v]) => el('div', {}, [
  el('dt', { textContent: k }), el('dd', { textContent: v }),
])));

/* The email is split into data-user and data-domain in index.html so that
   bots reading the raw HTML don't find a complete address. */
document.querySelectorAll('.js-email').forEach((a) => {
  const addr = `${a.dataset.user}@${a.dataset.domain}`;
  a.href = `mailto:${addr}`;
  a.textContent = addr;
});

$('#year').textContent = new Date().getFullYear();
