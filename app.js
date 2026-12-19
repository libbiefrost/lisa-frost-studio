// No framework or build step.
// artwork.json holds the artwork. content.json holds the site text.
// Routes:  #/  (every piece, shuffled)   #/work/<id>  (one piece + its collection)
//          #/about   #/edit  (unlisted: hide pieces, export artwork.json)

const view = document.querySelector('#view');
let data, content, items = [], byId = {}, order = [];
// Wall view state: one filter at a time, one sort.
let filter = null;          // { kind: 'medium' | 'subjects' | 'series', value, label }
let sortBy = 'shuffle';     // 'shuffle' | 'color' | 'light' | 'newest' | 'oldest'
// Columns the visitor picked (2, 4, 6 or 8), kept for the visit. Phones offer 2 and 4.
const COLS = [2, 4, 6, 8];
let cols = (() => { try { const v = +sessionStorage.getItem('lf.cols'); return COLS.includes(v) ? v : 4; } catch { return 4; } })();
const colCap = () => innerWidth < 768 ? 4 : innerWidth < 1024 ? 6 : 8;
const phone = () => innerWidth < 768;

// ---- Edit mode state (removals are kept in this browser only) ----
let removed = [], showRemoved = false, lastRemoved = null, storageNotice = '';
try {
  removed = JSON.parse(localStorage.getItem('lf.removed.v1') || '[]');
  if (!Array.isArray(removed)) removed = [];
} catch { storageNotice = 'Browser storage is unavailable. Export your changes before closing.'; }
const isRemoved = id => removed.includes(id);
const visible = item => !isRemoved(item.id);
function persist() {
  try { localStorage.setItem('lf.removed.v1', JSON.stringify(removed)); }
  catch { storageNotice = 'Changes could not be saved on this browser. Export before closing.'; }
}
function removeItem(item) { removed.push(item.id); lastRemoved = item.id; persist(); draw(); }
function restoreItem(id) { removed = removed.filter(x => x !== id); lastRemoved = null; persist(); draw(); }
function exportData() {
  const out = { ...data, items: data.items.filter(visible) };
  const blob = new Blob([JSON.stringify(out, null, 2) + '\n'], { type: 'application/json' });
  const link = make('a'); link.href = URL.createObjectURL(blob); link.download = 'artwork.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

// ---- Helpers (all text goes in with textContent, never as HTML) ----
function make(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}
const filled = v => (typeof v === 'string' && v.trim() && v.trim() !== 'TODO') ? v.trim() : '';
const safeUrl = v => /^https?:\/\//i.test(v) ? v : '';
const titled = item => item.display_title && item.display_title !== 'Untitled';
function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function img(item, eager) {
  const el = make('img');
  el.src = item.file; el.width = item.width; el.height = item.height;
  el.loading = eager ? 'eager' : 'lazy'; el.decoding = 'async';
  el.alt = titled(item) ? `${item.display_title}, ${item.series}` : `Untitled, ${item.series}`;
  return el;
}
function piece(item) {
  const link = make('a', null, 'piece');
  link.href = '#/work/' + encodeURIComponent(item.id);
  link.append(img(item));
  return link;
}

// Masonry: drop each piece into the shortest column, using its known aspect ratio.
const columnCount = () => Math.min(cols, colCap());
function wall(list, build = piece) {
  const n = columnCount(), el = make('div', null, 'wall');
  el.dataset.cols = n;
  const cols = Array.from({ length: n }, () => make('div', null, 'col')), heights = Array(n).fill(0);
  for (const item of list) {
    const i = heights.indexOf(Math.min(...heights));
    cols[i].append(build(item));
    heights[i] += item.height / item.width + 0.02;
  }
  el.append(...cols);
  return el;
}

// ---- Pages ----
function matches(item) {
  if (!filter) return true;
  const v = item[filter.kind];
  return Array.isArray(v) ? v.includes(filter.value) : v === filter.value;
}
// Rainbow order: reds first, then orange, yellow, green, blue, indigo, violet, pinks.
// Pieces with little color (sketches, black and white) come after, light to dark.
const colorKey = item => item.hue == null ? 1000 + (1 - (item.light ?? 0.5)) : (item.hue + 15) % 360;
function sorted(list) {
  if (sortBy === 'color') return [...list].sort((a, b) => colorKey(a) - colorKey(b));
  if (sortBy === 'light') return [...list].sort((a, b) => (b.light ?? 0.5) - (a.light ?? 0.5));
  if (sortBy === 'newest' || sortBy === 'oldest') {
    const dir = sortBy === 'newest' ? -1 : 1;
    // Undated pieces go last, in their shuffled order.
    return [...list].sort((a, b) => (a.year == null) - (b.year == null) || (a.year && b.year ? dir * (a.year - b.year) : 0));
  }
  return list;
}
function homePage() {
  const list = sorted(order.filter(x => visible(x) && matches(x)));
  if (list.length) view.append(wall(list));
  else view.append(make('p', 'Nothing here yet.', 'empty'));
}

// ---- Filter and sort menus (top right, home only) ----
const SUBJECTS = ['Florals', 'Holidays', 'Portraits', 'Animals', 'Places'];
function menuButton(label, checked, onPick) {
  const b = make('button', label); b.type = 'button';
  b.setAttribute('role', 'menuitemradio'); b.setAttribute('aria-checked', String(checked));
  b.onclick = () => { onPick(); closeMenus(); applyWall(); };
  return b;
}
function buildMenus() {
  const f = document.querySelector('#menu-filter'), s = document.querySelector('#menu-sort');
  f.replaceChildren(menuButton('All work', !filter, () => { filter = null; }));
  const groups = [
    ['Medium', 'medium', [...new Set(items.map(x => x.medium))].sort()],
    ['Subject', 'subjects', SUBJECTS.filter(sub => items.some(x => (x.subjects || []).includes(sub)))],
    ['Project', 'series', [...new Set(items.map(x => x.series))].sort()],
  ];
  for (const [title, kind, values] of groups) {
    f.append(make('hr'), make('h3', title));
    for (const value of values) {
      f.append(menuButton(value, filter?.kind === kind && filter.value === value, () => { filter = { kind, value }; }));
    }
  }
  s.replaceChildren(
    menuButton('Shuffle', sortBy === 'shuffle', () => { sortBy = 'shuffle'; order = shuffle(items); }),
    menuButton('Color', sortBy === 'color', () => { sortBy = 'color'; }),
    menuButton('Light to dark', sortBy === 'light', () => { sortBy = 'light'; }),
    menuButton('Newest first', sortBy === 'newest', () => { sortBy = 'newest'; }),
    menuButton('Oldest first', sortBy === 'oldest', () => { sortBy = 'oldest'; }),
  );
  const ft = document.querySelector('[data-menu="filter"]'), st = document.querySelector('[data-menu="sort"]');
  // On phones the buttons keep their short names (black when in use) so the header fits.
  ft.textContent = filter && !phone() ? filter.value : 'Filter';
  ft.classList.toggle('active', !!filter);
  st.textContent = phone() ? 'Sort' : { shuffle: 'Sort', color: 'Color', light: 'Light to dark', newest: 'Newest', oldest: 'Oldest' }[sortBy];
  st.classList.toggle('active', sortBy !== 'shuffle');
}
function closeMenus() {
  document.querySelectorAll('.menu').forEach(m => m.hidden = true);
  document.querySelectorAll('.control-toggle').forEach(b => b.setAttribute('aria-expanded', 'false'));
}
function applyWall() {
  if (current().name !== '') { location.hash = '#/'; return; }
  draw();
  scrollTo(0, 0);
}
document.addEventListener('click', e => {
  const t = e.target.closest('.control-toggle');
  if (t) {
    const menu = document.querySelector('#menu-' + t.dataset.menu), open = menu.hidden;
    closeMenus();
    if (open) { buildMenus(); menu.hidden = false; t.setAttribute('aria-expanded', 'true'); }
    return;
  }
  if (!e.target.closest('.menu')) closeMenus();
});

function workPage(id) {
  const item = byId[id];
  if (!item || !visible(item)) return notFound();
  // A thin back arrow: returns to the grid where they left it (same scroll, filter, sort, columns).
  const back = make('button', null, 'back'); back.type = 'button'; back.setAttribute('aria-label', 'Back to all work');
  back.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M20 12H4.5M10.5 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  back.onclick = goBack;
  view.append(back);
  const focus = make('figure', null, 'focus');
  focus.style.margin = '0';
  focus.append(img(item, true));
  const label = make('figcaption', null, 'label');
  if (titled(item)) { label.append(make('span', item.display_title), document.createTextNode('  ·  ')); }
  label.append(document.createTextNode(item.series));
  focus.append(label);
  view.append(focus);
  const related = order.filter(x => x.series === item.series && x.id !== item.id && visible(x));
  if (related.length) {
    const more = make('section', null, 'more');
    more.append(make('h2', item.series), wall(related));
    view.append(more);
  }
  document.title = `${titled(item) ? item.display_title : item.series} — Lisa Frost`;
}

function aboutPage() {
  const about = content.about, box = make('div', null, 'prose');
  const portrait = make('img', null, 'portrait');
  portrait.src = 'assets/lisa-frost-portrait.webp'; portrait.alt = 'Lisa Frost'; portrait.width = 415; portrait.height = 640;
  box.append(portrait, make('h1', about.title));
  for (const p of about.statement || []) box.append(make('p', p));
  const slots = [
    ['bio', 'Bio', (body, text) => text.split(/\n{2,}/).forEach(t => body.append(make('p', t.trim())))],
    ['studio_photo', 'Studio', (body, text) => { const el = make('img'); el.src = text; el.alt = 'Lisa Frost in the studio'; el.loading = 'lazy'; body.append(el); }],
  ];
  for (const [key, title, fill] of slots) {
    const text = filled(about[key]);
    if (!text) continue;
    const slot = make('section', null, 'slot'), body = make('div');
    slot.append(make('h2', title), body); fill(body, text); box.append(slot);
  }
  // Channels: every link shown the same way (domain/handle), email last. Each shows only once it has a value.
  const channels = [];
  for (const key of ['instagram', 'facebook', 'tiktok', 'youtube']) {
    const url = safeUrl(filled(about[key]));
    if (url) channels.push([url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), url]);
  }
  const email = filled(about.email);
  if (email && email.includes('@')) channels.push([email, 'mailto:' + email]);
  if (channels.length) {
    const slot = make('section', null, 'slot'), body = make('div');
    for (const [label, href] of channels) {
      const a = make('a', label); a.href = href;
      if (!href.startsWith('mailto:')) { a.target = '_blank'; a.rel = 'noopener'; }
      body.append(a);
    }
    slot.append(make('h2', 'Channels'), body); box.append(slot);
  }
  view.append(box);
  document.title = 'About — Lisa Frost';
}

