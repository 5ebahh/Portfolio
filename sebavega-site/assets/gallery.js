/* =====================================================================
   GALLERY.JS — the photography page (gallery.html)
   Reads the photo list from assets/gallery/photos.js (built by
   tools/build-gallery.py) and draws:
     1. the photos on alternating banks of a pixel river, By Date (with
        month signposts) or By Color (the water takes their colors)
     2. the pixel magnifying glass (hover on desktop, press and hold on touch)
     3. the photo viewer (click or tap a photo; arrows, swipe, Esc)
   ===================================================================== */
(() => {
  const photos = window.GALLERY_PHOTOS || [];
  const track = document.querySelector('.gal-track');
  if (!track || !photos.length) return;

  const page = document.body;
  const loupe = document.querySelector('.gal-loupe');
  const lens = loupe.querySelector('.gal-lens');
  const viewer = document.querySelector('.gal-viewer');
  const status = document.querySelector('.gal-status');
  const toggles = [...document.querySelectorAll('.gal-toggle button')];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  const monthOf = (p) => p.date.slice(0, 7);
  const monthLabel = (key) => {
    const [y, m] = key.split('-');
    return `${MONTHS[+m - 1].slice(0, 3)} ${y}`;
  };
  const longDate = (p) => {
    const [y, m] = p.date.split('-');
    return `${MONTHS[+m - 1]} ${y}`;
  };

  /* ---------- 1. Build the photo buttons once ---------- */
  const byDate = [...photos].sort((a, b) => a.date.localeCompare(b.date));
  const byColor = [...photos].sort((a, b) => a.hue - b.hue);
  const items = new Map();
  const canvas = track.querySelector('.gal-river');

  photos.forEach((p) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gal-item';
    btn.dataset.id = p.id;
    btn.style.setProperty('--swatch', p.colors[0]);
    btn.setAttribute('aria-label', `${p.title}, ${longDate(p)}${p.place ? `, ${p.place}` : ''}. Open photo.`);
    const img = document.createElement('img');
    img.src = p.thumb;
    img.alt = '';
    img.width = p.w;
    img.height = p.h;
    img.loading = 'lazy';
    img.decoding = 'async';
    const sign = document.createElement('span');
    sign.className = 'gal-sign';
    sign.setAttribute('aria-hidden', 'true');
    btn.append(img, sign);
    items.set(p.id, btn);
    track.append(btn);
  });

  let view = 'date';
  let order = byDate;
  let river = [];   // the river's path, worked out by layout()

  /* Place the photos on alternating banks and plan the river between them. */
  function layout() {
    const W = track.clientWidth;
    const phone = W < 600;
    const landscapeW = W * (phone ? 0.62 : 0.44);
    const portraitW = W * (phone ? 0.5 : 0.3);
    const maxH = innerHeight * 0.72;
    const gap = phone ? 30 : 56;
    let y = phone ? 40 : 70;
    let lastMonth = '';
    river = [{ x: W / 2, y: 0 }];

    // Sizes first, so each photo knows whether the next one fits beside it.
    const sizes = order.map((p) => {
      const ratio = p.w / p.h;
      let w = ratio >= 1 ? landscapeW : portraitW;
      let h = w / ratio;
      if (h > maxH) { h = maxH; w = h * ratio; }
      return { w, h };
    });

    order.forEach((p, i) => {
      const el = items.get(p.id);
      const { w, h } = sizes[i];
      const left = i % 2 === 0;
      // A little wander so the banks don't look ruled.
      const wander = ((i * 37) % 7) / 6 * W * (phone ? 0.02 : 0.05);
      const x = left ? wander : W - w - wander;

      const sign = el.querySelector('.gal-sign');
      const month = monthOf(p);
      sign.textContent = month !== lastMonth ? monthLabel(month) : '';
      sign.hidden = month === lastMonth;
      lastMonth = month;

      track.append(el); // page order = river order, so Tab follows the river
      el.classList.toggle('is-left', left);
      el.classList.toggle('is-right', !left);
      el.style.width = `${w}px`;
      el.style.height = `${h}px`;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;

      // The river runs along the open bank, opposite this photo.
      const edge = left ? x + w : x;
      const free = left ? (edge + W) / 2 : edge / 2;
      river.push({ x: free, y: y + h * 0.5, color: p.colors[0] });

      // Tuck the next photo up beside this one only if both fit across.
      const next = sizes[i + 1];
      const fits = next && w + next.w + W * 0.12 <= W;
      y += h * (fits ? 0.7 : 1) + gap;
    });
    const last = order.length ? items.get(order[order.length - 1].id) : null;
    const height = last ? last.offsetTop + last.offsetHeight + gap * 2 : 400;
    river.push({ x: W / 2, y: height });
    track.style.height = `${height}px`;
    track.dataset.view = view;
    drawRiver();
  }

  /* ---------- The pixel river ---------- */
  // Each layer is drawn small and then blown up with crisp pixels.
  function drawRiver() {
    const W = track.clientWidth;
    const H = track.offsetHeight;
    const phone = W < 600;
    const px = phone ? 4 : 6;                      // size of one river pixel
    const cw = Math.ceil(W / px);
    const ch = Math.ceil(H / px);
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, cw, ch);

    // Smooth curve through the planned points (Catmull-Rom).
    const pts = river.map((p) => ({ x: p.x / px, y: p.y / px }));
    const path = new Path2D();
    path.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] || p2;
      path.bezierCurveTo(
        p1.x + (p2.x - p0.x) / 6, p1.y + (p2.y - p0.y) / 6,
        p2.x - (p3.x - p1.x) / 6, p2.y - (p3.y - p1.y) / 6,
        p2.x, p2.y);
    }

    const width = (phone ? 34 : 70) / px;
    let deep = '#5b93c4';
    if (view === 'color') {
      // The water carries each photo's color past it.
      deep = ctx.createLinearGradient(0, 0, 0, ch);
      river.slice(1, -1).forEach((p) => {
        deep.addColorStop(Math.min(Math.max(p.y / H, 0), 1), p.color);
      });
    }

    const layer = (style, lineWidth, opts = {}) => {
      const off = document.createElement('canvas');
      off.width = cw;
      off.height = ch;
      const o = off.getContext('2d');
      o.lineCap = 'round';
      o.lineJoin = 'round';
      o.strokeStyle = style;
      o.lineWidth = lineWidth;
      if (opts.dash) o.setLineDash(opts.dash);
      if (opts.shift) o.translate(opts.shift, 0);
      o.stroke(path);
      // Snap every pixel to fully on or off, so the edges stay pixel-crisp.
      const img = o.getImageData(0, 0, cw, ch);
      const d = img.data;
      for (let k = 3; k < d.length; k += 4) d[k] = d[k] > 110 ? (opts.alpha || 255) : 0;
      o.putImageData(img, 0, 0);
      ctx.drawImage(off, 0, 0);
    };

    layer('#e9dcb5', width + 4);                      // sandy bank
    layer('#d6c391', width + 1.5);                    // wet edge
    layer(deep, width);                               // water
    if (view === 'color') layer('#ffffff', width * 0.55, { alpha: 70 }); // lighter middle
    else layer('#9cc8e8', width * 0.55);
    layer('#ffffff', 1, { dash: [3, 9], shift: -width * 0.18, alpha: 200 }); // ripples
  }

  /* Switch views: every visible photo slides to its new spot, and the
     river fades out and flows back in its new colors. */
  function setView(next) {
    if (next === view) return;
    const animate = !reduceMotion.matches;
    const before = new Map();
    if (animate) items.forEach((el, id) => before.set(id, el.getBoundingClientRect()));

    view = next;
    order = next === 'color' ? byColor : byDate;
    toggles.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
    status.textContent = view === 'color' ? 'Photos sorted by color.' : 'Photos sorted by date.';

    if (!animate) { layout(); return; }
    canvas.classList.add('is-fading');
    layout();
    setTimeout(() => canvas.classList.remove('is-fading'), 360);

    const vh = innerHeight;
    const onScreen = (r) => r.bottom > -60 && r.top < vh + 60;
    items.forEach((el, id) => {
      const a = before.get(id);
      const b = el.getBoundingClientRect();
      if (!onScreen(a) && !onScreen(b)) return;
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      el.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${a.width / b.width}, ${a.height / b.height})`, transformOrigin: '0 0' },
        { transform: 'none', transformOrigin: '0 0' },
      ], { duration: 760, easing: 'cubic-bezier(.2, .8, .2, 1)', delay: Math.min(Math.abs(dy) / 20, 180) });
    });
  }

  toggles.forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  layout();

  let resizeTimer;
  let lastW = track.clientWidth;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (track.clientWidth !== lastW) { lastW = track.clientWidth; layout(); }
    }, 120);
  });

  let suppressClick = false;

  /* ---------- 2. The magnifying glass ---------- */
  let loupeItem = null;
  const zoom = () => parseFloat(getComputedStyle(page).getPropertyValue('--gal-zoom')) || 2.6;

  function showLoupe(item, x, y, lift = 0) {
    const p = photos.find((ph) => ph.id === item.dataset.id);
    if (loupeItem !== item) {
      loupeItem = item;
      lens.style.backgroundImage = `url("${p.thumb}"), url("${p.full}")`;
      // Swap to the sharp full-size file as soon as it has loaded.
      const full = new Image();
      full.onload = () => { if (loupeItem === item) lens.style.backgroundImage = `url("${p.full}")`; };
      full.src = p.full;
    }
    const r = item.getBoundingClientRect();
    const size = loupe.offsetWidth;
    const lensSize = lens.offsetWidth;
    const lensCenter = size * (10 / 24);
    // Where the photo is drawn inside its frame (it is cropped to fill).
    const scale = Math.max(r.width / p.w, r.height / p.h);
    const drawnW = p.w * scale;
    const drawnH = p.h * scale;
    const offX = (r.width - drawnW) / 2;
    const offY = (r.height - drawnH) / 2;
    const fx = Math.min(Math.max(x, r.left), r.right) - r.left - offX;
    const fy = Math.min(Math.max(y, r.top), r.bottom) - r.top - offY;
    const z = zoom();
    lens.style.backgroundSize = `${drawnW * z}px ${drawnH * z}px`;
    lens.style.backgroundPosition = `${lensSize / 2 - fx * z}px ${lensSize / 2 - fy * z}px`;
    loupe.style.transform = `translate3d(${x - lensCenter}px, ${y - lensCenter - lift}px, 0)`;
    loupe.classList.add('is-on');
  }

  function hideLoupe() {
    loupe.classList.remove('is-on');
    loupeItem = null;
  }

  // Desktop: the glass follows the mouse over a photo.
  track.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !finePointer.matches) return;
    mouse = { x: e.clientX, y: e.clientY };
    const item = e.target.closest('.gal-item');
    if (item) showLoupe(item, e.clientX, e.clientY);
    else hideLoupe();
  });
  track.addEventListener('pointerleave', () => { mouse = null; hideLoupe(); });
  // Keep the glass on the photo under the mouse while the page scrolls.
  let mouse = null;
  addEventListener('scroll', () => {
    if (!mouse || !loupe.classList.contains('is-on')) return;
    const item = document.elementFromPoint(mouse.x, mouse.y)?.closest('.gal-item');
    if (item) showLoupe(item, mouse.x, mouse.y);
    else hideLoupe();
  }, { passive: true });
  if (finePointer.matches) track.classList.add('has-loupe');

  // Touch: press and hold a photo; the glass appears above your finger.
  let hold = null;
  track.addEventListener('touchstart', (e) => {
    const item = e.target.closest('.gal-item');
    if (!item || e.touches.length > 1) return;
    const t = e.touches[0];
    hold = { item, x: t.clientX, y: t.clientY, on: false };
    hold.timer = setTimeout(() => {
      hold.on = true;
      navigator.vibrate?.(8);
      showLoupe(item, hold.x, hold.y, loupe.offsetWidth * 0.55);
    }, 360);
  }, { passive: true });

  track.addEventListener('touchmove', (e) => {
    if (!hold) return;
    const t = e.touches[0];
    if (!hold.on) {
      if (Math.hypot(t.clientX - hold.x, t.clientY - hold.y) > 10) {
        clearTimeout(hold.timer);
        hold = null;
      }
      return;
    }
    e.preventDefault(); // keep the page still while looking through the glass
    const under = document.elementFromPoint(t.clientX, t.clientY)?.closest('.gal-item');
    if (under) hold.item = under;
    showLoupe(hold.item, t.clientX, t.clientY, loupe.offsetWidth * 0.55);
  }, { passive: false });

  const endHold = () => {
    if (!hold) return;
    clearTimeout(hold.timer);
    if (hold.on) suppressClick = true;
    hold = null;
    hideLoupe();
  };
  track.addEventListener('touchend', endHold);
  track.addEventListener('touchcancel', endHold);
  track.addEventListener('contextmenu', (e) => {
    if (e.target.closest('.gal-item')) e.preventDefault();
  });

  /* ---------- 3. The photo viewer ---------- */
  const vImg = viewer.querySelector('.gal-viewer-frame img');
  const vTitle = viewer.querySelector('#gal-viewer-title');
  const vMeta = viewer.querySelector('.gal-viewer-meta');
  const vSwatches = viewer.querySelector('.gal-swatches');
  const vCount = viewer.querySelector('.gal-count');
  let current = 0;
  let opener = null;

  function show(i) {
    current = (i + order.length) % order.length;
    const p = order[current];
    vImg.src = p.full;
    vImg.alt = p.alt;
    vImg.width = p.w;
    vImg.height = p.h;
    vTitle.textContent = p.title;
    vMeta.textContent = [longDate(p), p.place].filter(Boolean).join(' · ');
    vSwatches.innerHTML = p.colors.map((c) => `<li style="background:${c}" title="${c}"><span class="gal-status">${c}</span></li>`).join('');
    vCount.textContent = `${String(current + 1).padStart(2, '0')} / ${String(order.length).padStart(2, '0')}`;
    // Fetch the next photo early so stepping through feels instant.
    new Image().src = order[(current + 1) % order.length].full;
  }

  track.addEventListener('click', (e) => {
    if (suppressClick) { suppressClick = false; return; }
    const item = e.target.closest('.gal-item');
    if (!item) return;
    opener = item;
    hideLoupe();
    show(order.findIndex((p) => p.id === item.dataset.id));
    viewer.showModal();
  });

  viewer.querySelectorAll('[data-step]').forEach((b) =>
    b.addEventListener('click', () => show(current + +b.dataset.step)));
  viewer.querySelector('.gal-close').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', (e) => { if (e.target === viewer) viewer.close(); });
  viewer.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') show(current + 1);
    if (e.key === 'ArrowLeft') show(current - 1);
  });
  viewer.addEventListener('close', () => {
    if (!opener) return;
    // In case the order changed, bring the photo back into view first.
    opener.scrollIntoView({ block: 'nearest' });
    opener.focus({ preventScroll: true });
  });

  let swipe = null;
  viewer.addEventListener('touchstart', (e) => {
    swipe = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  }, { passive: true });
  viewer.addEventListener('touchend', (e) => {
    if (!swipe) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipe.x;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(t.clientY - swipe.y)) show(current + (dx < 0 ? 1 : -1));
    swipe = null;
  });
})();
