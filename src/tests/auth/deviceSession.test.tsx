import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AuthProvider, useAuth } from '../../contexts/AuthContext';
import { loginUser, googleLogin, appleLogin, facebookLogin, getCurrentUser, serverLogout } from '../../services/authApi';
import { setSessionHint } from '../../services/sessionHint';
import { deviceHadSession } from '../../services/deviceSession';
import type { User } from '../../types';

/**
 * LT-753 - "this device has had a session": set by every way a session comes
 * to exist (a start that finds one, a password, Google, Apple or Facebook
 * sign-in; the handoff after a signup and a password reset set the same hint),
 * kept when signing out.
 */
vi.mock('../../services/authApi', () => ({
  loginUser: vi.fn(),
  googleLogin: vi.fn(),
  googleLoginWithIdToken: vi.fn(),
  appleLogin: vi.fn(),
  facebookLogin: vi.fn(),
  getCurrentUser: vi.fn(),
  cookieSync: vi.fn(),
  serverLogout: vi.fn(),
  changePassword: vi.fn(),
}));
vi.mock('../../services/userApi', () => ({ updateUserInfo: vi.fn() }));
vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }));
vi.mock('../../hooks/useAppDispatch', () => ({ useAppDispatch: () => vi.fn() }));
vi.mock('../../i18n/config', () => ({ default: { changeLanguage: vi.fn() } }));

const user = { _id: 'u1', email: 'jane@biz.com', name: 'Jane', defaultLanguage: 'he', isVerified: true, subscription: { status: 'free' }, role: 'user', boardingStatus: 'active' } as unknown as User;

const Consumer: React.FC = () => {
  const { auth, login, loginWithGoogle, loginWithApple, loginWithFacebook, logout } = useAuth();
  return (
    <div>
      <span data-testid="state">{auth.isLoading ? 'loading' : auth.isAuthenticated ? 'in' : 'out'}</span>
      <button onClick={() => login('jane', 'secret', true)}>password</button>
      <button onClick={() => loginWithGoogle('g')}>google</button>
      <button onClick={() => void loginWithApple({ idToken: 'a', nonce: 'n' }).catch(() => {})}>apple</button>
      <button onClick={() => loginWithFacebook({ accessToken: 'f' })}>facebook</button>
      <button onClick={logout}>logout</button>
    </div>
  );
};

const signedOutStart = async () => {
  render(<AuthProvider><Consumer /></AuthProvider>);
  await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('out'));
  expect(deviceHadSession()).toBe(false);
};

describe('the device flag (LT-753)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(getCurrentUser).mockResolvedValue(user);
    const answer = { token: 'jwt', user };
    vi.mocked(loginUser).mockResolvedValue(answer as never);
    vi.mocked(googleLogin).mockResolvedValue(answer as never);
    vi.mocked(appleLogin).mockResolvedValue(answer as never);
    vi.mocked(facebookLogin).mockResolvedValue(answer as never);
  });

  it('is set by a start that finds a session (today\'s signed-in owners get it with no action)', async () => {
    setSessionHint();
    localStorage.removeItem('lightor.hadSession');
    render(<AuthProvider><Consumer /></AuthProvider>);
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('in'));
    expect(deviceHadSession()).toBe(true);
  });

  it.each(['password', 'google', 'apple', 'facebook'])('is set by a %s sign-in', async (how) => {
    await signedOutStart();
    await userEvent.click(screen.getByText(how));
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('in'));
    expect(deviceHadSession()).toBe(true);
  });

  it('is kept when signing out', async () => {
    await signedOutStart();
    await userEvent.click(screen.getByText('password'));
    await waitFor(() => expect(screen.getByTestId('state')).toHaveTextContent('in'));
    vi.mocked(serverLogout).mockResolvedValue(undefined);
    await userEvent.click(screen.getByText('logout'));
    expect(screen.getByTestId('state')).toHaveTextContent('out');
    expect(deviceHadSession()).toBe(true);
  });
});
