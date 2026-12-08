// LT-595: a picture of every design the site editor offers, rendered by the real front.
//   node shoot.js [lang=he,en] [filter]      filter: a key ("gallery-curve"), a group ("gallery-"), or a regex
// Raw viewport shots go to raw/<lang>/<key>.png (+ raw/<lang>/<key>/NNN.jpg frames for the moving
// ones) with raw/<lang>/<key>.json (height, background, crop); make.py turns them into out/.
// The list of designs is read from the dashboard's editorOptions.ts (EDITOR_OPTIONS to point elsewhere).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { FRONT, launch, open } = require('./h.cjs');
const esbuild = require(path.join(FRONT, 'node_modules/esbuild'));
const { site, props, POST_SLUG } = require('./demo.cjs');

const OPTIONS = process.env.EDITOR_OPTIONS || path.resolve(__dirname, '../../src/utils/editorOptions.ts');
// Bundled (LT-610: the options import the blog's looks), so the file's own imports come along.
const load = () => {
  const { outputFiles } = esbuild.buildSync({ entryPoints: [OPTIONS], bundle: true, format: 'cjs', platform: 'node', write: false, logLevel: 'silent' });
  const m = { exports: {} };
  new Function('module', 'exports', 'require', outputFiles[0].text)(m, m.exports, require);
  return m.exports;
};
const O = load();

const RAW = process.env.RAW_DIR ? path.resolve(process.env.RAW_DIR) : path.join(os.tmpdir(), 'lightor-design-pictures', 'raw');
const W = 1280;
const H = 800;
/** Sections are shot in a taller frame, so up to SECTION_MAX of one fits a single shot. */
const SECTION_H = 1200;
const SECTION_MAX = 1000;
const tall = (d) => ['section', 'legacy', 'card'].includes(d.kind);
const SAME = { portfolio: 'gallery', testimonials: 'quote' };

/** Every design as { key, group, value, kind, moving }. */
const designs = () => {
  const list = [];
  const seen = new Set();
  const paid = (group, value) => (O.PAID_LAYOUTS[group] || []).includes(value);
  // LT-758 (round 4): free looks whose motion is the point get a loop too (the flip, the tilt, the fan, the count).
  const looped = (group, value) => ((O.LOOPED_FREE || {})[group] || []).includes(value);
  for (const [section, def] of Object.entries(O.SECTIONS)) {
    if (!def.variants) continue;
    const group = SAME[section] || section;
    for (const value of def.variants) {
      const key = `${group}-${value}`;
      if (seen.has(key)) continue;
      seen.add(key);
      // LT-758 (round 3): the notice line is a thin strip: shot round its words, at the page's top.
      const kind = group === 'hero' ? 'hero' : group === 'navbar' ? 'navbar' : group === 'about' ? 'legacy' : group === 'announcement' ? 'notice' : 'section';
      list.push({ key, group, value, kind, moving: paid(group, value) || paid(section, value) || looped(group, value) });
    }
  }
  for (const value of O.HERO_BACKGROUNDS) list.push({ key: `herobg-${value}`, group: 'herobg', value, kind: 'herobg', moving: O.PAID_BACKGROUNDS.includes(value) });
  for (const value of Object.keys(O.PRODUCT_CARDS)) list.push({ key: `card-${value}`, group: 'card', value, kind: 'card', moving: false });
  for (const value of O.PRODUCTS_PAGE_LAYOUTS) list.push({ key: `productsPage-${value}`, group: 'productsPage', value, kind: 'productsPage', moving: false });
  // LT-605: a product page can move by itself too (the floating stage).
  for (const value of Object.keys(O.PRODUCT_PAGE_LAYOUTS)) list.push({ key: `productPage-${value}`, group: 'productPage', value, kind: 'productPage', moving: paid('productPage', value) });
  // LT-610: the blog's page and a post's page.
  for (const value of Object.keys(O.BLOG_PAGE_LAYOUTS)) list.push({ key: `blogPage-${value}`, group: 'blogPage', value, kind: 'blogPage', moving: false });
  for (const value of Object.keys(O.POST_PAGE_LAYOUTS)) list.push({ key: `postPage-${value}`, group: 'postPage', value, kind: 'postPage', moving: false });
  // LT-758: how the opening's title moves, shot round the words; every one but the plain title has a loop
  // (the rotating line turning, the marker and the words' entrance replayed).
  for (const value of Object.keys(O.HEADLINE_MOTIONS || {})) list.push({ key: `headline-${value}`, group: 'headline', value, kind: 'headline', moving: value !== 'none' });
  return list;
};

