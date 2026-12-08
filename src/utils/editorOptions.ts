/**
 * LT-249 — the design choices the site editor offers. The values are the
 * server's enums (lightor-back webConfigModel designSchema) and the block
 * variants the public site draws (lightor-front ComposedPage); the names are
 * here rather than in the locale files because they are design vocabulary
 * offered in Hebrew and English (other UI languages read the English).
 */

import { blogLooksOf } from './blogLooks';
import { blockById, blockOfType, getAt } from './editorPaths';

export type Lang = 'he' | 'en';
type Named = Record<string, { he: string; en: string }>;

export const optionLabel = (names: Named, value: string, lang: string): string => {
  const entry = names[value];
  if (!entry) return value;
  return lang === 'he' ? entry.he : entry.en;
};

/**
 * LT-605: a look whose value another section already names differently ('wall'
 * is the highlights' typographic wall and the products' wall of shelves; LT-758:
 * 'floating' the navbar's and the hero's).
 */
const OWN_NAMES: Record<string, Named> = {
  products: { wall: { he: 'קיר מדפים', en: 'Wall of shelves' } },
  // LT-758: the site's own pictures floating at three depths round the words ('floating' is also the navbar's "צף").
  hero: { floating: { he: 'תמונות מרחפות', en: 'Floating pictures' } },
  // LT-758 (round 3): the notice line as it always was, and with a shine sweeping across its words (Erel's pick).
  announcement: {
    plain: { he: 'פס מודגש', en: 'Bold strip' },
    shine: { he: 'הודעה עם ברק', en: 'Shining notice' },
  },
  // LT-758 (round 4): the highlights' pictures fanned ('fan' is also the opening's "מניפת תמונות" / "Fanned pictures").
  features: { fan: { he: 'תמונות במניפה', en: 'Fanned cards' } },
  // LT-758 (round 4): the figures counting up (Erel's pick). LT-765 (Erel: "a completely new design"): the first
  // look, still 'band', is now the figures in one card split by thin lines; 'cards' the figures as colour cards.
  stats: {
    band: { he: 'מספרים בכרטיס', en: 'Numbers in a card' },
    cards: { he: 'כרטיסים צבעוניים', en: 'Colour cards' },
    count: { he: 'מספרים שסופרים', en: 'Counting numbers' },
  },
  // LT-610: the blog's section on the home page (Erel's pastes).
  blog: {
    latest: { he: 'הפוסטים האחרונים', en: 'Latest posts' },
    article: { he: 'כרטיסי מאמר רחבים', en: 'Wide article cards' },
    carousel: { he: 'קרוסלה מעוצבת', en: 'Designed carousel' },
  },
};
export const sectionLabel = (section: string, value: string, lang: string): string =>
  optionLabel(OWN_NAMES[section]?.[value] ? OWN_NAMES[section] : LAYOUTS, value, lang);

export const PRESETS: Named = {
  luxe: { he: 'יוקרתי', en: 'Luxe' },
  editorial: { he: 'מגזיני', en: 'Editorial' },
  boldStartup: { he: 'נועז', en: 'Bold' },
  corporate: { he: 'עסקי', en: 'Corporate' },
  playful: { he: 'שובב', en: 'Playful' },
  minimal: { he: 'מינימליסטי', en: 'Minimal' },
  warmOrganic: { he: 'חם וטבעי', en: 'Warm organic' },
  brutalist: { he: 'גולמי', en: 'Brutalist' },
  boutique: { he: 'בוטיק', en: 'Boutique' },
  bistro: { he: 'ביסטרו', en: 'Bistro' },
  industrial: { he: 'תעשייתי', en: 'Industrial' },
  atelier: { he: 'סטודיו', en: 'Atelier' },
  serene: { he: 'רגוע', en: 'Serene' },
  electric: { he: 'חשמלי', en: 'Electric' },
  underground: { he: 'אנדרגראונד', en: 'Underground' },
  festive: { he: 'חגיגי', en: 'Festive' },
  crisp: { he: 'נקי וחד', en: 'Crisp' },
  gallery: { he: 'גלריה', en: 'Gallery' },
  heritage: { he: 'מסורתי', en: 'Heritage' },
  earthy: { he: 'אדמתי', en: 'Earthy' },
};

