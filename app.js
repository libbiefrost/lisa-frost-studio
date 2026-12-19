// No framework or build step.
// artwork.json holds the artwork. content.json holds the site text.
// Routes:  #/  (every piece, shuffled)   #/work/<id>  (one piece + its collection)
//          #/about   #/edit  (unlisted: hide pieces, export artwork.json)

const view = document.querySelector('#view');
let data, content, items = [], byId = {}, order = [];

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
const columnCount = () => { const w = innerWidth; return w >= 1400 ? 5 : w >= 1024 ? 4 : w >= 700 ? 3 : 2; };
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
function homePage() {
  const splash = make('section', null, 'splash'), logo = make('img');
  logo.src = 'assets/lisa-frost-logo.webp'; logo.alt = 'Lisa Frost'; logo.width = 1044; logo.height = 479;
  splash.append(logo);
  view.append(splash, wall(order.filter(visible)));
}

function workPage(id) {
  const item = byId[id];
  if (!item || !visible(item)) return notFound();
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
  document.querySelectorAll('nav a').forEach(a => {
    if (a.dataset.nav === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

// Back returns to the same spot on the wall.
const scrolled = {};
let lastKey = null;
function onRoute() {
  if (lastKey !== null) scrolled[lastKey] = scrollY;
  const key = location.hash || '#/';
  draw();
  scrollTo(0, current().name !== 'work' && key in scrolled ? scrolled[key] : 0);
  lastKey = key;
  view.focus({ preventScroll: true });
}
document.addEventListener('click', e => { if (e.target.closest('.brand')) for (const k in scrolled) delete scrolled[k]; });
addEventListener('hashchange', onRoute);
addEventListener('keydown', e => { if (e.key === 'Escape' && current().name === 'work') history.back(); });
let lastCols = 0;
addEventListener('resize', () => { const n = columnCount(); if (n !== lastCols) { lastCols = n; draw(); } });

Promise.all([
  fetch('artwork.json').then(r => { if (!r.ok) throw Error('Could not read artwork.json'); return r.json(); }),
  fetch('content.json').then(r => { if (!r.ok) throw Error('Could not read content.json'); return r.json(); }),
]).then(([art, text]) => {
  data = art; content = text; items = data.items.filter(x => x.format === 'image' || !x.format);
  for (const item of items) byId[item.id] = item;
  order = shuffle(items); // a fresh arrangement on every visit
  lastCols = columnCount();
  onRoute();
}).catch(error => { view.textContent = error.message + '.'; });
