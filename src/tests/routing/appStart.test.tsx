import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { render, screen, act, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';

/**
 * LT-754 - a site before an account, inside the apps: the wizard at /start
 * hands its draft to the app, /join opens the account, and the draft then
 * goes to the builder (SiteBuilder's own tests) or, when the account already
 * has a site, is dropped with a notice.
 */
const state = vi.hoisted(() => ({
  app: true,
  platform: 'ios' as 'ios' | 'android' | 'web',
  facebook: true,
  auth: { isLoading: false, isAuthenticated: false, user: null as Record<string, unknown> | null, error: null as string | null },
  loginWithApple: vi.fn(),
  loginWithFacebook: vi.fn(),
  loginWithGoogleIdToken: vi.fn(),
  toast: vi.fn(),
}));

vi.mock('../../lib/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/platform')>()),
  isAppShell: () => state.app,
  isNativeApp: () => state.app,
  nativePlatform: () => state.platform,
}));
vi.mock('../../lib/appleSignIn', () => ({
  appleSignInAvailable: () => state.platform === 'ios',
  isAppleCancel: () => false,
  signInWithApple: vi.fn(async () => ({ idToken: 'apple.jwt', nonce: 'n1' })),
}));
vi.mock('../../lib/facebookSignIn', () => ({
  FACEBOOK_APP_ID: 'fb',
  facebookSignInAvailable: () => state.facebook,
  isFacebookCancel: () => false,
  nativeFacebookSignIn: vi.fn(async () => ({ idToken: 'fb.jwt', nonce: 'n2' })),
}));
vi.mock('@capacitor-firebase/authentication', () => ({
  FirebaseAuthentication: { signInWithGoogle: vi.fn(async () => ({ credential: { idToken: 'google.jwt' } })) },
}));
vi.mock('@react-oauth/google', () => ({ useGoogleLogin: () => () => {} }));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    auth: { token: null as unknown, ...state.auth },
    loginWithGoogle: vi.fn(),
    loginWithGoogleIdToken: state.loginWithGoogleIdToken,
    loginWithApple: state.loginWithApple,
    loginWithFacebook: state.loginWithFacebook,
  }),
}));
vi.mock('react-hot-toast', () => ({ default: state.toast }));
const lightTickMock = vi.hoisted(() => vi.fn());
vi.mock('../../lib/haptics', () => ({ lightTick: lightTickMock, impact: vi.fn() }));
vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'he', dir: () => 'rtl' } }),
}));

import globals from '../../services/globals';
import {
  dropStartDraft, getStartDraft, holdStartDraft, resetStartDraftMemoryForTests, START_DRAFT_TTL_MS, startDraftLanguage,
} from '../../services/startDraft';
import { canSetSystemBars, drawsUnderStatusBar, hideStatusBar, resetSystemBarsForTests, setSystemBars } from '../../lib/systemBars';
import { resetFrameHapticForTests } from '../../lib/frameHaptic';
import Start from '../../pages/Start';
import Join from '../../pages/Join';
import Welcome from '../../pages/Welcome';
import StartDraftHandoff from '../../components/app/StartDraftHandoff';

const DRAFT = { v: 1, config: { businessName: 'Studio Ora', blocks: [{ kind: 'hero' }] }, screen: 'result', aiImagesJobId: 'job-1', language: 'en' };

const Where: React.FC = () => <p data-testid="where">{useLocation().pathname}</p>;
const at = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/start" element={<Start />} />
        <Route path="/join" element={<Join />} />
        <Route path="/welcome" element={<Welcome />} />
        <Route path="*" element={<Where />} />
      </Routes>
      <StartDraftHandoff />
      <Where />
    </MemoryRouter>,
  );
const where = () => {
  const all = screen.getAllByTestId('where');
  return all[all.length - 1].textContent;
};

beforeEach(() => {
  localStorage.clear();
  resetStartDraftMemoryForTests();
  Object.assign(state, { app: true, platform: 'ios', facebook: true });
  state.auth = { isLoading: false, isAuthenticated: false, user: null, error: null };
  state.loginWithApple.mockReset().mockResolvedValue(undefined);
  state.loginWithFacebook.mockReset().mockResolvedValue(undefined);
  state.loginWithGoogleIdToken.mockReset().mockResolvedValue(undefined);
  state.toast.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  delete (window as unknown as { Capacitor?: unknown }).Capacitor;
  document.documentElement.classList.remove('lt-bars-native', 'lt-app-splash');
  resetSystemBarsForTests();
});

