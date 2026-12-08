import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ButtonStyleSelect from '../../components/siteEditor/ButtonStyleSelect';
import PagePanel from '../../components/siteEditor/PagePanel';
import { BUTTON_STYLES, OWN_BUTTON_HEROES, buttonStylesFor, heroLookOf } from '../../utils/editorOptions';
import { choose } from '../helpers/dropdown';

/**
 * LT-768 (Erel 2026-12-08): the main button's list offered an outline and a
 * bare word on the openings that draw them as the solid button (the parallax,
 * the opening image, the pendulum and the fan: lightor-front heroes/buttons.ts),
 * so the pick changed nothing. The list now offers what the opening draws.
 */

const { t, plan, app } = vi.hoisted(() => ({
  t: (k: string) => k,
  plan: { motionDesigns: true as boolean | undefined },
  app: { native: false },
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t, i18n: { language: 'en' } }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('../../services/entitlementsApi', () => ({
  fetchMyEntitlements: () => Promise.resolve({ plan: 'free', limits: { motionDesigns: plan.motionDesigns }, usage: {} }),
}));
vi.mock('../../components/siteEditor/SiteChat', () => ({ default: (): null => null }));
vi.mock('../../services/aiApi', () => ({ aiService: { restyle: vi.fn() } }));
vi.mock('../../lib/platform', async (orig) => ({ ...(await orig<typeof import('../../lib/platform')>()), canOfferPurchases: () => !app.native }));

beforeEach(() => {
  plan.motionDesigns = true;
  app.native = false;
});

// The plan arrives a moment after the panel draws.
const settled = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));

/** The values a dropdown offers (open it, read its options: `optionOf` throws on a missing one). */
const offered = (trigger: HTMLElement): string[] => {
  if (trigger.getAttribute('aria-expanded') !== 'true') fireEvent.click(trigger);
  const list = document.getElementById(trigger.getAttribute('aria-controls') ?? '');
  return [...(list?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])].map((o) => o.getAttribute('data-value') ?? '');
};

describe('the styles each opening draws', () => {
  it('the parallax, the opening image, the pendulum and the fan draw no outline and no bare word', () => {
    expect(Object.keys(OWN_BUTTON_HEROES).sort()).toEqual(['expand', 'fan', 'parallax', 'pendulum']);
    for (const hero of ['parallax', 'expand', 'pendulum', 'fan']) {
      expect(buttonStylesFor(hero)).toEqual(['solid', 'gradient', 'splash', 'arrow', 'shimmer', 'pulse']);
    }
  });

  it('every other opening, and one not known yet, draws them all in the list order', () => {
    for (const hero of ['image-right', 'centered', 'fullbleed', 'aero', 'floating', undefined]) {
      expect(buttonStylesFor(hero)).toEqual(Object.keys(BUTTON_STYLES));
    }
    expect(buttonStylesFor('toString')).toEqual(Object.keys(BUTTON_STYLES));
  });
});

describe('the opening a panel goes by', () => {
  const site = { design: { heroLayout: 'centered' }, blocks: [{ id: 'f1', type: 'faq' }, { id: 'h1', type: 'hero', variant: 'expand' }] };

  it("is the selected opening's block, else the page's first opening, else the design's", () => {
    expect(heroLookOf(site, 'h1')).toBe('expand');
    expect(heroLookOf(site)).toBe('expand');
    expect(heroLookOf(site, 'f1')).toBe('expand');
    expect(heroLookOf(site, 'gone')).toBe('expand');
    // A block with no look of its own is drawn by the design's (LT-573); a legacy page has no blocks.
    expect(heroLookOf({ design: { heroLayout: 'fan' }, blocks: [{ id: 'h1', type: 'hero' }] })).toBe('fan');
    expect(heroLookOf({ design: { heroLayout: 'pendulum' } }, 'hero')).toBe('pendulum');
    expect(heroLookOf({})).toBeUndefined();
  });
});

describe("the main button's list", () => {
  const select = (props: Partial<React.ComponentProps<typeof ButtonStyleSelect>> = {}) => {
    const onChange = vi.fn();
    render(<MemoryRouter><ButtonStyleSelect id="b" label="Buttons" value="" color="#a0522d" held={false} heroLayout="parallax" onChange={onChange} {...props} /></MemoryRouter>);
    return { onChange, trigger: screen.getByLabelText('Buttons') };
  };

  it('on the parallax offers no outline and no bare word; a pick goes on the site as before', () => {
    const { onChange, trigger } = select();
    expect(offered(trigger)).toEqual(['', 'solid', 'gradient', 'splash', 'arrow', 'shimmer', 'pulse']);
    choose(trigger, 'arrow');
    expect(onChange).toHaveBeenCalledWith('arrow');
  });

  it('a stored outline shows as the solid button the site draws, and is left as it is', () => {
    const { onChange, trigger } = select({ value: 'outline' });
    expect(trigger).toHaveTextContent('Solid');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('a stored bare word on the fan the same', () => {
    const { trigger } = select({ value: 'ghost', heroLayout: 'fan' });
    expect(trigger).toHaveTextContent('Solid');
  });

  it('another opening offers both and shows them as stored', () => {
    const { trigger } = select({ value: 'outline', heroLayout: 'centered' });
    expect(trigger).toHaveTextContent('Outline');
    expect(offered(trigger)).toEqual(['', ...Object.keys(BUTTON_STYLES)]);
  });

  it('the free plan draws a paid opening as the full picture, so the outline is offered there again', () => {
    const { onChange, trigger } = select({ held: true, value: 'outline' });
    expect(trigger).toHaveTextContent('Outline');
    expect(offered(trigger)).toContain('outline');
    expect(offered(trigger)).toContain('ghost');
    choose(trigger, 'ghost');
    expect(onChange).toHaveBeenCalledWith('ghost');
  });

  it('the fan is on every plan: the free plan still offers no outline there', () => {
    const { trigger } = select({ held: true, heroLayout: 'fan' });
    expect(offered(trigger)).not.toContain('outline');
    expect(offered(trigger)).not.toContain('ghost');
  });
});

describe("the design tab's list", () => {
  it("goes by the page's opening", async () => {
    render(<MemoryRouter><PagePanel config={{ defaultLanguage: 'he', design: { buttonStyle: 'ghost' }, blocks: [{ id: 'h1', type: 'hero', variant: 'pendulum' }] }} onUpdate={vi.fn()} /></MemoryRouter>);
    await settled();
    const trigger = screen.getByLabelText('siteEditor.theme.buttons');
    expect(trigger).toHaveTextContent('Solid');
    expect(offered(trigger)).not.toContain('outline');
    expect(offered(trigger)).not.toContain('ghost');
  });

  it('a page opening with the pictures beside the words offers them all', async () => {
    render(<MemoryRouter><PagePanel config={{ defaultLanguage: 'he', design: { buttonStyle: 'ghost' }, blocks: [{ id: 'h1', type: 'hero', variant: 'image-right' }] }} onUpdate={vi.fn()} /></MemoryRouter>);
    await settled();
    const trigger = screen.getByLabelText('siteEditor.theme.buttons');
    expect(trigger).toHaveTextContent('Ghost');
    expect(offered(trigger)).toContain('outline');
  });
});
