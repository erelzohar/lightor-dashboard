/**
 * LT-754: the status bar's icon colour, asked of the native StatusBar plugin
 * when the app has it (from the next store builds). `light-content` = light
 * icons for a dark page, `dark-content` = dark icons for a light one.
 * Capacitor's names are the other way round: Style.Dark ('DARK') is light text
 * on a dark background, Style.Light ('LIGHT') dark text.
 *
 * Without the plugin (every app installed before it) this does nothing, and
 * the icons follow the phone's light or dark mode; the dark pages then paint
 * the band behind them dark only in dark mode (TopBand, `lt-bars-native` on
 * <html> when the plugin is there), so the icons stay readable in both.
 */
export type SystemBars = 'light-content' | 'dark-content';

interface StatusBarPlugin {
  setStyle?: (options: { style: 'DARK' | 'LIGHT' }) => Promise<void>;
}
interface CapacitorLike {
  isPluginAvailable?: (name: string) => boolean;
  Plugins?: { StatusBar?: StatusBarPlugin };
}

const statusBar = (): StatusBarPlugin | null => {
  const cap = typeof window === 'undefined' ? undefined : (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;
  const plugin = cap?.Plugins?.StatusBar;
  if (!plugin?.setStyle) return null;
  if (cap?.isPluginAvailable && !cap.isPluginAvailable('StatusBar')) return null;
  return plugin;
};

/** True when the app can set its status bar's icon colour itself. */
export const canSetSystemBars = (): boolean => statusBar() !== null;

export const setSystemBars = (style: SystemBars): void => {
  const plugin = statusBar();
  if (typeof document !== 'undefined') document.documentElement.classList.toggle('lt-bars-native', plugin !== null);
  if (!plugin?.setStyle) return;
  void plugin.setStyle({ style: style === 'light-content' ? 'DARK' : 'LIGHT' }).catch(() => undefined);
};
