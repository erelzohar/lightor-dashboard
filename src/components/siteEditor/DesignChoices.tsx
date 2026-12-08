import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { HEADLINE_MOTIONS, LOOPED_FREE, PAID_BACKGROUNDS, PAID_LAYOUTS } from '../../utils/editorOptions';
import { PaidMark } from './MotionPlan';

/**
 * LT-595 (Erel: "instead of only the design's name, a picture that shows it
 * best"): every design the editor offers is a picture of it, drawn by the
 * site itself (a sample business, he + en, scratchpad recipe in the LT-595
 * log), under `public/designs/<he|en>/<group>-<value>.webp`; the designs that
 * move by themselves also have a short loop, `.anim.webp`, shown unless the
 * device asks for less motion. The name stays under the picture.
 *
 * LT-768 (Erel 2026-12-08): the opening's 17 styles in two columns pushed the
 * lists under them (the title's motion, the background) out of sight. Each
 * list is one row that scrolls sideways: two whole pictures and a peek of the
 * third (there is more), an arrow on each side that hides pictures, and the
 * chosen one brought into view.
 */

/** The picture's group: the section as the editor knows it; the gallery and the reviews have two names each. */
export const pictureGroup = (type: string): string =>
  type === 'portfolio' ? 'gallery' : type === 'testimonials' ? 'quote' : type;

/** A group's list in a table, never an inherited name's ('toString' is no group). */
const ownList = (table: Readonly<Record<string, readonly string[]>>, group: string): readonly string[] =>
  (Object.prototype.hasOwnProperty.call(table, group) ? table[group] : undefined) ?? [];

/**
 * The groups whose moving designs have a loop: a section's paid layouts, the hero's paid backdrops, and
 * (LT-758) every title motion but the plain one: the rotating line, and the marker and the words' entrance,
 * which play once on the site and are looped in their pictures. LT-758 (round 4): the free looks whose
 * motion is the point (the cards that turn over, the tiles that tilt, the fanned pictures, the figures
 * counting up), looped in their pictures too.
 */
export const movesByItself = (group: string, value: string): boolean =>
  group === 'herobg' ? PAID_BACKGROUNDS.includes(value)
    : group === 'headline' ? value !== 'none' && Object.prototype.hasOwnProperty.call(HEADLINE_MOTIONS, value)
    : ownList(PAID_LAYOUTS, group).includes(value) || ownList(LOOPED_FREE, group).includes(value);

/** Hebrew pictures for Hebrew, English for the rest (as the style pictures, LT-426). */
export const designPicture = (group: string, value: string, language: string, loop = false): string =>
  `/designs/${language.startsWith('he') ? 'he' : 'en'}/${group}-${value}${loop ? '.anim' : ''}.webp`;

/**
 * LT-768: which physical sides of a row hide pictures, with 1px of slack. A
 * left-to-right row runs from 0 (its start, at the left) to +(scrollWidth -
 * clientWidth); a right-to-left one from 0 (its start, at the right) to
 * -(scrollWidth - clientWidth), as every engine counts it now.
 */
export const hiddenSides = (scrollLeft: number, scrollWidth: number, clientWidth: number, rtl: boolean): { left: boolean; right: boolean } => {
  const max = Math.max(0, scrollWidth - clientWidth);
  return rtl
    ? { left: scrollLeft > -max + 1, right: scrollLeft < -1 }
    : { left: scrollLeft > 1, right: scrollLeft < max - 1 };
};

/** How far an arrow moves the row: most of what shows, so the next pictures come in whole. */
const STEP = 0.8;

const lessMotion = (): boolean =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

export interface DesignChoicesProps {
  /** The radio group's name. */
  name: string;
  group: string;
  values: readonly string[];
  current: string | undefined;
  labelOf: (value: string) => string;
  onPick: (value: string) => void;
  language: string;
  /** The crown, on the paid designs the plan does not include (or wherever the caller marks them). */
  marked?: (value: string) => boolean;
  testId?: string;
}

const Picture: React.FC<{ group: string; value: string; language: string }> = ({ group, value, language }) => {
  const [missing, setMissing] = useState(false);
  const still = designPicture(group, value, language);
  const loop = movesByItself(group, value);
  if (missing) return null;
  return (
    <picture>
      {loop && <source srcSet={still} media="(prefers-reduced-motion: reduce)" />}
      <img
        src={loop ? designPicture(group, value, language, true) : still}
        alt=""
        loading="lazy"
        decoding="async"
        width={336}
        height={210}
        draggable={false}
        onError={() => setMissing(true)}
        className="block h-full w-full object-cover object-top"
      />
    </picture>
  );
};

interface RowView {
  left: boolean;
  right: boolean;
  rtl: boolean;
  /** The middle of the pictures, from the top of the row (where the arrows stand). */
  top: number | null;
}

