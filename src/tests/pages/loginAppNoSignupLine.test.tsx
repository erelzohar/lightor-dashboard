import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import { markDeviceHadSession, forgetDeviceSession } from '../../services/deviceSession';
import { setSessionHint, clearSessionHint } from '../../services/sessionHint';
import { signedOutStart } from '../../lib/welcome';

/**
 * LT-755 (Erel 2026-12-07) - in the apps the sign-in page has no
 * "no account? sign up" line: the welcome screen is the way to a new account.
 * So the back link to the welcome screen is there in every case a signed-out
 * person lands on /login in the app (from the welcome screen, a returning
 * device, after signing out), and the welcome screen opens from it. The web
 * keeps the line and has no back link.
 */

const state = vi.hoisted(() => ({ app: true }));

vi.mock('../../lib/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/platform')>()),
  isAppShell: () => state.app,
  isNativeApp: () => state.app,
  canOfferPurchases: () => !state.app,
  nativePlatform: () => (state.app ? 'ios' : 'web'),
}));
vi.mock('../../lib/facebookSignIn', () => ({
  FACEBOOK_APP_ID: 'fb-app',
  facebookSignInAvailable: () => false,
  isFacebookCancel: () => false,
  nativeFacebookSignIn: vi.fn(),
}));
vi.mock('@react-oauth/google', () => ({ useGoogleLogin: () => () => {} }));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    auth: { isLoading: false, isAuthenticated: false, error: null as string | null, user: null as unknown, token: null as unknown },
    login: vi.fn(), loginWithGoogle: vi.fn(), loginWithGoogleIdToken: vi.fn(), loginWithApple: vi.fn(),
    loginWithFacebook: vi.fn(), loading: false,
  }),
}));
vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({
    t: (key: string) => key,
    i18n: { dir: () => 'rtl', language: 'he', exists: () => true, changeLanguage: async () => {} },
  }),
}));

import Login from '../../pages/Login';
import Welcome from '../../pages/Welcome';

const Where: React.FC = () => <p data-testid="where">{useLocation().pathname}</p>;

const page = () =>
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/welcome" element={<Welcome />} />
      </Routes>
      <Where />
    </MemoryRouter>,
  );

const expectAppLogin = () => {
  expect(screen.queryByText('login.noAccount', { exact: false })).toBeNull();
  expect(screen.queryByText('login.registerHere')).toBeNull();
  expect(document.querySelector('a[href="/signup"]')).toBeNull();
  const back = screen.getByTestId('login-back-to-welcome');
  expect(back).toHaveAttribute('href', '/welcome');
  fireEvent.click(back);
  expect(screen.getByTestId('where')).toHaveTextContent('/welcome');
  expect(screen.getByTestId('welcome-page')).toBeInTheDocument();
};

beforeEach(() => {
  localStorage.clear();
  state.app = true;
});
afterEach(() => localStorage.clear());

describe('the sign-in page in the app (LT-755)', () => {
  it('a device never signed in (from the welcome screen): no sign-up line, back to the welcome screen', () => {
    page();
    expectAppLogin();
  });

  it('a returning device (lightor.hadSession set, which starts here): the same', () => {
    markDeviceHadSession();
    expect(signedOutStart()).toBe('/login');
    page();
    expectAppLogin();
    // Opening the welcome screen does not change where the next start goes.
    expect(signedOutStart()).toBe('/login');
  });

  it('after signing out (the hint gone, the device flag kept): the same', () => {
    setSessionHint();
    clearSessionHint();
    page();
    expectAppLogin();
  });

  it('after the account was deleted (the device flag forgotten): the same', () => {
    markDeviceHadSession();
    forgetDeviceSession();
    page();
    expectAppLogin();
  });
});

describe('the sign-in page on the web', () => {
  it('keeps the sign-up line to the register site, and has no back link', () => {
    state.app = false;
    page();
    expect(screen.getByText('login.noAccount', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('login.registerHere').closest('a')).toHaveAttribute('href', 'https://register.lightor.app/?lang=he');
    expect(screen.queryByTestId('login-back-to-welcome')).toBeNull();
  });
});