const at = (d) => (d.kind === 'productsPage' ? '/products' : d.kind === 'productPage' ? '/products/draft-0'
  : d.kind === 'blogPage' ? '/blog' : d.kind === 'postPage' ? `/blog/${POST_SLUG}` : '/');
let seq = 0;
const block = (lang, type, variant) => ({ id: `b${++seq}`, type, ...(variant ? { variant } : {}), ...(props(lang, type) ? { props: props(lang, type) } : {}) });

const configOf = (lang, d) => {
  switch (d.kind) {
    case 'hero':
      return site(lang, { blocks: [block(lang, 'hero', d.value), block(lang, 'intro', 'plain'), block(lang, 'gallery', 'grid'), block(lang, 'contact', 'split')] });
    case 'navbar':
      return site(lang, { design: { navbarStyle: d.value }, blocks: [block(lang, 'hero', 'image-right'), block(lang, 'intro', 'plain'), block(lang, 'gallery', 'grid')] });
    case 'headline':
      // The words first (text-first): the title and its line stand high on the screen, whole in the crop.
      return site(lang, { navbar: false, design: { headlineMotion: d.value }, blocks: [block(lang, 'hero', 'text-first'), block(lang, 'intro', 'plain'), block(lang, 'gallery', 'grid'), block(lang, 'contact', 'split')] });
    case 'notice':
      // Between two sections, so the picture centres on it with the page round it.
      return site(lang, { navbar: false, blocks: [block(lang, 'intro', 'plain'), block(lang, 'announcement', d.value), block(lang, 'gallery', 'grid')] });
    case 'herobg': {
      const decor = O.DECOR_BACKGROUNDS.includes(d.value);
      return site(lang, { bgType: decor ? 'fog' : d.value, design: { decor: decor ? d.value : 'none' }, blocks: [block(lang, 'hero', 'centered'), block(lang, 'intro', 'plain'), block(lang, 'gallery', 'grid')] });
    }
    case 'legacy':
      return site(lang, { navbar: false, legacy: ['about'], design: { aboutLayout: d.value } });
    case 'card':
      return site(lang, { navbar: false, design: { productCard: d.value }, blocks: [block(lang, 'products', 'well')] });
    case 'productsPage':
      return site(lang, { design: { productsPageLayout: d.value }, blocks: [block(lang, 'hero', 'image-right'), block(lang, 'products', 'well'), block(lang, 'footer', 'columns')] });
    case 'productPage':
      return site(lang, { design: { productPageLayout: d.value }, blocks: [block(lang, 'hero', 'image-right'), block(lang, 'products', 'well'), block(lang, 'footer', 'columns')] });
    case 'blogPage':
      return site(lang, { blog: true, design: { blogLayout: d.value }, blocks: [block(lang, 'hero', 'image-right'), block(lang, 'blog', 'latest'), block(lang, 'footer', 'columns')] });
    case 'postPage':
      return site(lang, { blog: true, post: true, design: { postLayout: d.value }, blocks: [block(lang, 'hero', 'image-right'), block(lang, 'blog', 'latest'), block(lang, 'footer', 'columns')] });
    default:
      if (CURTAINS.includes(d.key)) return site(lang, { navbar: false, blocks: [block(lang, 'contact', 'split'), block(lang, d.group, d.value)] });
      return site(lang, { navbar: false, blog: d.group === 'blog', blocks: [block(lang, d.group, d.value)] });
  }
};