function editPage() {
  const panel = make('aside', null, 'edit-panel');
  panel.append(
    make('p', `Tap a piece to ${showRemoved ? 'restore' : 'hide'} it. Originals are never deleted.`),
    make('p', 'Changes stay in this browser. Export artwork.json and replace the one in the repository to publish them.')
  );
  const actions = make('div', null, 'edit-actions');
  const mode = (label, on) => {
    const b = make('button', label); b.setAttribute('aria-pressed', String(showRemoved === on));
    b.onclick = () => { showRemoved = on; draw(); }; return b;
  };
  actions.append(mode('Artwork', false), mode(`Hidden (${items.filter(x => !visible(x)).length})`, true));
  if (lastRemoved) { const undo = make('button', 'Undo'); undo.onclick = () => restoreItem(lastRemoved); actions.append(undo); }
  const exp = make('button', 'Export artwork.json'); exp.onclick = exportData; actions.append(exp);
  panel.append(actions);
  if (storageNotice) panel.append(make('p', storageNotice));
  view.append(panel);
  const list = order.filter(x => showRemoved ? !visible(x) : visible(x));
  view.append(wall(list, item => {
    const b = make('button', null, 'piece edit');
    b.setAttribute('aria-label', (showRemoved ? 'Restore ' : 'Hide ') + item.series);
    b.append(img(item), make('span', showRemoved ? 'Restore' : 'Hide', 'edit-tag'));
    b.onclick = () => showRemoved ? restoreItem(item.id) : removeItem(item);
    return b;
  }));
  document.title = 'Edit — Lisa Frost';
}

