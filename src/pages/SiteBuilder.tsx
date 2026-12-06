import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { useAppDispatch } from '../hooks/useAppDispatch';
import { fetchWebConfig } from '../store/slices/webConfigSlice';
import { builderPass } from '../services/authApi';
import globals from '../services/globals';
import { answerFrameHaptic } from '../lib/frameHaptic';
import { useVirtualKeyboard } from '../hooks/useVirtualKeyboard';
import LightyIcon from '../components/lighty/LightyIcon';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { dropStartDraft, getStartDraft, startDraftLanguage } from '../services/startDraft';
import { setSystemBars, useHiddenStatusBar } from '../lib/systemBars';
import TopBand from '../components/app/TopBand';

/**
 * LT-388 — a business with no site yet builds it here with the signup wizard
 * itself (register.lightor.app?embed=app), framed: Lighty's start screen, the
 * focused questions and the styles, with no prices and no signup. It replaced
 * the dashboard's own builder (AiBuilder), which had none of those.
 *
 * The frame is on another origin, where this page's session never reaches,
 * so it asks here for a builder pass (with the owner's phone and email, the
 * fallbacks signup takes from its form) and builds and saves the site with it.
 * Once saved, the account is reloaded and the site editor takes this page's
 * place (SiteEditor). Framed like this, the wizard keeps its regular black
 * background (LT-713, in place of the dashboard's colour since LT-513), and
 * this page, the frame and the loading cover are black too, so no other
 * colour flashes before the wizard paints.
 *
 * Messages are taken only from the frame itself, on the register's origin,
 * and sent only there.
 */
const SiteBuilder: React.FC = () => {
  const { t, i18n } = useTranslation();
  const { auth, refreshUser } = useAuth();
  const dispatch = useAppDispatch();
  const frameRef = useRef<HTMLIFrameElement>(null);
  // The tab bar hides while the keyboard is up, so its room goes too (LT-485):
  // left in, it was a black band right above the keys.
  const keyboardOpen = useVirtualKeyboard();
  // A new account builds with no navbar at all (LT-502).
  const noTabBar = auth.user?.boardingStatus === 'new';
  const [loaded, setLoaded] = useState(false);
  // Fixed once: a new address would reload the frame and lose the site built so far.
  // LT-754: a site built at /start before the account opens in its own language.
  const [src] = useState(
    () => `${globals.registerOrigin}/?embed=app&lang=${encodeURIComponent((startDraftLanguage() || i18n.language || 'he').slice(0, 2))}`,
  );
  const navigate = useNavigate();
  // The held draft goes to the frame once, right after its first pass.
  const restoreSent = useRef(false);

  // A dark page: light status bar icons where the app can set them; the editor after it is light.
  useEffect(() => {
    setSystemBars('light-content');
    return () => setSystemBars('dark-content');
  }, []);
  // LT-752: no status bar while building (the apps only); the editor after it has it again.
  useHiddenStatusBar();

  // The listener reads these as they are now, without being added again.
  const owner = () => ({
    phone: auth.user?.phone,
    email: auth.user?.email,
    // First name only: the wizard greets with it.
    name: auth.user?.name?.trim().split(/\s+/)[0],
    refreshUser,
    keptText: t('start.kept_existing'),
  });
  const live = useRef(owner());
  useEffect(() => {
    live.current = owner();
  });

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const frame = frameRef.current?.contentWindow;
      if (!frame || event.source !== frame || event.origin !== globals.registerOrigin) return;
      // LT-755: the quick suggestions' scroll tick, played by the app.
      answerFrameHaptic(event.data);
      const data = event.data as { type?: unknown; webConfigId?: unknown } | null;

      if (data?.type === 'LT_BUILDER_NEED_PASS') {
        const { phone, email, name } = live.current;
        builderPass()
          .then((token) => {
            frame.postMessage({ type: 'LT_BUILDER_PASS', token, phone, email, name }, globals.registerOrigin);
            // LT-754: then the site built before the account, untouched; the
            // frame shows it under its own "saving" cover and saves it.
            const draft = getStartDraft();
            if (draft && !restoreSent.current) {
              restoreSent.current = true;
              frame.postMessage({ type: 'LT_BUILDER_RESTORE', draft }, globals.registerOrigin);
            }
          })
          // No pass: the wizard's own request fails, and it says so.
          .catch(() => undefined);
        return;
      }

      if (data?.type === 'LT_BUILDER_KEPT_EXISTING') {
        // LT-754: the account had a site after all; it stays, the draft goes.
        dropStartDraft();
        toast(live.current.keptText, { id: 'start-kept-existing' });
        // Home once the account names its site: before that, the builder is
        // still where an account with no site is sent.
        void live.current.refreshUser().finally(() => navigate('/', { replace: true }));
        return;
      }

      if (data?.type === 'LT_BUILDER_DONE') {
        // LT-754: a held draft is saved now (dropped before the account
        // reloads, so the account's new site is not taken for an older one).
        dropStartDraft();
        const siteId = typeof data.webConfigId === 'string' ? data.webConfigId : '';
        // The account now names its site, and the editor opens on it. Should
        // the account not load, the site itself still does.
        void live.current.refreshUser().then((user) => {
          if (!user?.webConfig_id && siteId) void dispatch(fetchWebConfig(siteId));
        });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [dispatch, navigate]);

  return (
    // Edge to edge like the editor it hands over to; on a phone it stops above
    // the tab bar, which floats over the bottom and would cover the wizard's box.
    <div
      className={`relative flex flex-col h-[calc(100%+2rem)] md:h-[calc(100%+3rem)] -m-4 md:-m-6 overflow-hidden bg-black ${keyboardOpen ? 'pb-0' : noTabBar ? 'pb-[env(safe-area-inset-bottom)]' : 'pb-[calc(4.5rem+env(safe-area-inset-bottom))]'} md:pb-0`}
      data-testid="site-builder"
    >
      {/* LT-754: the band behind the status bar, black where the icons are light. */}
      <TopBand fixed light="var(--color-light-bg)" />
      <iframe
        ref={frameRef}
        src={src}
        title={t('siteBuilder.frameTitle')}
        className="flex-1 w-full border-0 bg-black"
        onLoad={() => setLoaded(true)}
      />
      {!loaded && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black" role="status">
          <LightyIcon className="w-16 h-16" />
          <span className="text-sm text-slate-300">{t('siteBuilder.loading')}</span>
        </div>
      )}
    </div>
  );
};

export default SiteBuilder;
