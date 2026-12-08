import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import DesignChoices, { hiddenSides } from '../../components/siteEditor/DesignChoices';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'he' } }) }));

/**
 * LT-768 (Erel 2026-12-08): the opening's 17 styles in two columns pushed the
 * lists under them out of sight. Each design list is one row that scrolls
 * sideways, an arrow on each side that hides pictures, the chosen one in view.
 */

// jsdom lays nothing out: the metrics of a 356px row of 153px cards, 8px apart, 4px of padding.
const ROW = 356;
const CARD = 153;
const GAP = 8;
const PAD = 4;
const SCROLL_WIDTH = (n: number) => PAD * 2 + n * (CARD + GAP) - GAP;
const STEP = ROW * 0.8;

const isCard = (el: HTMLElement) => el.hasAttribute('data-design');
const isRow = (el: HTMLElement) => el.getAttribute('role') === 'radiogroup';
const indexOf = (el: HTMLElement) => Array.from(el.parentElement?.children ?? []).indexOf(el);

let restore: (() => void) | null = null;
afterEach(() => {
  restore?.();
  restore = null;
  delete (window as { matchMedia?: unknown }).matchMedia;
});

/** Lays the rows out as a browser would: left to right from the left, right to left from the right. */
const layOut = (rtl = false) => {
  const getters: Record<string, (this: HTMLElement) => number> = {
    offsetLeft() {
      if (!isCard(this)) return 0;
      const i = indexOf(this);
      return rtl ? ROW - PAD - CARD - i * (CARD + GAP) : PAD + i * (CARD + GAP);
    },
    offsetWidth() { return isCard(this) ? CARD : 0; },
    offsetTop() { return isCard(this) ? PAD : this.hasAttribute('data-picture') ? 6 : 0; },
    offsetHeight() { return this.hasAttribute('data-picture') ? 86 : 0; },
    clientTop() { return isCard(this) ? 1 : 0; },
    clientWidth() { return isRow(this) ? ROW : 0; },
    scrollWidth() { return isRow(this) ? SCROLL_WIDTH(this.children.length) : 0; },
  };
  const saved = Object.keys(getters).map((k) => [k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k)] as const);
  for (const [k, get] of Object.entries(getters)) Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get });
  restore = () => {
    for (const [k, d] of saved) {
      if (d) Object.defineProperty(HTMLElement.prototype, k, d);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k];
    }
  };
};

const VALUES = Array.from({ length: 17 }, (_, i) => `look${i}`);
const row = () => screen.getByRole('radiogroup', { name: 'looks' });
const list = (current: string | undefined, rtl = false) => {
  const el = <DesignChoices name="looks" group="hero" values={VALUES} current={current} labelOf={(v) => v} onPick={vi.fn()} language="he" testId="looks" />;
  return rtl ? <div dir="rtl">{el}</div> : el;
};
const scrollTo = (left: number) => {
  row().scrollLeft = left;
  fireEvent.scroll(row());
};
const arrows = () => ['left', 'right'].filter((side) => screen.queryByTestId(`looks-${side}`));

describe('which sides of a row hide pictures', () => {
  const max = SCROLL_WIDTH(17) - ROW;

  it('left to right: from 0 at the start to the end at +max', () => {
    expect(hiddenSides(0, SCROLL_WIDTH(17), ROW, false)).toEqual({ left: false, right: true });
    expect(hiddenSides(500, SCROLL_WIDTH(17), ROW, false)).toEqual({ left: true, right: true });
    expect(hiddenSides(max, SCROLL_WIDTH(17), ROW, false)).toEqual({ left: true, right: false });
  });

  it('right to left: from 0 at the start (the right) to the end at -max', () => {
    expect(hiddenSides(0, SCROLL_WIDTH(17), ROW, true)).toEqual({ left: true, right: false });
    expect(hiddenSides(-500, SCROLL_WIDTH(17), ROW, true)).toEqual({ left: true, right: true });
    expect(hiddenSides(-max, SCROLL_WIDTH(17), ROW, true)).toEqual({ left: false, right: true });
  });

  it('a pixel of slack at either end, and none hidden in a row that fits', () => {
    expect(hiddenSides(0.6, SCROLL_WIDTH(17), ROW, false).left).toBe(false);
    expect(hiddenSides(max - 0.6, SCROLL_WIDTH(17), ROW, false).right).toBe(false);
    expect(hiddenSides(-0.6, SCROLL_WIDTH(17), ROW, true).right).toBe(false);
    expect(hiddenSides(-max + 0.6, SCROLL_WIDTH(17), ROW, true).left).toBe(false);
    expect(hiddenSides(0, 300, ROW, false)).toEqual({ left: false, right: false });
    expect(hiddenSides(0, 300, ROW, true)).toEqual({ left: false, right: false });
  });
});

