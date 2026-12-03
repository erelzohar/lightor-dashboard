import { useEffect } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { hideAppSplash } from '../../lib/appSplash';

/**
 * LT-750: the apps' loading screen (lib/appSplash.ts) goes once the app knows
 * who is signed in. Until then every page that would show is the session
 * check's own: the home page's full-page spinner, or nothing at all on the
 * sign-in page (Login draws nothing while the check runs). From that commit
 * on, a real screen is drawn: the first page with its layout, the sign-in
 * page (one redirect away), the offline screen or the verify-your-email gate.
 * The lock screen hides it itself (AppLockGate), and so do the error
 * boundaries. Mounted once in App; draws nothing.
 */
const AppSplashDone: React.FC = () => {
  const { auth } = useAuth();
  useEffect(() => {
    if (!auth.isLoading) hideAppSplash();
  }, [auth.isLoading]);
  return null;
};

export default AppSplashDone;
