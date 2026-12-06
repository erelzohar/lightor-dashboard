import React, { useEffect } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, ArrowRight, Mail } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isAppShell, nativePlatform } from '../lib/platform';
import { useStartDraftHeld } from '../services/startDraft';
import { useSocialSignIn } from '../hooks/useSocialSignIn';
import { AppleMark, FacebookMark, GoogleMark } from '../components/auth/SocialIcons';
import { setSystemBars } from '../lib/systemBars';

const BUTTON =
  'flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-2xl px-5 py-3 text-center text-base font-semibold focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-dark/40 focus-visible:ring-offset-2 focus-visible:ring-offset-[#f1eefb]';

/**
 * LT-754 - the app's way to open an account, after the visitor built a site
 * at /start (or chose to sign up first): the same social sign-ins the sign-in
 * page offers on this phone (useSocialSignIn: Apple on iOS first, Google,
 * Facebook when it is on), then the email signup (/signup), then "I already
 * have an account". A session from any of them opens the app, where the held
 * draft is handed to the builder (SiteBuilder). The welcome screen's light look.
 */
const Join: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { auth } = useAuth();
  const held = useStartDraftHeld();
  const social = useSocialSignIn();
  const appShell = isAppShell();

  useEffect(() => {
    if (appShell) setSystemBars('dark-content');
  }, [appShell]);

  if (!appShell) return <Navigate to="/login" replace />;
  if (auth.isLoading) return null;
  if (auth.isAuthenticated) return <Navigate to="/" replace />;

  document.title = t(held ? 'join.title_draft' : 'join.title');
  const BackArrow = i18n.dir?.() === 'rtl' ? ArrowRight : ArrowLeft;
  const error = social.error ?? auth.error;
  const appleFirst = nativePlatform() === 'ios';

  const apple = social.onApple && (
    <button key="apple" type="button" onClick={social.onApple} data-testid="join-apple" className={`${BUTTON} bg-black text-white`}>
      <AppleMark className="w-5 h-5 shrink-0" />
      {t('join.continue_with', { provider: 'Apple' })}
    </button>
  );
  const google = (
    <button key="google" type="button" onClick={social.onGoogle} data-testid="join-google" className={`${BUTTON} border-2 border-[#d9d0f5] bg-white text-[#1e1b4b]`}>
      <GoogleMark className="w-5 h-5 shrink-0" />
      {t('join.continue_with', { provider: 'Google' })}
    </button>
  );
  const facebook = social.onFacebook && (
    <button key="facebook" type="button" onClick={social.onFacebook} data-testid="join-facebook" className={`${BUTTON} bg-[#1877F2] text-white`}>
      <FacebookMark className="w-5 h-5 shrink-0" fill="#ffffff" />
      {t('join.continue_with', { provider: 'Facebook' })}
    </button>
  );
  const buttons = appleFirst ? [apple, google, facebook] : [google, facebook, apple];

  return (
    <main
      dir={i18n.dir?.() ?? 'rtl'}
      className="fixed inset-0 flex flex-col overflow-y-auto bg-[#f1eefb] text-[#1e1b4b]"
      style={{
        paddingTop: 'calc(env(safe-area-inset-top) + 0.5rem)',
        paddingBottom: 'calc(env(safe-area-inset-bottom) + 1.25rem)',
        paddingLeft: 'calc(env(safe-area-inset-left) + 1.25rem)',
        paddingRight: 'calc(env(safe-area-inset-right) + 1.25rem)',
      }}
      data-testid="join-page"
    >
      <div className="shrink-0">
        <Link
          to={held ? '/start' : '/welcome'}
          className="inline-flex items-center gap-1.5 py-2 text-sm font-medium text-[#3b2a7a]"
          data-testid="join-back"
        >
          <BackArrow size={16} aria-hidden="true" />
          {t('welcome.back')}
        </Link>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <div className="relative h-[150px] w-[150px] shrink-0">
          <div
            aria-hidden="true"
            className="absolute left-[22px] right-[22px] top-[128px] h-[20px]"
            style={{ background: 'radial-gradient(closest-side, rgba(60, 40, 120, .22), rgba(60, 40, 120, 0))' }}
          />
          <img src="/lighty-wave.webp" alt="" width={150} height={150} className="relative h-full w-full" />
        </div>
        <h1 className="mt-4 max-w-sm text-[1.6rem] font-bold leading-tight">{t(held ? 'join.title_draft' : 'join.title')}</h1>
        <p className="mt-2 max-w-sm text-lg leading-relaxed text-[#4a4470]">{t(held ? 'join.body_draft' : 'join.body')}</p>
      </div>

      <div className="mx-auto mt-6 flex w-full max-w-sm shrink-0 flex-col gap-3">
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" data-testid="join-error">
            {error}
          </p>
        )}
        {buttons.filter(Boolean)}
        <Link to="/signup" className={`${BUTTON} bg-primary-dark text-white shadow-md`} data-testid="join-email">
          <Mail className="w-5 h-5 shrink-0" aria-hidden="true" />
          {t('join.email')}
        </Link>
        <Link to="/login" className="mx-auto py-3 text-base font-semibold text-[#3b2a7a] underline-offset-4 hover:underline" data-testid="join-login">
          {t('welcome.have_account')}
        </Link>
      </div>
    </main>
  );
};

export default Join;
