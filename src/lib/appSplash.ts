/**
 * LT-750: the apps' loading screen. index.html draws it from the first paint
 * (Lighty running on light lavender, `#lt-app-splash`) and only inside the
 * apps: its inline script adds `lt-app-splash` to <html> there, notes when it
 * started (`window.__ltSplashAt`, performance.now()) and keeps an 8 s safety
 * timer of its own, so a bundle that never loads cannot keep anyone behind it.
 *
 * `hideAppSplash()` asks for it to go once the first real screen is drawn
 * (AppSplashDone, when the session check has answered). Since the follow-up
 * (Erel: no loading ring after Lighty), a page's first-load loader holds it
 * (`holdAppSplash`, through `useHoldAppSplash` in PageLoader), so Lighty stays
 * over the first page's ring and goes when the ring does:
 *
 * - after the request it waits two frames, so a loader mounting in the same
 *   commit or the next one (the page, then the page's data load) can hold it;
 * - with no hold taken by then, it goes at once (the sign-in page: as fast as
 *   before); otherwise it goes once the holds are back to zero and stay zero
 *   for SPLASH_SETTLE_MS, so one loader handing over to the next is no gap;
 * - holds never keep it more than SPLASH_HOLD_CAP_MS after the request (a page
 *   whose data never comes shows its own ring, as before);
 * - `hideAppSplashNow()` (the lock screen, the error boundaries) ignores holds;
 * - in every case it stays up one stride at least (SPLASH_MIN_MS from the
 *   first frame), then fades out and is removed.
 *
 * Only the first screen after a cold start: once it has gone, holds are
 * no-ops. Everything is safe to call any number of times and a no-op on the
 * web. Removing it moves neither focus nor scroll (it is an aria-hidden
 * overlay that never takes focus).
 */
export const SPLASH_ID = 'lt-app-splash';
/** One stride of the run (0.6333 s), rounded up: the least time it is shown. */
export const SPLASH_MIN_MS = 650;
/** The fade, as in index.html's `transition: opacity .25s`. */
export const SPLASH_FADE_MS = 250;
/** Holds back at zero this long before it goes: a loader handing over to the next is no gap. */
export const SPLASH_SETTLE_MS = 100;
/** Holds never keep it longer than this after the request. */
export const SPLASH_HOLD_CAP_MS = 4000;
/** If frames stop (a hidden web view), the two-frame wait ends here anyway. */
const FRAMES_FALLBACK_MS = 100;

let holds = 0;
let everHeld = false;
let requested = false;
let framesPassed = false;
let fading = false;
let settleTimer: number | undefined;
let capTimer: number | undefined;

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The splash element while it is shown and not yet going, else null (always null on the web). */
const shownSplash = (): HTMLElement | null => {
  if (typeof document === 'undefined' || fading) return null;
  // On the web the class is never set and the splash is never shown.
  if (!document.documentElement.classList.contains(SPLASH_ID)) return null;
  const el = document.getElementById(SPLASH_ID);
  return el && !el.classList.contains('lt-splash-out') ? el : null;
};

const clearTimers = (): void => {
  window.clearTimeout(settleTimer);
  window.clearTimeout(capTimer);
  settleTimer = undefined;
  capTimer = undefined;
};

const fadeOut = (): void => {
  const el = document.getElementById(SPLASH_ID);
  // Gone, or already fading (the safety timer in index.html got there first).
  if (!el || el.classList.contains('lt-splash-out')) return;
  el.classList.add('lt-splash-out');
  if (reducedMotion()) el.remove();
  else window.setTimeout(() => el.remove(), SPLASH_FADE_MS + 50);
};

/** LT-752: index.html sets it on <html> until the system launch screen has faded out. */
export const HOLD_CLASS = 'lt-hold';
const HOLD_POLL_MS = 100;
let holdTimer: number | undefined;

/** Goes now, or when it has been up one stride. */
const go = (): void => {
  if (!shownSplash()) return;
  // LT-752: while the system launch screen is still handing over to this one
  // (at most ~4.5 s, index.html), wait: the stride then counts from when he
  // starts running (index.html restarts __ltSplashAt then).
  if (document.documentElement.classList.contains(HOLD_CLASS)) {
    window.clearTimeout(holdTimer);
    holdTimer = window.setTimeout(go, HOLD_POLL_MS);
    return;
  }
  fading = true;
  clearTimers();
  const shownAt = (window as unknown as { __ltSplashAt?: number }).__ltSplashAt;
  const shownFor = typeof shownAt === 'number' ? performance.now() - shownAt : SPLASH_MIN_MS;
  const wait = Math.max(0, SPLASH_MIN_MS - shownFor);
  if (wait === 0) fadeOut();
  else window.setTimeout(fadeOut, wait);
};

/** Asked to go and past the two frames: go if nothing holds it (after a settle if something did). */
const decide = (): void => {
  if (!requested || !framesPassed || holds > 0 || fading) return;
  if (!everHeld) {
    go();
    return;
  }
  window.clearTimeout(settleTimer);
  settleTimer = window.setTimeout(() => {
    if (holds === 0) go();
  }, SPLASH_SETTLE_MS);
};

const afterTwoFrames = (then: () => void): void => {
  let done = false;
  const once = () => {
    if (done) return;
    done = true;
    then();
  };
  if (typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => window.requestAnimationFrame(once));
  }
  window.setTimeout(once, FRAMES_FALLBACK_MS);
};

/** The first screen is drawn: let it go, once no first-load loader holds it. */
export const hideAppSplash = (): void => {
  if (requested || !shownSplash()) return;
  requested = true;
  capTimer = window.setTimeout(go, SPLASH_HOLD_CAP_MS);
  afterTwoFrames(() => {
    framesPassed = true;
    decide();
  });
};

/** The lock screen or an error screen is up: it goes whatever holds it. */
export const hideAppSplashNow = (): void => {
  go();
};

/**
 * Keeps the splash up while a first-load loader is on screen; returns the
 * release (safe to call twice). After the splash has gone (or on the web) it
 * does nothing.
 */
export const holdAppSplash = (): (() => void) => {
  if (!shownSplash()) return () => undefined;
  holds += 1;
  everHeld = true;
  window.clearTimeout(settleTimer);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds = Math.max(0, holds - 1);
    decide();
  };
};

/** Tests only: back to a fresh start. */
export const resetAppSplashForTests = (): void => {
  clearTimers();
  window.clearTimeout(holdTimer);
  holdTimer = undefined;
  holds = 0;
  everHeld = false;
  requested = false;
  framesPassed = false;
  fading = false;
};
