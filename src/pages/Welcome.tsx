import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { welcomeApplies } from '../lib/welcome';

/**
 * LT-753: the app's first screen for a visitor never signed in on this device
 * (lib/welcome.ts decides): Lighty waving, one line about what Lightor does,
 * and the two ways on - building a site first (/start, LT-754; it was the
 * signup until then) or signing in (/login).
 * The loading screen's lavender, so Lighty's run fades into the same colour.
 * Anywhere else (the web, a device that had a session) it is the sign-in page.
 */
const Welcome: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { auth } = useAuth();

  if (!welcomeApplies()) return <Navigate to="/login" replace />;
  // As the sign-in page: nothing while the session check runs.
  if (auth.isLoading) return null;
  if (auth.isAuthenticated) return <Navigate to="/" replace />;

  document.title = t('welcome.title');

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
      </div>
    </main>
  );
};

export default Welcome;
