import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  hideAppSplash,
  hideAppSplashNow,
  holdAppSplash,
  HOLD_CLASS,
  resetAppSplashForTests,
  SPLASH_FADE_MS,
  SPLASH_HOLD_CAP_MS,
  SPLASH_MIN_MS,
  SPLASH_SETTLE_MS,
} from '../../lib/appSplash';

type SplashWindow = { __ltSplashAt?: number };

const splash = () => document.getElementById('lt-app-splash');
const fading = () => splash()?.classList.contains('lt-splash-out') === true;
/** Past the two-frame wait (rAF or its 100 ms fallback, both faked). */
const FRAMES = 120;

/** The page as index.html leaves it: inside the app the class is on <html>. */
const setUp = ({ app, shownFor, reduced = false }: { app: boolean; shownFor: number; reduced?: boolean }) => {
  document.body.innerHTML = '<div id="lt-app-splash" aria-hidden="true"><i><b></b></i></div><div id="root"></div>';
  document.documentElement.classList.toggle('lt-app-splash', app);
  (window as unknown as SplashWindow).__ltSplashAt = app ? performance.now() - shownFor : undefined;
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: reduced && query.includes('reduce'), media: query }));
};

describe('the apps loading screen (LT-750)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetAppSplashForTests();
  });

  afterEach(() => {
    resetAppSplashForTests();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.documentElement.classList.remove('lt-app-splash', HOLD_CLASS);
    delete (window as unknown as SplashWindow).__ltSplashAt;
    document.body.innerHTML = '';
  });

  it('waits while the system launch screen hands over (LT-752), then stays one stride from there', () => {
    setUp({ app: true, shownFor: 5_000 });
    document.documentElement.classList.add(HOLD_CLASS);
    hideAppSplash();
    vi.advanceTimersByTime(FRAMES + 1_000);
    expect(fading()).toBe(false);
    hideAppSplashNow();
    vi.advanceTimersByTime(200);
    expect(fading()).toBe(false);
    // index.html drops the class and restarts the clock when he starts running.
    document.documentElement.classList.remove(HOLD_CLASS);
    (window as unknown as SplashWindow).__ltSplashAt = performance.now();
    vi.advanceTimersByTime(100);
    expect(fading()).toBe(false);
    vi.advanceTimersByTime(SPLASH_MIN_MS);
    expect(fading()).toBe(true);
  });

  it('with nothing holding it, goes after two frames, but not before one stride, then is removed', () => {
    setUp({ app: true, shownFor: 100 });
    hideAppSplash();
    vi.advanceTimersByTime(SPLASH_MIN_MS - 100 - 10);
    expect(fading()).toBe(false);
    vi.advanceTimersByTime(20);
    expect(fading()).toBe(true);
    vi.advanceTimersByTime(SPLASH_FADE_MS + 60);
    expect(splash()).toBeNull();
    expect(document.getElementById('root')).not.toBeNull();
  });

  it('with nothing holding it and up long enough, goes right after the two frames (the sign-in page)', () => {
    setUp({ app: true, shownFor: 2000 });
    hideAppSplash();
    expect(fading()).toBe(false);
    vi.advanceTimersByTime(FRAMES);
    expect(fading()).toBe(true);
  });

  it('a loader that mounts within the two frames keeps it until the loader goes, plus the settle', () => {
    setUp({ app: true, shownFor: 2000 });
    hideAppSplash();
    const release = holdAppSplash();
    vi.advanceTimersByTime(1500);
    expect(fading()).toBe(false);
    release();
    vi.advanceTimersByTime(SPLASH_SETTLE_MS - 10);
    expect(fading()).toBe(false);
    vi.advanceTimersByTime(20);
    expect(fading()).toBe(true);
  });

  it('a hold taken before the request counts too', () => {
    setUp({ app: true, shownFor: 2000 });
    const release = holdAppSplash();
    hideAppSplash();
    vi.advanceTimersByTime(1000);
    expect(fading()).toBe(false);
    release();
    vi.advanceTimersByTime(SPLASH_SETTLE_MS + 10);
    expect(fading()).toBe(true);
  });

  it('one loader handing over to the next leaves no gap', () => {
    setUp({ app: true, shownFor: 2000 });
    hideAppSplash();
    const first = holdAppSplash();
    vi.advanceTimersByTime(500);
    first();
    vi.advanceTimersByTime(SPLASH_SETTLE_MS / 2);
    const second = holdAppSplash();
    vi.advanceTimersByTime(SPLASH_SETTLE_MS * 3);
    expect(fading()).toBe(false);
    second();
    second(); // a second release changes nothing
    vi.advanceTimersByTime(SPLASH_SETTLE_MS + 10);
    expect(fading()).toBe(true);
  });

  it('holds never keep it past the cap after the request', () => {
    setUp({ app: true, shownFor: 2000 });
    hideAppSplash();
    holdAppSplash();
    vi.advanceTimersByTime(SPLASH_HOLD_CAP_MS - 10);
    expect(fading()).toBe(false);
    vi.advanceTimersByTime(20);
    expect(fading()).toBe(true);
  });

  it('the lock screen and the error boundaries take it away at once, whatever holds it', () => {
    setUp({ app: true, shownFor: 2000 });
    holdAppSplash();
    hideAppSplashNow();
    expect(fading()).toBe(true);
  });

  it('holds after it has gone do nothing (only the first screen is covered)', () => {
    setUp({ app: true, shownFor: 2000 });
    hideAppSplash();
    vi.advanceTimersByTime(FRAMES + SPLASH_FADE_MS + 100);
    expect(splash()).toBeNull();
    const release = holdAppSplash();
    expect(() => release()).not.toThrow();
    expect(() => hideAppSplash()).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('is safe to ask many times', () => {
    setUp({ app: true, shownFor: 0 });
    hideAppSplash();
    hideAppSplash();
    hideAppSplashNow();
    hideAppSplashNow();
    vi.advanceTimersByTime(SPLASH_MIN_MS + SPLASH_FADE_MS + 100);
    expect(splash()).toBeNull();
  });

  it('leaves a splash the safety timer is already fading', () => {
    setUp({ app: true, shownFor: 9000 });
    splash()!.classList.add('lt-splash-out');
    hideAppSplash();
    hideAppSplashNow();
    vi.advanceTimersByTime(SPLASH_HOLD_CAP_MS + 100);
    expect(splash()).not.toBeNull();
  });

  it('with reduced motion it is removed at once, with no fade', () => {
    setUp({ app: true, shownFor: 2000, reduced: true });
    hideAppSplashNow();
    expect(splash()).toBeNull();
  });

  it('does nothing on the web', () => {
    setUp({ app: false, shownFor: 0 });
    const release = holdAppSplash();
    hideAppSplash();
    hideAppSplashNow();
    release();
    vi.advanceTimersByTime(10_000);
    expect(splash()).not.toBeNull();
    expect(fading()).toBe(false);
  });
});
