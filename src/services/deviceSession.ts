/**
 * "This device has had a session" (LT-753).
 *
 * Inside the app, a visitor who has never been signed in on this device starts
 * on the welcome screen (/welcome) instead of the sign-in page. This flag
 * remembers that a session existed here once: it is set wherever the session
 * hint is (sessionHint.setSessionHint: every sign-in, the handoff after a
 * signup, a password reset, and any start that finds a session), and it
 * survives signing out. Deleting the account clears it: its owner is a new
 * visitor again.
 *
 * Plain localStorage, as the session hint: the start decides synchronously.
 * If storage is unreadable or was wiped, the welcome screen shows again, which
 * costs one tap ("I already have an account").
 */
const KEY = 'lightor.hadSession';

export const deviceHadSession = (): boolean => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

export const markDeviceHadSession = (): void => {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // Storage blocked: the welcome screen may show again; nothing breaks.
  }
};

export const forgetDeviceSession = (): void => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to forget.
  }
};
