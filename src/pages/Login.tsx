import React from 'react';
import { useAuth } from '../contexts/AuthContext';
import { Link, Navigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { welcomeApplies } from '../lib/welcome';
import { useTranslation } from 'react-i18next';
import { useGoogleLogin } from '@react-oauth/google';
import FacebookLoginPkg from '@greatsumini/react-facebook-login';
import { SignInCard } from '../components/ui/sign-in-card-2';
import { isNativeApp } from '../lib/platform';
import { appleSignInAvailable, isAppleCancel, signInWithApple } from '../lib/appleSignIn';
import { FACEBOOK_APP_ID, facebookSignInAvailable, isFacebookCancel, nativeFacebookSignIn } from '../lib/facebookSignIn';
import OfflineScreen from '../components/auth/OfflineScreen';
import { lightorPageUrl } from '../i18n/language';

// CJS/ESM interop: Vite may expose the whole module object as the default
const NATIVE_GOOGLE_ENABLED = true;

const FacebookLogin =
  (FacebookLoginPkg as { default?: typeof FacebookLoginPkg }).default ?? FacebookLoginPkg;
import { motion } from 'framer-motion';
import { weeklyLimitMessage } from '../utils/accountPace';

const Login: React.FC = () => {
  const { auth, login, loginWithGoogle, loginWithGoogleIdToken, loginWithApple, loginWithFacebook, loading } = useAuth();
  const { t, i18n } = useTranslation();
  const [nativeError, setNativeError] = React.useState<string | null>(null);

  const googleLogin = useGoogleLogin({
    onSuccess: (codeResponse) => loginWithGoogle(codeResponse.access_token),
    onError: (error) => console.log('Login Failed:', error),
  });

  // Native app (LT-128 §3): Google refuses its OAuth pages inside embedded
  // WebViews, so the popup above cannot work there. The Firebase plugin runs
  // the system sign-in sheet and yields an ID token. Loaded on demand so the
  // web bundle never carries firebase/auth. Without a Firebase config file
  // (not in the repo yet) the plugin throws — that is the ordinary login
  // error, not a crash.
  /** The `aud` claim of an ID token — the OAuth client id it was issued for. */
  const audienceOf = (jwt: string): string => {
    try {
      const payload = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return String(JSON.parse(atob(payload)).aud ?? '');
    } catch {
      return '';
    }
  };

  const nativeGoogleLogin = async () => {
    setNativeError(null);
    let idToken = '';
    try {
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
      const result = await FirebaseAuthentication.signInWithGoogle();
      idToken = result.credential?.idToken ?? '';
      if (!idToken) throw new Error('No ID token');
      await loginWithGoogleIdToken(idToken);
    } catch (err) {
      // Surface the real cause: the API's message, or the plugin's. A user
      // backing out of Google's sheet is not an error at all.
      const e = err as { response?: { data?: { error?: string } }; message?: string; code?: string };
      let message = e.response?.data?.error || e.message || 'Google login failed';
      if (/cancel/i.test(message) || e.code === '-5') return;
      // The server rejects a token whose client id is missing from its
      // GOOGLE_MOBILE_CLIENT_IDS, which looks identical to a bad token from
      // the outside. Naming the id turns it into a one-line fix.
      const aud = audienceOf(idToken);
      if (aud && /invalid google token/i.test(message)) message += ` - client id ${aud}`;
      setNativeError(weeklyLimitMessage(err, t, i18n?.language ?? 'he') ?? message);
    }
  };
  const onGoogleLogin = isNativeApp() ? nativeGoogleLogin : () => googleLogin();

  // LT-383: Sign in with Apple — Apple's sheet in the app, Apple's popup on
  // the web (once its Services ID exists). Backing out is not an error.
  const appleLogin = async () => {
    setNativeError(null);
    try {
      await loginWithApple(await signInWithApple());
    } catch (err) {
      if (isAppleCancel(err)) return;
      // The API's own words when it answered; Apple's sheet speaks in system
      // codes ("AuthorizationError error 1000"), so those get our sentence.
      const e = err as { response?: { data?: { error?: string; code?: string } } };
      setNativeError(weeklyLimitMessage(err, t, i18n?.language ?? 'he') ?? (e.response?.data?.code === 'APPLE_NO_EMAIL'
        ? t('login.appleNoEmail')
        : e.response?.data?.error || t('login.appleFailed')));
    }
  };

  // LT-552: Facebook's own sheet in the app (the browser popup is refused
  // inside web views), the JS SDK's popup on the web. Backing out is not an
  // error; the API's refusals land in auth.error through loginWithFacebook.
  const nativeFacebookLogin = async () => {
    setNativeError(null);
    let credential;
    try {
      credential = await nativeFacebookSignIn();
    } catch (err) {
      if (!isFacebookCancel(err)) setNativeError(t('login.facebookFailed'));
      return;
    }
    await loginWithFacebook(credential);
  };

  if (auth.isLoading) return null;
  if (auth.isAuthenticated) return <Navigate to="/" />;
  // LT-614: a session is expected but the server could not be asked.
  if (auth.offline) return <OfflineScreen />;

  document.title = t('login.title');
  const BackArrow = i18n.dir?.() === 'rtl' ? ArrowRight : ArrowLeft;

  const page = (onFacebookLogin?: () => void) => (
        <div className="min-h-screen flex flex-col lg:flex-row w-full">

          {/* ── Left panel: Lightor hero (desktop only) ── */}
          <div className="hidden lg:flex flex-1 relative overflow-hidden items-center justify-center bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">

            {/* Animated blobs */}
            <div className="absolute top-0 -left-4 w-72 h-72 bg-purple-500/30 rounded-full mix-blend-screen filter blur-xl opacity-70 animate-blob" />
            <div className="absolute top-0 -right-4 w-72 h-72 bg-cyan-500/30 rounded-full mix-blend-screen filter blur-xl opacity-70 animate-blob animation-delay-2000" />
            <div className="absolute -bottom-8 left-20 w-72 h-72 bg-indigo-500/30 rounded-full mix-blend-screen filter blur-xl opacity-70 animate-blob animation-delay-4000" />

            {/* SVG wave overlay */}
            <div className="absolute inset-0 opacity-20 pointer-events-none">
              <svg className="absolute inset-0 w-full h-full" preserveAspectRatio="none" viewBox="0 0 1440 560">
                <defs>
                  <linearGradient id="wave-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#a855f7" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.1" />
                  </linearGradient>
                </defs>
                <path
                  fill="url(#wave-gradient)"
                  d="M0,224L48,213.3C96,203,192,181,288,181.3C384,181,480,203,576,218.7C672,235,768,245,864,234.7C960,224,1056,192,1152,186.7C1248,181,1344,203,1392,213.3L1440,224L1440,560L1392,560C1344,560,1248,560,1152,560C1056,560,960,560,864,560C768,560,672,560,576,560C480,560,384,560,288,560C192,560,96,560,48,560L0,560Z"
                />
              </svg>
            </div>

            {/* Brand content */}
            <div className="relative z-10 flex flex-col items-center gap-4 px-12 text-center max-w-md">
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.9, type: 'spring' }}
                className="inline-flex"
              >
                <img
                  src="/lightor-purple.png"
                  alt="Lightor"
                  className="w-20 h-20 object-contain"
                />
              </motion.div>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3, duration: 0.7 }}
                className="space-y-3"
              >
                <h2 className="text-3xl lg:text-4xl font-bold text-white tracking-tight">
                  Lightor
                </h2>
                <p className="text-lg text-white/75 leading-relaxed">
                  {t('login.subtitle')}
                </p>
              </motion.div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6 }}
                className="flex justify-center gap-2 pt-2"
              >
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className={`w-2 h-2 rounded-full transition-all ${
                      i === 2 ? 'bg-white w-6' : i === 1 ? 'bg-white/60' : 'bg-white/30'
                    }`}
                  />
                ))}
              </motion.div>
            </div>
          </div>

          {/* ── Right panel: sign-in form (full width on mobile, half on desktop) ── */}
          <div
            className="
              flex-1 flex items-center justify-center p-4 sm:p-6 lg:p-8 overlay-safe
              bg-gradient-to-br from-slate-900 via-purple-950/40 to-slate-900
            "
          >
            <div className="w-full flex flex-col items-center gap-6">
              {/* LT-753: in the app, before any sign-in here, the way back to the welcome screen. */}
              {welcomeApplies() && (
                <div className="w-full max-w-sm">
                  <Link
                    to="/welcome"
                    className="inline-flex items-center gap-1.5 py-2 text-sm font-medium text-white/80 hover:text-white"
                    data-testid="login-back-to-welcome"
                  >
                    <BackArrow size={16} aria-hidden="true" />
                    {t('welcome.back')}
                  </Link>
                </div>
              )}
              <SignInCard
                // Clear a stale native Google error when the form is used, so
                // the banner below never shows last attempt's message.
                onSubmit={(email, password, staySignedIn) => {
                  setNativeError(null);
                  return login(email, password, staySignedIn);
                }}
                onGoogleLogin={() => void onGoogleLogin()}
                onFacebookLogin={onFacebookLogin}
                onAppleLogin={appleSignInAvailable() ? () => void appleLogin() : undefined}
                isLoading={loading}
                // nativeError first: on the native path both are set for the
                // same failure and this one carries the extra context (the
                // client id the server rejected).
                error={nativeError ?? auth.error}
                hideRememberMe={isNativeApp()}
                // Native Google sign-in is off until the new Firebase
                // project's OAuth consent screen passes Google's branding
                // verification (LT-128). It is blocked on things outside this
                // repo — a public home page on a domain verified in Search
                // Console, and a fuller privacy policy — so rather than ship a
                // button that always fails, the app offers email/password only.
                // Flip this to `false` to bring the button back; nothing else
                // needs to change, the whole ID-token path is already wired.
                hideSocial={isNativeApp() && !NATIVE_GOOGLE_ENABLED}
              />
              <div className="flex gap-6">
                <a
                  href={lightorPageUrl('terms', i18n?.language)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-gray-400 dark:text-gray-500 hover:text-primary transition-colors"
                >
                  {t('legal.terms')}
                </a>
                <a
                  href={lightorPageUrl('privacy', i18n?.language)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-gray-400 dark:text-gray-500 hover:text-primary transition-colors"
                >
                  {t('legal.privacy')}
                </a>
              </div>
            </div>
          </div>

        </div>
  );

  // Without the button the Facebook SDK is not mounted at all: loading Meta's
  // script on every visit to the sign-in page for nothing would be the worst
  // of both. The app never mounts it (its sheet is native).
  if (!facebookSignInAvailable()) return page();
  if (isNativeApp()) return page(() => void nativeFacebookLogin());

  return (
    <FacebookLogin
      appId={FACEBOOK_APP_ID}
      // An existing app grant is reused silently; if its email permission
      // lapsed, every login would come back email-less with no dialog.
      // rerequest makes Facebook ask again (as on the register, LT-088).
      scope="public_profile,email"
      loginOptions={{ auth_type: 'rerequest' }}
      onSuccess={(response: { accessToken?: string }) => {
        if (response.accessToken) void loginWithFacebook({ accessToken: response.accessToken });
      }}
      onFail={(error: { status?: string }) => {
        if (!/cancel/i.test(error?.status ?? '')) setNativeError(t('login.facebookFailed'));
      }}
      render={(renderProps: { onClick?: () => void }) => page(renderProps.onClick)}
    />
  );
};

export default Login;
