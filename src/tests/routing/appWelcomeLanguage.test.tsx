import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, within, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, Link } from 'react-router-dom';

/**
 * LT-755 - a language choice on the app's welcome screen. Real i18n here (the
 * other welcome tests stub react-i18next), so a switch shows in the texts,
 * is stored, and reaches the wizard frame at /start.
 */

const state = vi.hoisted(() => ({ auth: { isLoading: false, isAuthenticated: false } as Record<string, unknown> }));

vi.mock('../../lib/platform', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/platform')>()),
  isAppShell: () => true,
  isNativeApp: () => true,
}));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ auth: { user: null as unknown, token: null as unknown, error: null as unknown, ...state.auth } }),
}));

import i18n from '../../i18n/config';
import he from '../../i18n/locales/he.json';
import en from '../../i18n/locales/en.json';
import fr from '../../i18n/locales/fr.json';
import { LANGUAGE_COOKIE, STORED_LANGUAGE_KEY } from '../../i18n/language';
import Welcome from '../../pages/Welcome';
import Start from '../../pages/Start';

const clearCookie = () => {
  document.cookie = `${LANGUAGE_COOKIE}=; Path=/; Max-Age=0`;
};

const start = () =>
  render(
    <MemoryRouter initialEntries={['/welcome']}>
      <Routes>
        <Route path="/welcome" element={<><Welcome /><Link to="/start">to-start</Link></>} />
        <Route path="/start" element={<Start />} />
        <Route path="/login" element={<p>login</p>} />
      </Routes>
    </MemoryRouter>,
  );

const chooser = () => screen.getByRole('combobox', { name: i18n.t('welcome.language') });

beforeEach(async () => {
  localStorage.clear();
  clearCookie();
  await act(async () => {
    await i18n.changeLanguage('he');
  });
  localStorage.clear();
});
afterEach(async () => {
  await act(async () => {
    await i18n.changeLanguage('he');
  });
  localStorage.clear();
  clearCookie();
});

describe('the welcome screen\'s language choice (LT-755)', () => {
  it('lists the five languages, each in its own words, with the current one chosen', () => {
    start();
    const select = chooser() as HTMLSelectElement;
    expect(select).toHaveAccessibleName(he.welcome.language);
    const options = within(select).getAllByRole('option') as HTMLOptionElement[];
    expect(options.map((o) => o.textContent)).toEqual(['עברית', 'English', 'Español', 'Français', 'العربية']);
    expect(options.map((o) => o.value)).toEqual(['he', 'en', 'es', 'fr', 'ar']);
    expect(select.value).toBe('he');
    expect(options[0].selected).toBe(true);
  });

  it('a choice switches the screen at once and is kept (i18nextLng and lt_lang)', async () => {
    start();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(he.welcome.title);
    await act(async () => {
      fireEvent.change(chooser(), { target: { value: 'en' } });
    });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(en.welcome.title);
    expect(screen.getByTestId('welcome-new')).toHaveTextContent(en.welcome.new_account);
    expect(screen.getByTestId('welcome-login')).toHaveTextContent(en.welcome.have_account);
    expect(screen.getByTestId('welcome-page')).toHaveAttribute('dir', 'ltr');
    expect((chooser() as HTMLSelectElement).value).toBe('en');
    expect(localStorage.getItem(STORED_LANGUAGE_KEY)).toBe('en');
    expect(document.cookie).toContain(`${LANGUAGE_COOKIE}=en`);
  });

  it('back to a right-to-left language turns the screen around', async () => {
    start();
    await act(async () => {
      fireEvent.change(chooser(), { target: { value: 'fr' } });
    });
    expect(screen.getByTestId('welcome-page')).toHaveAttribute('dir', 'ltr');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(fr.welcome.title);
    await act(async () => {
      fireEvent.change(chooser(), { target: { value: 'ar' } });
    });
    expect(screen.getByTestId('welcome-page')).toHaveAttribute('dir', 'rtl');
  });

  it('the wizard frame at /start opens in the chosen language', async () => {
    start();
    await act(async () => {
      fireEvent.change(chooser(), { target: { value: 'es' } });
    });
    fireEvent.click(screen.getByText('to-start'));
    const frame = screen.getByTitle(i18n.t('start.frameTitle')) as HTMLIFrameElement;
    expect(new URL(frame.src).searchParams.get('lang')).toBe('es');
  });
});
