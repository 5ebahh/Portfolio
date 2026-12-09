/* =====================================================================
   GALLERY.JS — the photography page (gallery.html)
   Builds a pixel scrapbook from assets/gallery/photos.js (made by
   tools/build-gallery.py):
     1. groups photos into chapters (by "chapter" in captions.json, or by
        shoot) and lays them out a few to a page, with tape or photo
        corners, a caption, and a sticker or two in the gaps
     2. turns the pages with StPageFlip (assets/page-flip.browser.js, MIT):
        two-page spreads on desktop, one page on phones
     3. the pixel magnifying glass (hover, or press and hold on touch)
     4. the photo viewer (click or tap a photo; arrows, swipe, Esc)
   Page positions are in cqw: 1 = 1% of the page's width.
   ===================================================================== */
(() => {
  const photos = [...(window.GALLERY_PHOTOS || [])].sort((a, b) => a.date.localeCompare(b.date));
  const root = document.querySelector('.sb');
  if (!root || !photos.length || !window.St?.PageFlip) return;

  const stage = root.querySelector('.sb-stage');
  const desk = root.querySelector('.sb-desk');
  const prevBtn = root.querySelector('.sb-prev');
  const nextBtn = root.querySelector('.sb-next');
  const count = root.querySelector('.sb-count');
  const header = document.querySelector('.site-header');
  const status = document.querySelector('.gal-status');
  const loupe = document.querySelector('.gal-loupe');
  const lens = loupe.querySelector('.gal-lens');
  const viewer = document.querySelector('.gal-viewer');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

  const RATIO = 0.72;            // page width ÷ height
  const PAGE_H = 100 / RATIO;    // page height in cqw
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  const longDate = (p) => `${MONTHS[+p.date.slice(5, 7) - 1]} ${p.date.slice(0, 4)}`;
  const shortDate = (p) => `${MONTHS[+p.date.slice(5, 7) - 1].slice(0, 3)} ${+p.date.slice(8, 10)}`;
  const byId = new Map(photos.map((p) => [p.id, p]));

  /* ---------- Pixel stickers ----------
     Each is drawn from a little grid: one letter per pixel. */
  const INK = {
    k: '#39434a', y: '#f2c14e', o: '#e2662f', r: '#d9544d', p: '#f2a3b3',
    w: '#fffdf6', g: '#4f9a4b', b: '#376399', l: '#8fb8de', n: '#8a5a2b',
  };
  const STICKERS = {
    star: ['.....k.....', '....kyk....', '....kyk....', 'kkkkyyykkkk', 'kyyyyyyyyyk', '.kyyyyyyyk.',
      '..kyyyyyk..', '..kyykyyk..', '.kyyk.kyyk.', '.kyk...kyk.', '.kk.....kk.'],
    heart: ['.kk...kk.', 'krrk.krrk', 'krwrkrrrk', 'krrrrrrrk', '.krrrrrk.', '..krrrk..', '...krk...', '....k....'],
    camera: ['...kkkk.....', 'kkkllllkkkkk', 'kbbbkkkkbbwk', 'kbbkllllkbbk', 'kbbklwllkbbk',
      'kbbkllllkbbk', 'kbbbkkkkbbbk', 'kkkkkkkkkkkk'],
    sun: ['.....o.....', '.o...o...o.', '..o.yyy.o..', '...yyyyy...', '..yywyyyy..', 'ooyyyyyyyoo',
      '..yyyyyyy..', '...yyyyy...', '..o.yyy.o..', '.o...o...o.', '.....o.....'],
    flower: ['..kkkkk..', '.kpppppk.', 'kppkkkppk', 'kppkykppk', 'kppkkkppk', '.kpppppk.', '..kkkkk..',
      '....g....', '..ggg.gg.', '....g....'],
    wow: ['.kkkkkkkk.', 'kwwwwwwwwk', 'kwwwkkwwwk', 'kwwwkkwwwk', 'kwwwkkwwwk', 'kwwwwwwwwk', 'kwwwkkwwwk',
      '.kkkkkkkk.', '..kwk.....', '..kk......'],
    leaf: ['......kk', '....kkgk', '..kkgggk', '.kgggggk', '.kggggk.', 'kgggkk..', 'kgkk....', 'kk......'],
  };
  const stickerSvg = (name) => {
    const rows = STICKERS[name];
    const w = rows[0].length;
    let rects = '';
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (INK[ch]) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${INK[ch]}"/>`;
    }));
    return `<svg viewBox="0 0 ${w} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${rects}</svg>`;
  };
  const STICKER_ORDER = ['star', 'camera', 'heart', 'sun', 'flower', 'wow', 'leaf'];
  const TAPES = ['#f2c14ecc', '#8fb8decc', '#f2a3b3cc', '#a7cf8fcc'];
  const TILTS = [-3, 2.2, -1.4, 3, -2.2, 1.2];
  const squiggle = '<svg viewBox="0 0 40 4" shape-rendering="crispEdges" aria-hidden="true"><path d="M0 2h3v1H0zM3 1h3v1H3zM6 2h3v1H6zM9 3h3v1H9zM12 2h3v1h-3zM15 1h3v1h-3zM18 2h3v1h-3zM21 3h3v1h-3zM24 2h3v1h-3zM27 1h3v1h-3zM30 2h3v1h-3zM33 3h3v1h-3zM36 2h3v1h-3z"/></svg>';

  /* ---------- 1. Chapters and page layout ---------- */
  const chapters = [];
  photos.forEach((p, i) => {
    const prev = photos[i - 1];
    const days = prev ? (new Date(p.date) - new Date(prev.date)) / 864e5 : Infinity;
    const same = prev && (p.chapter ? p.chapter === prev.chapter : !prev.chapter && days <= 14);
    if (!same) chapters.push({ title: p.chapter || p.place || longDate(p), photos: [] });
    chapters[chapters.length - 1].photos.push(p);
  });
  chapters.forEach((c) => {
    const a = longDate(c.photos[0]);
    const b = longDate(c.photos[c.photos.length - 1]);
    c.dates = a === b ? a : `${a} – ${b}`;
  });

  const size = (p) => {
    const ratio = p.w / p.h;
    const w = ratio > 1.15 ? 50 : ratio < 0.87 ? 36 : 42;
    return { w, h: (w - 3.2) / ratio + 1.6 + 7 };   // print border + caption strip
  };

  // Lay photos down each page in a loose zigzag. A new chapter starts
  // partway down a page when there's room for its heading and first photo;
  // otherwise it (or the next photo) starts a fresh page. Max three photos.
  const HEAD_H = 22;
  const BOTTOM = PAGE_H - 11;
  const pages = [{ type: 'cover' }, { type: 'contents' }];
  let page = null;
  let n = 0;   // running photo count, for variety

  const newPage = () => {
    page = { type: 'photos', items: [], heads: [], prev: null, cursor: 10, bottom: 10, flip: pages.length % 2 };
    pages.push(page);
  };

  chapters.forEach((chapter) => {
    chapter.photos.forEach((p, k) => {
      const s = size(p);
      const needsHead = k === 0;
      const spotOn = () => {
        if (needsHead) {
          const headY = page.items.length ? page.bottom + 5 : 8;
          return { headY, y: headY + HEAD_H };
        }
        const last = page.prev;
        if (!last) return { y: page.cursor };
        // Side by side (and flush to the edges) only when both fit across,
        // so a photo never covers the caption of the one before it.
        const besides = last.w + s.w <= 86;
        return { y: last.y + last.h * (besides ? 0.56 : 1) + 4, flush: besides };
      };
      let spot = page && page.items.length < 3 ? spotOn() : null;
      if (!spot || spot.y + s.h > BOTTOM) {
        newPage();
        spot = spotOn();
      }
      if (needsHead) {
        page.heads.push({ chapter, y: spot.headY });
        page.prev = null;
        chapter.page = pages.length - 1;
      }
      const left = (page.items.length + page.flip) % 2 === 0;
      if (spot.flush) {
        const last = page.prev;
        last.x = last.x < 50 ? 7 : 100 - 7 - last.w;
      }
      const nudge = spot.flush ? 0 : (n * 5) % 7;
      const item = {
        p, ...s, y: spot.y,
        x: left ? 7 + nudge : 100 - 7 - s.w - nudge,
        tilt: TILTS[n % TILTS.length],
        tape: n % 3 !== 1 ? TAPES[n % TAPES.length] : null,
      };
      page.items.push(item);
      page.prev = item;
      page.bottom = Math.max(page.bottom, item.y + item.h);
      n += 1;
    });
  });
  // Balance each page: a lone photo becomes a bigger, centered feature;
  // other pages without a heading sit in the middle of the page.
  pages.forEach((pg) => {
    if (pg.type !== 'photos' || pg.heads.length) return;
    if (pg.items.length === 1) {
      const it = pg.items[0];
      const ratio = it.p.w / it.p.h;
      it.w = Math.min(it.w * 1.3, ratio < 0.87 ? 50 : 68);
      it.h = (it.w - 3.2) / ratio + 1.6 + 7;
      it.x = (100 - it.w) / 2 + (it.tilt > 0 ? 3 : -3);
      it.y = Math.max(10, (PAGE_H - it.h) / 2 - 6);
      pg.bottom = it.y + it.h;
      return;
    }
    const shift = Math.max(0, (BOTTOM - pg.bottom) / 2);
    pg.items.forEach((it) => { it.y += shift; });
    pg.bottom += shift;
  });

  // Spreads need an even number of inside pages (everything but the covers).
  if ((pages.length - 1) % 2) pages.push({ type: 'notes' });
  pages.push({ type: 'back' });

  // Stickers go in open spots that don't cover a photo or heading.
  const SPOTS = [[76, 9, 13], [80, 117, 12], [7, 119, 11], [8, 8, 12], [82, 64, 10], [6, 70, 10], [44, 122, 10], [70, 34, 11], [40, 6, 10]];
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  pages.forEach((page, i) => {
    if (page.type !== 'photos' && page.type !== 'notes') return;
    const taken = (page.items || []).map((it) => ({ x: it.x - 2, y: it.y - 4, w: it.w + 4, h: it.h + 6 }));
    (page.heads || []).forEach((hd) => taken.push({ x: 5, y: hd.y - 2, w: 90, h: HEAD_H }));
    page.stickers = [];
    const want = page.type === 'notes' || page.items.length === 1 ? 3 : 1 + (i % 2);
    for (const [x, y, w] of SPOTS) {
      const box = { x, y, w, h: w };
      if (taken.some((t) => overlaps(t, box))) continue;
      page.stickers.push({ x, y, w, name: STICKER_ORDER[(i + page.stickers.length * 3) % STICKER_ORDER.length] });
      taken.push(box);
      if (page.stickers.length >= want) break;
    }
  });

  const pageOf = new Map();
  pages.forEach((page, i) => (page.items || []).forEach((it) => pageOf.set(it.p.id, i)));
  const readingOrder = pages.flatMap((page) => (page.items || []).map((it) => it.p));

  /* ---------- Draw one page ---------- */
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  function drawPage(page, i) {
    const el = document.createElement('div');
    el.className = `sb-page ${i % 2 ? 'is-left' : 'is-right'}`;
    let html = '';
    if (page.type === 'cover' || page.type === 'back') {
      el.classList.add('sb-cover', page.type === 'back' ? 'sb-back' : 'sb-front');
      el.dataset.density = 'hard';
      const loupeArt = document.querySelector('.gal-loupe-frame')?.outerHTML || '';
      html = page.type === 'cover'
        ? `<div class="sb-cover-label"><span class="sb-sticker">${stickerSvg('star')}</span><h2>Through the Loupe.</h2><p>Photographs, ${esc(photos[0].date.slice(0, 4))}–${esc(photos[photos.length - 1].date.slice(0, 4))}</p></div>
           <div class="sb-cover-loupe" aria-hidden="true">${loupeArt}</div>`
        : '<p>Sebastian Vega</p>';
    } else if (page.type === 'contents') {
      html = `<div class="sb-contents"><h2>Contents</h2><ol>${chapters.map((c) =>
        `<li><button type="button" class="sb-link" data-page="${c.page}"><span>${esc(c.title)}</span><span>${c.page}</span></button></li>`).join('')}</ol>
        <h3>By Color</h3><ul class="sb-swatches">${[...photos].sort((a, b) => a.hue - b.hue).map((p) =>
        `<li><button type="button" class="sb-swatch" data-photo="${esc(p.id)}" style="--swatch:${p.colors[0]}" aria-label="${esc(p.title)}, page ${pageOf.get(p.id)}"></button></li>`).join('')}</ul></div>`;
    } else if (page.type === 'notes') {
      html = '<p class="sb-notes">More pages soon.</p>';
    } else {
      page.heads.forEach((hd) => {
        html += `<header class="sb-head" style="top:${hd.y}cqw"><h2>${esc(hd.chapter.title)}</h2><p>${esc(hd.chapter.dates)}</p>${squiggle}</header>`;
      });
      page.items.forEach((it) => {
        const p = it.p;
        const label = `${p.title}, ${longDate(p)}${p.place ? `, ${p.place}` : ''}. Open photo.`;
        html += `<button type="button" class="sb-photo" data-photo="${esc(p.id)}" aria-label="${esc(label)}"
          style="left:${it.x}cqw;top:${it.y}cqw;width:${it.w}cqw;--tilt:${it.tilt}deg;--swatch:${p.colors[0]}">
          <img src="${esc(p.thumb)}" alt="" width="${p.w}" height="${p.h}" loading="lazy" decoding="async" draggable="false">
          <span class="sb-cap">${esc(p.place || p.title)} · ${esc(shortDate(p))}</span>
          ${it.tape ? `<span class="sb-tape" style="--tape:${it.tape};--tape-tilt:${-it.tilt * 1.4}deg"></span>` : '<span class="sb-corners"></span>'}
        </button>`;
      });
    }
    (page.stickers || []).forEach((s, k) => {
      html += `<span class="sb-sticker" style="left:${s.x}cqw;top:${s.y}cqw;width:${s.w}cqw;--tilt:${(k % 2 ? 8 : -10) + i}deg">${stickerSvg(s.name)}</span>`;
    });
    if (i > 0 && i < pages.length - 1) html += `<span class="sb-folio" aria-hidden="true">${i}</span>`;
    el.innerHTML = html;
    return el;
  }

  /* ---------- 2. The book ---------- */
  let book = null;
  let pageEls = [];
  const TOTAL = pages.length;

  function fitStage() {
    const controls = root.querySelector('.sb-controls').offsetHeight || 56;
    // Room for the leather cover around the pages (see --sb-rim in the CSS).
    const rim = parseFloat(getComputedStyle(root).getPropertyValue('--sb-rim')) || 16;
    const availH = Math.max(300, innerHeight - header.offsetHeight - controls - 56 - rim * 3.2);
    const availW = root.clientWidth - rim * 2;
    const spread = innerWidth >= 700 && availW >= 660;
    const width = Math.floor(Math.min(availW, availH * RATIO * (spread ? 2 : 1)));
    desk.style.width = `${width}px`;
    root.dataset.layout = spread ? 'spread' : 'single';
    return spread;
  }

  function label(i) {
    if (i <= 0) return 'Cover';
    if (i >= TOTAL - 1) return 'Back Cover';
    if (book.getOrientation() === 'landscape') return `Pages ${i}–${Math.min(i + 1, TOTAL - 2)}`;
    return `Page ${i}`;
  }

  function refreshUi() {
    const i = book.getCurrentPageIndex();
    root.dataset.at = i <= 0 ? 'start' : i >= TOTAL - 1 ? 'end' : 'middle';
    count.textContent = label(i);
    prevBtn.disabled = i <= 0;
    nextBtn.disabled = i >= TOTAL - 1;
  }

  const next = () => (reduced.matches ? book.turnToNextPage() : book.flipNext());
  const prev = () => (reduced.matches ? book.turnToPrevPage() : book.flipPrev());
  const goTo = (i) => {
    if (reduced.matches) { book.turnToPage(i); refreshUi(); } else book.flip(i);
  };

  function build() {
    const spread = fitStage();
    const start = book ? book.getCurrentPageIndex() : 0;
    if (book) book.destroy();
    stage.innerHTML = '';
    const bookEl = document.createElement('div');
    bookEl.className = 'sb-book';
    stage.append(bookEl);
    pageEls = pages.map((page, i) => drawPage(page, i));
    pageEls.forEach((el) => bookEl.append(el));

    book = new window.St.PageFlip(bookEl, {
      width: 720,
      height: Math.round(720 / RATIO),
      size: 'stretch',
      minWidth: 280,
      maxWidth: 1200,
      minHeight: 200,
      maxHeight: 2000,
      showCover: true,
      usePortrait: true,
      autoSize: true,
      drawShadow: true,
      maxShadowOpacity: 0.35,
      flippingTime: reduced.matches ? 1 : 800,
      showPageCorners: !reduced.matches,
      useMouseEvents: !reduced.matches,
      mobileScrollSupport: true,
      swipeDistance: 30,
      startPage: start,
    });
    bookEl.style.minWidth = '0';
    book.loadFromHTML(pageEls);
    if (!spread && book.getOrientation() === 'landscape') book.update();
    root.scrapbook = book;   // handy in the browser console
    book.on('flip', refreshUi);
    book.on('changeOrientation', refreshUi);
    book.on('changeState', (e) => {
      if (e.data === 'flipping') { root.dataset.at = 'middle'; hideLoupe(); }
    });
    refreshUi();
  }

  prevBtn.addEventListener('click', () => book && prev());
  nextBtn.addEventListener('click', () => book && next());

  // Contents links and the color index.
  stage.addEventListener('click', (e) => {
    const link = e.target.closest('.sb-link');
    const swatch = e.target.closest('.sb-swatch');
    if (link) {
      goTo(+link.dataset.page);
      status.textContent = `Turned to page ${link.dataset.page}.`;
    } else if (swatch) {
      const id = swatch.dataset.photo;
      goTo(pageOf.get(id));
      setTimeout(() => {
        const found = stage.querySelector(`.sb-photo[data-photo="${CSS.escape(id)}"]`);
        if (!found) return;
        found.classList.remove('is-found');
        void found.offsetWidth;
        found.classList.add('is-found');
      }, reduced.matches ? 50 : 850);
      status.textContent = `Turned to page ${pageOf.get(id)}.`;
    }
  });

  // Reduced motion: click either half or swipe to change page instantly.
  stage.addEventListener('click', (e) => {
    if (!reduced.matches || !book || e.target.closest('button')) return;
    const r = stage.getBoundingClientRect();
    (e.clientX - r.left < r.width / 2 ? prev : next)();
  });

  let visible = false;
  new IntersectionObserver(([entry]) => { visible = entry.intersectionRatio >= 0.4; },
    { threshold: [0, 0.4, 1] }).observe(stage);
  document.addEventListener('keydown', (e) => {
    if (!book || !visible || viewer.open) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
  });

  let resizeTimer = 0;
  addEventListener('resize', () => {
    if (!book) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const was = root.dataset.layout === 'spread';
      const spread = fitStage();
      if (spread !== was) build();
      else { book.update(); refreshUi(); }
    }, 100);
  });
  reduced.addEventListener('change', () => { if (book) build(); });

  /* ---------- 3. The magnifying glass ---------- */
  let loupeItem = null;
  const zoom = () => parseFloat(getComputedStyle(document.body).getPropertyValue('--gal-zoom')) || 2.6;

  function showLoupe(item, x, y, lift = 0) {
    const p = byId.get(item.dataset.photo);
    const img = item.querySelector('img');
    if (loupeItem !== item) {
      loupeItem = item;
      lens.style.backgroundImage = `url("${p.thumb}"), url("${p.full}")`;
      const full = new Image();
      full.onload = () => { if (loupeItem === item) lens.style.backgroundImage = `url("${p.full}")`; };
      full.src = p.full;
    }
    // Photos are tilted a little; work in the photo's own (unrotated) frame.
    const r = img.getBoundingClientRect();
    const w = img.offsetWidth;
    const h = img.offsetHeight;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const a = -(parseFloat(item.style.getPropertyValue('--tilt')) || 0) * Math.PI / 180;
    const dx = x - cx;
    const dy = y - cy;
    const fx = Math.min(Math.max(dx * Math.cos(a) - dy * Math.sin(a) + w / 2, 0), w);
    const fy = Math.min(Math.max(dx * Math.sin(a) + dy * Math.cos(a) + h / 2, 0), h);
    const z = zoom();
    const lensSize = lens.offsetWidth;
    const lensCenter = loupe.offsetWidth * (10 / 24);
    lens.style.backgroundSize = `${w * z}px ${h * z}px`;
    lens.style.backgroundPosition = `${lensSize / 2 - fx * z}px ${lensSize / 2 - fy * z}px`;
    loupe.style.transform = `translate3d(${x - lensCenter}px, ${y - lensCenter - lift}px, 0)`;
    loupe.classList.add('is-on');
  }

  function hideLoupe() {
    loupe.classList.remove('is-on');
    loupeItem = null;
  }

  build();

  let mouse = null;
  stage.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !finePointer.matches) return;
    mouse = { x: e.clientX, y: e.clientY };
    const item = e.buttons ? null : e.target.closest('.sb-photo');
    if (item) showLoupe(item, e.clientX, e.clientY);
    else hideLoupe();
  });
  stage.addEventListener('pointerleave', () => { mouse = null; hideLoupe(); });
  addEventListener('scroll', () => {
    if (!mouse || !loupe.classList.contains('is-on')) return;
    const item = document.elementFromPoint(mouse.x, mouse.y)?.closest('.sb-photo');
    if (item) showLoupe(item, mouse.x, mouse.y);
    else hideLoupe();
  }, { passive: true });
  if (finePointer.matches) root.classList.add('has-loupe');

  // Touch: press and hold a photo; the glass appears above your finger.
  // Listeners sit on the stage in the capture phase so a held finger never
  // reaches the page-turning code.
  let hold = null;
  let suppressClick = false;
  stage.addEventListener('touchstart', (e) => {
    const item = e.target.closest('.sb-photo');
    if (!item || e.touches.length > 1) return;
    const t = e.touches[0];
    hold = { item, x: t.clientX, y: t.clientY, on: false };
    hold.timer = setTimeout(() => {
      hold.on = true;
      navigator.vibrate?.(8);
      showLoupe(item, hold.x, hold.y, loupe.offsetWidth * 0.55);
    }, 360);
  }, { passive: true, capture: true });

  stage.addEventListener('touchmove', (e) => {
    if (!hold) return;
    const t = e.touches[0];
    if (!hold.on) {
      if (Math.hypot(t.clientX - hold.x, t.clientY - hold.y) > 10) { clearTimeout(hold.timer); hold = null; }
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const under = document.elementFromPoint(t.clientX, t.clientY)?.closest('.sb-photo');
    if (under) hold.item = under;
    showLoupe(hold.item, t.clientX, t.clientY, loupe.offsetWidth * 0.55);
  }, { passive: false, capture: true });

  const endHold = (e) => {
    if (!hold) return;
    clearTimeout(hold.timer);
    if (hold.on) { suppressClick = true; e.stopPropagation(); }
    hold = null;
    hideLoupe();
  };
  stage.addEventListener('touchend', endHold, { capture: true });
  stage.addEventListener('touchcancel', endHold, { capture: true });
  stage.addEventListener('contextmenu', (e) => { if (e.target.closest('.sb-photo')) e.preventDefault(); });

  /* ---------- 4. The photo viewer ---------- */
  const vImg = viewer.querySelector('.gal-viewer-frame img');
  const vTitle = viewer.querySelector('#gal-viewer-title');
  const vMeta = viewer.querySelector('.gal-viewer-meta');
  const vSwatches = viewer.querySelector('.gal-swatches');
  const vCount = viewer.querySelector('.gal-count');
  let current = 0;

  function show(i) {
    current = (i + readingOrder.length) % readingOrder.length;
    const p = readingOrder[current];
    vImg.src = p.full;
    vImg.alt = p.alt;
    vImg.width = p.w;
    vImg.height = p.h;
    vTitle.textContent = p.title;
    vMeta.textContent = [longDate(p), p.place].filter(Boolean).join(' · ');
    vSwatches.innerHTML = p.colors.map((c) => `<li style="background:${c}" title="${c}"><span class="gal-status">${c}</span></li>`).join('');
    vCount.textContent = `${String(current + 1).padStart(2, '0')} / ${String(readingOrder.length).padStart(2, '0')}`;
    new Image().src = readingOrder[(current + 1) % readingOrder.length].full;
  }

  stage.addEventListener('click', (e) => {
    if (suppressClick) { suppressClick = false; return; }
    const item = e.target.closest('.sb-photo');
    if (!item) return;
    hideLoupe();
    show(readingOrder.findIndex((p) => p.id === item.dataset.photo));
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
  // On close, turn the book to the photo you ended on and focus it.
  viewer.addEventListener('close', () => {
    const id = readingOrder[current].id;
    const target = pageOf.get(id);
    const here = book.getCurrentPageIndex();
    const onSpread = book.getOrientation() === 'landscape'
      ? target === here || target === here + 1 || target === here - 1
      : target === here;
    const focus = () => stage.querySelector(`.sb-photo[data-photo="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
    if (onSpread) { focus(); return; }
    goTo(target);
    setTimeout(focus, reduced.matches ? 50 : 850);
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
