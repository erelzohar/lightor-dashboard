import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { setSystemBars } from '../../lib/systemBars';

/** The dark pages: light status bar icons there (the builder at /design says so itself, SiteBuilder). */
export const DARK_PAGES = ['/start', '/login', '/signup', '/forgot-password', '/reset-password'];

/**
 * LT-754: the status bar's icons per page, where the app can set them (lib/systemBars):
 * light on the dark pages, dark on the light ones (welcome, join, the dashboard).
 * /design is left to its page: the builder is dark, the editor light.
 */
const SystemBarsByRoute: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    if (pathname === '/design') return;
    const dark = DARK_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
    setSystemBars(dark ? 'light-content' : 'dark-content');
  }, [pathname]);
  return null;
};

export default SystemBarsByRoute;
