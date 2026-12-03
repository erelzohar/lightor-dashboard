/**
 * LT-750: the apps' loading screen. index.html draws it from the first paint
 * (Lighty running on dark, `#lt-app-splash`) and only inside the apps: its
 * inline script adds `lt-app-splash` to <html> there, notes when it started
 * (`window.__ltSplashAt`, performance.now()) and keeps an 8 s safety timer of
 * its own, so a bundle that never loads cannot keep anyone behind it.
 *
 * `hideAppSplash()` is called once the first real screen is drawn (see
 * AppSplashDone and the two error boundaries). It keeps the splash up for at
 * least one stride of the run (so it never just blinks), then fades it out
 * and removes it. Safe to call any number of times; a no-op on the web.
 */
export const SPLASH_ID = 'lt-app-splash';
/** One stride of the run (0.6333 s), rounded up: the least time it is shown. */
export const SPLASH_MIN_MS = 650;
/** The fade, as in index.html's `transition: opacity .25s`. */
export const SPLASH_FADE_MS = 250;

let pending = false;

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const remove = (el: HTMLElement): void => {
  el.parentNode?.removeChild(el);
};

const fadeOut = (): void => {
  pending = false;
  const el = document.getElementById(SPLASH_ID);
  // Gone, or already fading (the safety timer in index.html got there first).
  if (!el || el.classList.contains('lt-splash-out')) return;
  el.classList.add('lt-splash-out');
  if (reducedMotion()) remove(el);
  else window.setTimeout(() => remove(el), SPLASH_FADE_MS + 50);
};

export const hideAppSplash = (): void => {
  if (typeof document === 'undefined' || pending) return;
  // On the web the class is never set and the splash is never shown.
  if (!document.documentElement.classList.contains(SPLASH_ID)) return;
  const el = document.getElementById(SPLASH_ID);
  if (!el || el.classList.contains('lt-splash-out')) return;
  const shownAt = (window as unknown as { __ltSplashAt?: number }).__ltSplashAt;
  const shownFor = typeof shownAt === 'number' ? performance.now() - shownAt : SPLASH_MIN_MS;
  const wait = Math.max(0, SPLASH_MIN_MS - shownFor);
  if (wait === 0) {
    fadeOut();
    return;
  }
  pending = true;
  window.setTimeout(fadeOut, wait);
};

/** Tests only: forget a hide still waiting for the minimum time. */
export const resetAppSplashForTests = (): void => {
  pending = false;
};