/** LT-545: a product's card, and the layouts of a product's own page. */
export const PRODUCT_CARDS: Named = {
  plain: { he: 'נקי', en: 'Plain' },
  framed: { he: 'במסגרת', en: 'Framed' },
  overlay: { he: 'טקסט על התמונה', en: 'Words on the picture' },
  button: { he: 'עם כפתור', en: 'With a button' },
  // LT-588
  reveal: { he: 'פרטים שנחשפים', en: 'Details revealed' },
  options: { he: 'צבעים ומידות', en: 'Colours and sizes' },
};
export const PRODUCT_PAGE_LAYOUTS: Named = {
  side: { he: 'תמונות בצד', en: 'Pictures beside' },
  hero: { he: 'תמונה גדולה מעל', en: 'Large picture above' },
  gallery: { he: 'גלריה ופרטים צמודים', en: 'Gallery, details in view' },
  detail: { he: 'דף חנות', en: 'Shop page' },
  // LT-605
  stand: { he: 'על מדף לבן', en: 'On a white ledge' },
  stage: { he: 'במה מרחפת', en: 'Floating stage' },
};
/** LT-610: the blog's page and a post's page (Erel's pastes and the post's two). */
export const BLOG_PAGE_LAYOUTS: Named = {
  grid: { he: 'רשת כרטיסים', en: 'Grid of cards' },
  tagged: { he: 'תווית בפינה', en: 'Tagged cards' },
  glass: { he: 'כרטיסי זכוכית', en: 'Glass cards' },
};
export const POST_PAGE_LAYOUTS: Named = {
  classic: { he: 'עמודה מתחת לתמונה', en: 'A column under the picture' },
  wide: { he: 'תמונה רחבה מאחורי הכותרת', en: 'The picture wide behind the title' },
};
/** The products page's own layouts: the still ones (the moving ones suit a handful); LT-588 by category. */
export const PRODUCTS_PAGE_LAYOUTS = ['well', 'swap', 'bento', 'list', 'rows', 'shelves', 'shop', 'wall'];
/** The layouts that draw a card per product (the owner's card). */
export const CARD_LAYOUTS = ['well', 'swap', 'shop'];

export const FONTS: Named = {
  inter: { he: 'Inter', en: 'Inter' },
  raleway: { he: 'Raleway', en: 'Raleway' },
  playfair: { he: 'Playfair', en: 'Playfair' },
  montserrat: { he: 'Montserrat', en: 'Montserrat' },
  poppins: { he: 'Poppins', en: 'Poppins' },
  anton: { he: 'Anton', en: 'Anton' },
  archivo: { he: 'Archivo', en: 'Archivo' },
  cormorant: { he: 'Cormorant', en: 'Cormorant' },
  bellefair: { he: 'Bellefair', en: 'Bellefair' },
  secularone: { he: 'Secular One', en: 'Secular One' },
  varela: { he: 'Varela Round', en: 'Varela Round' },
  sora: { he: 'Sora', en: 'Sora' },
};

/**
 * LT-755 (Erel 2026-12-07): fonts the editor no longer offers. Space Mono drew
 * Hebrew as a wide-spaced typewriter face. A site saved with one is drawn by
 * the site in these faces (lightor-front), so the editor shows the same, and
 * the saved value stays until the owner picks another font.
 */
export const RETIRED_FONTS: Readonly<Record<string, { heading: string; body: string }>> = {
  spacemono: { heading: 'archivo', body: 'inter' },
};
export const shownFont = (value: string | undefined, role: 'heading' | 'body'): string | undefined =>
  value && RETIRED_FONTS[value] ? RETIRED_FONTS[value][role] : value;

export const BUTTON_STYLES: Named = {
  solid: { he: 'מלא', en: 'Solid' },
  gradient: { he: 'מעבר צבע', en: 'Gradient' },
  outline: { he: 'מסגרת', en: 'Outline' },
  ghost: { he: 'שקוף', en: 'Ghost' },
  // LT-605: festive's raised button whose letters roll and whose lines splash out.
  splash: { he: 'תלת ממד', en: '3D splash' },
  // LT-758 (round 3, Erel's picks): the colour fills it and an arrow slides in when pointed at (free);
  // a light running round its edge, and soft rings swelling out of it (both move by themselves: paid).
  arrow: { he: 'חץ שנכנס', en: 'Arrow in' },
  shimmer: { he: 'ברק', en: 'Shimmer' },
  pulse: { he: 'פועם', en: 'Pulse' },
};

/**
 * LT-758 (round 2, Erel's picks): how the opening's main title moves
 * (`design.headlineMotion`; absent = 'none'). 'rotate', a line under the title
 * turning through the site's services (else products, else highlights), moves
 * by itself: a paid design (the free plan shows the plain title). The marker
 * and the words' entrance play once: on every plan.
 */