function notFound() {
  const p = make('p', 'That page was not found. ', 'notice'), a = make('a', 'Back to the start');
  a.href = '#/'; p.append(a); view.append(p);
}

// ---- Router ----
function current() {
  const [name = '', arg = ''] = location.hash.replace(/^#\/?/, '').split('/');
  return { name, arg: decodeURIComponent(arg) };
}
function draw() {
  const { name, arg } = current();
  view.replaceChildren();
  document.title = 'Lisa Frost';
  if (name === 'work') workPage(arg);
  else if (name === 'about') aboutPage();
  else if (name === 'edit') editPage();
  else homePage(); // older links like #/paintings land on the full wall
  document.querySelectorAll('[data-home-only]').forEach(el => el.hidden = name !== '');
  if (items.length) buildMenus();
  document.querySelectorAll('nav a').forEach(a => {
    if (a.dataset.nav === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

// Back returns to the same spot on the wall.
const scrolled = {};
let lastKey = null, steps = 0; // steps: pages visited inside the site this visit
// Back from a piece: use the browser's history when it leads back into the site, otherwise go to the grid.
function goBack() { if (steps > 0) history.back(); else location.hash = '#/'; }
function onRoute() {
  if (lastKey !== null) { scrolled[lastKey] = scrollY; steps++; }
  const key = location.hash || '#/';
  draw();
  scrollTo(0, current().name !== 'work' && key in scrolled ? scrolled[key] : 0);
  lastKey = key;
  view.focus({ preventScroll: true });
}
document.addEventListener('click', e => { if (e.target.closest('.brand')) for (const k in scrolled) delete scrolled[k]; });
addEventListener('hashchange', onRoute);
addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (document.querySelector('.menu:not([hidden])')) closeMenus();
  else if (current().name === 'work') goBack();
});
// Column picker: n thin bars per button, black when chosen. Phones hide 6 and 8.
function buildCols() {
  const box = document.querySelector('.cols'); if (!box) return;
  box.replaceChildren(...COLS.map(n => {
    const b = make('button', null, 'col-pick'); b.type = 'button';
    b.setAttribute('aria-label', n + ' columns'); b.setAttribute('aria-pressed', String(n === columnCount()));
    b.dataset.n = n;
    for (let i = 0; i < n; i++) b.append(make('i'));
    b.onclick = () => { cols = n; try { sessionStorage.setItem('lf.cols', n); } catch {} buildCols(); lastCols = columnCount(); draw(); };
    return b;
  }));
}
let lastCols = 0;
addEventListener('resize', () => { buildMenus(); const n = columnCount(); if (n !== lastCols) { lastCols = n; buildCols(); draw(); } });

Promise.all([
  fetch('artwork.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error('Could not read artwork.json'); return r.json(); }),
  fetch('content.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error('Could not read content.json'); return r.json(); }),
]).then(([art, text]) => {
  data = art; content = text; items = data.items.filter(x => x.format === 'image' || !x.format);
  for (const item of items) byId[item.id] = item;
  order = shuffle(items); // a fresh arrangement on every visit
  lastCols = columnCount();
  buildCols();
  onRoute();
}).catch(error => { view.textContent = error.message + '.'; });
