import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PHONE_BORDER, PHONE_H, PHONE_RADIUS, PHONE_W, PhoneSurround, SCREEN_RADIUS, phoneBox, phoneGeometry, phoneScale } from '../../components/siteEditor/phoneShell';

/**
 * LT-768 (Erel 2026-12-08, his screenshot: the site's top bar ran past the
 * screen's rounded corners, and the phone looked boxy): the editor's phone at
 * a phone's proportions, scaled down to the room there is, with rounder
 * corners, slim side buttons and a screen clipped in every engine.
 */
describe("the editor's phone", () => {
  it("is a 375x812 screen in its rim (the site still lays out 375 wide)", () => {
    expect(PHONE_W).toBe(375 + PHONE_BORDER * 2);
    expect(PHONE_H).toBe(812 + PHONE_BORDER * 2);
    expect(PHONE_H / PHONE_W).toBeGreaterThan(2);
  });

  it('shrinks to the room the workspace has, 16px round it, and never grows past its real size', () => {
    // Erel's screen: a workspace about 742 tall.
    expect(phoneScale(1000, 742)).toBeCloseTo((742 - 32) / PHONE_H, 3);
    // A narrow workspace (the panel open on a small computer): the width decides.
    expect(phoneScale(360, 2000)).toBeCloseTo((360 - 32) / PHONE_W, 3);
    // Room to spare: its real size.
    expect(phoneScale(1600, 1200)).toBe(1);
    expect(phoneScale(PHONE_W + 32, PHONE_H + 32)).toBe(1);
  });

  it('is its real size before the workspace is measured, and never vanishes', () => {
    expect(phoneScale(0, 0)).toBe(1);
    expect(phoneScale(NaN, 700)).toBe(1);
    expect(phoneScale(20, 20)).toBeGreaterThan(0);
  });

  it('is scaled whole: the box and what stands behind it share one place and one transform', () => {
    expect(phoneGeometry(0.75)).toEqual({ width: PHONE_W, height: PHONE_H, top: '50%', left: '50%', transform: 'translate(-50%, -50%) scale(0.75)' });
    const box = phoneBox(0.75);
    expect(box.transform).toBe('translate(-50%, -50%) scale(0.75)');
    render(<PhoneSurround scale={0.75} />);
    expect(screen.getByTestId('phone-surround').style.transform).toBe('translate(-50%, -50%) scale(0.75)');
  });

  it('has rounder corners, and its screen is clipped to them in every engine', () => {
    expect(PHONE_RADIUS).toBeGreaterThanOrEqual(52);
    expect(SCREEN_RADIUS).toBe(PHONE_RADIUS - PHONE_BORDER);
    const box = phoneBox();
    expect(box.borderRadius).toBe(PHONE_RADIUS);
    // WebKit clips an iframe to a rounded box only with a layer and a mask of its own; both colours are opaque.
    expect(box.isolation).toBe('isolate');
    expect(box.WebkitMaskImage).toBe('-webkit-radial-gradient(white, black)');
    // The mask would cut a shadow of the box itself: the phone's shadow is drawn behind it.
    expect(box.boxShadow).toBeUndefined();
    render(<PhoneSurround />);
    const shadow = screen.getByTestId('phone-shadow');
    expect(shadow.style.boxShadow).toContain('0 48px 96px');
    expect(shadow.style.borderRadius).toBe(`${PHONE_RADIUS}px`);
  });

  it('has slim side buttons standing out of its rim: three on the left, one on the right', () => {
    render(<PhoneSurround />);
    const buttons = screen.getAllByTestId('phone-button');
    expect(buttons.filter((b) => b.style.left)).toHaveLength(3);
    expect(buttons.filter((b) => b.style.right)).toHaveLength(1);
    for (const b of buttons) {
      // 3px out of the rim (as much again tucked behind it), not the rim's whole width.
      expect(b.style.left || b.style.right).toBe('-3px');
      expect(parseFloat(b.style.width)).toBeLessThan(PHONE_BORDER);
      expect(b.style.borderRadius).toBe('3px');
    }
  });
});
