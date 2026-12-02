import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useVirtualKeyboard } from '../../hooks/useVirtualKeyboard';
import { resendVerification } from '../../services/authApi';
import LightyIcon from '../lighty/LightyIcon';
import Button from '../ui/Button';
import EmailCodeForm from './EmailCodeForm';
import { signupCodeExpired } from '../../utils/emailCode';

/** Marks where the address goes in the sentence, so it can be drawn left to right. */
const EMAIL_SPOT = '\u2063';

/**
 * LT-746: an owner who signed up with a plain email, and has proven neither
 * the email nor a phone, types the code from the email here before the
 * builder opens (SiteEditor): the server builds no site for such an account,
 * and the builder used to open and then fail. Once verified, SiteEditor draws
 * the builder in this screen's place.
 *
 * The same black page as the builder (SiteBuilder), so nothing flashes when
 * it takes over; the bar above ("my account", "sign out", BuildingBar) is the
 * layout's and stays. Coming back to the page (another tab, or the app
 * resumed) re-reads the account, so the link from the same email lets the
 * owner in too.
 */
const EmailCodeGate: React.FC = () => {
  const { t } = useTranslation();
  const { auth, refreshUser } = useAuth();
  const email = auth.user?.email ?? '';
  const keyboardOpen = useVirtualKeyboard();
  const noTabBar = auth.user?.boardingStatus === 'new';
  // The signup code is good for 30 minutes; past that, a new one first.
  const [needCode, setNeedCode] = useState(() => signupCodeExpired(auth.user?.createdAt));
  const [sending, setSending] = useState(false);
  const [sendFailed, setSendFailed] = useState(false);
  const [justSent, setJustSent] = useState(false);
  const live = useRef(refreshUser);
  useEffect(() => {
    live.current = refreshUser;
  });

  document.title = t('siteEditor.title');

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void live.current();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  // With the keyboard up, the field the owner types in stays in sight.
  useEffect(() => {
    if (!keyboardOpen) return;
    const field = document.activeElement as HTMLElement | null;
    if (field && field.tagName === 'INPUT') field.scrollIntoView?.({ block: 'center' });
  }, [keyboardOpen]);

  const sendFirst = async () => {
    if (!email || sending) return;
    setSending(true);
    setSendFailed(false);
    try {
      await resendVerification(email);
      setJustSent(true);
      setNeedCode(false);
    } catch {
      setSendFailed(true);
    } finally {
      setSending(false);
    }
  };

  const sentence = t('emailCodeGate.body', { email: EMAIL_SPOT }).split(EMAIL_SPOT);

  return (
    // The builder's own frame: edge to edge, black, above the tab bar on a phone.
    <div
      className={`relative flex flex-col h-[calc(100%+2rem)] md:h-[calc(100%+3rem)] -m-4 md:-m-6 overflow-y-auto overscroll-y-contain bg-black text-white ${keyboardOpen ? 'pb-0' : noTabBar ? 'pb-[env(safe-area-inset-bottom)]' : 'pb-[calc(4.5rem+env(safe-area-inset-bottom))]'} md:pb-0`}
      data-testid="email-code-gate"
    >
      <div className="my-auto w-full max-w-sm mx-auto px-5 py-8 flex flex-col items-center text-center">
        {/* In the flow above the title: the picture is drawn larger than its box. */}
        <div className="p-2 mb-4 shrink-0">
          <LightyIcon className="w-16 h-16" />
        </div>
        <h1 className="text-2xl font-bold text-white">{t('emailCodeGate.title')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-300 break-words">
          {sentence[0]}
          {sentence.length > 1 && <bdi dir="ltr" className="font-semibold text-white break-all">{email}</bdi>}
          {sentence.slice(1).join('')}
        </p>

        <div className="mt-6 w-full">
          {needCode ? (
            <div className="space-y-3">
              <Button type="button" fullWidth isLoading={sending} onClick={() => void sendFirst()}>
                {t('emailCodeGate.sendCode')}
              </Button>
              {sendFailed && (
                <p role="alert" className="text-sm text-red-300">{t('emailCode.failed')}</p>
              )}
            </div>
          ) : (
            <EmailCodeForm email={email} tone="dark" autoFocus justSent={justSent} />
          )}
        </div>

        <p className="mt-5 text-xs text-slate-400">{t('emailCodeGate.spam')}</p>
      </div>
    </div>
  );
};

export default EmailCodeGate;