/** Wait for the pictures and fonts in the frame, at most `ms`. */
const settle = async (h, ms = 7000) => {
  await h.frame.evaluate(async (limit) => {
    const end = Date.now() + limit;
    await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 3000))]);
    while (Date.now() < end) {
      const imgs = [...document.querySelectorAll('img')].filter((i) => {
        const r = i.getBoundingClientRect();
        return r.bottom > 0 && r.top < window.innerHeight && r.width > 0;
      });
      if (imgs.every((i) => i.complete)) break;
      await new Promise((r) => setTimeout(r, 150));
    }
  }, ms);
};

/** The section under test: its height and background, in the frame. */
const measure = (h) => h.frame.evaluate(() => {
  const main = document.querySelector('main');
  const el = main && main.firstElementChild;
  if (!el) return { missing: true };
  const bgOf = (n) => {
    for (let x = n; x; x = x.parentElement) {
      const c = getComputedStyle(x).backgroundColor;
      if (c && !/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c;
    }
    return 'rgb(255, 255, 255)';
  };
  const r = main.getBoundingClientRect();
  return { height: Math.round(r.height), top: Math.round(r.top), bg: bgOf(el), tag: el.tagName, id: el.id || null, testids: [...new Set([...el.querySelectorAll('[data-testid]')].map((n) => n.getAttribute('data-testid')))].slice(0, 5) };
});

/** The first two product cards, grown to 16:10 within the viewport. */
const cardCrop = async (h, value) => {
  const boxes = await h.frame.evaluate(() => [...document.querySelectorAll('[data-testid="products-well"] > li')].slice(0, 2).map((li) => {
    const r = li.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }));
  if (!boxes.length) return null;
  if (value === 'reveal') {
    const b = boxes[0];
    await h.page.mouse.move(b.x + b.w / 2, b.y + b.h / 2);
    await h.page.waitForTimeout(900);
  }
  const x0 = Math.min(...boxes.map((b) => b.x)), y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w)), y1 = Math.max(...boxes.map((b) => b.y + b.h));
  const pad = 28;
  let w = Math.max(x1 - x0 + 2 * pad, (y1 - y0 + 2 * pad) * 1.6);
  let hh = w / 1.6;
  w = Math.min(w, W); hh = w / 1.6;
  let x = (x0 + x1) / 2 - w / 2, y = (y0 + y1) / 2 - hh / 2;
  x = Math.max(0, Math.min(W - w, x)); y = Math.max(0, Math.min(SECTION_H - hh, y));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(hh) };
};

/** LT-758: the opening's words (the title and the rotating line under it), grown to 16:10 within the viewport. */
const wordsCrop = async (h) => {
  const r = await h.frame.evaluate(() => {
    const boxes = [document.querySelector('#home h1'), document.querySelector('#home [data-testid="headline-rotate"]')]
      .filter(Boolean).map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0);
    if (!boxes.length) return null;
    return { x0: Math.min(...boxes.map((b) => b.left)), y0: Math.min(...boxes.map((b) => b.top)), x1: Math.max(...boxes.map((b) => b.right)), y1: Math.max(...boxes.map((b) => b.bottom)) };
  });
  if (!r) return null;
  const pad = 56;
  let w = Math.max(r.x1 - r.x0 + 2 * pad, (r.y1 - r.y0 + 2 * pad) * 1.6);
  w = Math.min(w, W);
  const hh = w / 1.6;
  let x = (r.x0 + r.x1) / 2 - w / 2, y = (r.y0 + r.y1) / 2 - hh / 2;
  x = Math.max(0, Math.min(W - w, x)); y = Math.max(0, Math.min(H - hh, y));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(hh) };
};