export const HEADLINE_MOTIONS: Named = {
  none: { he: 'רגילה', en: 'Plain' },
  rotate: { he: 'מילה מתחלפת', en: 'Rotating words' },
  highlight: { he: 'מרקר', en: 'Marker' },
  wordfade: { he: 'מילה אחרי מילה', en: 'Word by word' },
};
export const PAID_HEADLINES: readonly string[] = ['rotate'];
/**
 * The heroes whose own title treatment keeps some of them away (lightor-front
 * heroes/headline.ts): the pendulum draws none (its two faces fit each headline
 * by measuring it), the fan only the rotating line (its subtitle is coloured
 * and its words already rise out of a blur). Every other hero draws all three.
 */
const OWN_TITLE_HEROES: Readonly<Record<string, readonly string[]>> = { pendulum: [], fan: ['rotate'] };
/** The title motions a hero draws, 'none' first. */
export const headlinesFor = (heroLayout: string | undefined): string[] => {
  const own = heroLayout ? OWN_TITLE_HEROES[heroLayout] : undefined;
  return Object.keys(HEADLINE_MOTIONS).filter((v) => v === 'none' || !own || own.includes(v));
};

/**
 * LT-768 (Erel 2026-12-08): the openings whose main button keeps a fill of its
 * own, and the button styles each of them does not draw (lightor-front
 * heroes/buttons.ts, PHOTO_BUTTON_HEROES): on the parallax and the opening
 * image the button stands on the photo, on the pendulum over both faces, and
 * the fan draws it solid as in its design. An outline or a bare word there is
 * drawn as the solid button, so the editor does not offer them. An opening
 * added later whose main button stands on a photo goes in both lists.
 */
export const OWN_BUTTON_HEROES: Readonly<Record<string, readonly string[]>> = {
  parallax: ['outline', 'ghost'],
  expand: ['outline', 'ghost'],
  pendulum: ['outline', 'ghost'],
  fan: ['outline', 'ghost'],
};
/** The main button's styles an opening draws, in the list's order. */
export const buttonStylesFor = (heroLayout: string | undefined): string[] => {
  const not = heroLayout && Object.prototype.hasOwnProperty.call(OWN_BUTTON_HEROES, heroLayout) ? OWN_BUTTON_HEROES[heroLayout] : [];
  return Object.keys(BUTTON_STYLES).filter((v) => !not.includes(v));
};

export const RADII: Named = {
  none: { he: 'ישרות', en: 'Square' },
  sm: { he: 'מעט מעוגלות', en: 'Slightly rounded' },
  md: { he: 'מעוגלות', en: 'Rounded' },
  lg: { he: 'מעוגלות מאוד', en: 'Very rounded' },
  xl: { he: 'רכות', en: 'Soft' },
  full: { he: 'עגולות', en: 'Round' },
};

export const CARD_STYLES: Named = {
  flat: { he: 'שטוחים', en: 'Flat' },
  elevated: { he: 'מוגבהים', en: 'Elevated' },
  glass: { he: 'זכוכית', en: 'Glass' },
  bordered: { he: 'עם מסגרת', en: 'Bordered' },
};

export const THEMES: Named = {
  light: { he: 'בהיר', en: 'Light' },
  dark: { he: 'כהה', en: 'Dark' },
};

/** Layout names across sections (a value means the same look wherever it appears). */
/**
 * The hero's animated background (LT-287) — `components.hero.bgType`, drawn by
 * the public site's Vanta effects (lightor-front Hero.tsx VANTA_IMPORTERS).
 * 'gradient', 'rings' and anything unknown render fog there, so they read as fog here.
 */
export const HERO_BACKGROUNDS = ['fog', 'clouds', 'clouds2', 'topology', 'trunk', 'birds', 'net', 'sonar', 'metal', 'paths', 'dots', 'grid', 'glow', 'diagonal'] as const;
/**
 * LT-531: these are `design.decor`, which the site draws in place of `bgType`. LT-758: the lines
 * flowing behind the words (Kokonut's background paths, paid) and four still patterns (Pattern Craft's, free).
 */
export const DECOR_BACKGROUNDS: readonly string[] = ['sonar', 'metal', 'paths', 'dots', 'grid', 'glow', 'diagonal'];
/**
 * LT-531: the heroes that draw their own backdrop; a background chip would do nothing there.
 * LT-758: the floating pictures run edge to edge over the page's own colours.
 */
export const OWN_BACKDROP_HEROES: readonly string[] = ['parallax', 'expand', 'aero', 'collage', 'slant', 'mesh', 'fan', 'pendulum', 'floating'];

/**
 * LT-570 (Erel 2026-11-03/04): the paid designs, by the section they lay out
 * (first the ten that move), and the two backdrops among them. A plan without
 * them (the free one) shows each one's section default (FREE_DEFAULTS, the
 * same as lightor-front services/paidDesigns.ts); the owner's pick is kept.
 * LT-583: the products' orbit (it turns by itself) joins them.
 */