describe('the held draft (services/startDraft)', () => {
  it('keeps the latest draft in memory and on the device, through a restart', () => {
    holdStartDraft({ ...DRAFT, screen: 'first' });
    holdStartDraft(DRAFT);
    expect(getStartDraft()).toEqual(DRAFT);
    resetStartDraftMemoryForTests(); // a new app start
    expect(getStartDraft()).toEqual(DRAFT);
    expect(startDraftLanguage()).toBe('en');
  });

  it('lapses after 24 hours', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-06T10:00:00Z'));
    holdStartDraft(DRAFT);
    vi.setSystemTime(Date.now() + START_DRAFT_TTL_MS - 1000);
    expect(getStartDraft()).toEqual(DRAFT);
    vi.setSystemTime(Date.now() + 2000);
    expect(getStartDraft()).toBeNull();
    expect(localStorage.getItem('lightor.startDraft')).toBeNull();
  });

  it('is gone once dropped (saved or refused)', () => {
    holdStartDraft(DRAFT);
    dropStartDraft();
    resetStartDraftMemoryForTests();
    expect(getStartDraft()).toBeNull();
  });
});

describe('the status bar icons (lib/systemBars)', () => {
  it('does nothing in an app with no StatusBar plugin', () => {
    expect(canSetSystemBars()).toBe(false);
    expect(() => setSystemBars('light-content')).not.toThrow();
    expect(document.documentElement.classList.contains('lt-bars-native')).toBe(false);
  });

  it('asks the plugin for light icons on a dark page and dark icons on a light one', () => {
    const setStyle = vi.fn().mockResolvedValue(undefined);
    (window as unknown as { Capacitor: unknown }).Capacitor = { isPluginAvailable: () => true, Plugins: { StatusBar: { setStyle } } };
    setSystemBars('light-content');
    setSystemBars('dark-content');
    expect(setStyle.mock.calls).toEqual([[{ style: 'DARK' }], [{ style: 'LIGHT' }]]);
    expect(document.documentElement.classList.contains('lt-bars-native')).toBe(true);
  });

  it("prefers Capacitor's own SystemBars plugin (LT-752)", () => {
    const bars = vi.fn().mockResolvedValue(undefined);
    const statusBar = vi.fn().mockResolvedValue(undefined);
    (window as unknown as { Capacitor: unknown }).Capacitor = {
      isPluginAvailable: () => true,
      Plugins: { SystemBars: { setStyle: bars }, StatusBar: { setStyle: statusBar } },
    };
    expect(canSetSystemBars()).toBe(true);
    setSystemBars('light-content');
    expect(bars).toHaveBeenCalledWith({ style: 'DARK' });
    expect(statusBar).not.toHaveBeenCalled();
  });

  it('on Android with a WebView older than 140 lets the icons follow the phone (the window band stays)', () => {
    const setStyle = vi.fn().mockResolvedValue(undefined);
    (window as unknown as { Capacitor: unknown }).Capacitor = { isPluginAvailable: () => true, Plugins: { SystemBars: { setStyle } } };
    const ua = vi.spyOn(navigator, 'userAgent', 'get');
    try {
      ua.mockReturnValue('Mozilla/5.0 (Linux; Android 16; wv) AppleWebKit/537.36 Chrome/133.0.6943.137 Mobile Safari/537.36');
      expect(drawsUnderStatusBar()).toBe(false);
      expect(canSetSystemBars()).toBe(false);
      setSystemBars('light-content');
      expect(setStyle).toHaveBeenLastCalledWith({ style: 'DEFAULT' });
      expect(document.documentElement.classList.contains('lt-bars-native')).toBe(false);
      ua.mockReturnValue('Mozilla/5.0 (Linux; Android 16; wv) AppleWebKit/537.36 Chrome/158.0.8127.92 Mobile Safari/537.36');
      expect(drawsUnderStatusBar()).toBe(true);
      setSystemBars('light-content');
      expect(setStyle).toHaveBeenLastCalledWith({ style: 'DARK' });
      expect(document.documentElement.classList.contains('lt-bars-native')).toBe(true);
    } finally {
      ua.mockRestore();
    }
  });

  it('keeps the loading screen\'s dark icons while it is up, then applies the latest page request as it fades', async () => {
    const setStyle = vi.fn().mockResolvedValue(undefined);
    (window as unknown as { Capacitor: unknown }).Capacitor = { isPluginAvailable: () => true, Plugins: { SystemBars: { setStyle } } };
    document.documentElement.classList.add('lt-app-splash');
    const splash = document.createElement('div');
    splash.id = 'lt-app-splash';
    document.body.appendChild(splash);
    try {
      setSystemBars('dark-content');
      setSystemBars('light-content');
      expect(setStyle).not.toHaveBeenCalled();
      expect(document.documentElement.classList.contains('lt-bars-native')).toBe(true);
      splash.classList.add('lt-splash-out');
      await Promise.resolve();
      await Promise.resolve();
      expect(setStyle.mock.calls).toEqual([[{ style: 'DARK' }]]);
      // Once it has gone, requests go straight through.
      setSystemBars('dark-content');
      expect(setStyle).toHaveBeenLastCalledWith({ style: 'LIGHT' });
    } finally {
      splash.remove();
    }
  });
});