/** LT-758 (round 3): the notice line's words (its strip, else its pill), grown to 16:10 within the viewport. */
const noticeCrop = async (h) => {
  const r = await h.frame.evaluate(() => {
    // The shining notice's pill, else the plain strip's words themselves (its line runs the page's width).
    const pill = document.querySelector('[data-testid="announcement-shine"] .inline-flex');
    const words = document.querySelector('main section.bg-light-text p');
    let b = null;
    if (pill) b = pill.getBoundingClientRect();
    else if (words) {
      const range = document.createRange();
      range.selectNodeContents(words);
      b = range.getBoundingClientRect();
    }
    if (!b || !b.width) return null;
    return { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom };
  });
  if (!r) return null;
  const pad = 36;
  let w = Math.max(r.x1 - r.x0 + 2 * pad, (r.y1 - r.y0 + 2 * pad) * 1.6);
  w = Math.min(w, W);
  const hh = w / 1.6;
  let x = (r.x0 + r.x1) / 2 - w / 2, y = (r.y0 + r.y1) / 2 - hh / 2;
  x = Math.max(0, Math.min(W - w, x)); y = Math.max(0, Math.min(H - hh, y));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(hh) };
};

/** LT-758 (round 3): the notice line in the middle of the screen (it stands under the introduction). */
const toNotice = (h) => h.frame.evaluate(() => {
  const el = document.querySelector('[data-testid="announcement-shine"], main section.bg-light-text');
  if (el) window.scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + window.scrollY - window.innerHeight / 2 + el.offsetHeight / 2), behavior: 'instant' });
});

const EXTRA_WAIT = { 'contact-bubbles': 9000 };

const SCROLL_HEROES = ['parallax', 'expand'];
// LT-744: a section that moves by the scroll (the dealt highlights): its still picture is its cards dealt,
// its loop the dealing, filmed by scrolling through the section.
const SCROLL_SECTIONS = ['features-deal'];
// LT-744: the footer the page slides up off: filmed under a section, the page scrolling off it; its still
// picture is the footer uncovered at the page's end.
const CURTAINS = ['footer-curtain'];
const curtainOf = (h) => h.frame.evaluate(() => {
  const foot = document.querySelector('[data-testid="footer-curtain"] footer');
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return { h: foot ? foot.offsetHeight : 0, max, bg: foot ? getComputedStyle(foot).backgroundColor : 'rgb(0, 0, 0)', on: !!document.querySelector('[data-curtain]') };
});
const sectionRange = (h) => h.frame.evaluate(() => {
  const el = document.querySelector('main').firstElementChild;
  return Math.max(0, Math.round(el.getBoundingClientRect().height - window.innerHeight));
});

