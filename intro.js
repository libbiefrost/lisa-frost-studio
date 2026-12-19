// Landing intro: the stacked LISA / FROST letters fly into her circle badge, it spins, then each letter
// flies to the top-left and becomes the "Lisa Frost" wordmark while the artwork shows underneath.
// Plays once per visit, on the home page only. Skipped for reduced motion. A tap or key skips it.
(function () {
  const root = document.documentElement;
  if (!root.classList.contains('intro')) return;
  const stage = document.getElementById('intro'), ring = stage.querySelector('.intro-ring');
  const C = { r: '#EE7061', g: '#00A088', y: '#F8C810', b: '#98B8D0' };
  // letter, color, row, index in row, angle on the ring (degrees)
  const L = [['L',C.r,0,0,190],['I',C.g,0,1,222],['S',C.y,0,2,254],['A',C.b,0,3,287],['F',C.y,1,0,126],['R',C.b,1,1,93],['O',C.g,1,2,60],['S',C.r,1,3,27],['T',C.b,1,4,-5]];
  const WORD = 'Lisa Frost'; // the wordmark in the header, letter for letter
  let els = [], timers = [], done = false, flying = false;

  function build() {
    ring.innerHTML = ''; ring.className = 'intro-ring'; ring.style.transition = 'none'; ring.style.transform = 'rotate(0deg)';
    const m = Math.min(innerWidth, innerHeight), big = Math.min(innerWidth * 0.2, innerHeight * 0.32);
    const Ro = m * 0.42, small = Ro * 0.31, R = Ro * 0.72;
    [Ro * 2, Ro * 0.92].forEach(d => {
      const c = document.createElement('div'); c.className = 'circ';
      c.style.width = c.style.height = d + 'px'; c.style.borderWidth = Math.max(3, Ro * 0.022) + 'px'; ring.appendChild(c);
    });
    const mo = document.createElement('div'); mo.className = 'mono'; mo.textContent = 'F'; mo.style.fontSize = Ro * 0.46 + 'px'; ring.appendChild(mo);
    [158, 320].forEach(a => {
      a *= Math.PI / 180;
      const s = document.createElement('div'); s.className = 'spark'; s.textContent = '\u2726';
      s.style.left = Math.cos(a) * Ro * 0.86 + 'px'; s.style.top = Math.sin(a) * Ro * 0.86 + 'px'; s.style.fontSize = Ro * 0.12 + 'px';
      ring.appendChild(s);
    });
    els = L.map(([t, col, row, i, ang]) => {
      const e = document.createElement('span'); e.className = 'ch'; e.textContent = t; e.style.color = col; e.style.fontSize = big + 'px';
      const n = row ? 5 : 4, sx = (i - (n - 1) / 2) * big * 0.82, sy = (row ? 0.52 : -0.52) * big;
      const a = ang * Math.PI / 180, ex = Math.cos(a) * R, ey = Math.sin(a) * R, k = small / big;
      e.dataset.k = k;
      e.dataset.end = `translate(-50%,-50%) translate(${ex}px,${ey}px) rotate(${ang + 90}deg) scale(${k})`;
      e.style.transition = 'none'; e.style.transform = `translate(-50%,-50%) translate(${sx}px,${sy}px)`;
      ring.appendChild(e); return e;
    });
  }
  // Where each letter of the header wordmark sits on screen (spaces skipped).
  function targets(brand) {
    const node = brand.firstChild, out = [];
    for (let i = 0; i < WORD.length; i++) {
      if (WORD[i] === ' ') continue;
      const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1);
      const b = r.getBoundingClientRect(); out.push({ x: b.left + b.width / 2, y: b.top + b.height / 2, ch: WORD[i] });
    }
    return out;
  }
  function norm(a) { a = ((a % 360) + 360) % 360; return a > 180 ? a - 360 : a; }
  // End: the ring fades, each letter leaves it and lands on its letter in the wordmark, the white lifts.
  function fly() {
    if (done || flying) return; flying = true;
    const brand = document.querySelector('.brand');
    if (!brand || !brand.firstChild) return finish();
    scrollTo(0, 0);
    const fs = parseFloat(getComputedStyle(brand).fontSize), red = getComputedStyle(brand).color, to = targets(brand);
    ring.classList.add('gone');
    stage.classList.add('fly');
    const flyers = els.map((e, i) => {
      const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
      const ang = norm(L[i][4] + 90), k = parseFloat(e.style.fontSize) * (parseFloat(e.dataset.k) || 1) / fs;
      const f = document.createElement('span'); f.className = 'fl'; f.style.fontSize = fs + 'px'; f.style.color = L[i][1];
      const up = document.createElement('i'); up.textContent = L[i][0];
      const lo = document.createElement('i'); lo.textContent = to[i].ch;
      f.append(up, lo);
      f.style.transition = 'none';
      stage.appendChild(f);
      // Measure once at the landing spot so the lowercase letter sits exactly on the wordmark's letter.
      f.style.transform = `translate(${to[i].x}px,${to[i].y}px) translate(-50%,-50%)`;
      const m = lo.getBoundingClientRect();
      to[i].x += to[i].x - (m.left + m.width / 2); to[i].y += to[i].y - (m.top + m.height / 2);
      f.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${ang}deg) scale(${k})`;
      e.style.visibility = 'hidden';
      return f;
    });
    void stage.offsetWidth;
    flyers.forEach((f, i) => {
      f.style.transition = ''; f.style.transitionDelay = (i * 0.045) + 's';
      f.classList.add('lower'); f.style.color = red;
      f.style.transform = `translate(${to[i].x}px,${to[i].y}px) translate(-50%,-50%) rotate(0deg) scale(1)`;
    });
    timers.push(setTimeout(() => { root.classList.remove('intro'); stage.remove(); cleanup(); done = true; }, 1700));
  }
  function cleanup() { removeEventListener('keydown', finish); stage.removeEventListener('click', finish); }
  // Skip: a tap or a key fades the intro out at once.
  function finish() {
    if (done) return; done = true;
    timers.forEach(clearTimeout);
    stage.style.opacity = 0;
    setTimeout(() => { stage.remove(); root.classList.remove('intro'); }, 600);
    cleanup();
  }
  function play() {
    build();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      timers.push(setTimeout(() => {
        els.forEach((e, i) => { e.style.transition = ''; e.style.transitionDelay = (i * 0.05) + 's'; e.style.transform = e.dataset.end; });
        ring.classList.add('on');
      }, 1100));
      timers.push(setTimeout(() => { ring.style.transition = 'transform 1.8s cubic-bezier(.5,0,.2,1)'; ring.style.transform = 'rotate(360deg)'; }, 3200));
      timers.push(setTimeout(fly, 5100));
    }));
  }
  try { sessionStorage.setItem('lf.intro', '1'); } catch {}
  stage.addEventListener('click', finish);
  addEventListener('keydown', finish);
  // Fall back to playing after a moment if the font is slow, so nobody waits on a blank screen.
  Promise.race([document.fonts.load('40px "Lisa Frost"'), new Promise(r => setTimeout(r, 1500))]).then(play, play);
})();
