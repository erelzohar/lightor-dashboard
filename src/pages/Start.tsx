import React, { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import globals from '../services/globals';
import { answerFrameHaptic } from '../lib/frameHaptic';
import { isAppShell } from '../lib/platform';
import { dropStartDraft, holdStartDraft } from '../services/startDraft';
import { setSystemBars, useHiddenStatusBar } from '../lib/systemBars';
import { useVirtualKeyboard } from '../hooks/useVirtualKeyboard';
import LightyIcon from '../components/lighty/LightyIcon';
import TopBand from '../components/app/TopBand';

/**
 * LT-754 - a site before an account, inside the apps. The register's wizard
 * (`?embed=start`) runs framed here for a visitor with no account: Lighty's
 * questions, the build, the site. Its "save my site" hands this page the
 * draft (LT_START_SITE), which the app keeps (services/startDraft) while the
 * visitor opens an account at /join; once signed in, the builder frame gets
 * it back and saves it (SiteBuilder). No dashboard bar: there is no account.
 *
 * Messages are taken only from the frame itself, on the register's origin,
 * and sent only there. On the web this page is the sign-in page.
 */
const Start: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { auth } = useAuth();
  const navigate = useNavigate();
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [loaded, setLoaded] = useState(false);
  const keyboardOpen = useVirtualKeyboard();
  // Fixed once: a new address would reload the frame and lose what was built.
  const [src] = useState(
    () => `${globals.registerOrigin}/?embed=start&lang=${encodeURIComponent((i18n.language || 'he').slice(0, 2))}`,
  );
  const appShell = isAppShell();
  // LT-752: no status bar while building, the wizard gets the whole screen.
  useHiddenStatusBar(appShell);

  const hello = () => frameRef.current?.contentWindow?.postMessage({ type: 'LT_START_HELLO' }, globals.registerOrigin);

  useEffect(() => {
    if (!appShell) return undefined;
    const onMessage = (event: MessageEvent) => {
      const frame = frameRef.current?.contentWindow;
      if (!frame || event.source !== frame || event.origin !== globals.registerOrigin) return;
      // LT-755: the quick suggestions' scroll tick, played by the app.
      answerFrameHaptic(event.data);
      const data = event.data as { type?: unknown; draft?: unknown } | null;
      if (data?.type === 'LT_START_READY') {
        frame.postMessage({ type: 'LT_START_HELLO' }, globals.registerOrigin);
      } else if (data?.type === 'LT_START_SITE' && data.draft && typeof data.draft === 'object') {
        // The latest save wins; the draft is passed on untouched.
        holdStartDraft(data.draft);
        navigate('/join');
      } else if (data?.type === 'LT_START_SIGNUP') {
        // An account with no site: nothing built here is waiting.
        dropStartDraft();
        navigate('/join');
      } else if (data?.type === 'LT_START_LOGIN') {
        navigate('/login');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [appShell, navigate]);

  // The wizard is black: the window behind the keyboard's corners takes the
  // body's colour (LT-628), and the status bar's icons go light where the app can say so.
  useEffect(() => {
    if (!appShell) return undefined;
    const before = document.body.style.backgroundColor;
    document.body.style.backgroundColor = '#000';
    setSystemBars('light-content');
    return () => {
      document.body.style.backgroundColor = before;
    };
  }, [appShell]);

  if (!appShell) return <Navigate to="/login" replace />;
  if (auth.isLoading) return null;
  if (auth.isAuthenticated) return <Navigate to="/" replace />;

  return (
    // Edge to edge (contentInset never): the frame sits inside the safe areas,
    // and the bands around it are painted (TopBand above, black below).
    <div
      className={`fixed inset-0 flex flex-col bg-black ${keyboardOpen ? 'pb-0' : 'pb-[env(safe-area-inset-bottom)]'}`}
      data-testid="start-page"
    >
      <TopBand />
      <div className="relative flex-1 min-h-0">
        <iframe
          ref={frameRef}
          src={src}
          title={t('start.frameTitle')}
          className="absolute inset-0 w-full h-full border-0 bg-black"
          onLoad={() => {
            setLoaded(true);
            hello();
          }}
        />
        {!loaded && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black" role="status">
            <LightyIcon className="w-16 h-16" />
            <span className="text-sm text-slate-300">{t('siteBuilder.loading')}</span>
          </div>
        )}
      </div>
    </div>
  );
};

export default Start;
