import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, act, waitFor, fireEvent } from '@testing-library/react';
import SiteBuilder from '../../pages/SiteBuilder';
import { builderPass } from '../../services/authApi';
import { fetchWebConfig } from '../../store/slices/webConfigSlice';
import globals from '../../services/globals';
import { getStartDraft, holdStartDraft, resetStartDraftMemoryForTests } from '../../services/startDraft';
import { resetFrameHapticForTests } from '../../lib/frameHaptic';
import { resetSystemBarsForTests } from '../../lib/systemBars';

/**
 * LT-388 — a business with no site yet builds it with the signup wizard,
 * framed: the frame gets a builder pass and the owner's phone and email on
 * asking, and once it saved the site the account is reloaded so the editor
 * opens. Only the frame, on the register's origin, is listened to.
 */
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'he' } }) }));
const auth = vi.hoisted(() => ({
  user: { _id: 'u1', name: 'ארז זוהר', phone: '0584006014', email: 'owner@example.com' } as Record<string, unknown>,
  refreshUser: vi.fn(),
}));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ auth: { user: auth.user }, refreshUser: auth.refreshUser }),
}));
vi.mock('../../services/authApi', () => ({ builderPass: vi.fn() }));
const navigateMock = vi.hoisted(() => vi.fn());
vi.mock('react-router-dom', () => ({ useNavigate: () => navigateMock }));
const toastMock = vi.hoisted(() => vi.fn());
vi.mock('react-hot-toast', () => ({ default: toastMock }));
vi.mock('../../store/slices/webConfigSlice', () => ({
  fetchWebConfig: vi.fn((id: string) => ({ type: 'webConfig/fetch', id })),
}));
const dispatchMock = vi.hoisted(() => vi.fn());
vi.mock('../../hooks/useAppDispatch', () => ({ useAppDispatch: () => dispatchMock }));
const lightTickMock = vi.hoisted(() => vi.fn());
vi.mock('../../lib/haptics', () => ({ lightTick: lightTickMock, impact: vi.fn() }));

const frame = () => screen.getByTitle('siteBuilder.frameTitle') as HTMLIFrameElement;
const fromFrame = (data: unknown, origin = globals.registerOrigin, source: Window | null = frame().contentWindow) =>
  act(async () => {
    window.dispatchEvent(new MessageEvent('message', { data, origin, source }));
  });

