import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useGoogleLogin } from '@react-oauth/google';
import { useAuth } from '../contexts/AuthContext';
import { isNativeApp } from '../lib/platform';
import { appleSignInAvailable, isAppleCancel, signInWithApple } from '../lib/appleSignIn';
import { facebookSignInAvailable, isFacebookCancel, nativeFacebookSignIn } from '../lib/facebookSignIn';
import { weeklyLimitMessage } from '../utils/accountPace';

/** The `aud` claim of an ID token - the OAuth client id it was issued for. */
const audienceOf = (jwt: string): string => {
  try {
    const payload = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return String(JSON.parse(atob(payload)).aud ?? '');
  } catch {
    return '';
  }
};

/**
 * The social sign-ins, one place for the sign-in page and the app's signup
 * choice (LT-754, moved out of Login.tsx): Google, Apple and Facebook with
 * their platform rules and their error handling. A sign-in that works opens a
 * session through AuthContext, which goes on to the app as before.
 *
 * - Google: the system sheet in the app (Google refuses its OAuth pages inside
 *   web views), the popup on the web.
 * - Apple (LT-383): Apple's sheet on iOS, Apple's popup on the web once its
 *   Services ID exists; absent elsewhere.
 * - Facebook (LT-552): `onFacebook` is the app's native sheet; on the web the
 *   sign-in page wraps the SDK's popup itself, so it is absent there.
 * Backing out of any sheet is not an error.
 */
export function useSocialSignIn() {
  const { loginWithGoogle, loginWithGoogleIdToken, loginWithApple, loginWithFacebook } = useAuth();
  const { t, i18n } = useTranslation();
  const [error, setError] = useState<string | null>(null);

  const googlePopup = useGoogleLogin({
    onSuccess: (codeResponse) => loginWithGoogle(codeResponse.access_token),
    onError: (err) => console.log('Login Failed:', err),
  });

  // Native app (LT-128 §3): the Firebase plugin runs the system sign-in sheet
  // and yields an ID token. Loaded on demand so the web bundle never carries
  // firebase/auth. Without a Firebase config file the plugin throws - that is
  // the ordinary login error, not a crash.
  const nativeGoogle = async () => {
    setError(null);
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
      setError(weeklyLimitMessage(err, t, i18n?.language ?? 'he') ?? message);
    }
  };

  const apple = async () => {
    setError(null);
    try {
      await loginWithApple(await signInWithApple());
    } catch (err) {
      if (isAppleCancel(err)) return;
      // The API's own words when it answered; Apple's sheet speaks in system
      // codes ("AuthorizationError error 1000"), so those get our sentence.
      const e = err as { response?: { data?: { error?: string; code?: string } } };
      setError(weeklyLimitMessage(err, t, i18n?.language ?? 'he') ?? (e.response?.data?.code === 'APPLE_NO_EMAIL'
        ? t('login.appleNoEmail')
        : e.response?.data?.error || t('login.appleFailed')));
    }
  };

  // The API's refusals land in auth.error through loginWithFacebook.
  const nativeFacebook = async () => {
    setError(null);
    let credential;
    try {
      credential = await nativeFacebookSignIn();
    } catch (err) {
      if (!isFacebookCancel(err)) setError(t('login.facebookFailed'));
      return;
    }
    await loginWithFacebook(credential);
  };

  const native = isNativeApp();
  return {
    onGoogle: native ? (): void => void nativeGoogle() : (): void => googlePopup(),
    onApple: appleSignInAvailable() ? (): void => void apple() : undefined,
    onFacebook: native && facebookSignInAvailable() ? (): void => void nativeFacebook() : undefined,
    /** This page's own error (a sheet that failed); the API's land in auth.error. */
    error,
    setError,
  };
}
