import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Globe } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isAppShell } from '../lib/platform';
import {
  LANGUAGE_NAMES,
  SUPPORTED_LANGUAGES,
  currentLanguageOf,
  rememberLanguage,
  type SupportedLanguage,
} from '../i18n/language';

// The order the chooser lists them in: Hebrew first, as everywhere in Lightor.
const CHOOSER_ORDER: SupportedLanguage[] = ['he', 'en', 'es', 'fr', 'ar'];

/**
 * LT-753: the app's first screen for a visitor never signed in on this device
 * (lib/welcome.ts decides): Lighty waving, one line about what Lightor does,
 * and the two ways on - building a site first (/start, LT-754; it was the
 * signup until then) or signing in (/login).
 * The loading screen's lavender, so Lighty's run fades into the same colour.
 * On the web it is the sign-in page. LT-755: in the app it opens whenever it is
 * asked for, a device that had a session too (it starts on the sign-in page,
 * whose back link leads here, the only way to a new account in the apps).
 *
 * LT-755: under the buttons, a quiet language choice. One native <select>
 * dressed as a small "globe, name, chevron" pill: five names in a row do not
 * fit a 375-wide phone at 44 px targets, and the phone's own picker opens.
 * A choice switches i18n at once (the same call the Account page makes; the
 * config stores it as `i18nextLng`) and is kept in `lt_lang` like the
 * Account page's, so /start's wizard frame (`lang=` from i18n.language),
 * /login and /join all follow it.
 */
const Welcome: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { auth } = useAuth();

  if (!isAppShell()) return <Navigate to="/login" replace />;
  // As the sign-in page: nothing while the session check runs.
  if (auth.isLoading) return null;
  if (auth.isAuthenticated) return <Navigate to="/" replace />;

  document.title = t('welcome.title');

  const current = currentLanguageOf(i18n.language);
  const chooseLanguage = (value: string) => {
    if (!(SUPPORTED_LANGUAGES as readonly string[]).includes(value) || value === current) return;
    void i18n.changeLanguage(value);
    rememberLanguage(value);
  };

  return (
    <main
      dir={i18n.dir?.() ?? 'rtl'}
      className="lt-welcome fixed inset-0 flex flex-col overflow-y-auto bg-[#f1eefb] text-[#1e1b4b]"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top) + 1.5rem)',
        paddingBottom: 'calc(env(safe-area-inset-bottom) + 1.25rem)',
        paddingLeft: 'calc(env(safe-area-inset-left) + 1.25rem)',
        paddingRight: 'calc(env(safe-area-inset-right) + 1.25rem)',
      }}
      data-testid="welcome-page"
    >
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="relative h-[210px] w-[210px] shrink-0">
          {/* His ground shadow, as on the loading screen. */}
          <div
            aria-hidden="true"
            className="absolute left-[30px] right-[30px] top-[180px] h-[26px]"
            style={{ background: 'radial-gradient(closest-side, rgba(60, 40, 120, .22), rgba(60, 40, 120, 0))' }}
          />
          <img src="/lighty-wave.webp" alt="" width={210} height={210} className="relative h-full w-full" />
        </div>
        <h1 className="mt-6 max-w-sm text-[1.75rem] font-bold leading-tight">{t('welcome.title')}</h1>
        <p className="mt-3 max-w-sm text-lg leading-relaxed text-[#4a4470]">{t('welcome.body')}</p>
      </div>

      <div className="mx-auto mt-8 flex w-full max-w-sm shrink-0 flex-col gap-3">
        <Link
          to="/start"
          className="flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-primary-dark px-5 py-3 text-center text-lg font-semibold text-white shadow-md focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-dark/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f1eefb]"
          data-testid="welcome-new"
        >
          {t('welcome.new_account')}
        </Link>
        <Link
          to="/login"
          className="flex min-h-[52px] w-full items-center justify-center rounded-2xl border-2 border-[#d9d0f5] bg-white px-5 py-3 text-center text-lg font-semibold text-[#3b2a7a] focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-dark/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f1eefb]"
          data-testid="welcome-login"
        >
          {t('welcome.have_account')}
        </Link>

        <div className="relative mt-2 inline-flex self-center min-h-[44px] items-center gap-1.5 rounded-full px-3 text-[0.95rem] text-[#4a4470] focus-within:ring-2 focus-within:ring-primary-dark/40">
          <Globe aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span aria-hidden="true" lang={current}>{LANGUAGE_NAMES[current]}</span>
          <ChevronDown aria-hidden="true" className="h-4 w-4 shrink-0" />
          {/* The real control, invisible over the pill: the phone's own picker. */}
          <select
            value={current}
            onChange={(e) => chooseLanguage(e.target.value)}
            aria-label={t('welcome.language')}
            className="absolute inset-0 h-full w-full cursor-pointer appearance-none opacity-0"
            data-testid="welcome-language"
          >
            {CHOOSER_ORDER.map((lng) => (
              <option key={lng} value={lng} lang={lng}>
                {LANGUAGE_NAMES[lng]}
              </option>
            ))}
          </select>
        </div>
      </div>
    </main>
  );
};

export default Welcome;