const DesignChoices: React.FC<DesignChoicesProps> = ({ name, group, values, current, labelOf, onPick, language, marked, testId }) => {
  const { t } = useTranslation();
  const rowRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<RowView>({ left: false, right: false, rtl: false, top: null });
  // A reveal asked for while the row had no width (a folded panel) waits for it.
  const revealLater = useRef(false);
  // The row as it first shows is placed at once; later reveals (a pick, an undo) glide there.
  const settled = useRef(false);
  useEffect(() => {
    settled.current = true;
  }, []);

  /** Which sides hide pictures, the row's direction, and where the pictures' middle is. */
  const measure = useCallback(() => {
    const row = rowRef.current;
    if (!row) return;
    const rtl = getComputedStyle(row).direction === 'rtl';
    const sides = hiddenSides(row.scrollLeft, row.scrollWidth, row.clientWidth, rtl);
    const card = row.firstElementChild as HTMLElement | null;
    const picture = card?.querySelector<HTMLElement>('[data-picture]');
    const top = card && picture ? row.offsetTop + card.offsetTop + card.clientTop + picture.offsetTop + picture.offsetHeight / 2 : null;
    setView((v) => (v.left === sides.left && v.right === sides.right && v.rtl === rtl && v.top === top ? v : { ...sides, rtl, top }));
  }, []);

  /**
   * The chosen picture wholly in view, at the row's start where it can be: the
   * row's own scroll only (scrollIntoView would scroll the panel too).
   */
  const reveal = useCallback(() => {
    const row = rowRef.current;
    if (!row || current === undefined) return;
    const card = Array.from(row.children).find((el) => el.getAttribute('data-design') === `${group}-${current}`) as HTMLElement | undefined;
    if (!card) return;
    const width = row.clientWidth;
    revealLater.current = width <= 0;
    if (revealLater.current) return;
    const at = row.scrollLeft;
    const x = card.offsetLeft;
    const w = card.offsetWidth;
    // Wholly in view already (a tap on a picture in view): the row stays where the owner left it.
    if (x >= at && x + w <= at + width) return;
    const style = getComputedStyle(row);
    const rtl = style.direction === 'rtl';
    const max = Math.max(0, row.scrollWidth - width);
    // The start is the left in a left-to-right row, the right in a right-to-left one (scrollLeft 0 to -max).
    const target = rtl
      ? Math.min(0, Math.max(-max, x + w + (parseFloat(style.paddingRight) || 0) - width))
      : Math.max(0, Math.min(max, x - (parseFloat(style.paddingLeft) || 0)));
    if (settled.current && !lessMotion() && typeof row.scrollTo === 'function') row.scrollTo({ left: target, behavior: 'smooth' });
    else row.scrollLeft = target;
    measure();
  }, [current, group, measure]);

  // On mount and whenever the choice changes (a pick, an undo, Lighty), or the list does; before the first paint.
  const listKey = values.join('|');
  useLayoutEffect(() => {
    reveal();
  }, [reveal, listKey]);
  useLayoutEffect(() => {
    measure();
  }, [measure, listKey]);

  // The arrows follow the row: its scroll, its size, and its pictures as they load.
  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    row.addEventListener('scroll', measure, { passive: true });
    row.addEventListener('load', measure, true);
    const resized = () => {
      if (revealLater.current) reveal();
      measure();
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resized);
    observer?.observe(row);
    return () => {
      row.removeEventListener('scroll', measure);
      row.removeEventListener('load', measure, true);
      observer?.disconnect();
    };
  }, [measure, reveal]);

  /** An arrow's tap: most of a row's width toward its side. */
  const go = (side: 'left' | 'right') => {
    const row = rowRef.current;
    if (!row) return;
    const by = row.clientWidth * STEP * (side === 'left' ? -1 : 1);
    if (typeof row.scrollBy === 'function') row.scrollBy({ left: by, behavior: lessMotion() ? 'auto' : 'smooth' });
    else row.scrollLeft += by;
  };

  // Each arrow by its physical side; "more" is the side the row runs on to (the left in Hebrew and Arabic).
  // No z-index of its own: after the cards it is drawn over them, and the panel's sticky Lighty box (z-10)
  // still passes over it when the panel scrolls.
  const arrow = (side: 'left' | 'right') => {
    const Icon = side === 'left' ? ChevronLeft : ChevronRight;
    const onward = (side === 'left') === view.rtl;
    return (
      <button
        type="button"
        tabIndex={-1}
        onClick={() => go(side)}
        aria-label={t(onward ? 'siteEditor.designs.more' : 'siteEditor.designs.back')}
        data-testid={`${testId ?? group}-${side}`}
        data-side={side}
        className={`absolute flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-700 shadow-md transition-colors hover:bg-gray-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 ${side === 'left' ? 'left-0.5' : 'right-0.5'}`}
        style={{ top: view.top ?? '50%' }}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </button>
    );
  };

  return (
    <div className="relative -mx-1">
      <div
        ref={rowRef}
        className="relative flex snap-x snap-mandatory gap-2 overflow-x-auto overscroll-x-contain scroll-px-1 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        role="radiogroup"
        aria-label={name}
        data-testid={testId}
      >
        {values.map((value) => {
          const on = current === value;
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onPick(value)}
              data-design={`${group}-${value}`}
              className={`relative flex w-[44%] shrink-0 snap-start flex-col gap-1.5 rounded-xl border p-1.5 text-start transition-colors ${
                on
                  ? 'border-primary bg-primary/5 ring-1 ring-primary'
                  : 'border-gray-200 bg-white hover:border-primary/50 dark:border-slate-600 dark:bg-slate-800'
              }`}
            >
              <span className="block aspect-[16/10] w-full overflow-hidden rounded-lg bg-gray-100 dark:bg-slate-700/60" aria-hidden="true" data-picture>
                <Picture group={group} value={value} language={language} />
              </span>
              <span className={`flex items-center px-0.5 text-[11px] font-medium leading-tight ${on ? 'text-primary' : 'text-gray-600 dark:text-slate-300'}`}>
                <span className="min-w-0 break-words">{labelOf(value)}</span>
                {marked?.(value) && <PaidMark on={false} />}
              </span>
            </button>
          );
        })}
      </div>
      {view.left && arrow('left')}
      {view.right && arrow('right')}
    </div>
  );
};

export default DesignChoices;