describe('the status bar hidden on the building screens (LT-752)', () => {
  const plugin = () => {
    const bars = {
      setStyle: vi.fn().mockResolvedValue(undefined),
      hide: vi.fn().mockResolvedValue(undefined),
      show: vi.fn().mockResolvedValue(undefined),
    };
    (window as unknown as { Capacitor: unknown }).Capacitor = { isPluginAvailable: () => true, Plugins: { SystemBars: bars } };
    return bars;
  };
  const setVisibility = (value: 'visible' | 'hidden') => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => value });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  afterEach(() => {
    delete (document as unknown as { visibilityState?: unknown }).visibilityState;
  });

  it('does nothing on the web (no plugin)', () => {
    const release = hideStatusBar();
    expect(() => release()).not.toThrow();
  });

  it('hides only the status bar and shows it again on release, once', () => {
    const bars = plugin();
    const release = hideStatusBar();
    expect(bars.hide.mock.calls).toEqual([[{ bar: 'StatusBar' }]]);
    expect(bars.show).not.toHaveBeenCalled();
    release();
    release();
    expect(bars.show.mock.calls).toEqual([[{ bar: 'StatusBar' }]]);
  });

  it('counts holds: shown again only when the last one goes', () => {
    const bars = plugin();
    const first = hideStatusBar();
    const second = hideStatusBar();
    expect(bars.hide).toHaveBeenCalledTimes(1);
    first();
    expect(bars.show).not.toHaveBeenCalled();
    second();
    expect(bars.show).toHaveBeenCalledTimes(1);
  });

  it('hides again when the app comes back to the front, and not after release', () => {
    const bars = plugin();
    const release = hideStatusBar();
    setVisibility('hidden');
    expect(bars.hide).toHaveBeenCalledTimes(1);
    setVisibility('visible');
    expect(bars.hide).toHaveBeenCalledTimes(2);
    release();
    setVisibility('visible');
    expect(bars.hide).toHaveBeenCalledTimes(2);
  });

  it('waits for the loading screen to start fading', async () => {
    const bars = plugin();
    document.documentElement.classList.add('lt-app-splash');
    const splash = document.createElement('div');
    splash.id = 'lt-app-splash';
    document.body.appendChild(splash);
    try {
      hideStatusBar();
      setSystemBars('light-content');
      expect(bars.hide).not.toHaveBeenCalled();
      splash.classList.add('lt-splash-out');
      await Promise.resolve();
      await Promise.resolve();
      expect(bars.hide.mock.calls).toEqual([[{ bar: 'StatusBar' }]]);
      expect(bars.setStyle.mock.calls).toEqual([[{ style: 'DARK' }]]);
    } finally {
      splash.remove();
    }
  });

  it('released before the loading screen goes: the bar is never hidden', async () => {
    const bars = plugin();
    document.documentElement.classList.add('lt-app-splash');
    const splash = document.createElement('div');
    splash.id = 'lt-app-splash';
    document.body.appendChild(splash);
    try {
      hideStatusBar()();
      splash.remove();
      await Promise.resolve();
      await Promise.resolve();
      expect(bars.hide).not.toHaveBeenCalled();
    } finally {
      splash.remove();
    }
  });

  it('on Android with a WebView older than 140 leaves the bar alone', () => {
    const bars = plugin();
    const ua = vi.spyOn(navigator, 'userAgent', 'get');
    try {
      ua.mockReturnValue('Mozilla/5.0 (Linux; Android 16; wv) AppleWebKit/537.36 Chrome/133.0.6943.137 Mobile Safari/537.36');
      hideStatusBar()();
      expect(bars.hide).not.toHaveBeenCalled();
      expect(bars.show).not.toHaveBeenCalled();
    } finally {
      ua.mockRestore();
    }
  });

  it('/start hides it while open and shows it again on the way to /join', async () => {
    const bars = plugin();
    at('/start');
    expect(bars.hide).toHaveBeenCalledWith({ bar: 'StatusBar' });
    expect(bars.show).not.toHaveBeenCalled();
    const frame = screen.getByTitle('start.frameTitle') as HTMLIFrameElement;
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', { data: { type: 'LT_START_SIGNUP' }, origin: globals.registerOrigin, source: frame.contentWindow }));
    });
    expect(screen.getByTestId('join-page')).toBeInTheDocument();
    expect(bars.show).toHaveBeenCalledWith({ bar: 'StatusBar' });
    expect(bars.hide).toHaveBeenCalledTimes(1);
  });

  it('/join and /welcome never hide it', () => {
    const bars = plugin();
    const view = at('/join');
    view.unmount();
    at('/welcome');
    expect(bars.hide).not.toHaveBeenCalled();
  });
});