const swatch = (n) => async (h) => {
  const all = await h.frame.$$('.lt-stage-swatch');
  if (all[n]) await all[n].click();
};
// LT-758: the floating pictures follow the mouse, each by its depth: the loop sweeps the mouse across the hero.
const sweep = (x, y) => async (h) => { await h.page.mouse.move(x, y, { steps: 14 }); };
// LT-758 (round 4): the mouse at a point of the n-th card or tile (fractions of its box), as a visitor points at it.
const pointAt = (sel, n, fx = 0.5, fy = 0.5, steps = 10) => async (h) => {
  const b = await h.frame.evaluate(({ s, i }) => {
    const el = document.querySelectorAll(s)[i];
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }, { s: sel, i: n });
  if (b) await h.page.mouse.move(b.x + b.w * fx, b.y + b.h * fy, { steps });
};
const FLIP = '.lt-flip-card';
const TILE = '[data-tilt]';
const FAN = '.lt-fan-card';
const ACTS = {
  'productPage-stage': [{ at: 500, run: swatch(1) }, { at: 1900, run: swatch(2) }],
  'hero-floating': [{ at: 0, run: sweep(1180, 640) }, { at: 1500, run: sweep(100, 160) }, { at: 3000, run: sweep(640, 400) }],
  // LT-758 (round 4): the cards turn over one after another as the mouse passes over them.
  'features-flip': [{ at: 0, run: pointAt(FLIP, 0) }, { at: 1200, run: pointAt(FLIP, 1) }, { at: 2400, run: pointAt(FLIP, 2) }, { at: 3600, run: async (h) => { await h.page.mouse.move(640, 1150, { steps: 6 }); } }],
  // The mouse crossing the first two tiles (the picture's crop), corner to corner: each tilts toward it and
  // settles as it leaves.
  'features-tilt': [{ at: 0, run: pointAt(TILE, 0, 0.12, 0.12, 14) }, { at: 800, run: pointAt(TILE, 0, 0.9, 0.88, 14) }, { at: 1600, run: pointAt(TILE, 1, 0.12, 0.88, 14) }, { at: 2400, run: pointAt(TILE, 1, 0.9, 0.12, 14) }, { at: 3300, run: async (h) => { await h.page.mouse.move(640, 1150, { steps: 8 }); } }],
  // After the pictures pop in, the mouse points at one and another: each stands straight in front, its words beside.
  'features-fan': [{ at: 1500, run: pointAt(FAN, 2) }, { at: 2500, run: pointAt(FAN, 3) }, { at: 3300, run: pointAt(FAN, 1) }],
};
/** LT-758 (round 4): what the still picture shows of a look that answers a pointer: a card turned over, a tile tilted. */
const BEFORE_STILL = {
  'features-flip': [pointAt(FLIP, 1)],
  'features-tilt': [pointAt(TILE, 1, 0.88, 0.12)],
};
/** LT-758 (round 4): a few degrees of tilt are lost at the picture's size: it is shot round the first two tiles. */
const tilesCrop = async (h) => {
  const boxes = await h.frame.evaluate((sel) => [...document.querySelectorAll(sel)].slice(0, 2).map((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  }), TILE);
  if (!boxes.length) return null;
  const x0 = Math.min(...boxes.map((b) => b.x)), y0 = Math.min(...boxes.map((b) => b.y));
  const x1 = Math.max(...boxes.map((b) => b.x + b.w)), y1 = Math.max(...boxes.map((b) => b.y + b.h));
  const pad = 40;
  let w = Math.max(x1 - x0 + 2 * pad, (y1 - y0 + 2 * pad) * 1.6);
  w = Math.min(w, W);
  const hh = w / 1.6;
  let x = (x0 + x1) / 2 - w / 2, y = (y0 + y1) / 2 - hh / 2;
  x = Math.max(0, Math.min(W - w, x)); y = Math.max(0, Math.min(SECTION_H - hh, y));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(hh) };
};
/** LT-758 (round 4): an entrance that plays once, filmed from its start (the section drawn afresh: new block ids). */
const REPLAY = ['features-fan', 'stats-count'];
/** LT-758: filmed in real time for longer (the rotating line: two turns). */
// LT-758 (round 3): the notice's shine sweeps once every 5.6 s: one whole turn.
// LT-758 (round 4): the flip and tilt loops as long as their mouse's path, the fan's as its pop-in and pointing.
const LONG = { 'headline-rotate': 5600, 'announcement-shine': 5600, 'features-flip': 4600, 'features-tilt': 4300, 'features-fan': 4200, 'stats-count': 3600 };
/** Time-lapses: how long to film for the usual number of frames. */
// LT-758: the flowing lines drift over 20 to 35 s: filmed over 12 s; the floating pictures' loop as long as its sweep.
const LAPSE = { 'hero-mesh': 9600, 'herobg-paths': 12000, 'hero-floating': 4400 };

