import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import EmailCodeForm from '../../components/auth/EmailCodeForm';
import { EmailCodeError, resendVerification, verifyEmailCode } from '../../services/authApi';

/**
 * LT-746: the 6-digit code from the email. The sixth digit sends it once,
 * each refusal has its own line, and a new code waits a minute.
 */
const { t, refreshUser } = vi.hoisted(() => ({
  t: (key: string, vars?: Record<string, unknown>) => (vars && 's' in vars ? `${key}:${vars.s}` : key),
  refreshUser: vi.fn(),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t }) }));
vi.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ refreshUser }) }));
vi.mock('../../services/authApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../services/authApi')>()),
  verifyEmailCode: vi.fn(),
  resendVerification: vi.fn(),
}));

const field = () => screen.getByLabelText('emailCode.label') as HTMLInputElement;
const type = (value: string) => fireEvent.change(field(), { target: { value } });

describe('EmailCodeForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(verifyEmailCode).mockResolvedValue({ _id: 'u1', isVerified: true } as never);
    vi.mocked(resendVerification).mockResolvedValue(undefined);
    refreshUser.mockResolvedValue({ _id: 'u1', isVerified: true });
  });
  afterEach(() => vi.useRealTimers());

  it('is a numeric one-time-code field, left to right, six digits long', () => {
    render(<EmailCodeForm email="owner@example.com" />);
    expect(field().getAttribute('inputmode')).toBe('numeric');
    expect(field().getAttribute('autocomplete')).toBe('one-time-code');
    expect(field().getAttribute('dir')).toBe('ltr');
    expect(field().maxLength).toBe(6);
    expect(screen.getByRole('button', { name: 'emailCode.confirm' })).toBeDisabled();
  });

  it('sends the code once by itself on the sixth digit, then refreshes the account and calls onVerified', async () => {
    const onVerified = vi.fn();
    const order: string[] = [];
    refreshUser.mockImplementation(async () => { order.push('refresh'); return { isVerified: true }; });
    onVerified.mockImplementation(() => order.push('verified'));
    render(<EmailCodeForm email="owner@example.com" onVerified={onVerified} />);
    type('12345');
    expect(verifyEmailCode).not.toHaveBeenCalled();
    type('123456');
    // A tap on the button while it is on its way sends nothing more.
    fireEvent.submit(field().closest('form')!);
    await waitFor(() => expect(onVerified).toHaveBeenCalledTimes(1));
    expect(verifyEmailCode).toHaveBeenCalledTimes(1);
    expect(verifyEmailCode).toHaveBeenCalledWith('123456');
    expect(order).toEqual(['refresh', 'verified']);
  });

  it('cleans spaced and pasted digits', async () => {
    render(<EmailCodeForm email="owner@example.com" />);
    type('12 3');
    expect(field().value).toBe('123');
    fireEvent.paste(field(), { clipboardData: { getData: () => '654 321' } });
    await waitFor(() => expect(verifyEmailCode).toHaveBeenCalledWith('654321'));
    expect(verifyEmailCode).toHaveBeenCalledTimes(1);
  });

  it('clears the field and says so on a wrong code', async () => {
    vi.mocked(verifyEmailCode).mockRejectedValueOnce(new EmailCodeError('invalid'));
    render(<EmailCodeForm email="owner@example.com" />);
    type('111111');
    expect((await screen.findByRole('alert')).textContent).toBe('emailCode.wrong');
    expect(field().value).toBe('');
    await waitFor(() => expect(document.activeElement).toBe(field()));
    expect(refreshUser).not.toHaveBeenCalled();
  });

  it('asks for a new code when the code is too old, with the resend as a main button', async () => {
    vi.mocked(verifyEmailCode).mockRejectedValueOnce(new EmailCodeError('expired'));
    render(<EmailCodeForm email="owner@example.com" />);
    type('111111');
    expect((await screen.findByRole('alert')).textContent).toBe('emailCode.expired');
    expect(screen.getByRole('button', { name: 'emailCode.resend' }).className).not.toContain('py-1 text-sm');
  });

  it('says to wait when asked too often', async () => {
    vi.mocked(verifyEmailCode).mockRejectedValueOnce(new EmailCodeError('rate'));
    render(<EmailCodeForm email="owner@example.com" />);
    type('111111');
    expect((await screen.findByRole('alert')).textContent).toBe('emailCode.tooMany');
  });

  it('gives a plain line for anything else', async () => {
    vi.mocked(verifyEmailCode).mockRejectedValueOnce(new Error('network'));
    render(<EmailCodeForm email="owner@example.com" />);
    type('111111');
    expect((await screen.findByRole('alert')).textContent).toBe('emailCode.failed');
  });

  it("sends a new code to the account's email, then waits 60 seconds showing them", async () => {
    vi.useFakeTimers();
    render(<EmailCodeForm email="owner@example.com" />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'emailCode.resend' }));
    });
    expect(resendVerification).toHaveBeenCalledWith('owner@example.com');
    expect(screen.getByRole('status').textContent).toBe('emailCode.resent');
    const locked = screen.getByRole('button', { name: 'emailCode.resendIn:60' });
    expect(locked).toBeDisabled();
    fireEvent.click(locked);
    expect(resendVerification).toHaveBeenCalledTimes(1);

    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByRole('button', { name: 'emailCode.resendIn:59' })).toBeDisabled();
    act(() => { vi.advanceTimersByTime(59000); });
    expect(screen.getByRole('button', { name: 'emailCode.resend' })).not.toBeDisabled();
  });

  it('starts locked after a code was just sent', () => {
    render(<EmailCodeForm email="owner@example.com" justSent />);
    expect(screen.getByRole('button', { name: 'emailCode.resendIn:60' })).toBeDisabled();
    expect(screen.getByRole('status').textContent).toBe('emailCode.resent');
  });
});
