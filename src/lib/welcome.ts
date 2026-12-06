import { isAppShell } from './platform';
import { deviceHadSession } from '../services/deviceSession';

/**
 * LT-753: inside the app, a visitor never signed in on this device starts on
 * the welcome screen (Lighty, "I'm new" / "I already have an account").
 * Anyone else, and everyone on the web, starts on the sign-in page as before.
 */
export const welcomeApplies = (): boolean => isAppShell() && !deviceHadSession();

/** Where a signed-out start goes. */
export const signedOutStart = (): '/welcome' | '/login' => (welcomeApplies() ? '/welcome' : '/login');