export const PAID_LAYOUTS: Readonly<Record<string, readonly string[]>> = {
  // LT-605: the hero over a live field of colours. LT-744: the charm that swings on its cord.
  // LT-758: the pictures that float and drift by themselves.
  hero: ['parallax', 'expand', 'mesh', 'pendulum', 'floating'],
  gallery: ['clothesline', 'cascade', 'curve'],
  portfolio: ['clothesline', 'cascade', 'curve'],
  products: ['belt', 'hanger', 'coverflow', 'orbit'],
  // LT-588: the highlights that switch their pictures by themselves. LT-744: the ones dealt as the page scrolls.
  features: ['stack', 'deal'],
  // LT-591: the contact section with floating bubbles.
  contact: ['bubbles'],
  // LT-605: the product page whose product floats by itself.
  productPage: ['stage'],
  // LT-744: the footer the page slides up off, its glow and strip moving by themselves.
  footer: ['curtain'],
  // LT-758 (round 3): the notice whose words a shine sweeps across; the main button (not a section: the
  // design's buttonStyle) with a light running round its edge or rings swelling out of it.
  announcement: ['shine'],
  button: ['shimmer', 'pulse'],
};
// LT-758: the lines that flow by themselves (the still patterns are on every plan).
export const PAID_BACKGROUNDS: readonly string[] = ['sonar', 'metal', 'paths'];
/**
 * LT-758 (round 4): free looks whose motion is the point, so their pictures are loops too: the highlights
 * that turn over, tilt toward a mouse and fan their pictures, and the figures counting up (each moves only
 * when touched or pointed at, or once as it comes into view: free designs).
 */
export const LOOPED_FREE: Readonly<Record<string, readonly string[]>> = { features: ['flip', 'tilt', 'fan'], stats: ['count'] };
export const FREE_DEFAULTS: Readonly<Record<string, string>> = { hero: 'fullbleed', gallery: 'masonry', portfolio: 'masonry', products: 'well', features: 'tiles', contact: 'split', productPage: 'side', footer: 'columns', announcement: 'plain', button: 'solid' };
export const isPaidDesign = (section: string, value: unknown): boolean =>
  typeof value === 'string' && (PAID_LAYOUTS[section] ?? []).includes(value);

export const HERO_BACKGROUND_NAMES: Named = {
  fog: { he: 'ערפל', en: 'Fog' },
  clouds: { he: 'עננים', en: 'Clouds' },
  clouds2: { he: 'שמיים', en: 'Sky' },
  topology: { he: 'קווי מתאר', en: 'Contours' },
  trunk: { he: 'ספירלה', en: 'Spiral' },
  birds: { he: 'ציפורים', en: 'Birds' },
  net: { he: 'רשת', en: 'Network' },
  sonar: { he: 'נקודות', en: 'Sonar' },
  metal: { he: 'מתכת נוזלית', en: 'Liquid metal' },
  // LT-758: the lines flowing behind the words, and the four still patterns.
  paths: { he: 'קווים זורמים', en: 'Flowing lines' },
  dots: { he: 'נקודות עדינות', en: 'Soft dots' },
  grid: { he: 'משבצות', en: 'Squares' },
  glow: { he: 'הילה', en: 'Glow' },
  diagonal: { he: 'פסים', en: 'Stripes' },
};
export const heroBackgroundOf = (raw: unknown, decor?: unknown): string => {
  if (typeof decor === 'string' && DECOR_BACKGROUNDS.includes(decor)) return decor;
  return typeof raw === 'string' && (HERO_BACKGROUNDS as readonly string[]).includes(raw) && !DECOR_BACKGROUNDS.includes(raw) ? raw : 'fog';
};

