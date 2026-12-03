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
    document.documentElement.classList.remove('lt-app-splash');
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

  it('accepts the app origin by its host too', () => {
    expect(inlineScript).toContain("location.hostname === 'app.lightor.app'");
  });
});
