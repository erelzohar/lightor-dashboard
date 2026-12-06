import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { useAuth } from '../../contexts/AuthContext';
import { dropStartDraft, getStartDraft, useStartDraftHeld } from '../../services/startDraft';

/**
 * LT-754: a session now exists (any way: a sign-in on /join or /login, the
 * email signup's handoff, a later start) while a site built at /start is held.
 * - The account has no site: the builder takes the draft (SiteBuilder); this
 *   only makes sure the builder page opens, as it does for a new account.
 * - The account already has one: the builder never opens, so the draft is
 *   dropped here and the owner told, once, that the site stays as it is.
 * Without a held draft it does nothing. Mounted once in App; draws nothing.
 */
const StartDraftHandoff: React.FC = () => {
  const { t } = useTranslation();
  const { auth } = useAuth();
  const held = useStartDraftHeld();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const told = useRef(false);

  const user = auth.isAuthenticated ? auth.user : null;
  useEffect(() => {
    if (!user || !held || !getStartDraft()) return;
    if (user.webConfig_id) {
      dropStartDraft();
      if (!told.current) {
        told.current = true;
        toast(t('start.kept_existing'), { id: 'start-kept-existing' });
      }
      return;
    }
    if (pathname !== '/design') navigate('/design', { replace: true });
  }, [user, held, pathname, navigate, t]);

  return null;
};

export default StartDraftHandoff;