export const LAYOUTS: Named = {
  // hero
  'image-right': { he: 'תמונה בצד', en: 'Image beside' },
  centered: { he: 'ממורכז', en: 'Centered' },
  split: { he: 'מפוצל', en: 'Split' },
  'text-first': { he: 'טקסט קודם', en: 'Text first' },
  'poster-split': { he: 'פוסטר מפוצל', en: 'Poster split' },
  'poster-statement': { he: 'פוסטר', en: 'Poster' },
  fullbleed: { he: 'תמונה מלאה', en: 'Full image' },
  parallax: { he: 'שכבות בגלילה', en: 'Parallax' },
  expand: { he: 'תמונה נפתחת', en: 'Opening image' },
  aero: { he: 'חצי תמונה', en: 'Half image' },
  collage: { he: 'קולאז׳', en: 'Collage' },
  // about
  cards: { he: 'כרטיסים', en: 'Cards' },
  band: { he: 'רצועה', en: 'Band' },
  manifesto: { he: 'הצהרה', en: 'Statement' },
  wall: { he: 'קיר', en: 'Wall' },
  timeline: { he: 'ציר זמן', en: 'Timeline' },
  sticky: { he: 'צמוד', en: 'Sticky' },
  plain: { he: 'פשוט', en: 'Plain' },
  columns: { he: 'עמודות', en: 'Columns' },
  tiles: { he: 'אריחים', en: 'Tiles' },
  steps: { he: 'שורת שלבים', en: 'Steps in a row' },
  pinned: { he: 'פתקים נעוצים', en: 'Pinned notes' },
  orbs: { he: 'עיגולים', en: 'Medallions' },
  stack: { he: 'רשימה עם תמונות', en: 'List with pictures' },
  // products
  well: { he: 'אריחים שקטים', en: 'Quiet tiles' },
  list: { he: 'רשימה עם מחירים', en: 'List with prices' },
  swap: { he: 'תמונה מתחלפת', en: 'Swapping picture' },
  belt: { he: 'מסוע', en: 'Conveyor' },
  hanger: { he: 'קולב', en: 'Clothes rail' },
  coverflow: { he: 'קלפים בתלת ממד', en: 'Coverflow' },
  orbit: { he: 'מסלול', en: 'Orbit' },
  drops: { he: 'כרטיס מוצרים', en: 'Products card' },
  rows: { he: 'שורה לכל קטגוריה', en: 'A row per category' },
  shelves: { he: 'כרטיס לכל קטגוריה', en: 'A card per category' },
  shop: { he: 'חנות עם סינון', en: 'Shop with filters' },
  // gallery
  grid: { he: 'רשת', en: 'Grid' },
  masonry: { he: 'פסיפס', en: 'Masonry' },
  filmstrip: { he: 'פס צילום', en: 'Filmstrip' },
  polaroid: { he: 'פולארויד', en: 'Polaroid' },
  flash: { he: 'פלאש', en: 'Flash' },
  bento: { he: 'בנטו', en: 'Bento' },
  scroller: { he: 'גלילה', en: 'Scroller' },
  spotlight: { he: 'זרקור', en: 'Spotlight' },
  carousel: { he: 'קרוסלה', en: 'Carousel' },
  clothesline: { he: 'חבל תמונות', en: 'Clothesline' },
  curve: { he: 'קשת', en: 'Curve' },
  cascade: { he: 'מפל', en: 'Cascade' },
  // quotes
  quote: { he: 'ציטוט גדול', en: 'Big quote' },
  bubbles: { he: 'בועות', en: 'Bubbles' },
  marquee: { he: 'רצועה נעה', en: 'Marquee' },
  // faq
  lines: { he: 'שורות', en: 'Lines' },
  numbered: { he: 'ממוספר', en: 'Numbered' },
  pills: { he: 'כמוסות', en: 'Pills' },
  // schedule
  card: { he: 'כרטיס', en: 'Card' },
  flat: { he: 'שטוח', en: 'Flat' },
  inset: { he: 'משוקע', en: 'Inset' },
  // contact
  stacked: { he: 'מוערם', en: 'Stacked' },
  poster: { he: 'פוסטר', en: 'Poster' },
  editorial: { he: 'מגזיני', en: 'Editorial' },
  statement: { he: 'הצהרה', en: 'Statement' },
  // footer
  minimal: { he: 'מינימלי', en: 'Minimal' },
  line: { he: 'שורה', en: 'Line' },
  ticker: { he: 'טיקר', en: 'Ticker' },
  // navbar
  floating: { he: 'צף', en: 'Floating' },
  solid: { he: 'מלא', en: 'Solid' },
  transparent: { he: 'שקוף', en: 'Transparent' },
  pill: { he: 'כמוסה', en: 'Pill' },
  // price list
  ledger: { he: 'רשימה ממוספרת', en: 'Numbered list' },
  roman: { he: 'ספרות רומיות', en: 'Roman numerals' },
  menu: { he: 'תפריט', en: 'Menu' },
  board: { he: 'לוח גדול', en: 'Big board' },
  tags: { he: 'תגיות', en: 'Tags' },
  soft: { he: 'רך', en: 'Soft' },
  arch: { he: 'קשתות', en: 'Arches' },
  index: { he: 'אינדקס', en: 'Index' },
  // booking band and statement
  slant: { he: 'אלכסון', en: 'Slanted' },
  // LT-605: the hero over a live field of the site's colours.
  mesh: { he: 'צבעים חיים', en: 'Living colours' },
  // LT-667: the words centred over three of the site's pictures fanned like cards.
  fan: { he: 'מניפת תמונות', en: 'Fanned pictures' },
  // LT-744: a charm on a cord swings across the opening and turns it to its inverse colours;
  // the highlights dealt like cards as the page scrolls; the footer the page slides up off.
  pendulum: { he: 'מטוטלת', en: 'Pendulum' },
  deal: { he: 'קלפים נחלקים', en: 'Dealt cards' },
  // LT-758 (round 4): the highlights as cards that turn over to their words, and tiles that tilt toward a mouse.
  flip: { he: 'כרטיס מתהפך', en: 'Flip cards' },
  tilt: { he: 'כרטיס נוטה', en: 'Tilting cards' },
  curtain: { he: 'מסך עולה', en: 'Curtain' },
  quiet: { he: 'שקט', en: 'Quiet' },
  ticket: { he: 'כרטיס', en: 'Ticket' },
  display: { he: 'ענק', en: 'Display' },
  ruled: { he: 'בין קווים', en: 'Ruled' },
  outline: { he: 'קו מתאר', en: 'Outline' },
  marker: { he: 'מרקר', en: 'Marker' },
  // small blocks
  rail: { he: 'מסילה', en: 'Rail' },
  offset: { he: 'מוסט', en: 'Offset' },
  table: { he: 'טבלה', en: 'Table' },
  strip: { he: 'פס', en: 'Strip' },
  chips: { he: 'עם שירותים', en: 'With services' },
  photo: { he: 'תמונה', en: 'Photo' },
};

