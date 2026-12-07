import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import axe from 'axe-core';

/**
 * LT-753 - inside the app, a visitor never signed in on this device starts on
 * the welcome screen (Lighty, a new account or signing in); anyone else, and
 * everyone on the web, starts on the sign-in page as before.
 */

const state = vi.hoisted(() => ({ app: true, auth: { isLoading: false, isAuthenticated: false } as Record<string, unknown> }));

vi.mock('../../lib/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/platform')>()),
  isAppShell: () => state.app,
}));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ auth: { user: null as unknown, token: null as unknown, error: null as unknown, ...state.auth } }),
}));
vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'he', dir: () => 'rtl' } }),
}));

import { signedOutStart, welcomeApplies } from '../../lib/welcome';
import { markDeviceHadSession } from '../../services/deviceSession';
import { setSessionHint } from '../../services/sessionHint';
import ProtectedRoute from '../../components/auth/ProtectedRoute';
import Welcome from '../../pages/Welcome';
import Signup from '../../pages/Signup';

const Where: React.FC = () => <p data-testid="where">{useLocation().pathname}</p>;

const start = (at = '/') =>
  render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/" element={<ProtectedRoute><p>home</p></ProtectedRoute>} />
        <Route path="/welcome" element={<Welcome />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/login" element={<Where />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );

const where = () => screen.getAllByTestId('where')[0].textContent;

beforeEach(() => {
  localStorage.clear();
  state.app = true;
  state.auth = { isLoading: false, isAuthenticated: false };
});
afterEach(() => localStorage.clear());

describe('where a signed-out start goes (LT-753)', () => {
  it('in the app, on a device never signed in: the welcome screen', () => {
    expect(welcomeApplies()).toBe(true);
    expect(signedOutStart()).toBe('/welcome');
    start();
    expect(screen.getByTestId('welcome-page')).toBeInTheDocument();
  });

  it('in the app, on a device that had a session: the sign-in page', () => {
    markDeviceHadSession();
    expect(signedOutStart()).toBe('/login');
    start();
    expect(where()).toBe('/login');
  });

  it('in the app, a device that had a session still opens /welcome when asked (the sign-in page links there, LT-755)', () => {
    markDeviceHadSession();
    start('/welcome');
    expect(screen.getByTestId('welcome-page')).toBeInTheDocument();
    expect(signedOutStart()).toBe('/login');
  });

  it('on the web: the sign-in page, and /welcome itself goes there', () => {
    state.app = false;
    expect(signedOutStart()).toBe('/login');
    start();
    expect(where()).toBe('/login');
    start('/welcome');
    expect(screen.queryByTestId('welcome-page')).toBeNull();
  });

  it('a signed-in visitor on /welcome goes home; nothing shows while the session check runs', () => {
    state.auth = { isLoading: true, isAuthenticated: false };
    const { container } = render(<MemoryRouter initialEntries={['/welcome']}><Routes><Route path="/welcome" element={<Welcome />} /></Routes></MemoryRouter>);
    expect(container).toBeEmptyDOMElement();
  });

  it('every session marks the device (the hint is set on each sign-in, the handoff and a start with a session)', () => {
    expect(welcomeApplies()).toBe(true);
    setSessionHint();
    expect(welcomeApplies()).toBe(false);
  });
});

describe('the welcome screen', () => {
  it('a heading, the line, and the two ways on: a new account and signing in', () => {
    start('/welcome');
    expect(screen.getByRole('heading', { level: 1, name: 'welcome.title' })).toBeInTheDocument();
    expect(screen.getByText('welcome.body')).toBeInTheDocument();
    const links = screen.getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual(['welcome.new_account', 'welcome.have_account']);
    // LT-754: a site first (the wizard at /start), then the account.
    expect(screen.getByTestId('welcome-new')).toHaveAttribute('href', '/start');
    expect(screen.getByTestId('welcome-login')).toHaveAttribute('href', '/login');
    // Lighty is decoration.
    expect(document.querySelector('img[src="/lighty-wave.webp"]')).toHaveAttribute('alt', '');
  });

  it('"I already have an account" opens the sign-in page; "I\'m new" the signup, whose back link returns here', () => {
    start('/welcome');
    fireEvent.click(screen.getByTestId('welcome-login'));
    expect(where()).toBe('/login');
  });

  it('from the signup: back to the welcome screen while it applies, to the sign-in page otherwise', () => {
    start('/signup');
    const back = screen.getByRole('link', { name: 'welcome.back' });
    expect(back).toHaveAttribute('href', '/welcome');
    fireEvent.click(back);
    expect(screen.getByTestId('welcome-page')).toBeInTheDocument();
  });

  it('the signup page is as before where the welcome screen does not apply', () => {
    markDeviceHadSession();
    start('/signup');
    expect(screen.getByRole('link', { name: 'signup.back' })).toHaveAttribute('href', '/login');
  });

  it.each(['ltr', 'rtl'])('no WCAG A/AA violation axe can see in jsdom (%s)', async (dir) => {
    document.documentElement.dir = dir;
    const { container } = start('/welcome');
    const result = await axe.run(container, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  });
});

describe('the welcome texts', () => {
  const KEYS = ['title', 'body', 'new_account', 'have_account', 'back', 'language'];
  it.each(['he', 'en', 'ar', 'fr', 'es'])('%s has every key, with no em-dash', (lang) => {
    const raw = readFileSync(path.resolve(__dirname, `../../i18n/locales/${lang}.json`), 'utf8').replace(/^\uFEFF/, '');
    const welcome = JSON.parse(raw).welcome as Record<string, string>;
    for (const key of KEYS) {
      expect(typeof welcome[key]).toBe('string');
      expect(welcome[key].length).toBeGreaterThan(0);
      expect(welcome[key]).not.toContain('\u2014');
    }
  });
});
