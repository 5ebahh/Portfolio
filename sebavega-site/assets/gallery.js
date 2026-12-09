/* =====================================================================
   GALLERY.JS — the photography page (gallery.html)
   Reads the photo list from assets/gallery/photos.js (built by
   tools/build-gallery.py) and draws:
     1. the strip of photos, By Date (with month labels) or By Color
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
  const navBtns = [...document.querySelectorAll('.gal-nav-btn')];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const wide = matchMedia('(min-width: 769px)');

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

  photos.forEach((p) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'gal-item';
    btn.dataset.id = p.id;
    btn.style.setProperty('--ar', `${p.w} / ${p.h}`);
    btn.style.setProperty('--swatch', p.colors[0]);
    btn.dataset.month = MONTHS[+p.date.slice(5, 7) - 1].slice(0, 3);
    btn.setAttribute('aria-label', `${p.title}, ${longDate(p)}${p.place ? `, ${p.place}` : ''}. Open photo.`);
    const img = document.createElement('img');
    img.src = p.thumb;
    img.alt = '';
    img.width = p.w;
    img.height = p.h;
    img.loading = 'lazy';
    img.decoding = 'async';
    btn.append(img);
    items.set(p.id, btn);
  });

  let view = 'date';
  let order = byDate;

  function layout() {
    const frag = document.createDocumentFragment();
    let lastMonth = '';
    let lastYear = '';
    order.forEach((p) => {
      if (view === 'date' && monthOf(p) !== lastMonth) {
        lastMonth = monthOf(p);
        const mark = document.createElement('div');
        mark.className = 'gal-mark';
        mark.innerHTML = `<span>${monthLabel(lastMonth)}</span>`;
        // The first month of each year also carries the year (phones show only these).
        if (lastMonth.slice(0, 4) !== lastYear) {
          lastYear = lastMonth.slice(0, 4);
          mark.dataset.year = lastYear;
          mark.firstChild.dataset.year = lastYear;
        }
        frag.append(mark);
      }
      frag.append(items.get(p.id));
    });
    track.querySelectorAll('.gal-mark').forEach((m) => m.remove());
    track.append(frag);
    track.dataset.view = view;
  }

  /* Smoothly slide every visible photo from its old spot to its new one. */
  function setView(next) {
    if (next === view) return;
    const animate = !reduceMotion.matches;
    const before = new Map();
    if (animate) items.forEach((el, id) => before.set(id, el.getBoundingClientRect()));

    view = next;
    order = next === 'color' ? byColor : byDate;
    layout();
    if (wide.matches) track.scrollLeft = 0;

    toggles.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
    status.textContent = view === 'color' ? 'Photos sorted by color.' : 'Photos sorted by date.';
    updateNav();

    if (!animate) return;
    const vw = innerWidth;
    const vh = innerHeight;
    const onScreen = (r) => r.right > -40 && r.left < vw + 40 && r.bottom > -40 && r.top < vh + 40;
    items.forEach((el, id) => {
      const a = before.get(id);
      const b = el.getBoundingClientRect();
      if (!onScreen(a) && !onScreen(b)) return;
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      const sx = a.width / b.width;
      const sy = a.height / b.height;
      el.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, transformOrigin: '0 0' },
        { transform: 'none', transformOrigin: '0 0' },
      ], { duration: 720, easing: 'cubic-bezier(.2, .8, .2, 1)', delay: Math.min(Math.abs(dx) / 12, 160) });
    });
  }

  toggles.forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
  layout();

  /* ---------- Scrolling the strip on desktop ---------- */
  function updateNav() {
    const max = track.scrollWidth - track.clientWidth - 2;
    navBtns[0].disabled = track.scrollLeft <= 2;
    navBtns[1].disabled = track.scrollLeft >= max;
  }

  navBtns.forEach((b) => b.addEventListener('click', () => {
    track.scrollBy({
      left: +b.dataset.dir * track.clientWidth * 0.8,
      behavior: reduceMotion.matches ? 'auto' : 'smooth',
    });
  }));
  track.addEventListener('scroll', () => { updateNav(); hideLoupe(); }, { passive: true });
  addEventListener('resize', updateNav);
  updateNav();

  // A vertical mouse wheel moves the strip sideways, until it reaches an end.
  track.addEventListener('wheel', (e) => {
    if (!wide.matches || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const max = track.scrollWidth - track.clientWidth;
    const atEnd = (e.deltaY > 0 && track.scrollLeft >= max - 1) || (e.deltaY < 0 && track.scrollLeft <= 0);
    if (atEnd) return;
    e.preventDefault();
    track.scrollLeft += e.deltaY;
  }, { passive: false });

  // Click and drag the strip with a mouse.
  let drag = null;
  let suppressClick = false;
  track.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !wide.matches) return;
    drag = { x: e.clientX, left: track.scrollLeft, moved: false };
  });
  addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 6) {
      drag.moved = true;
      track.classList.add('is-dragging');
      hideLoupe();
    }
    if (drag.moved) track.scrollLeft = drag.left - dx;
  });
  addEventListener('pointerup', () => {
    if (drag && drag.moved) suppressClick = true;
    drag = null;
    track.classList.remove('is-dragging');
  });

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
    if (e.pointerType !== 'mouse' || !finePointer.matches || drag?.moved) return;
    const item = e.target.closest('.gal-item');
    if (item) showLoupe(item, e.clientX, e.clientY);
    else hideLoupe();
  });
  track.addEventListener('pointerleave', hideLoupe);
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
    opener.scrollIntoView({ block: 'nearest', inline: 'nearest' });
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