export interface SectionDef {
  label: { he: string; en: string };
  /** The looks this section can take. On a composed page they are the block's `variant`. */
  variants?: string[];
  /** Without blocks (legacy pages), the same choice is this design token. */
  designToken?: string;
  /** Legacy pages show or hide the section by `components.<key>.visible`. */
  visibleKey?: string;
  /** Outside the block list: the navbar and the contact button. */
  outsideBlocks?: boolean;
}

const HERO_LAYOUTS = ['image-right', 'centered', 'split', 'text-first', 'poster-split', 'poster-statement', 'fullbleed', 'parallax', 'expand', 'aero', 'collage', 'slant', 'mesh', 'fan', 'pendulum', 'floating'];
const GALLERY_LAYOUTS = ['grid', 'masonry', 'filmstrip', 'polaroid', 'flash', 'bento', 'scroller', 'spotlight', 'carousel', 'clothesline', 'curve', 'cascade'];
const QUOTE_LAYOUTS = ['cards', 'quote', 'bubbles', 'marquee', 'spotlight', 'editorial'];
const FAQ_STYLES = ['cards', 'lines', 'numbered', 'pills', 'split'];
const SCHEDULE_STYLES = ['card', 'flat', 'inset', 'split'];
const CONTACT_LAYOUTS = ['split', 'stacked', 'poster', 'editorial', 'statement', 'band', 'cards', 'bubbles'];
const FOOTER_LAYOUTS = ['columns', 'minimal', 'line', 'ticker', 'curtain'];

