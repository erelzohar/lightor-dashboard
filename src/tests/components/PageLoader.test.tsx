import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render } from '@testing-library/react';
import PageLoader from '../../components/ui/PageLoader';
import { hideAppSplash, resetAppSplashForTests, SPLASH_SETTLE_MS } from '../../lib/appSplash';

/** LT-750: the first page's ring keeps Lighty's loading screen over it while it is on screen. */
describe('PageLoader holds the apps loading screen (LT-750)', () => {
  const fading = () => document.getElementById('lt-app-splash')?.classList.contains('lt-splash-out') === true;

  beforeEach(() => {
    vi.useFakeTimers();
    resetAppSplashForTests();
    const el = document.createElement('div');
    el.id = 'lt-app-splash';
    document.body.appendChild(el);
    document.documentElement.classList.add('lt-app-splash');
    (window as unknown as { __ltSplashAt?: number }).__ltSplashAt = performance.now() - 2000;
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
  });

  afterEach(() => {
    resetAppSplashForTests();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    document.documentElement.classList.remove('lt-app-splash');
    document.getElementById('lt-app-splash')?.remove();
  });

  it('keeps it while mounted and lets it go once unmounted', () => {
    const view = render(<PageLoader />);
    expect(view.getByTestId('page-loader')).toBeTruthy();
    hideAppSplash();
    vi.advanceTimersByTime(2000);
    expect(fading()).toBe(false);
    view.unmount();
    vi.advanceTimersByTime(SPLASH_SETTLE_MS + 20);
    expect(fading()).toBe(true);
  });
});
