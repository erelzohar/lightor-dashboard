import { useEffect, useState, type CSSProperties, type RefObject } from 'react';

/**
 * LT-324: the site editor's phone preview wears the register's iPhone
 * (lightor-register Hero.tsx's device shell): a brushed-aluminium rim, the
 * side buttons and a violet glow. No pinhole camera: drawn over the screen, it
 * hid the site's own top bar (LT-394); no home bar either, it hid what the
 * site has at its bottom (LT-485).
 *
 * The shell is split so the preview's iframe never remounts on a switch
 * (a remount reloads the site and loses the editor's place): the editor keeps
 * ONE box around the iframe and only restyles it (`phoneBox`), drawing the
 * glow, the shadow and the buttons in a sibling of the same size behind it
 * (`PhoneSurround`).
 *
 * LT-768 (Erel 2026-12-08, his screenshot: the site's top bar ran past the
 * screen's corners, and the phone looked boxy): a phone's proportions, a
 * 375x812 screen (the site still lays out 375 wide) in its rim, the whole
 * phone scaled down to the room there is (`phoneScale`, never above its real
 * size); rounder corners, slim side buttons placed as on a real phone, and
 * the screen clipped to its corners in every engine (`phoneBox`).
 */
export const PHONE_BORDER = 10;
const SCREEN_W = 375;
const SCREEN_H = 812;
/** The whole phone, rim included. */
export const PHONE_W = SCREEN_W + PHONE_BORDER * 2;
export const PHONE_H = SCREEN_H + PHONE_BORDER * 2;
/** The phone's outer corners, and its screen's inside the rim. */
export const PHONE_RADIUS = 56;
export const SCREEN_RADIUS = PHONE_RADIUS - PHONE_BORDER;
/** The room kept round the phone in the workspace (16px each side). */
const ROOM = 32;
/** Never smaller than this (a workspace too small to hold it at all). */
const MIN_SCALE = 0.1;

/**
 * How much the phone shrinks to fit a workspace of this size, with 16px round
 * it: never above its real size. A workspace not measured yet (0) is 1.
 */
export const phoneScale = (width: number, height: number): number => {
  if (!(width > 0) || !(height > 0)) return 1;
  const fit = Math.min(1, (height - ROOM) / PHONE_H, (width - ROOM) / PHONE_W);
  return Math.round(Math.max(MIN_SCALE, fit) * 1000) / 1000;
};

/** Where the phone sits in the workspace: centred, at its real size scaled down by `scale`. */
export const phoneGeometry = (scale = 1): CSSProperties => ({
  width: PHONE_W,
  height: PHONE_H,
  top: '50%',
  left: '50%',
  transform: `translate(-50%, -50%) scale(${scale})`,
});

/**
 * The rim itself - the box the iframe lives in. LT-768: Chromium clips the
 * iframe to the box's rounded inside, WebKit (Safari, and the dashboard inside
 * the iOS app) does not: its own layer (`isolation`) and a mask (both colours
 * opaque, it only forces the clip) make it clip; the iframe gets the screen's
 * corners too (SiteEditor). The mask also cuts any shadow of the box itself,
 * so the phone's shadow is drawn behind it (`PhoneSurround`).
 */
export const phoneBox = (scale = 1): CSSProperties => ({
  ...phoneGeometry(scale),
  borderRadius: PHONE_RADIUS,
  border: `${PHONE_BORDER}px solid transparent`,
  background:
    'linear-gradient(#ffffff, #ffffff) padding-box, linear-gradient(170deg, #5e5e64 0%, #2c2c32 28%, #4c4c52 58%, #1c1c22 100%) border-box',
  isolation: 'isolate',
  WebkitMaskImage: '-webkit-radial-gradient(white, black)',
});

/** How far a side button stands out of the rim (as much again is tucked behind it). */
const BUTTON_OUT = 3;

/** A side button: a slim rounded pill standing out of the rim. */
const button = (side: 'left' | 'right', top: string, height: string): CSSProperties => ({
  position: 'absolute',
  [side]: -BUTTON_OUT,
  top,
  width: BUTTON_OUT * 2,
  height,
  borderRadius: BUTTON_OUT,
  background: `linear-gradient(${side === 'left' ? 90 : 270}deg, #26262c, #4a4a50)`,
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.1), inset 0 -1px 0 rgba(0,0,0,0.4)',
});

/**
 * Behind the rim: the glow, the phone's shadow, and the buttons standing out
 * of its sides: the action button and the two volume buttons on the left,
 * the side button on the right.
 */
export const PhoneSurround = ({ scale = 1, style }: { scale?: number; style?: CSSProperties }) => (
  <div className="absolute pointer-events-none" style={{ ...phoneGeometry(scale), ...style }} aria-hidden="true" data-testid="phone-surround">
    <div
      className="absolute inset-0"
      style={{
        background: 'radial-gradient(ellipse at 50% 42%, rgba(124,58,237,0.32) 0%, transparent 65%)',
        filter: 'blur(40px)',
        transform: 'scale(1.22)',
      }}
    />
    <div
      className="absolute inset-0"
      style={{ borderRadius: PHONE_RADIUS, boxShadow: '0 0 0 1px rgba(255,255,255,0.04), 0 48px 96px rgba(0,0,0,0.45)' }}
      data-testid="phone-shadow"
    />
    <div style={button('left', '17%', '3.6%')} data-testid="phone-button" />
    <div style={button('left', '24%', '7.2%')} data-testid="phone-button" />
    <div style={button('left', '33%', '7.2%')} data-testid="phone-button" />
    <div style={button('right', '26.5%', '11%')} data-testid="phone-button" />
  </div>
);

/**
 * LT-768: the phone's scale in the workspace that holds it, measured while it
 * shows. A ResizeObserver's first call comes as it starts to observe, while
 * the device switch still hides the frame; without one (tests) it stays 1.
 */
export const usePhoneScale = (ref: RefObject<HTMLElement | null>, on: boolean): number => {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!on || !el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setScale(phoneScale(el.clientWidth, el.clientHeight)));
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, on]);
  return scale;
};