/** By block type on a composed page, by section key on a legacy one (the keys overlap where the section is the same). */
export const SECTIONS: Record<string, SectionDef> = {
  hero: { label: { he: 'פתיחה', en: 'Opening' }, variants: HERO_LAYOUTS, designToken: 'heroLayout', visibleKey: 'hero' },
  navbar: {
    label: { he: 'תפריט עליון', en: 'Top menu' },
    variants: ['floating', 'solid', 'transparent', 'minimal', 'centered', 'pill', 'split'],
    designToken: 'navbarStyle', visibleKey: 'navbar', outsideBlocks: true,
  },
  about: {
    label: { he: 'אודות', en: 'About' },
    variants: ['cards', 'split', 'band', 'manifesto', 'wall', 'timeline', 'sticky'],
    designToken: 'aboutLayout', visibleKey: 'about',
  },
  intro: { label: { he: 'אודות', en: 'About' }, variants: ['plain', 'manifesto', 'columns'] },
  // LT-758 (round 4): cards that turn over, tiles that tilt, pictures fanned (all three free).
  features: { label: { he: 'יתרונות', en: 'Highlights' }, variants: ['tiles', 'bento', 'band', 'wall', 'timeline', 'sticky', 'orbs', 'stack', 'deal', 'flip', 'tilt', 'fan'] },
  visit: { label: { he: 'פרטי ביקור', en: 'Visit' } },
  portfolio: { label: { he: 'גלריה', en: 'Gallery' }, variants: GALLERY_LAYOUTS, designToken: 'portfolioLayout', visibleKey: 'portfolio' },
  gallery: { label: { he: 'גלריה', en: 'Gallery' }, variants: GALLERY_LAYOUTS },
  products: { label: { he: 'מוצרים', en: 'Products' }, variants: ['well', 'swap', 'bento', 'list', 'belt', 'hanger', 'coverflow', 'orbit', 'drops', 'wall'], designToken: 'productsLayout' },
  // LT-610: the blog's newest posts (Pro; the section shows once a post is out).
  blog: { label: { he: 'בלוג', en: 'Blog' }, variants: ['latest', 'article', 'carousel'] },
  testimonials: { label: { he: 'המלצות', en: 'Reviews' }, variants: QUOTE_LAYOUTS, designToken: 'testimonialsLayout', visibleKey: 'testimonials' },
  quote: { label: { he: 'המלצות', en: 'Reviews' }, variants: QUOTE_LAYOUTS },
  faq: { label: { he: 'שאלות נפוצות', en: 'FAQ' }, variants: FAQ_STYLES, designToken: 'faqStyle', visibleKey: 'faq' },
  services: { label: { he: 'מחירון', en: 'Price list' } },
  ledger: { label: { he: 'מחירון', en: 'Price list' }, variants: ['ledger', 'roman', 'menu', 'board', 'table', 'tags', 'soft', 'arch', 'index'] },
  priceCards: { label: { he: 'כרטיסי מחיר', en: 'Price cards' } },
  schedule: { label: { he: 'קביעת תור', en: 'Booking' }, variants: SCHEDULE_STYLES, designToken: 'scheduleStyle' },
  contact: { label: { he: 'צור קשר', en: 'Contact' }, variants: CONTACT_LAYOUTS, designToken: 'contactLayout', visibleKey: 'contact' },
  footer: { label: { he: 'כותרת תחתונה', en: 'Footer' }, variants: FOOTER_LAYOUTS, designToken: 'footerLayout', visibleKey: 'footer' },
  contactButton: { label: { he: 'כפתור יצירת קשר', en: 'Contact button' }, visibleKey: 'contactButton', outsideBlocks: true },
  interlude: { label: { he: 'תמונה מפרידה', en: 'Photo break' }, variants: ['photo', 'split'] },
  'booking-band': { label: { he: 'רצועת הזמנה', en: 'Booking band' } },
  bookingBand: { label: { he: 'רצועת הזמנה', en: 'Booking band' }, variants: ['plain', 'chips', 'poster', 'slant', 'quiet', 'card', 'ticket', 'split'] },
  ticker: { label: { he: 'רצועת שירותים', en: 'Services strip' } },
  // LT-758 (round 3): its first look, the strip as it always was, and the shining notice (paid).
  announcement: { label: { he: 'הודעה', en: 'Announcement' }, variants: ['plain', 'shine'] },
  manifesto: { label: { he: 'הצהרה', en: 'Statement' }, variants: ['display', 'ruled', 'outline', 'marker', 'soft'] },
  // LT-758 (round 4): its first look and the figures counting up; LT-765: the first look anew (one card) and the
  // colour cards, each with an icon and one with the site's own picture (all free: they move once at most).
  stats: { label: { he: 'מספרים', en: 'Numbers' }, variants: ['band', 'cards', 'count'] },
  pullQuote: { label: { he: 'ציטוט', en: 'Quote' } },
  process: { label: { he: 'שלבים', en: 'Steps' }, variants: ['steps', 'rail', 'grid', 'pinned'] },
  hours: { label: { he: 'שעות פתיחה', en: 'Opening hours' }, variants: ['table', 'strip'] },
  photoPair: { label: { he: 'זוג תמונות', en: 'Photo pair' }, variants: ['offset', 'stacked'] },
  beforeAfter: { label: { he: 'לפני ואחרי', en: 'Before & after' } },
  mapStrip: { label: { he: 'מפה', en: 'Map' } },
  logoMark: { label: { he: 'לוגו', en: 'Logo' } },
  social: { label: { he: 'רשתות חברתיות', en: 'Social' } },
};