describe('SiteBuilder', () => {
  beforeEach(() => {
    vi.mocked(builderPass).mockReset();
    auth.refreshUser.mockReset();
    dispatchMock.mockReset();
    vi.mocked(fetchWebConfig).mockClear();
    navigateMock.mockReset();
    toastMock.mockReset();
    localStorage.clear();
    resetStartDraftMemoryForTests();
  });

  it("frames the signup wizard in the owner's language, with a spinner until it loads", () => {
    render(<SiteBuilder />);
    expect(frame().src).toBe(`${globals.registerOrigin}/?embed=app&lang=he`);
    expect(screen.getByRole('status')).toBeInTheDocument();
    fireEvent.load(frame());
    expect(screen.queryByRole('status')).toBeNull();
  });

  // LT-713: the page, the frame and the loading cover are the wizard's own
  // black, so no other colour shows before the wizard paints.
  // LT-752: no status bar while building, inside the apps; back for the editor after it.
  it('hides the status bar while open and shows it again when it leaves', () => {
    const bars = { setStyle: vi.fn().mockResolvedValue(undefined), hide: vi.fn().mockResolvedValue(undefined), show: vi.fn().mockResolvedValue(undefined) };
    (window as unknown as { Capacitor?: unknown }).Capacitor = { isPluginAvailable: () => true, Plugins: { SystemBars: bars } };
    try {
      const view = render(<SiteBuilder />);
      expect(bars.hide).toHaveBeenCalledWith({ bar: 'StatusBar' });
      expect(bars.show).not.toHaveBeenCalled();
      view.unmount();
      expect(bars.show).toHaveBeenCalledWith({ bar: 'StatusBar' });
    } finally {
      delete (window as unknown as { Capacitor?: unknown }).Capacitor;
      document.documentElement.classList.remove('lt-bars-native');
      resetSystemBarsForTests();
    }
  });

  it("paints the page, the frame and the loading cover in the wizard's black", () => {
    render(<SiteBuilder />);
    for (const el of [screen.getByTestId('site-builder'), frame(), screen.getByRole('status')]) {
      expect(el.className).toContain('bg-black');
      expect(el.className).not.toContain('1e293b');
    }
  });

  it("hands the frame a pass and the owner's phone and email, on the register's origin only", async () => {
    vi.mocked(builderPass).mockResolvedValue('pass-1');
    render(<SiteBuilder />);
    const post = vi.spyOn(frame().contentWindow!, 'postMessage');

    await fromFrame({ type: 'LT_BUILDER_NEED_PASS' });
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith(
        { type: 'LT_BUILDER_PASS', token: 'pass-1', phone: '0584006014', email: 'owner@example.com', name: 'ארז' },
        globals.registerOrigin,
      ),
    );
  });

  // LT-724: an account may have no phone at all; the wizard gets none and builds on.
  it('hands the frame a pass with no phone for an owner who has none', async () => {
    const withPhone = auth.user;
    auth.user = { _id: 'u1', name: 'Dana', email: 'owner@example.com' };
    try {
      vi.mocked(builderPass).mockResolvedValue('pass-2');
      render(<SiteBuilder />);
      const post = vi.spyOn(frame().contentWindow!, 'postMessage');
      await fromFrame({ type: 'LT_BUILDER_NEED_PASS' });
      await waitFor(() =>
        expect(post).toHaveBeenCalledWith(
          { type: 'LT_BUILDER_PASS', token: 'pass-2', phone: undefined, email: 'owner@example.com', name: 'Dana' },
          globals.registerOrigin,
        ),
      );
    } finally {
      auth.user = withPhone;
    }
  });

  it('ignores another origin, and any window but the frame', async () => {
    vi.mocked(builderPass).mockResolvedValue('pass-1');
    render(<SiteBuilder />);
    await fromFrame({ type: 'LT_BUILDER_NEED_PASS' }, 'https://evil.example');
    await fromFrame({ type: 'LT_BUILDER_NEED_PASS' }, globals.registerOrigin, window);
    await fromFrame({ type: 'LT_BUILDER_DONE', webConfigId: 'wc-1' }, 'https://evil.example');
    expect(builderPass).not.toHaveBeenCalled();
    expect(auth.refreshUser).not.toHaveBeenCalled();
  });

  // LT-755: the quick suggestions' scroll tick, from the frame only.
  it("answers the frame's LT_HAPTIC tick with a light tick, from the frame on the register's origin only", async () => {
    lightTickMock.mockReset();
    resetFrameHapticForTests();
    render(<SiteBuilder />);
    await fromFrame({ type: 'LT_HAPTIC', kind: 'tick' }, 'https://evil.example');
    await fromFrame({ type: 'LT_HAPTIC', kind: 'tick' }, globals.registerOrigin, window);
    await fromFrame({ type: 'LT_HAPTIC', kind: 'buzz' });
    expect(lightTickMock).not.toHaveBeenCalled();
    await fromFrame({ type: 'LT_HAPTIC', kind: 'tick' });
    expect(lightTickMock).toHaveBeenCalledTimes(1);
  });

  it('reloads the account once the site is saved, so the editor opens on it', async () => {
    auth.refreshUser.mockResolvedValue({ _id: 'u1', webConfig_id: 'wc-1' });
    render(<SiteBuilder />);
    await fromFrame({ type: 'LT_BUILDER_DONE', webConfigId: 'wc-1' });
    expect(auth.refreshUser).toHaveBeenCalled();
    // The editor's page fetches the site the account now names.
    expect(dispatchMock).not.toHaveBeenCalled();
  });

  it('loads the saved site itself when the account does not reload', async () => {
    auth.refreshUser.mockResolvedValue(null);
    render(<SiteBuilder />);
    await fromFrame({ type: 'LT_BUILDER_DONE', webConfigId: 'wc-1' });
    await waitFor(() => expect(fetchWebConfig).toHaveBeenCalledWith('wc-1'));
    expect(dispatchMock).toHaveBeenCalledWith({ type: 'webConfig/fetch', id: 'wc-1' });
  });

  // LT-485 (Erel's iPhone): the room kept for the tab bar stayed while the
  // keyboard was up (the bar hides then), a black band right above the keys.
  it('keeps room for the tab bar, but not while the keyboard is up', () => {
    const viewport = { height: 800, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    const had = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
    try {
      const { unmount } = render(<SiteBuilder />);
      expect(screen.getByTestId('site-builder').className).toContain('pb-[calc(4.5rem+env(safe-area-inset-bottom))]');
      unmount();

      viewport.height = 420;
      render(<SiteBuilder />);
      const page = screen.getByTestId('site-builder');
      expect(page.className).not.toContain('pb-[calc(4.5rem');
      expect(page.className).toContain('pb-0');
    } finally {
      if (had) Object.defineProperty(window, 'visualViewport', had);
      else delete (window as { visualViewport?: unknown }).visualViewport;
    }
  });

  // LT-754: a site built at /start before the account: the frame gets the pass,
  // then the draft, byte for byte; DONE drops it; KEPT_EXISTING drops it, says so
  // and goes home. With no draft, nothing new is sent.
  describe('a site built before the account (LT-754)', () => {
    const draft = { v: 1, config: { businessName: 'Studio Ora', blocks: [{ kind: 'hero', title: 'שלום' }] }, screen: 'result', aiImagesJobId: 'job-9', language: 'en' };

    it('opens the frame in the draft\'s language, sends the pass and then the draft untouched', async () => {
      holdStartDraft(draft);
      vi.mocked(builderPass).mockResolvedValue('pass-r');
      render(<SiteBuilder />);
      expect(frame().src).toBe(`${globals.registerOrigin}/?embed=app&lang=en`);
      const post = vi.spyOn(frame().contentWindow!, 'postMessage');
      await fromFrame({ type: 'LT_BUILDER_NEED_PASS' });
      await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
      expect(post.mock.calls[0][0]).toMatchObject({ type: 'LT_BUILDER_PASS', token: 'pass-r' });
      expect(post.mock.calls[1]).toEqual([{ type: 'LT_BUILDER_RESTORE', draft }, globals.registerOrigin]);
      expect(JSON.stringify((post.mock.calls[1][0] as { draft: unknown }).draft)).toBe(JSON.stringify(draft));
      // A second pass (a retry in the frame) does not send it again.
      await fromFrame({ type: 'LT_BUILDER_NEED_PASS' });
      await waitFor(() => expect(post).toHaveBeenCalledTimes(3));
      expect(post.mock.calls[2][0]).toMatchObject({ type: 'LT_BUILDER_PASS' });
    });

    it('drops the draft once the site is saved, then reloads the account', async () => {
      holdStartDraft(draft);
      auth.refreshUser.mockResolvedValue({ webConfig_id: 'wc9' });
      render(<SiteBuilder />);
      await fromFrame({ type: 'LT_BUILDER_DONE', webConfigId: 'wc9' });
      expect(getStartDraft()).toBeNull();
      expect(auth.refreshUser).toHaveBeenCalled();
      expect(toastMock).not.toHaveBeenCalled();
    });

    it('an account that has a site keeps it: the draft goes, the owner is told, home', async () => {
      holdStartDraft(draft);
      auth.refreshUser.mockResolvedValue({ webConfig_id: 'old' });
      render(<SiteBuilder />);
      await fromFrame({ type: 'LT_BUILDER_KEPT_EXISTING' });
      expect(getStartDraft()).toBeNull();
      expect(toastMock).toHaveBeenCalledWith('start.kept_existing', expect.anything());
      expect(auth.refreshUser).toHaveBeenCalled();
      await waitFor(() => expect(navigateMock).toHaveBeenCalledWith('/', { replace: true }));
    });

    it('with no draft: the pass alone, in the owner\'s language, as before', async () => {
      vi.mocked(builderPass).mockResolvedValue('pass-n');
      render(<SiteBuilder />);
      expect(frame().src).toBe(`${globals.registerOrigin}/?embed=app&lang=he`);
      const post = vi.spyOn(frame().contentWindow!, 'postMessage');
      await fromFrame({ type: 'LT_BUILDER_NEED_PASS' });
      await waitFor(() => expect(post).toHaveBeenCalledTimes(1));
      await new Promise((r) => setTimeout(r, 20));
      expect(post).toHaveBeenCalledTimes(1);
    });
  });
});
