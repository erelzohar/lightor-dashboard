import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import VerifyEmailGate from '../../components/auth/VerifyEmailGate';
import { resendVerification } from '../../services/authApi';

/**
 * LT-746: the 48-hour gate takes the email's code too; its one "new code"
 * button is the form's, and "I verified" and sign out still work.
 */
const { auth } = vi.hoisted(() => ({
  auth: { refreshUser: vi.fn(), logout: vi.fn() },
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string, vars?: Record<string, unknown>) => (vars && 's' in vars ? `${k}:${vars.s}` : k) }),
}));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock('../../contexts/ThemeContext', () => ({ useTheme: () => ({ direction: 'rtl' }) }));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    auth: { user: { _id: 'u1', email: 'owner@example.com', isVerified: false } },
    refreshUser: auth.refreshUser,
    logout: auth.logout,
  }),
}));
vi.mock('../../services/authApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/authApi')>()),
  verifyEmailCode: vi.fn(),
  resendVerification: vi.fn(),
}));

describe('VerifyEmailGate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.refreshUser.mockResolvedValue({ isVerified: false });
    vi.mocked(resendVerification).mockResolvedValue(undefined);
  });

  it('holds the code form and a single resend button', async () => {
    render(<VerifyEmailGate />);
    expect(screen.getByLabelText('emailCode.label')).toBeInTheDocument();
    expect(screen.queryByText('verifyGate.resend')).toBeNull();
    const resends = screen.getAllByRole('button').filter((b) => b.textContent?.startsWith('emailCode.resend'));
    expect(resends).toHaveLength(1);
    fireEvent.click(resends[0]);
    await waitFor(() => expect(resendVerification).toHaveBeenCalledWith('owner@example.com'));
  });

  it('keeps "I verified" and sign out working', async () => {
    render(<VerifyEmailGate />);
    fireEvent.click(screen.getByText('verifyGate.iVerified'));
    await waitFor(() => expect(auth.refreshUser).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText('verifyGate.signOut'));
    expect(auth.logout).toHaveBeenCalledTimes(1);
  });
});