describe('a design list (LT-768)', () => {
  it('is one row of pictures, a radio group as before', () => {
    layOut();
    render(list('look0'));
    expect(row().className).toContain('overflow-x-auto');
    expect(row().className).toContain('snap-x');
    expect(row().className).not.toContain('grid');
    expect(screen.getAllByRole('radio')).toHaveLength(17);
    expect(screen.getByRole('radio', { name: 'look0' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'look0' }).className).toContain('snap-start');
  });

  it('left to right: an arrow only on a side that hides pictures, the "more" one on the right', () => {
    layOut();
    render(list('look0'));
    expect(arrows()).toEqual(['right']);
    expect(screen.getByTestId('looks-right')).toHaveAttribute('aria-label', 'siteEditor.designs.more');
    // Out of the keyboard's way (the pictures are its path), centred on the pictures (4 + 1 + 6 + 86 / 2).
    expect(screen.getByTestId('looks-right')).toHaveAttribute('tabindex', '-1');
    expect(screen.getByTestId('looks-right').style.top).toBe('54px');
    // No z-index of its own: the panel's sticky Lighty box (z-10) passes over it as the panel scrolls.
    expect(screen.getByTestId('looks-right').className).not.toMatch(/(^|\s)z-/);
    scrollTo(500);
    expect(arrows()).toEqual(['left', 'right']);
    expect(screen.getByTestId('looks-left')).toHaveAttribute('aria-label', 'siteEditor.designs.back');
    scrollTo(SCROLL_WIDTH(17) - ROW);
    expect(arrows()).toEqual(['left']);
  });

  it('right to left: the row runs on to the left, so the "more" arrow is there', () => {
    layOut(true);
    render(list('look0', true));
    expect(arrows()).toEqual(['left']);
    expect(screen.getByTestId('looks-left')).toHaveAttribute('aria-label', 'siteEditor.designs.more');
    scrollTo(-500);
    expect(arrows()).toEqual(['left', 'right']);
    scrollTo(-(SCROLL_WIDTH(17) - ROW));
    expect(arrows()).toEqual(['right']);
    expect(screen.getByTestId('looks-right')).toHaveAttribute('aria-label', 'siteEditor.designs.back');
  });

  it('an arrow moves the row most of its width toward its side, both ways, smoothly', () => {
    layOut();
    render(list('look0'));
    const scrollBy = vi.fn();
    Object.assign(row(), { scrollBy });
    scrollTo(500);
    fireEvent.click(screen.getByTestId('looks-right'));
    expect(scrollBy).toHaveBeenLastCalledWith({ left: STEP, behavior: 'smooth' });
    fireEvent.click(screen.getByTestId('looks-left'));
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -STEP, behavior: 'smooth' });
  });

  it('in a right-to-left row too, and at once for a device that asks for less motion', () => {
    Object.assign(window, { matchMedia: (q: string) => ({ matches: q.includes('reduce') }) });
    layOut(true);
    render(list('look0', true));
    const scrollBy = vi.fn();
    Object.assign(row(), { scrollBy });
    fireEvent.click(screen.getByTestId('looks-left'));
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -STEP, behavior: 'auto' });
    scrollTo(-500);
    fireEvent.click(screen.getByTestId('looks-right'));
    expect(scrollBy).toHaveBeenLastCalledWith({ left: STEP, behavior: 'auto' });
  });

  it('brings the chosen picture into view as it opens, at the start of the row, left to right', () => {
    layOut();
    render(list('look8'));
    expect(row().scrollLeft).toBe(PAD + 8 * (CARD + GAP));
    // Now there is more on both sides.
    expect(arrows()).toEqual(['left', 'right']);
  });

  it('and right to left (its start at the right, scrolled to the negative)', () => {
    layOut(true);
    render(list('look8', true));
    const x = ROW - PAD - CARD - 8 * (CARD + GAP);
    expect(row().scrollLeft).toBe(x + CARD - ROW);
  });

  it('the last ones as far as the row goes, and a chosen one in view leaves the row as it is', () => {
    layOut();
    const view = render(list('look16'));
    expect(row().scrollLeft).toBe(SCROLL_WIDTH(17) - ROW);
    view.unmount();
    render(list('look1'));
    expect(row().scrollLeft).toBe(0);
  });

  it('a pick out of view (an undo, Lighty) glides the row there; one in view does not move it', () => {
    layOut();
    const view = render(list('look0'));
    const glide = vi.fn();
    Object.assign(row(), { scrollTo: glide });
    view.rerender(list('look1'));
    expect(glide).not.toHaveBeenCalled();
    view.rerender(list('look12'));
    expect(glide).toHaveBeenCalledWith({ left: PAD + 12 * (CARD + GAP), behavior: 'smooth' });
  });

  it('never scrolls the panel around it (no scrollIntoView)', () => {
    layOut();
    const into = vi.fn();
    Object.assign(HTMLElement.prototype, { scrollIntoView: into });
    render(list('look8'));
    expect(into).not.toHaveBeenCalled();
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).scrollIntoView;
  });
});