/** LT-252: one line on what each section is, in the add-section list. */
export const SECTION_HINTS: Named = {
  intro: { he: 'כמה מילים על העסק', en: 'A few words about the business' },
  features: { he: 'מה מייחד אתכם', en: 'What sets you apart' },
  faq: { he: 'שאלות ותשובות ללקוחות', en: 'Questions and answers for customers' },
  process: { he: 'איך זה עובד, צעד אחר צעד', en: 'How it works, step by step' },
  quote: { he: 'מה הלקוחות אומרים', en: 'What customers say' },
  stats: { he: 'מספרים בולטים על העסק', en: 'Standout numbers about the business' },
  manifesto: { he: 'משפט גדול שמסכם את העסק', en: 'One big line that sums you up' },
  pullQuote: { he: 'משפט מודגש בקול שלכם', en: 'A highlighted line in your voice' },
  announcement: { he: 'שורה בראש הדף: מבצע, חדשות', en: 'A line at the top: an offer, news' },
  gallery: { he: 'התמונות מהגלריה', en: 'Your gallery photos' },
  products: { he: 'המוצרים שלך, עם תמונה ומחיר', en: 'Your products, with pictures and prices' },
  blog: { he: 'הפוסטים החדשים מהבלוג', en: 'The newest posts from the blog' },
  interlude: { he: 'תמונה רחבה בין אזורים', en: 'A wide photo between sections' },
  photoPair: { he: 'שתי תמונות זו לצד זו', en: 'Two photos side by side' },
  // LT-758 (round 5): the owner's own pairs, compared by a line the visitor drags.
  beforeAfter: { he: 'תמונות לפני ואחרי של העבודה שלכם', en: 'Before and after photos of your work' },
  ledger: { he: 'השירותים והמחירים ברשימה', en: 'Your services and prices, listed' },
  priceCards: { he: 'השירותים ככרטיסים', en: 'Your services as cards' },
  ticker: { he: 'שמות השירותים בפס נע', en: 'Service names in a moving strip' },
  schedule: { he: 'יומן קביעת התורים', en: 'The booking calendar' },
  bookingBand: { he: 'רצועה שמזמינה לקבוע תור', en: 'A band that invites booking' },
  contact: { he: 'טופס ופרטי התקשרות', en: 'A form and your contact details' },
  hours: { he: 'השעות שהגדרתם', en: 'The hours you set' },
  mapStrip: { he: 'מפה לפי הכתובת', en: 'A map of your address' },
  social: { he: 'הקישורים לרשתות', en: 'Your social links' },
  logoMark: { he: 'הלוגו בגדול', en: 'Your logo, large' },
  footer: { he: 'סוף הדף', en: 'The bottom of the page' },
};

/**
 * LT-573: the design token the site draws a block by when the block has no
 * look of its own (lightor-front ComposedPage: `variant ?? design.<token>`).
 * An AI edit of the token drops the block's own look for it (lightor-back
 * composer SHADOWED_BY_VARIANT), so a block with none is common.
 */
export const BLOCK_TOKEN: Record<string, string> = {
  hero: 'heroLayout', gallery: 'portfolioLayout', products: 'productsLayout', quote: 'testimonialsLayout',
  faq: 'faqStyle', schedule: 'scheduleStyle', contact: 'contactLayout', footer: 'footerLayout',
};

/** The look the site draws for a block with no look of its own and no token to go by. */
export const DEFAULT_VARIANT: Record<string, string> = { products: 'well', interlude: 'photo', bookingBand: 'plain', ledger: 'ledger', manifesto: 'display', announcement: 'plain', stats: 'band' };

/**
 * LT-573: the look the site draws for a block: its own, else the design's
 * token, else its default. Every interlude but the split is drawn as the photo
 * (the styles store 'full').
 */
export const blockLookOf = (type: string, variant: unknown, design: Record<string, unknown>): string | undefined => {
  // LT-610: the blog's section takes its style's own look when it has none.
  if (type === 'blog') return typeof variant === 'string' && variant ? variant : blogLooksOf(design).section;
  const token = BLOCK_TOKEN[type];
  const fromDesign = token ? design[token] : undefined;
  const look = typeof variant === 'string' && variant ? variant
    : typeof fromDesign === 'string' && fromDesign ? fromDesign
    : DEFAULT_VARIANT[type];
  if (type === 'interlude') return look === 'split' ? 'split' : 'photo';
  return look;
};

/**
 * LT-758: the opening's look as the site draws it: its block's (a composed
 * page), else the design's. LT-768: with no section, or one that is not an
 * opening (the design tab's button list), the page's first opening; a page
 * without one (a legacy page) is drawn by `design.heroLayout`.
 */
export const heroLookOf = (config: unknown, section?: string | null): string | undefined => {
  const design = (getAt(config, 'design') ?? {}) as Record<string, unknown>;
  const own = blockById(config, section);
  const block = own?.type === 'hero' ? own : blockOfType(config, 'hero');
  return blockLookOf('hero', block?.variant, design);
};

/**
 * The look a pick is stored as. A default the site draws the same without a
 * look is stored as none; where a design token stands behind the block, none
 * would draw the token, so the pick is stored as it is (LT-573: the quiet tiles
 * on a site whose style drew the conveyor).
 */
export const variantToStore = (type: string, value: string): string | undefined =>
  value === DEFAULT_VARIANT[type] && !BLOCK_TOKEN[type] ? undefined : value;

export const sectionDef = (type: string | null | undefined): SectionDef =>
  (type && SECTIONS[type]) || { label: { he: 'אזור', en: 'Section' } };
