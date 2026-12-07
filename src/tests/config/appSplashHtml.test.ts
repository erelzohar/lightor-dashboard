import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

/**
 * LT-750: the apps' loading screen lives in index.html, drawn before the
 * bundle. These pin what must not drift: the markup, the guard that keeps it
 * to the apps, the safety timer, and a run animation that matches the grid.
 */
const html = readFileSync(path.resolve(__dirname, '../../../index.html'), 'utf8');
const inlineScript = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? '';
const style = html.match(/<style>([\s\S]*?)<\/style>/)?.[1] ?? '';

/** Frame k of 19 on a 5 x 4 grid of 220px cells, shown from k/19 of the loop. */
const expectedStops = Array.from({ length: 19 }, (_, k) => {
  const x = (k % 5) * 220;
  const y = Math.floor(k / 5) * 220;
  return { at: +((k * 100) / 19).toFixed(3), x: x ? `-${x}px` : '0', y: y ? `-${y}px` : '0' };
});

describe('index.html loading screen (LT-750)', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.documentElement.classList.remove('lt-app-splash', 'lt-android', 'lt-hold');
    delete (window as unknown as { __ltSplashAt?: number }).__ltSplashAt;
    delete (window as unknown as { Capacitor?: unknown }).Capacitor;
    document.body.innerHTML = '';
  });

  it('carries the splash before #root, hidden from screen readers', () => {
    expect(html).toMatch(/<div id="lt-app-splash" aria-hidden="true">[\s\S]*?<\/div>\s*<div id="root"><\/div>/);
  });

  it('is display:none unless the apps class is on <html>, and only then names the pictures', () => {
    expect(style).toMatch(/#lt-app-splash \{ display: none; \}/);
    expect(style).toMatch(/\.lt-app-splash #lt-app-splash \{\s*display: block; position: fixed; inset: 0;/);
    // No blur and no backdrop-filter (WebKit trouble): flat gradients only.
    expect(style).not.toMatch(/blur|backdrop-filter/);
    expect(style).toContain('url(/lighty-run.webp) 0 0 / 1100px 880px');
    expect(style).toMatch(/prefers-reduced-motion: reduce\)[\s\S]*animation: none; background: url\(\/lighty-run-still\.webp\)/);
    expect(style).toContain('animation: lt-run .6333s step-end infinite');
  });

  it('has one keyframe stop per frame, matching the 5 x 4 grid', () => {
    const body = style.match(/@keyframes lt-run \{([\s\S]*?)\n\s*\}/)?.[1] ?? '';
    const stops = [...body.matchAll(/([\d.]+)%\{background-position:(\S+) (\S+?)\}/g)].map((m) => ({
      at: +m[1],
      x: m[2],
      y: m[3],
    }));
    expect(stops).toEqual(expectedStops);
  });

  it('is light (Erel chose it: the launch moments around it are light), with a shadow that breathes with the run', () => {
    expect(style).toContain('background: #f1eefb;');
    expect(style).toContain('animation: lt-shadow .6333s step-end infinite');
    const body = style.match(/@keyframes lt-shadow \{([\s\S]*?)\n\s*\}/)?.[1] ?? '';
    const stops = [...body.matchAll(/([\d.]+)%\{transform:scale\(([\d.]+)\);opacity:([\d.]+)\}/g)];
    expect(stops.map((m) => +m[1])).toEqual(expectedStops.map((s) => s.at));
    const scales = stops.map((m) => +m[2]);
    expect(Math.min(...scales)).toBeCloseTo(0.82, 2);
    expect(Math.max(...scales)).toBe(1);
  });

  it('on the web the guard leaves the splash off', () => {
    vi.useFakeTimers();
    document.body.innerHTML = '<div id="lt-app-splash" aria-hidden="true"><i><b></b></i></div>';
    new Function(inlineScript)();
    expect(document.documentElement.classList.contains('lt-app-splash')).toBe(false);
    vi.advanceTimersByTime(10_000);
    expect(document.getElementById('lt-app-splash')).not.toBeNull();
  });

  it('inside the app it turns the splash on and fades it out by itself at 8 s', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    (window as unknown as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true };
    document.body.innerHTML = '<div id="lt-app-splash" aria-hidden="true"><i><b></b></i></div>';
    new Function(inlineScript)();
    expect(document.documentElement.classList.contains('lt-app-splash')).toBe(true);
    expect(typeof (window as unknown as { __ltSplashAt?: number }).__ltSplashAt).toBe('number');
    vi.advanceTimersByTime(7_990);
    expect(document.getElementById('lt-app-splash')?.classList.contains('lt-splash-out')).toBe(false);
    vi.advanceTimersByTime(20);
    expect(document.getElementById('lt-app-splash')?.classList.contains('lt-splash-out')).toBe(true);
    vi.advanceTimersByTime(300);
    expect(document.getElementById('lt-app-splash')).toBeNull();
  });

  it('sits dead centre, where the system launch screens draw the still (LT-752), 206px on Android', () => {
    expect(style).toMatch(/#lt-app-splash i \{ position: absolute; left: 50%; top: 50%; width: 220px; height: 220px; margin: -110px 0 0 -110px; \}/);
    expect(style).toMatch(/\.lt-android #lt-app-splash i \{ transform: scale\(0\.93636\); \}/);
    expect(206 / 220).toBeCloseTo(0.93636, 5);
    // While the launch screen hands over: frame 0, no glow or shadow.
    expect(style).toContain('.lt-app-splash.lt-hold #lt-app-splash b { animation-play-state: paused; }');
    expect(style).toContain('.lt-hold #lt-app-splash i::before, .lt-hold #lt-app-splash i::after { opacity: 0; animation: none; }');
  });

  it('with @capacitor/splash-screen in the shell, holds frame 0 and hides the launch screen (net at 4 s), then runs', () => {
    vi.useFakeTimers();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const hide = vi.fn(() => Promise.resolve());
    (window as unknown as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: { SplashScreen: { hide } },
    };
    document.body.innerHTML = '<div id="lt-app-splash" aria-hidden="true"><i><b></b></i></div>';
    new Function(inlineScript)();
    const root = document.documentElement;
    expect(root.classList.contains('lt-android')).toBe(true);
    expect(root.classList.contains('lt-hold')).toBe(true);
    expect(hide).not.toHaveBeenCalled();
    vi.advanceTimersByTime(3_990);
    expect(hide).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10);
    expect(hide).toHaveBeenCalledTimes(1);
    expect(hide).toHaveBeenCalledWith({ fadeOutDuration: 150 });
    vi.advanceTimersByTime(440);
    // Android draws the page only after hide(): he stands still a little longer there.
    expect(root.classList.contains('lt-hold')).toBe(true);
    vi.advanceTimersByTime(10);
    expect(root.classList.contains('lt-hold')).toBe(false);
    vi.advanceTimersByTime(10_000);
    expect(hide).toHaveBeenCalledTimes(1);
    root.classList.remove('lt-android');
  });

  it('hides the launch screen once the sprite is decoded, the DOM is ready and a frame is drawn', () => {
    vi.useFakeTimers();
    const images: { onload?: () => void; src?: string }[] = [];
    vi.stubGlobal(
      'Image',
      class {
        onload?: () => void;
        onerror?: () => void;
        src?: string;
        constructor() {
          images.push(this);
        }
      },
    );
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => setTimeout(cb, 16));
    const hide = vi.fn(() => Promise.resolve());
    (window as unknown as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'ios',
      Plugins: { SplashScreen: { hide } },
    };
    document.body.innerHTML = '<div id="lt-app-splash" aria-hidden="true"><i><b></b></i></div>';
    new Function(inlineScript)();
    expect(document.documentElement.classList.contains('lt-android')).toBe(false);
    const sprite = images.find((i) => i.src === '/lighty-run.webp');
    expect(sprite).toBeDefined();
    vi.advanceTimersByTime(100);
    expect(hide).not.toHaveBeenCalled();
    sprite?.onload?.();
    vi.advanceTimersByTime(16 + 32);
    expect(hide).toHaveBeenCalledTimes(1);
    expect(document.documentElement.classList.contains('lt-hold')).toBe(true);
    vi.advanceTimersByTime(180);
    expect(document.documentElement.classList.contains('lt-hold')).toBe(false);
    vi.advanceTimersByTime(3_000);
    expect(hide).toHaveBeenCalledTimes(1);
  });

  it('on Android waits for the decoded sprite and the DOM ready event as well', async () => {
    vi.useFakeTimers();
    let decoded: () => void = () => {};
    const images: { onload?: () => void; src?: string }[] = [];
    vi.stubGlobal(
      'Image',
      class {
        onload?: () => void;
        onerror?: () => void;
        src?: string;
        decode = () => new Promise<void>((resolve) => (decoded = resolve));
        constructor() {
          images.push(this);
        }
      },
    );
    vi.stubGlobal('requestAnimationFrame', (cb: () => void) => setTimeout(cb, 16));
    Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
    const hide = vi.fn(() => Promise.resolve());
    (window as unknown as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: { SplashScreen: { hide } },
    };
    try {
      document.body.innerHTML = '<div id="lt-app-splash" aria-hidden="true"><i><b></b></i></div>';
      new Function(inlineScript)();
      images.find((i) => i.src === '/lighty-run.webp')?.onload?.();
      await vi.advanceTimersByTimeAsync(500);
      expect(hide).not.toHaveBeenCalled(); // not decoded yet, DOM not ready
      decoded();
      await vi.advanceTimersByTimeAsync(500);
      expect(hide).not.toHaveBeenCalled(); // DOM not ready
      document.dispatchEvent(new Event('DOMContentLoaded'));
      await vi.advanceTimersByTimeAsync(16 + 90);
      expect(hide).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(10);
      expect(hide).toHaveBeenCalledTimes(1);
    } finally {
      delete (document as unknown as { readyState?: string }).readyState;
    }
  });

  it('asks for dark status bar icons on the lavender at once, on both platforms, and leaves the rest to the page', () => {
    for (const platform of ['android', 'ios']) {
      const setStyle = vi.fn(() => Promise.resolve());
      (window as unknown as { Capacitor?: unknown }).Capacitor = {
        isNativePlatform: () => true,
        getPlatform: () => platform,
        Plugins: { SystemBars: { setStyle } },
      };
      document.body.innerHTML = '<div id="lt-app-splash" aria-hidden="true"><i><b></b></i></div>';
      new Function(inlineScript)();
      expect(setStyle.mock.calls).toEqual([[{ style: 'LIGHT' }]]);
      // It does not hand the bar back itself when the splash fades (lib/systemBars does, per page).
      document.getElementById('lt-app-splash')?.classList.add('lt-splash-out');
      expect(setStyle).toHaveBeenCalledTimes(1);
      document.documentElement.classList.remove('lt-android', 'lt-app-splash');
    }
  });

  it('on Android with a WebView older than 140 leaves the icons to the phone (no edge to edge there)', () => {
    const ua = vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 16; wv) Chrome/133.0.6943.137 Mobile');
    try {
      const setStyle = vi.fn(() => Promise.resolve());
      (window as unknown as { Capacitor?: unknown }).Capacitor = {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
        Plugins: { SystemBars: { setStyle } },
      };
      document.body.innerHTML = '<div id="lt-app-splash" aria-hidden="true"><i><b></b></i></div>';
      new Function(inlineScript)();
      expect(setStyle.mock.calls).toEqual([[{ style: 'DEFAULT' }]]);
    } finally {
      ua.mockRestore();
    }
  });

  it('an older shell without the plugin, or a hide that throws, never breaks the page', () => {
    vi.useFakeTimers();
    (window as unknown as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: {} };
    document.body.innerHTML = '<div id="lt-app-splash" aria-hidden="true"><i><b></b></i></div>';
    expect(() => new Function(inlineScript)()).not.toThrow();
    expect(document.documentElement.classList.contains('lt-hold')).toBe(false);
    (window as unknown as { Capacitor?: unknown }).Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'ios',
      Plugins: {
        SplashScreen: {
          hide: () => {
            throw new Error('not implemented');
          },
        },
      },
    };
    expect(() => new Function(inlineScript)()).not.toThrow();
    expect(() => vi.advanceTimersByTime(5_000)).not.toThrow();
    expect(document.documentElement.classList.contains('lt-hold')).toBe(false);
  });

  it('accepts the app origin by its host too', () => {
    expect(inlineScript).toContain("location.hostname === 'app.lightor.app'");
  });
});
