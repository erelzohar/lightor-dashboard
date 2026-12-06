/**
 * LT-754: the status bar's icon colour, per page. `light-content` = light
 * icons for a dark page, `dark-content` = dark icons for a light one.
 * Capacitor's names are the other way round: 'DARK' is light text on a dark
 * background, 'LIGHT' dark text.
 *
 * LT-752: it asks Capacitor's own SystemBars plugin, part of Capacitor 8's
 * core and so in every installed app on both platforms (the separate
 * StatusBar plugin is used only if an app has it and not SystemBars). With
 * either, `lt-bars-native` goes on <html> and the dark pages paint the band
 * behind the icons dark in both system modes (TopBand). Without one (the web)
 * this does nothing and the icons follow the phone's light or dark mode.
 *
 * Android with a WebView older than 140: Capacitor cannot lay the page under
 * the status bar there (the WebView reports no safe area), so the bar keeps
 * the window's own band (white in light mode, dark in dark mode). The icons
 * then follow the phone's mode to stay readable on that band, and the page is
 * not marked `lt-bars-native`.
 *
 * While the loading screen (index.html, lavender) is up its dark icons stay:
 * a page's request waits and is applied when the loading screen starts to
 * fade, so a dark first page never shows light icons on the lavender.
 */
import { useEffect } from 'react';

export type SystemBars = 'light-content' | 'dark-content';

interface BarsPlugin {
  setStyle?: (options: { style: 'DARK' | 'LIGHT' | 'DEFAULT' }) => Promise<void>;
  hide?: (options?: { bar?: 'StatusBar' }) => Promise<void>;
  show?: (options?: { bar?: 'StatusBar' }) => Promise<void>;
}
interface CapacitorLike {
  isPluginAvailable?: (name: string) => boolean;
  Plugins?: { SystemBars?: BarsPlugin; StatusBar?: BarsPlugin };
}

const SPLASH_ID = 'lt-app-splash';

const barsPlugin = (): BarsPlugin | null => {
  const cap = typeof window === 'undefined' ? undefined : (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;
  for (const name of ['SystemBars', 'StatusBar'] as const) {
    const plugin = cap?.Plugins?.[name];
    if (!plugin?.setStyle) continue;
    if (cap?.isPluginAvailable && !cap.isPluginAvailable(name)) continue;
    return plugin;
  }
  return null;
};

/** Capacitor's rule (SystemBars, WEBVIEW_VERSION_WITH_SAFE_AREA_FIX): edge to edge from WebView 140. */
const MIN_EDGE_TO_EDGE_WEBVIEW = 140;

/** False on Android with a WebView too old to draw under the status bar. */
export const drawsUnderStatusBar = (): boolean => {
  if (typeof navigator === 'undefined') return true;
  const ua = navigator.userAgent || '';
  if (!/Android/i.test(ua)) return true;
  const chrome = ua.match(/Chrome\/(\d+)/);
  return !chrome || Number(chrome[1]) >= MIN_EDGE_TO_EDGE_WEBVIEW;
};

/** True when the app can set its status bar's icon colour itself. */
export const canSetSystemBars = (): boolean => barsPlugin() !== null && drawsUnderStatusBar();

let wanted: SystemBars | null = null;
let watching: MutationObserver | null = null;
/** What waits for the loading screen to start fading (a Set: each runs once). */
const afterSplashQueue = new Set<() => void>();

/** The loading screen, while it is up and not yet fading. */
const splashUp = (): HTMLElement | null => {
  if (typeof document === 'undefined' || !document.documentElement.classList.contains(SPLASH_ID)) return null;
  const el = document.getElementById(SPLASH_ID);
  return el && !el.classList.contains('lt-splash-out') ? el : null;
};

/** Runs `fn` now, or when the loading screen starts to fade if it is still up. */
const afterSplash = (fn: () => void): void => {
  const splash = splashUp();
  if (!splash || typeof MutationObserver === 'undefined') {
    fn();
    return;
  }
  afterSplashQueue.add(fn);
  if (watching) return;
  watching = new MutationObserver(() => {
    if (splashUp()) return;
    watching?.disconnect();
    watching = null;
    const run = [...afterSplashQueue];
    afterSplashQueue.clear();
    run.forEach((f) => f());
  });
  watching.observe(splash, { attributes: true, attributeFilter: ['class'] });
  // Removed without a fade (reduced motion): the parent sees it go.
  if (splash.parentNode) watching.observe(splash.parentNode, { childList: true });
};

const apply = (style: SystemBars): void => {
  const plugin = barsPlugin();
  if (!plugin?.setStyle) return;
  const native: 'DARK' | 'LIGHT' | 'DEFAULT' = !drawsUnderStatusBar() ? 'DEFAULT' : style === 'light-content' ? 'DARK' : 'LIGHT';
  void plugin.setStyle({ style: native }).catch(() => undefined);
};

const applyWanted = (): void => {
  if (wanted) apply(wanted);
};

export const setSystemBars = (style: SystemBars): void => {
  const plugin = barsPlugin();
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('lt-bars-native', plugin !== null && drawsUnderStatusBar());
  }
  if (!plugin) return;
  wanted = style;
  afterSplash(applyWanted);
};

/*
 * LT-752 (Erel 2026-12-06): the status bar (clock, battery, signal) hides on
 * the site-building screens only (Start, SiteBuilder), so the builder gets
 * the whole screen; every other page keeps it. Only the status bar is asked
 * for (`bar: 'StatusBar'`): Android's bottom bar stays as MainActivity keeps
 * it (hidden, LT-606). Where the app cannot draw under the status bar
 * (Android WebView < 140, the web) nothing changes.
 *
 * Holds are counted: the bar hides with the first and shows again when the
 * last is released. Like the icon colour it waits for the loading screen.
 * Back from the background the request is made again while a hold is on.
 */
let hiddenHolds = 0;

const syncStatusBar = (): void => {
  const plugin = barsPlugin();
  const call = hiddenHolds > 0 ? plugin?.hide : plugin?.show;
  if (!plugin || !call) return;
  void call.call(plugin, { bar: 'StatusBar' })?.catch(() => undefined);
};

const onVisible = (): void => {
  if (document.visibilityState === 'visible' && hiddenHolds > 0) syncStatusBar();
};

/** Hides the status bar until the returned function is called. */
export const hideStatusBar = (): (() => void) => {
  const plugin = barsPlugin();
  if (!plugin?.hide || !plugin.show || !drawsUnderStatusBar()) return () => undefined;
  hiddenHolds += 1;
  if (hiddenHolds === 1) {
    document.addEventListener('visibilitychange', onVisible);
    afterSplash(syncStatusBar);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    hiddenHolds -= 1;
    if (hiddenHolds > 0) return;
    document.removeEventListener('visibilitychange', onVisible);
    syncStatusBar();
  };
};

/** The status bar is hidden while the calling page is mounted (and `active`). */
export const useHiddenStatusBar = (active = true): void => {
  useEffect(() => (active ? hideStatusBar() : undefined), [active]);
};

/** Tests only. */
export const resetSystemBarsForTests = (): void => {
  watching?.disconnect();
  watching = null;
  wanted = null;
  afterSplashQueue.clear();
  hiddenHolds = 0;
  if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
};
