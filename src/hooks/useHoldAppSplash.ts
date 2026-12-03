import { useLayoutEffect } from 'react';
import { holdAppSplash } from '../lib/appSplash';

/**
 * LT-750: while the calling component is on screen (and `active`), the apps'
 * loading screen does not go (lib/appSplash.ts). Taken in a layout effect, so
 * the hold is in place in the same commit, before the browser paints. Does
 * nothing on the web or once the loading screen has gone.
 */
export function useHoldAppSplash(active = true): void {
  useLayoutEffect(() => (active ? holdAppSplash() : undefined), [active]);
}
