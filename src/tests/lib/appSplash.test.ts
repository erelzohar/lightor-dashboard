import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { hideAppSplash, resetAppSplashForTests, SPLASH_FADE_MS, SPLASH_MIN_MS } from '../../lib/appSplash';

type SplashWindow = { __ltSplashAt?: number };

const splash = () => document.getElementById('lt-app-splash');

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
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.documentElement.classList.remove('lt-app-splash');
    delete (window as unknown as SplashWindow).__ltSplashAt;
    document.body.innerHTML = '';
  });

  it('stays up for one stride at least, then fades out and is removed', () => {
    setUp({ app: true, shownFor: 100 });
    hideAppSplash();
    expect(splash()?.classList.contains('lt-splash-out')).toBe(false);
    vi.advanceTimersByTime(SPLASH_MIN_MS - 100 - 10);
    expect(splash()?.classList.contains('lt-splash-out')).toBe(false);
    vi.advanceTimersByTime(20);
    expect(splash()?.classList.contains('lt-splash-out')).toBe(true);
    vi.advanceTimersByTime(SPLASH_FADE_MS + 60);
    expect(splash()).toBeNull();
    expect(document.getElementById('root')).not.toBeNull();
  });

  it('fades at once when it has been up long enough', () => {
    setUp({ app: true, shownFor: 2000 });
    hideAppSplash();
    expect(splash()?.classList.contains('lt-splash-out')).toBe(true);
    vi.advanceTimersByTime(SPLASH_FADE_MS + 60);
    expect(splash()).toBeNull();
  });

  it('is safe to call many times, before and after it is gone', () => {
    setUp({ app: true, shownFor: 0 });
    const timeouts = vi.spyOn(window, 'setTimeout');
    hideAppSplash();
    hideAppSplash();
    hideAppSplash();
    expect(timeouts).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(SPLASH_MIN_MS + SPLASH_FADE_MS + 100);
    expect(splash()).toBeNull();
    expect(() => hideAppSplash()).not.toThrow();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('leaves a splash the safety timer is already fading', () => {
    setUp({ app: true, shownFor: 9000 });
    splash()!.classList.add('lt-splash-out');
    hideAppSplash();
    expect(vi.getTimerCount()).toBe(0);
    expect(splash()).not.toBeNull();
  });

  it('with reduced motion it is removed at once, with no fade', () => {
    setUp({ app: true, shownFor: 2000, reduced: true });
    hideAppSplash();
    expect(splash()).toBeNull();
  });

  it('does nothing on the web', () => {
    setUp({ app: false, shownFor: 0 });
    hideAppSplash();
    vi.advanceTimersByTime(10_000);
    expect(splash()).not.toBeNull();
    expect(splash()?.classList.contains('lt-splash-out')).toBe(false);
  });
});
