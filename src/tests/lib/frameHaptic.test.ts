import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { native, impact } = vi.hoisted(() => ({ native: { on: true }, impact: vi.fn() }));
vi.mock('../../lib/platform', () => ({ isNativeApp: () => native.on }));
vi.mock('@capacitor/haptics', () => ({
  Haptics: { impact },
  ImpactStyle: { Light: 'LIGHT', Medium: 'MEDIUM', Heavy: 'HEAVY' },
}));

import { answerFrameHaptic, resetFrameHapticForTests } from '../../lib/frameHaptic';

const TICK = { type: 'LT_HAPTIC', kind: 'tick' };
const flush = () => new Promise((r) => setTimeout(r, 0));

/** LT-755 - the wizard frame's scroll tick: one light impact, in the app only. */
describe('answerFrameHaptic', () => {
  beforeEach(() => {
    // Only the clock is faked; the lazy plugin import still settles.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(1_000_000);
    native.on = true;
    impact.mockReset().mockResolvedValue(undefined);
    resetFrameHapticForTests();
  });
  afterEach(() => vi.useRealTimers());

  it('plays one light impact for a tick', async () => {
    answerFrameHaptic(TICK);
    await flush();
    expect(impact).toHaveBeenCalledTimes(1);
    expect(impact).toHaveBeenCalledWith({ style: 'LIGHT' });
  });

  it('drops a second tick within 40 ms, plays the next one after', async () => {
    answerFrameHaptic(TICK);
    vi.setSystemTime(1_000_039);
    answerFrameHaptic(TICK);
    await flush();
    expect(impact).toHaveBeenCalledTimes(1);
    vi.setSystemTime(1_000_040);
    answerFrameHaptic(TICK);
    await flush();
    expect(impact).toHaveBeenCalledTimes(2);
  });

  it('ignores another kind, another type and junk', async () => {
    for (const data of [
      { type: 'LT_HAPTIC', kind: 'buzz' },
      { type: 'LT_HAPTIC' },
      { type: 'LT_START_READY', kind: 'tick' },
      'LT_HAPTIC',
      null,
      undefined,
    ]) {
      answerFrameHaptic(data);
    }
    await flush();
    expect(impact).not.toHaveBeenCalled();
  });

  it('does nothing on the web', async () => {
    native.on = false;
    answerFrameHaptic(TICK);
    await flush();
    expect(impact).not.toHaveBeenCalled();
  });

  it('never throws when the plugin rejects', async () => {
    impact.mockRejectedValue(new Error('not implemented'));
    expect(() => answerFrameHaptic(TICK)).not.toThrow();
    await flush();
    expect(impact).toHaveBeenCalledTimes(1);
  });
});
