import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { EmailCodeError, resendVerification, verifyEmailCode, type EmailCodeFailure } from '../../services/authApi';
import { cn } from '../../lib/utils';

export const EMAIL_CODE_LENGTH = 6;
export const EMAIL_CODE_RESEND_SECONDS = 60;

const ERROR_KEY: Record<EmailCodeFailure, string> = {
  invalid: 'emailCode.wrong',
  expired: 'emailCode.expired',
  rate: 'emailCode.tooMany',
  other: 'emailCode.failed',
};

interface EmailCodeFormProps {
  /** Where the code went, and where a new one goes. */
  email: string;
  /** The account is verified and refreshUser() has brought it back so. */
  onVerified?: () => void;
  /** White on black (the builder's page), or the dashboard's own colours. */
  tone?: 'dark' | 'theme';
  /** Put the caret in the field at once (it opens the phone's keyboard). */
  autoFocus?: boolean;
  /** A code was sent a moment ago: say so, and wait the minute before another. */
  justSent?: boolean;
}

/**
 * LT-746: the 6-digit code from the email. Typing the sixth digit sends it,
 * the button does too; a wrong code clears the field for another try; a code
 * too old, or tried wrong too often, asks for a new one, which can be asked
 * for once a minute.
 */
const EmailCodeForm: React.FC<EmailCodeFormProps> = ({ email, onVerified, tone = 'theme', autoFocus = false, justSent = false }) => {
  const { t } = useTranslation();
  const { refreshUser } = useAuth();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<EmailCodeFailure | null>(null);
  const [resent, setResent] = useState(justSent);
  const [wait, setWait] = useState(justSent ? EMAIL_CODE_RESEND_SECONDS : 0);
  const inputRef = useRef<HTMLInputElement>(null);
  // One request at a time: the sixth digit and a tap on the button send once.
  const sending = useRef(false);
  const resending = useRef(false);
  const dark = tone === 'dark';
  const counting = wait > 0;

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    if (!counting) return;
    const tick = setInterval(() => setWait((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(tick);
  }, [counting]);

  const confirm = async (value: string) => {
    if (value.length !== EMAIL_CODE_LENGTH || sending.current) return;
    sending.current = true;
    setBusy(true);
    setFailure(null);
    setResent(false);
    try {
      await verifyEmailCode(value);
      await refreshUser();
      onVerified?.();
      // Left busy: the screen that holds this form goes away now.
    } catch (err) {
      const reason = err instanceof EmailCodeError ? err.reason : 'other';
      setFailure(reason);
      setCode('');
      setBusy(false);
      sending.current = false;
      // After the field is enabled again, or focus does not take.
      setTimeout(() => inputRef.current?.focus(), 0);
    }
  };

  const resend = async () => {
    if (!email || counting || busy || resending.current) return;
    resending.current = true;
    setFailure(null);
    setResent(false);
    try {
      await resendVerification(email);
      setCode('');
      setResent(true);
      setWait(EMAIL_CODE_RESEND_SECONDS);
      inputRef.current?.focus();
    } catch {
      setFailure('other');
    } finally {
      resending.current = false;
    }
  };

  const expired = failure === 'expired';
  const resendLabel = counting ? t('emailCode.resendIn', { s: wait }) : t('emailCode.resend');

  return (
    <form
      className="space-y-3"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void confirm(code);
      }}
    >
      <label
        htmlFor="email-code"
        className={cn('block text-sm font-medium text-center', dark ? 'text-slate-200' : 'text-gray-700 dark:text-gray-200')}
      >
        {t('emailCode.label')}
      </label>
      <input
        ref={inputRef}
        id="email-code"
        name="email-code"
        dir="ltr"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={EMAIL_CODE_LENGTH}
        value={code}
        disabled={busy}
        aria-invalid={failure === 'invalid' || undefined}
        aria-describedby={failure ? 'email-code-error' : undefined}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, EMAIL_CODE_LENGTH);
          setCode(digits);
          if (digits.length > 0) setFailure((f) => (f === 'expired' ? f : null));
          if (digits.length === EMAIL_CODE_LENGTH) void confirm(digits);
        }}
        // A pasted "123 456" is longer than the field allows; read it whole.
        onPaste={(e) => {
          const digits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, EMAIL_CODE_LENGTH);
          if (!digits) return;
          e.preventDefault();
          setCode(digits);
          if (digits.length === EMAIL_CODE_LENGTH) void confirm(digits);
        }}
        placeholder="••••••"
        className={cn(
          'w-full py-3 rounded-xl text-3xl text-center font-bold tracking-[0.5em] focus:outline-none focus:ring-2 disabled:opacity-60',
          dark
            ? 'bg-white/10 border border-white/25 text-white placeholder-white/30 focus:ring-violet-400/40 focus:border-violet-300'
            : 'border border-gray-200 dark:border-gray-700/80 bg-white dark:bg-dark-surface text-gray-800 dark:text-gray-100 placeholder-gray-300 dark:placeholder-gray-600 focus:ring-primary/20 focus:border-primary',
        )}
      />
      {failure && (
        <p id="email-code-error" role="alert" className={cn('text-sm text-center', dark ? 'text-red-300' : 'text-red-600 dark:text-red-400')}>
          {t(ERROR_KEY[failure])}
        </p>
      )}
      {!failure && resent && (
        <p role="status" className={cn('text-sm text-center', dark ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-400')}>
          {t('emailCode.resent')}
        </p>
      )}
      <Button type="submit" fullWidth isLoading={busy} disabled={code.length !== EMAIL_CODE_LENGTH || busy}>
        {t('emailCode.confirm')}
      </Button>
      {expired ? (
        // The code is gone: a new one is the only way on, so it is the main button.
        <Button type="button" variant="primary" fullWidth onClick={() => void resend()} disabled={counting || busy}>
          {resendLabel}
        </Button>
      ) : (
        <div className="text-center">
          <button
            type="button"
            onClick={() => void resend()}
            disabled={counting || busy}
            className={cn(
              'py-1 text-sm font-semibold disabled:opacity-60',
              dark ? 'text-violet-300' : 'text-primary dark:text-violet-300',
            )}
          >
            {resendLabel}
          </button>
        </div>
      )}
    </form>
  );
};

export default EmailCodeForm;
