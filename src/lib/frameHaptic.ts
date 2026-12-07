import { lightTick } from './haptics';

/**
 * LT-755 - the wizard frame asks the app for a tick. The register's wizard,
 * framed full-screen by the apps (Start: `?embed=start`, SiteBuilder:
 * `?embed=app`), posts `{ type: 'LT_HAPTIC', kind: 'tick' }` as the quick
 * suggestions on its first screen scroll from one to the next. A cross-origin
 * frame cannot reach the phone's haptics, so the host plays it.
 *
 * Called by each host only after its own check that the message came from
 * its frame's window on the register's origin; this looks at the data alone.
 * The tick is the dashboard's light impact (`lightTick`): native app only,
 * the plugin loaded lazily, a missing or failing plugin silent. At most one
 * tick per 40 ms, extras dropped, so a fast fling is not a buzz.
 */
const MIN_GAP_MS = 40;
let lastTick = -Infinity;

export const answerFrameHaptic = (data: unknown): void => {
  const msg = data as { type?: unknown; kind?: unknown } | null;
  if (!msg || typeof msg !== 'object' || msg.type !== 'LT_HAPTIC' || msg.kind !== 'tick') return;
  const now = Date.now();
  if (now - lastTick < MIN_GAP_MS) return;
  lastTick = now;
  try {
    lightTick();
  } catch {
    // A tick is a nicety; nothing waits on it.
  }
};

export const resetFrameHapticForTests = (): void => {
  lastTick = -Infinity;
};