const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/** Frames of a moving design: time-based, or by scrolling for the scroll heroes. */
const frames = async (h, d, dir, clip) => {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const shots = [];
  const snap = async () => {
    const file = path.join(dir, `${String(shots.length).padStart(3, '0')}.jpg`);
    await h.page.screenshot({ path: file, type: 'jpeg', quality: 88, clip });
    shots.push({ file: path.basename(file), t: Date.now() });
  };
  // LT-605: the live-colours hero moves by itself, not by the scroll.
  if (d.kind === 'hero' && SCROLL_HEROES.includes(d.value)) {
    // Scroll-driven: down through the hero, a breath, back up, a breath.
    const room = await h.frame.evaluate(() => {
      const el = document.querySelector('main').firstElementChild;
      return Math.round(el.getBoundingClientRect().height);
    });
    const range = Math.max(420, Math.min(room - 800 > 200 ? room - 800 : 640, 900));
    const steps = 16;
    const path_ = [...Array(steps + 1).keys()].map((i) => ease(i / steps) * range);
    const seqY = [...path_, range, range, ...[...path_].reverse(), 0, 0];
    for (const y of seqY) {
      await h.frame.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), Math.round(y));
      await h.page.waitForTimeout(110);
      await snap();
    }
    return { mode: 'scroll', range, shots, fixedMs: 85 };
  }
  if (CURTAINS.includes(d.key)) {
    // The page slides up off the footer, a breath on it uncovered, then the page comes back over it.
    const c = await curtainOf(h);
    const from = Math.max(0, c.max - c.h);
    const steps = 18;
    const up = [...Array(steps + 1).keys()].map((i) => from + ease(i / steps) * (c.max - from));
    const seqY = [...up, c.max, c.max, c.max, c.max, ...[...up].reverse(), from, from];
    for (const y of seqY) {
      await h.frame.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), Math.round(y));
      await h.page.waitForTimeout(110);
      await snap();
    }
    return { mode: 'scroll', range: c.max - from, shots, fixedMs: 95 };
  }
  if (SCROLL_SECTIONS.includes(d.key)) {
    // Down through the section as the cards are dealt, a breath on the dealt grid, then back up.
    const range = await sectionRange(h);
    const steps = 22;
    const down = [...Array(steps + 1).keys()].map((i) => (i / steps) * range);
    const seqY = [...down, range, range, range, ...[...down].reverse().filter((_, i) => i % 2 === 0), 0, 0];
    for (const y of seqY) {
      await h.frame.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), Math.round(y));
      await h.page.waitForTimeout(160);
      await snap();
    }
    return { mode: 'scroll', range, shots, fixedMs: 110 };
  }
  // LT-605: a design that answers a tap shows it in its loop (the stage takes on a colour, then another).
  const acts = ACTS[d.key] ? [...ACTS[d.key]] : [];
  // A field that drifts slowly is filmed as a time-lapse: as many frames over a longer time, played at the usual pace.
  const span = LAPSE[d.key] || LONG[d.key] || 3200;
  const gap = LAPSE[d.key] ? (90 * span) / 3200 : 90;
  const start = Date.now();
  const end = start + span;
  while (Date.now() < end) {
    const t = Date.now();
    while (acts.length && t - start >= acts[0].at) await acts.shift().run(h);
    await snap();
    const spent = Date.now() - t;
    if (spent < gap) await h.page.waitForTimeout(gap - spent);
  }
  return { mode: 'time', shots, ...(LAPSE[d.key] ? { fixedMs: 90 } : {}) };
};

