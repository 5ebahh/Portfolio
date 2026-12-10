/* =====================================================================
   GALLERY.JS — the photography page (gallery.html)
   Builds a pixel scrapbook from assets/gallery/photos.js (made by
   tools/build-gallery.py):
     1. groups photos into chapters (by "chapter" in captions.json, or by
        shoot) and lays them out a few to a page as white-bordered prints
        (captions, chapter titles and stickers can be turned back on with
        the TEXT and DECOR settings below)
     2. shows them on a pixel book (assets/gallery/book/book-frames.webp,
        nine frames) and plays frames 2-9 on each page turn. Desktop shows
        the spread; phones zoom to one page and pan across the spread
     3. the pixel magnifying glass (hover, or press and hold on touch)
     4. the photo viewer (click or tap a photo; arrows, swipe, Esc)
     5. phones and tablets (up to 1024px wide, or a touch screen up to
        1366px): no book; the photos lie scattered on the
        desk in a loose cluster per chapter, to drag around and find
   Page positions are in cqw: 1 = 1% of the page's width.
   ===================================================================== */
(() => {
  // photos.js is already in order (oldest first, undated by file name).
  const photos = [...(window.GALLERY_PHOTOS || [])];
  const root = document.querySelector('.sb');
  if (!root || !photos.length) return;

  const view = root.querySelector('.bk-view');
  const bk = root.querySelector('.bk');
  const leftEl = root.querySelector('.bk-left');
  const rightEl = root.querySelector('.bk-right');
  const stage = view;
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
  const phoneWidth = matchMedia('(max-width: 699px)');
  // Phones and tablets get the desk of scattered photos instead of the book.
  const deskScreen = matchMedia('(max-width: 1024px), (pointer: coarse) and (max-width: 1366px)');

  // The book art (in art pixels): 270 x 181 per frame, with a writable
  // area of 115 x 141 on each page.
  const ART_W = 270;
  const ART_H = 181;
  const ART_TOP = 16;            // empty rows above the resting book (used mid-turn)
  const VIS_H = ART_H - ART_TOP; // the resting book's height
  const RATIO = 115 / 141;       // page width ÷ height
  const PAGE_H = 100 / RATIO;    // page height in cqw
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
  // Photos may have no date (""): then these give "" and it's left out.
  const longDate = (p) => (p.date ? `${MONTHS[+p.date.slice(5, 7) - 1]} ${p.date.slice(0, 4)}` : '');
  const shortDate = (p) => (p.date ? `${MONTHS[+p.date.slice(5, 7) - 1].slice(0, 3)} ${+p.date.slice(8, 10)}` : '');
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
  // Stickers and the squiggle under chapter titles. Off for now, to give
  // the photos more room; set to true to bring them back.
  const DECOR = false;
  // Words in the book: the Contents page, chapter titles, photo captions
  // and page numbers. Off for now, so the pages are photos only (the photo
  // viewer still shows each photo's title, date and place).
  const TEXT = false;
  const CAP = TEXT ? 7 : 1.6;   // bottom edge of each print (same as the sides without captions)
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
    const w = ratio > 1.15 ? 52 : ratio < 0.87 ? 37 : 44;
    return { w, h: (w - 3.2) / ratio + 1.6 + CAP };   // print border + bottom strip
  };

  // Lay photos down each page in a loose zigzag. A new chapter starts
  // partway down a page when there's room for its heading and first photo;
  // otherwise it (or the next photo) starts a fresh page. Max three photos.
  const HEAD_H = DECOR ? 22 : 18;
  const BOTTOM = PAGE_H - 8;
  const EDGE = 5;   // side margin
  const pages = TEXT ? [{ type: 'contents' }] : [];
  let page = null;
  let n = 0;   // running photo count, for variety

  const newPage = () => {
    page = { type: 'photos', items: [], heads: [], prev: null, cursor: 6, bottom: 6, flip: pages.length % 2 };
    pages.push(page);
  };

  // Photos only (TEXT off): at least MIN_PER_PAGE photos on every page, in
  // a loose two-column grid. Pages come in pairs; any extra photos are
  // shared out so some pages hold one or two more.
  const MIN_PER_PAGE = 4;
  const SHUFFLE = false;
  function gridPages() {
    // Each chapter (a "chapter" in captions.json, e.g. Portraits, Wedding)
    // starts on a fresh page and gets as many pages as it can fill with at
    // least MIN_PER_PAGE photos; extras are shared out across its pages.
    const counts = chapters.map((c) => Math.max(1, Math.floor(c.photos.length / MIN_PER_PAGE)));
    // The book needs an even number of pages: take one from a chapter that
    // can spare it without crowding (six photos a page at most); otherwise
    // a blank page closes the book.
    if (counts.reduce((t, c) => t + c, 0) % 2) {
      const spare = counts.findIndex((c, i) => c > 1 && chapters[i].photos.length / (c - 1) <= 6);
      if (spare >= 0) counts[spare] -= 1;
    }
    const per = [];
    chapters.forEach((c, i) => {
      const n = c.photos.length;
      const k = counts[i];
      for (let j = 0; j < k; j++) per.push(Math.floor(n / k) + (j < n % k ? 1 : 0));
    });
    // Justified rows: each row's prints span the page width at their own
    // proportions. Try every way to split the page's photos into rows (in
    // order, one to three per row) and keep the one that covers the most
    // of the page.
    const GAP = 3;        // between prints
    const SIDE = 4;       // page margin left and right
    const TOP = 3.5;      // page margin top and bottom
    const B = 3.2;        // white border, both sides together
    const Wa = 100 - SIDE * 2;
    const Ha = PAGE_H - TOP * 2;

    const splits = (k) => {
      if (!k) return [[]];
      const out = [];
      for (let n = 1; n <= Math.min(3, k); n++) splits(k - n).forEach((rest) => out.push([n, ...rest]));
      return out;
    };

    const permutations = (list) => (list.length <= 1 ? [list]
      : list.flatMap((p, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [p, ...rest])));

    function arrange(list) {
      let best = null;
      splits(list.length).forEach((rows) => {
        let i = 0;
        const plan = rows.map((n) => {
          const ps = list.slice(i, i + n);
          i += n;
          const sum = ps.reduce((t, p) => t + p.w / p.h, 0);
          return { ps, sum, h: (Wa - B * n - GAP * (n - 1)) / sum };   // image height at full width
        });
        const fullH = plan.reduce((t, r) => t + r.h + B, 0) + GAP * (plan.length - 1);
        // Too tall? Shrink every row by the same amount (rows then get narrower).
        const s = Math.min(1, (Ha - B * plan.length - GAP * (plan.length - 1)) / plan.reduce((t, r) => t + r.h, 0));
        const area = plan.reduce((t, r) => t + r.sum * (r.h * s) ** 2, 0);
        // Prefer layouts that fill the page AND keep the photos similar in
        // size, so no photo ends up a tiny thumbnail beside a giant one.
        const sizes = plan.flatMap((r) => r.ps.map((p) => (p.w / p.h) * (r.h * s) ** 2));
        const score = area * (Math.min(...sizes) / Math.max(...sizes)) ** 0.35;
        if (!best || score > best.score) best = { plan, s, area, score, fullH };
      });
      return best;
    }

    let at = 0;
    per.forEach((k) => {
      const pg = { type: 'photos', items: [], heads: [] };
      // Photos keep the order set in captions.json (set SHUFFLE to true to
      // let a page reorder its photos for a tighter fit instead).
      const group = photos.slice(at, at + k);
      const orders = SHUFFLE && k <= 6 ? permutations(group) : [group];
      const { plan, s } = orders.map(arrange).reduce((x, y) => (y.score > x.score ? y : x));
      const usedH = plan.reduce((t, r) => t + r.h * s + B, 0) + GAP * (plan.length - 1);
      let y = TOP + (Ha - usedH) / 2;
      plan.forEach((row) => {
        const h = row.h * s;
        const rowW = row.sum * h + B * row.ps.length + GAP * (row.ps.length - 1);
        let x = SIDE + (Wa - rowW) / 2;
        row.ps.forEach((p) => {
          const w = (p.w / p.h) * h + B;
          pg.items.push({ p, w, h: h + B, x, y, tilt: TILTS[n % TILTS.length] * 0.5 });
          x += w + GAP;
          n += 1;
        });
        y += h + B + GAP;
      });
      at += k;
      pages.push(pg);
    });
  }

  if (!TEXT) gridPages();
  else {
    chapters.forEach((chapter) => {
      chapter.photos.forEach((p, k) => {
        const s = size(p);
        const needsHead = TEXT && k === 0;
        const spotOn = () => {
          if (needsHead) {
            const headY = page.items.length ? page.bottom + 5 : 4;
            return { headY, y: headY + HEAD_H };
          }
          const last = page.prev;
          if (!last) return { y: page.cursor };
          // Side by side (and flush to the edges) only when both fit across,
          // so a photo never covers the caption of the one before it.
          const besides = last.w + s.w <= 100 - EDGE * 2;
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
          last.x = last.x + last.w / 2 < 50 ? EDGE : 100 - EDGE - last.w;
        }
        const nudge = spot.flush ? 0 : (n * 5) % 7;
        const item = {
          p, ...s, y: spot.y,
          x: left ? EDGE + nudge : 100 - EDGE - s.w - nudge,
          tilt: TILTS[n % TILTS.length],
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
        it.h = (it.w - 3.2) / ratio + 1.6 + CAP;
        it.x = (100 - it.w) / 2 + (it.tilt > 0 ? 3 : -3);
        it.y = Math.max(6, (PAGE_H - it.h) / 2 - 3);
        pg.bottom = it.y + it.h;
        return;
      }
      const shift = Math.max(0, (BOTTOM - pg.bottom) / 2);
      pg.items.forEach((it) => { it.y += shift; });
      pg.bottom += shift;
    });

  }

  // Every spread has two pages.
  if (pages.length % 2) pages.push({ type: 'notes' });

  // Stickers go in open spots that don't cover a photo or heading.
  const SPOTS = [[78, 4, 13], [80, 98, 12], [6, 99, 11], [5, 4, 12], [83, 56, 10], [4, 60, 10], [44, 103, 10], [72, 28, 11], [42, 3, 10]];
  const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  pages.forEach((page, i) => {
    if (!DECOR || (page.type !== 'photos' && page.type !== 'notes')) return;
    const taken = (page.items || []).map((it) => ({ x: it.x - 2, y: it.y - 4, w: it.w + 4, h: it.h + 6 }));
    (page.heads || []).forEach((hd) => taken.push({ x: 3, y: hd.y - 2, w: 94, h: HEAD_H }));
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
    if (!page) return '';
    let html = '';
    if (page.type === 'contents') {
      html = `<div class="sb-contents"><h2>Contents</h2><ol>${chapters.map((c) =>
        `<li><button type="button" class="sb-link" data-page="${c.page}"><span>${esc(c.title)}</span><span>${c.page + 1}</span></button></li>`).join('')}</ol>
        <h3>By Color</h3><ul class="sb-swatches">${[...photos].sort((a, b) => a.hue - b.hue).map((p) =>
        `<li><button type="button" class="sb-swatch" data-photo="${esc(p.id)}" style="--swatch:${p.colors[0]}" aria-label="${esc(p.title)}, page ${pageOf.get(p.id) + 1}"></button></li>`).join('')}</ul></div>`;
    } else if (page.type === 'notes') {
      html = TEXT ? '<p class="sb-notes">More pages soon.</p>' : '';
    } else {
      page.heads.forEach((hd) => {
        html += `<header class="sb-head" style="top:${hd.y}cqw"><h2>${esc(hd.chapter.title)}</h2><p>${esc(hd.chapter.dates)}</p>${DECOR ? squiggle : ''}</header>`;
      });
      page.items.forEach((it) => {
        const p = it.p;
        const label = `${[p.title, longDate(p), p.place].filter(Boolean).join(', ')}. Open photo.`;
        html += `<button type="button" class="sb-photo" data-photo="${esc(p.id)}" aria-label="${esc(label)}"
          style="left:${it.x}cqw;top:${it.y}cqw;width:${it.w}cqw;--tilt:${it.tilt}deg;--swatch:${p.colors[0]}">
          <img src="${esc(p.thumb)}" alt="" width="${p.w}" height="${p.h}" decoding="async" draggable="false">
          ${TEXT ? `<span class="sb-cap">${esc(p.place || p.title)} · ${esc(shortDate(p))}</span>` : ''}
        </button>`;
      });
    }
    (page.stickers || []).forEach((s, k) => {
      html += `<span class="sb-sticker" style="left:${s.x}cqw;top:${s.y}cqw;width:${s.w}cqw;--tilt:${(k % 2 ? 8 : -10) + i}deg">${stickerSvg(s.name)}</span>`;
    });
    if (TEXT) html += `<span class="sb-folio" aria-hidden="true">${i + 1}</span>`;
    return html;
  }

  let suppressClick = false;
  let hold = null;

  /* ---------- 2. The book ---------- */
  const TOTAL = pages.length;
  const SPREADS = TOTAL / 2;
  const FRAME_MS = 62;           // time per page-turn frame
  const TURN = [1, 2, 3, 4, 5, 6, 7, 8];   // frames 2-9 of the art (0 = open book)
  let spread = 0;                // which pair of pages is open
  let half = 0;                  // phones: 0 = left page, 1 = right page
  let single = false;            // phones show one page at a time
  let busy = false;

  // Fit the book to the screen, below the navbar.
  function fit() {
    const availW = root.clientWidth;
    document.body.style.setProperty('--hdr', `${header.offsetHeight}px`);
    const availH = Math.max(260, innerHeight - header.offsetHeight - 28);
    single = phoneWidth.matches;
    const artW = single ? ART_W / 2 : ART_W;
    let s = Math.min(availW / artW, availH / VIS_H);
    // As big as fits; snap to a whole number when it's a hair away, which
    // keeps every art pixel the same size.
    if (Math.abs(Math.round(s) - s) < 0.03) s = Math.round(s);
    root.style.setProperty('--s', s);
    document.body.style.setProperty('--s', s);   // the desk's pixel size matches the book
    view.style.width = `${artW * s}px`;
    view.style.height = `${VIS_H * s}px`;
    root.dataset.layout = single ? 'single' : 'spread';
    pan(false);
  }

  function pan(animate = true) {
    bk.style.transition = animate ? '' : 'none';
    bk.style.transform = single && half ? `translateX(-${(ART_W / 2) * parseFloat(root.style.getPropertyValue('--s'))}px)` : '';
    if (!animate) { void bk.offsetWidth; bk.style.transition = ''; }
  }

  function render() {
    leftEl.innerHTML = drawPage(pages[spread * 2], spread * 2);
    rightEl.innerHTML = drawPage(pages[spread * 2 + 1], spread * 2 + 1);
    // On phones, only the page in view takes keyboard focus.
    leftEl.inert = single && half === 1;
    rightEl.inert = single && half === 0;
    refreshUi();
    // Fetch the next spread's photos early so turning feels instant.
    [pages[spread * 2 + 2], pages[spread * 2 + 3]].forEach((pg) =>
      (pg?.items || []).forEach((it) => { new Image().src = it.p.thumb; }));
  }

  function refreshUi() {
    const first = spread * 2 + 1;
    count.textContent = single ? `Page ${first + half} of ${TOTAL}` : `Pages ${first}–${first + 1} of ${TOTAL}`;
    prevBtn.disabled = spread === 0 && (!single || half === 0);
    nextBtn.disabled = spread === SPREADS - 1 && (!single || half === 1);
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Turn to another spread: hide the pages, play the frames (backwards when
  // going back), then show the new pages.
  async function turn(to, dir) {
    busy = true;
    hideLoupe();
    const quick = reduced.matches;
    if (!quick) {
      (dir > 0 ? rightEl : leftEl).classList.add('is-hidden');
      const frames = dir > 0 ? TURN : [...TURN].reverse();
      for (let k = 0; k < frames.length; k++) {
        bk.style.setProperty('--frame', frames[k]);
        // Once the turning page crosses the spine, the other page is covered too.
        if (k === 4) (dir > 0 ? leftEl : rightEl).classList.add('is-hidden');
        await wait(FRAME_MS);
      }
      bk.style.setProperty('--frame', 0);
    }
    spread = to;
    render();
    [leftEl, rightEl].forEach((el) => {
      el.classList.remove('is-hidden');
      if (!quick) { el.classList.remove('is-entering'); void el.offsetWidth; el.classList.add('is-entering'); }
    });
    busy = false;
  }

  async function next() {
    if (busy) return;
    if (single && half === 0) { half = 1; pan(); render(); return; }
    if (spread >= SPREADS - 1) return;
    if (single) { half = 0; pan(); }
    await turn(spread + 1, 1);
  }

  async function prev() {
    if (busy) return;
    if (single && half === 1) { half = 0; pan(); render(); return; }
    if (spread <= 0) return;
    if (single) { half = 1; pan(); }
    await turn(spread - 1, -1);
  }

  // Jump to a page (contents, color index, closing the viewer).
  async function goTo(pageIndex) {
    if (busy) return;
    const to = Math.floor(pageIndex / 2);
    const toHalf = pageIndex % 2;
    if (single && half !== toHalf) { half = toHalf; pan(); }
    if (to !== spread) await turn(to, to > spread ? 1 : -1);
    else render();
  }

  prevBtn.addEventListener('click', prev);
  nextBtn.addEventListener('click', next);

  // Desktop: clicking an empty part of a page turns it.
  view.addEventListener('click', (e) => {
    if (single || suppressClick || e.target.closest('button, a')) return;
    if (e.target.closest('.bk-left')) prev();
    else if (e.target.closest('.bk-right')) next();
  });

  // Contents links and the color index.
  view.addEventListener('click', async (e) => {
    const link = e.target.closest('.sb-link');
    const swatch = e.target.closest('.sb-swatch');
    if (link) {
      await goTo(+link.dataset.page);
      status.textContent = `Turned to page ${+link.dataset.page + 1}.`;
    } else if (swatch) {
      const id = swatch.dataset.photo;
      await goTo(pageOf.get(id));
      const found = view.querySelector(`.sb-photo[data-photo="${CSS.escape(id)}"]`);
      if (found) { found.classList.remove('is-found'); void found.offsetWidth; found.classList.add('is-found'); }
      status.textContent = `Turned to page ${pageOf.get(id) + 1}.`;
    }
  });

  // Arrow keys while the book is on screen; swipes on touch screens.
  let visible = false;
  new IntersectionObserver(([entry]) => { visible = entry.intersectionRatio >= 0.4; },
    { threshold: [0, 0.4, 1] }).observe(view);
  document.addEventListener('keydown', (e) => {
    if (!visible || viewer.open) return;
    if (e.target.closest?.('input, textarea, select')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
  });
  let swipeStart = null;
  view.addEventListener('touchstart', (e) => {
    swipeStart = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  view.addEventListener('touchend', (e) => {
    if (!swipeStart || hold || suppressClick) { swipeStart = null; return; }
    const t = e.changedTouches[0];
    const dx = t.clientX - swipeStart.x;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(t.clientY - swipeStart.y) * 1.4) {
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 400);
      (dx < 0 ? next : prev)();
    }
    swipeStart = null;
  }, { passive: true });

  let resizeTimer = 0;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(applyMode, 100);
  });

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

  // applyMode() runs once everything below is set up.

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
  // Listeners sit on the book in the capture phase so a held finger never
  // counts as a swipe.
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
    if (hold.on) {
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 400);
      e.stopPropagation();
    }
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
    markFound(p.id);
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
  viewer.addEventListener('close', async () => {
    const id = readingOrder[current].id;
    if (tableMode) { tableShow(id); return; }
    await goTo(pageOf.get(id));
    view.querySelector(`.sb-photo[data-photo="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  });

  /* ---------- 5. Phones: photos scattered on the desk ---------- */
  const table = document.querySelector('.tb');
  const world = table.querySelector('.tb-world');
  const hint = table.querySelector('.tb-hint');
  const countEl = table.querySelector('.tb-count');
  const DESK_PX = 3;                // pixel size of the desk wood on phones
  let tableMode = false;
  let tb = null;                    // the current layout: sizes, positions
  let pos = { x: 0, y: 0 };         // where the desk is moved to
  let glide = 0;                    // momentum animation frame

  // Photos opened in the viewer count as found (for this visit).
  const found = new Set();
  try { JSON.parse(sessionStorage.getItem('gal-found') || '[]').forEach((id) => found.add(id)); } catch (e) { /* storage off */ }
  function markFound(id) {
    found.add(id);
    try { sessionStorage.setItem('gal-found', JSON.stringify([...found])); } catch (e) { /* storage off */ }
    updateCount();
  }
  function updateCount() {
    countEl.textContent = `${[...found].filter((id) => byId.has(id)).length} / ${photos.length} Found`;
  }

  // A steady "random" number for each photo, so the scatter is the same
  // every visit (and doesn't jump around when the screen rotates).
  const rand = (n) => {
    const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
    return v - Math.floor(v);
  };

  function buildTable() {
    const vw = table.clientWidth;
    const vh = table.clientHeight;
    if (tb && tb.vw === vw && tb.vh === vh) return;   // nothing changed
    world.innerHTML = '';
    // Print size follows the narrow side, so a sideways phone isn't all photo.
    const u = Math.min(vw, vh * 0.75, 600);
    const cellW = u * 0.6;
    const cellH = u * 0.64;
    const items = [];
    const clusters = chapters.map((c) => {
      const cols = c.photos.length >= 8 ? 3 : 2;
      return { c, cols, w: cols * cellW, h: Math.ceil(c.photos.length / cols) * cellH };
    });
    // Chapters stack in two columns that lean toward the middle, with only a
    // sliver of desk between them, so the whole spread reads as one pile.
    const gap = u * 0.1;
    const margin = u * 0.16;
    const colW = [0, 1].map((k) => Math.max(...clusters.filter((_, i) => i % 2 === k).map((cl) => cl.w), 0));
    const colH = [0, 1].map((k) => clusters.filter((_, i) => i % 2 === k).reduce((t, cl, idx) => t + (idx ? gap : 0) + cl.h, 0));
    const tallest = Math.max(...colH);
    const colY = colH.map((h) => margin + (tallest - h) / 2);   // shorter column sits mid-height
    let n = 0;
    clusters.forEach((cl, i) => {
      const col = i % 2;
      // Left column hugs the middle from the left, right column from the right.
      const ox = margin + (col ? colW[0] + gap : colW[0] - cl.w);
      const oy = colY[col];
      colY[col] += cl.h + gap;
      cl.c.photos.forEach((p, k) => {
        const ratio = p.w / p.h;
        const w = (ratio >= 1 ? 0.56 : 0.4) * u;
        const h = (w - 10) / ratio + 10;
        const cx = ox + (k % cl.cols + 0.5) * cellW + (rand(n) - 0.5) * u * 0.14;
        const cy = oy + (Math.floor(k / cl.cols) + 0.5) * cellH + (rand(n + 99) - 0.5) * u * 0.12;
        const tilt = (rand(n + 7) - 0.5) * 11;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tb-photo';
        btn.dataset.photo = p.id;
        btn.setAttribute('aria-label', `${[p.title, longDate(p), p.place].filter(Boolean).join(', ')}. Open photo.`);
        btn.style.cssText = `left:${cx - w / 2}px;top:${cy - h / 2}px;width:${w}px;--tilt:${tilt.toFixed(1)}deg;--swatch:${p.colors[0]};z-index:${1 + Math.floor(rand(n + 3) * 9)}`;
        btn.innerHTML = `<img src="${esc(p.thumb)}" alt="" width="${p.w}" height="${p.h}" loading="lazy" decoding="async" draggable="false">`;
        world.append(btn);
        items.push({ id: p.id, cx, cy });
        n += 1;
      });
    });
    const worldW = margin * 2 + colW[0] + (colW[1] ? gap + colW[1] : 0);
    const worldH = margin * 2 + tallest;
    world.style.width = `${worldW}px`;
    world.style.height = `${worldH}px`;
    tb = { vw, vh, worldW, worldH, items };
    // Start in the middle of the whole pile, so photos surround you.
    tb.home = { x: (vw - worldW) / 2, y: (vh - worldH) / 2 };
    setPos(tb.home.x, tb.home.y);
  }

  // How far the desk can move: its edges may come a little way into view.
  const bounds = () => ({
    minX: Math.min(0, tb.vw - tb.worldW), maxX: 0,
    minY: Math.min(0, tb.vh - tb.worldH), maxY: 0,
  });
  const clampTo = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  function setPos(x, y) {
    const b = bounds();
    pos = { x: clampTo(x, b.minX - 60, b.maxX + 60), y: clampTo(y, b.minY - 60, b.maxY + 60) };
    world.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
  }

  function glideTo(x, y) {
    cancelAnimationFrame(glide);
    const b = bounds();
    const to = { x: clampTo(x, b.minX, b.maxX), y: clampTo(y, b.minY, b.maxY) };
    if (reduced.matches) { setPos(to.x, to.y); return; }
    const from = { ...pos };
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 420);
      const e = 1 - (1 - k) ** 3;
      setPos(from.x + (to.x - from.x) * e, from.y + (to.y - from.y) * e);
      if (k < 1) glide = requestAnimationFrame(step);
    };
    glide = requestAnimationFrame(step);
  }

  // Bring a photo into the middle of the screen and focus it.
  function tableShow(id) {
    const it = tb?.items.find((i) => i.id === id);
    if (!it) return;
    glideTo(tb.vw / 2 - it.cx, tb.vh / 2 - it.cy);
    world.querySelector(`.tb-photo[data-photo="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }

  // Dragging, with momentum, a spring back at the edges, and press-and-hold
  // for the magnifying glass.
  let drag = null;
  let lastTap = 0;
  table.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    cancelAnimationFrame(glide);
    const item = e.target.closest('.tb-photo');
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y, moved: false, loupe: false, trail: [[e.timeStamp, e.clientX, e.clientY]], item };
    if (item) {
      drag.timer = setTimeout(() => {
        if (!drag || drag.moved) return;
        drag.loupe = true;
        navigator.vibrate?.(8);
        showLoupe(item, e.clientX, e.clientY, loupe.offsetWidth * 0.55);
      }, 360);
    }
  });

  table.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.sx;
    const dy = e.clientY - drag.sy;
    if (drag.loupe) {
      const under = document.elementFromPoint(e.clientX, e.clientY)?.closest('.tb-photo') || drag.item;
      showLoupe(under, e.clientX, e.clientY, loupe.offsetWidth * 0.55);
      return;
    }
    if (!drag.moved && Math.hypot(dx, dy) > 8) {
      drag.moved = true;
      clearTimeout(drag.timer);
      table.setPointerCapture(e.pointerId);
      table.classList.add('is-dragging');
      hint.classList.add('is-gone');
    }
    if (!drag.moved) return;
    // Past the edge, the desk follows the finger only part of the way.
    const b = bounds();
    const soft = (v, lo, hi) => (v < lo ? lo + (v - lo) * 0.35 : v > hi ? hi + (v - hi) * 0.35 : v);
    setPos(soft(drag.ox + dx, b.minX, b.maxX), soft(drag.oy + dy, b.minY, b.maxY));
    drag.trail.push([e.timeStamp, e.clientX, e.clientY]);
    if (drag.trail.length > 6) drag.trail.shift();
  });

  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    clearTimeout(drag.timer);
    table.classList.remove('is-dragging');
    const d = drag;
    drag = null;
    if (d.loupe) {
      hideLoupe();
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 400);
      return;
    }
    if (!d.moved) {
      // Double-tap the open desk to go back to the start.
      if (!d.item && e.timeStamp - lastTap < 320) glideTo(tb.home.x, tb.home.y);
      lastTap = e.timeStamp;
      return;
    }
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 60);
    // Keep gliding with the finger's speed, slowing to a stop.
    const [t0, x0, y0] = d.trail[0];
    const [t1, x1, y1] = d.trail[d.trail.length - 1];
    const dt = Math.max(16, t1 - t0);
    let vx = (x1 - x0) / dt;
    let vy = (y1 - y0) / dt;
    if (reduced.matches || e.timeStamp - t1 > 80) { vx = 0; vy = 0; }
    let prev = performance.now();
    const step = (t) => {
      const ms = Math.min(40, t - prev);
      prev = t;
      const b = bounds();
      let x = pos.x + vx * ms;
      let y = pos.y + vy * ms;
      vx *= 0.95 ** (ms / 16);
      vy *= 0.95 ** (ms / 16);
      // Spring back inside the edges.
      const pull = (v, lo, hi) => (v < lo ? v + (lo - v) * 0.2 : v > hi ? v - (v - hi) * 0.2 : v);
      const px = pull(x, b.minX, b.maxX);
      const py = pull(y, b.minY, b.maxY);
      if (px !== x) vx *= 0.5;
      if (py !== y) vy *= 0.5;
      x = px; y = py;
      setPos(x, y);
      const inside = x >= b.minX - 0.5 && x <= b.maxX + 0.5 && y >= b.minY - 0.5 && y <= b.maxY + 0.5;
      if (Math.hypot(vx, vy) > 0.02 || !inside) glide = requestAnimationFrame(step);
    };
    glide = requestAnimationFrame(step);
  };
  table.addEventListener('pointerup', endDrag);
  // A mouse wheel or trackpad moves the desk too.
  table.addEventListener('wheel', (e) => {
    e.preventDefault();
    cancelAnimationFrame(glide);
    hint.classList.add('is-gone');
    const b = bounds();
    const k = e.deltaMode === 1 ? 16 : 1;
    const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
    const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
    setPos(clampTo(pos.x - dx * k, b.minX, b.maxX), clampTo(pos.y - dy * k, b.minY, b.maxY));
  }, { passive: false });
  table.addEventListener('pointercancel', endDrag);
  table.addEventListener('contextmenu', (e) => { if (e.target.closest('.tb-photo')) e.preventDefault(); });

  // Tap (or Enter on a focused photo) opens it in the viewer.
  world.addEventListener('click', (e) => {
    const item = e.target.closest('.tb-photo');
    if (!item || suppressClick) return;
    show(readingOrder.findIndex((p) => p.id === item.dataset.photo));
    viewer.showModal();
  });
  // Tabbing to a photo brings it into view.
  world.addEventListener('focusin', (e) => {
    const item = e.target.closest('.tb-photo');
    if (!item || !tb) return;
    const it = tb.items.find((i) => i.id === item.dataset.photo);
    const sx = it.cx + pos.x;
    const sy = it.cy + pos.y;
    if (sx < 0 || sx > tb.vw || sy < 0 || sy > tb.vh) glideTo(tb.vw / 2 - it.cx, tb.vh / 2 - it.cy);
  });

  /* ---------- Book or desk ---------- */
  function applyMode() {
    const phone = deskScreen.matches;
    if (phone !== tableMode) hideLoupe();
    tableMode = phone;
    root.hidden = phone;
    table.hidden = !phone;
    document.body.classList.toggle('gal-table', phone);
    document.body.style.setProperty('--hdr', `${header.offsetHeight}px`);
    if (phone) {
      document.body.style.setProperty('--s', DESK_PX);
      buildTable();
      updateCount();
    } else {
      fit();
      render();
    }
  }
  deskScreen.addEventListener('change', applyMode);
  applyMode();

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