describe('/start: the wizard framed for a visitor with no account', () => {
  const frame = () => screen.getByTitle('start.frameTitle') as HTMLIFrameElement;
  const fromFrame = (data: unknown, origin = globals.registerOrigin, source: Window | null = frame().contentWindow) =>
    act(async () => {
      window.dispatchEvent(new MessageEvent('message', { data, origin, source }));
    });

  it('frames ?embed=start in the language, says hello on load and on READY, only to the register', async () => {
    at('/start');
    expect(frame().src).toBe(`${globals.registerOrigin}/?embed=start&lang=he`);
    const post = vi.spyOn(frame().contentWindow!, 'postMessage');
    fireEvent.load(frame());
    await fromFrame({ type: 'LT_START_READY' });
    expect(post.mock.calls).toEqual([
      [{ type: 'LT_START_HELLO' }, globals.registerOrigin],
      [{ type: 'LT_START_HELLO' }, globals.registerOrigin],
    ]);
    expect(screen.queryByText('onboarding.buildingBar.account')).toBeNull();
  });

  it('keeps the draft untouched and goes on to /join', async () => {
    at('/start');
    await fromFrame({ type: 'LT_START_SITE', draft: DRAFT });
    expect(getStartDraft()).toEqual(DRAFT);
    expect(screen.getByTestId('join-page')).toBeInTheDocument();
  });

  it('listens to the frame only: another origin or another window changes nothing', async () => {
    at('/start');
    await fromFrame({ type: 'LT_START_SITE', draft: DRAFT }, 'https://evil.example');
    await fromFrame({ type: 'LT_START_SITE', draft: DRAFT }, globals.registerOrigin, window);
    expect(getStartDraft()).toBeNull();
    expect(screen.getByTestId('start-page')).toBeInTheDocument();
  });

  // LT-755: the quick suggestions' scroll tick, from the frame only.
  it("answers the frame's LT_HAPTIC tick with a light tick, from the frame on the register's origin only", async () => {
    lightTickMock.mockReset();
    resetFrameHapticForTests();
    at('/start');
    await fromFrame({ type: 'LT_HAPTIC', kind: 'tick' }, 'https://evil.example');
    await fromFrame({ type: 'LT_HAPTIC', kind: 'tick' }, globals.registerOrigin, window);
    await fromFrame({ type: 'LT_HAPTIC', kind: 'buzz' });
    expect(lightTickMock).not.toHaveBeenCalled();
    await fromFrame({ type: 'LT_HAPTIC', kind: 'tick' });
    expect(lightTickMock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('start-page')).toBeInTheDocument();
  });

  it('"sign up first" goes to /join with no draft; "I have an account" to /login', async () => {
    holdStartDraft(DRAFT);
    const view = at('/start');
    await fromFrame({ type: 'LT_START_SIGNUP' });
    expect(getStartDraft()).toBeNull();
    expect(screen.getByTestId('join-page')).toBeInTheDocument();
    view.unmount();
    at('/start');
    await fromFrame({ type: 'LT_START_LOGIN' });
    expect(where()).toBe('/login');
  });

  it('on the web it is the sign-in page', () => {
    state.app = false;
    at('/start');
    expect(where()).toBe('/login');
  });
});