const shootOne = async (h, lang, d, out) => {
  const cfg = configOf(lang, d);
  h.errors.length = 0;
  await h.show(cfg, 700);
  await settle(h);
  await h.page.waitForTimeout(d.moving ? 2600 : 2200);
  // The contact bubbles start one after another over 10 s: wait until most are rising.
  if (EXTRA_WAIT[d.key]) await h.page.waitForTimeout(EXTRA_WAIT[d.key]);
  const meta = { key: d.key, lang, kind: d.kind, moving: d.moving, at: at(d) };
  if (tall(d)) Object.assign(meta, await measure(h));
  // LT-744: the dealt highlights' picture is their cards dealt (the section's end), seen in its pinned screen.
  if (SCROLL_SECTIONS.includes(d.key)) {
    await h.frame.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), await sectionRange(h));
    await h.page.waitForTimeout(1600);
    meta.height = Math.min(meta.height || SECTION_H, SECTION_H);
  }
  for (const act of BEFORE_STILL[d.key] || []) await act(h);
  if (BEFORE_STILL[d.key]) await h.page.waitForTimeout(900);
  if (d.kind === 'card') meta.crop = await cardCrop(h, d.value);
  if (d.key === 'features-tilt') meta.crop = await tilesCrop(h);
  if (d.kind === 'headline') meta.crop = await wordsCrop(h);
  if (d.kind === 'notice') {
    await toNotice(h);
    await h.page.waitForTimeout(700);
    meta.crop = await noticeCrop(h);
  }
  // What the picture is made of: the page's first screen, the section (up to SECTION_MAX), or the cards.
  meta.clip = (d.kind === 'card' || d.kind === 'headline' || d.kind === 'notice' || d.key === 'features-tilt') && meta.crop ? { x: meta.crop.x, y: meta.crop.y, width: meta.crop.w, height: meta.crop.h }
    : tall(d) ? { x: 0, y: 0, width: W, height: Math.max(1, Math.min(meta.height || H, SECTION_MAX)) }
    : { x: 0, y: 0, width: W, height: H };
  // LT-744: the pinned screen whole (its cards stand in its middle).
  if (SCROLL_SECTIONS.includes(d.key)) meta.clip = { x: 0, y: 0, width: W, height: SECTION_H };
  // LT-744: the footer at the foot of the screen, uncovered at the page's end.
  if (CURTAINS.includes(d.key)) {
    const c = await curtainOf(h);
    await h.frame.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), c.max);
    await h.page.waitForTimeout(900);
    Object.assign(meta, { height: c.h, bg: c.bg, curtain: c.on });
    meta.clip = { x: 0, y: SECTION_H - c.h, width: W, height: c.h };
  }
  await h.page.screenshot({ path: path.join(out, `${d.key}.png`), clip: meta.clip });
  // LT-758: an entrance that plays once is filmed from its start: the opening drawn afresh (new block ids).
  if (d.kind === 'headline' && d.moving && d.value !== 'rotate') await h.show(configOf(lang, d), 40);
  if (REPLAY.includes(d.key)) {
    await h.page.mouse.move(2, 2);
    await h.show(configOf(lang, d), 40);
  }
  if (d.moving) meta.anim = await frames(h, d, path.join(out, d.key), meta.clip);
  meta.errors = h.errors.slice(0, 3);
  fs.writeFileSync(path.join(out, `${d.key}.json`), JSON.stringify(meta, null, 1));
  return meta;
};

(async () => {
  const langs = (process.argv[2] || 'he,en').split(',');
  const filter = process.argv[3];
  const match = (k) => !filter || k === filter || k.startsWith(filter) || new RegExp(filter).test(k);
  const all = designs().filter((d) => match(d.key));
  console.log(`${all.length} designs x ${langs.length} languages`);
  const browser = await launch();
  for (const lang of langs) {
    const out = path.join(RAW, lang);
    fs.mkdirSync(out, { recursive: true });
    // One framed page per address; a page is reused for its designs (each block a fresh id remounts).
    const pages = {};
    for (const d of all) {
      // A page without blocks keeps its sections mounted from one config to the next, and an entrance that
      // already ran never runs for the new layout's parts: those (and the products' own pages) get a fresh page.
      const fresh = ['legacy', 'productsPage', 'productPage', 'blogPage', 'postPage'].includes(d.kind);
      const where = `${at(d)}|${tall(d) ? SECTION_H : H}${fresh ? `|${d.key}` : ''}`;
      if (!pages[where]) pages[where] = await open(browser, { width: W, height: tall(d) ? SECTION_H : H, at: at(d), reducedMotion: process.env.REDUCED ? 'reduce' : 'no-preference' });
      let meta;
      try {
        meta = await shootOne(pages[where], lang, d, out);
      } catch (e) {
        meta = { key: d.key, failed: String(e).slice(0, 300) };
        fs.writeFileSync(path.join(out, `${d.key}.json`), JSON.stringify(meta, null, 1));
        // A broken page is replaced for the next design.
        await pages[where].ctx.close().catch(() => {});
        delete pages[where];
      }
      if (fresh && pages[where]) { await pages[where].ctx.close().catch(() => {}); delete pages[where]; }
      console.log(lang, d.key, meta.failed ? `FAILED ${meta.failed}` : `h=${meta.height ?? '-'} ${meta.testids ? meta.testids.join(',') : ''} ${meta.anim ? `frames=${meta.anim.shots.length}` : ''} ${meta.errors && meta.errors.length ? 'ERR ' + meta.errors[0] : ''}`);
    }
    for (const p of Object.values(pages)) await p.ctx.close().catch(() => {});
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });

module.exports = { designs };
