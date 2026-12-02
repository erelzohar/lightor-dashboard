import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import EmailCodeGate from '../../components/auth/EmailCodeGate';
import { signupCodeExpired } from '../../utils/emailCode';
import { resendVerification } from '../../services/authApi';

/**
 * LT-746: the code screen before the builder. A fresh account types the code
 * from signup; one past its 30 minutes asks for a new code first; coming back
 * to the page re-reads the account (the email's link may have been opened).
 */
const { t, auth } = vi.hoisted(() => ({
  t: (key: string, vars?: Record<string, unknown>) =>
    key === 'emailCodeGate.body' && vars ? `sent to ${String(vars.email)}. type it` : key,
  auth: { user: {} as Record<string, unknown>, refreshUser: vi.fn() },
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t }) }));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ auth: { user: auth.user }, refreshUser: auth.refreshUser }),
}));
vi.mock('../../services/authApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/authApi')>()),
  verifyEmailCode: vi.fn(),
  resendVerification: vi.fn(),
}));

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

describe('EmailCodeGate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.refreshUser.mockResolvedValue(null);
    vi.mocked(resendVerification).mockResolvedValue(undefined);
    auth.user = { _id: 'u1', email: 'owner@example.com', isVerified: false, boardingStatus: 'new', createdAt: minutesAgo(2) };
  });

  it('opens a fresh account on the code field, with the address left to right', () => {
    render(<EmailCodeGate />);
    expect(screen.getByLabelText('emailCode.label')).toBeInTheDocument();
    expect(screen.queryByText('emailCodeGate.sendCode')).toBeNull();
    const address = screen.getByText('owner@example.com');
    expect(address.getAttribute('dir')).toBe('ltr');
    expect(screen.getByText('emailCodeGate.title')).toBeInTheDocument();
    expect(screen.getByText('emailCodeGate.spam')).toBeInTheDocument();
    expect(document.title).toBe('siteEditor.title');
  });

  it('asks an account made 31 minutes ago to send a new code first', async () => {
    auth.user = { ...auth.user, createdAt: minutesAgo(31) };
    render(<EmailCodeGate />);
    expect(screen.queryByLabelText('emailCode.label')).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'emailCodeGate.sendCode' }));
    });
    expect(resendVerification).toHaveBeenCalledWith('owner@example.com');
    expect(screen.getByLabelText('emailCode.label')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'emailCode.resendIn' })).toBeDisabled();
  });

  it('takes an account with no date as old', () => {
    expect(signupCodeExpired(undefined)).toBe(true);
    expect(signupCodeExpired(minutesAgo(29))).toBe(false);
    expect(signupCodeExpired(minutesAgo(31))).toBe(true);
  });

  it('re-reads the account when the page is visible again', async () => {
    render(<EmailCodeGate />);
    expect(auth.refreshUser).not.toHaveBeenCalled();
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(auth.refreshUser).toHaveBeenCalledTimes(1));
  });
});