describe('/join: opening the account', () => {
  const labels = () => screen.getAllByRole('button').map((b) => b.getAttribute('data-testid'));

  it('on an iPhone: Apple first, then Google and Facebook, then email and "I have an account"', () => {
    holdStartDraft(DRAFT);
    at('/join');
    expect(labels()).toEqual(['join-apple', 'join-google', 'join-facebook']);
    expect(screen.getByTestId('join-email')).toHaveAttribute('href', '/signup');
    expect(screen.getByTestId('join-login')).toHaveAttribute('href', '/login');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('join.title_draft');
    expect(screen.getByText('join.body_draft')).toBeInTheDocument();
    expect(screen.getByTestId('join-back')).toHaveAttribute('href', '/start');
    for (const b of screen.getAllByRole('button')) expect(b.className).toContain('min-h-[52px]');
  });

  it('on Android: Google and Facebook, no Apple; Facebook off leaves Google alone', () => {
    state.platform = 'android';
    const view = at('/join');
    expect(labels()).toEqual(['join-google', 'join-facebook']);
    view.unmount();
    state.facebook = false;
    at('/join');
    expect(labels()).toEqual(['join-google']);
  });

  it('with no draft: "open an account", and back to the welcome screen', () => {
    at('/join');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('join.title');
    expect(screen.getByTestId('join-back')).toHaveAttribute('href', '/welcome');
  });

  it("each button runs the sign-in page's own handler with the phone's sheet", async () => {
    at('/join');
    fireEvent.click(screen.getByTestId('join-apple'));
    await waitFor(() => expect(state.loginWithApple).toHaveBeenCalledWith({ idToken: 'apple.jwt', nonce: 'n1' }));
    fireEvent.click(screen.getByTestId('join-facebook'));
    await waitFor(() => expect(state.loginWithFacebook).toHaveBeenCalledWith({ idToken: 'fb.jwt', nonce: 'n2' }));
    fireEvent.click(screen.getByTestId('join-google'));
    await waitFor(() => expect(state.loginWithGoogleIdToken).toHaveBeenCalledWith('google.jwt'));
  });

  it("a refused sign-in (the week's new-account limit) keeps the draft and shows the error", () => {
    holdStartDraft(DRAFT);
    state.auth.error = 'login.weeklyLimit';
    at('/join');
    expect(screen.getByTestId('join-error')).toHaveTextContent('login.weeklyLimit');
    expect(getStartDraft()).toEqual(DRAFT);
  });

  it('on the web it is the sign-in page', () => {
    state.app = false;
    at('/join');
    expect(where()).toBe('/login');
  });
});

describe('once there is a session (StartDraftHandoff)', () => {
  it('an account that already has a site: the draft goes, the owner is told once', () => {
    holdStartDraft(DRAFT);
    state.auth = { isLoading: false, isAuthenticated: true, user: { _id: 'u1', webConfig_id: 'old' }, error: null };
    const view = at('/');
    expect(getStartDraft()).toBeNull();
    expect(state.toast).toHaveBeenCalledTimes(1);
    expect(state.toast).toHaveBeenCalledWith('start.kept_existing', expect.anything());
    view.rerender(<MemoryRouter initialEntries={['/']}><StartDraftHandoff /></MemoryRouter>);
    expect(state.toast).toHaveBeenCalledTimes(1);
  });

  it('an account with no site: to the builder, where the draft is handed over', () => {
    holdStartDraft(DRAFT);
    state.auth = { isLoading: false, isAuthenticated: true, user: { _id: 'u1' }, error: null };
    at('/account');
    expect(where()).toBe('/design');
    expect(getStartDraft()).toEqual(DRAFT);
  });

  it('with no draft nothing happens', () => {
    state.auth = { isLoading: false, isAuthenticated: true, user: { _id: 'u1', webConfig_id: 'w' }, error: null };
    at('/appointments');
    expect(where()).toBe('/appointments');
    expect(state.toast).not.toHaveBeenCalled();
  });
});

describe('the new texts', () => {
  it.each(['he', 'en', 'ar', 'fr', 'es'])('%s has every key, with no em-dash', (lang) => {
    const raw = readFileSync(path.resolve(__dirname, `../../i18n/locales/${lang}.json`), 'utf8');
    const all = JSON.parse(raw) as Record<string, Record<string, string>>;
    for (const key of ['title', 'body', 'title_draft', 'body_draft', 'continue_with', 'email']) expect(all.join[key]).toBeTruthy();
    for (const key of ['frameTitle', 'kept_existing']) expect(all.start[key]).toBeTruthy();
    expect(all.join.continue_with).toContain('{{provider}}');
    expect(JSON.stringify({ join: all.join, start: all.start })).not.toContain('—');
  });
});
