import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SectionPanel from '../../components/siteEditor/SectionPanel';
import { movesByItself } from '../../components/siteEditor/DesignChoices';
import { DEFAULT_VARIANT, FREE_DEFAULTS, LAYOUTS, LOOPED_FREE, SECTIONS, blockLookOf, isPaidDesign, optionLabel, sectionLabel, variantToStore } from '../../utils/editorOptions';

/**
 * LT-758 (round 4, Erel's picks, all four free): the highlights as "כרטיס
 * מתהפך" / "Flip cards" (they turn over to their words), "כרטיס נוטה" /
 * "Tilting cards" (they tilt toward a mouse) and "תמונות במניפה" / "Fanned
 * cards"; and the numbers section's second look, "מספרים שסופרים" /
 * "Counting numbers", beside "מספרים בתאים" / "Numbers in cells", the look it
 * always had. Each a picture, and a loop: their motion is the point.
 * LT-765 (Erel: "a completely new design"): the first look is now one card
 * ("מספרים בכרטיס" / "Numbers in a card", still 'band', still stored as none),
 * and a third, "כרטיסים צבעוניים" / "Colour cards", a still picture (it only
 * counts once as it comes into view: free).
 */

const { t, plan } = vi.hoisted(() => ({
  t: (k: string) => k,
  plan: { motionDesigns: true as boolean | undefined },
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t, i18n: { language: 'en' } }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('../../contexts/ThemeContext', () => ({ useTheme: () => ({ language: 'en', direction: 'ltr', isDarkMode: false }) }));
vi.mock('../../contexts/LeaveGuardContext', () => ({ useLeaveGuard: () => ({ guardLinkClick: vi.fn() }) }));
vi.mock('../../services/entitlementsApi', () => ({
  fetchMyEntitlements: () => Promise.resolve({ plan: 'free', limits: { motionDesigns: plan.motionDesigns }, usage: {} }),
}));
vi.mock('../../components/siteEditor/SiteChat', () => ({ default: (): null => null }));
vi.mock('../../services/aiApi', () => ({ aiService: { restyle: vi.fn() } }));

beforeEach(() => {
  plan.motionDesigns = true;
});

// The plan arrives a moment after the list draws.
const settled = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));

const panel = (config: object, section: string, sectionType: string, onUpdate = vi.fn()) => {
  render(<MemoryRouter><SectionPanel config={config} section={section} sectionType={sectionType} fields={[]} onUpdate={onUpdate} onSelectField={vi.fn()} /></MemoryRouter>);
  return onUpdate;
};
const layouts = () => screen.getByRole('radiogroup', { name: 'siteEditor.section.layout' });
const chip = (name: string) => within(layouts()).getByRole('radio', { name });

describe("the highlights' three new looks", () => {
  const site = (variant?: string) => ({ design: {}, blocks: [{ id: 'f1', type: 'features', ...(variant ? { variant } : {}), source: 'about.features' }] });

  it('are offered after the others, named as Erel gave them, free, and looped in their pictures', () => {
    expect(SECTIONS.features.variants?.slice(-3)).toEqual(['flip', 'tilt', 'fan']);
    expect(['flip', 'tilt', 'fan'].map((v) => sectionLabel('features', v, 'he'))).toEqual(['כרטיס מתהפך', 'כרטיס נוטה', 'תמונות במניפה']);
    expect(['flip', 'tilt', 'fan'].map((v) => sectionLabel('features', v, 'en'))).toEqual(['Flip cards', 'Tilting cards', 'Fanned cards']);
    // 'fan' keeps the opening's own names there, in both languages (no two looks share a name).
    expect(sectionLabel('hero', 'fan', 'he')).toBe('מניפת תמונות');
    expect(sectionLabel('hero', 'fan', 'en')).toBe('Fanned pictures');
    expect(optionLabel(LAYOUTS, 'flip', 'en')).toBe('Flip cards');
    for (const v of ['flip', 'tilt', 'fan']) {
      expect({ v, paid: isPaidDesign('features', v), loop: movesByItself('features', v) }).toEqual({ v, paid: false, loop: true });
      expect(variantToStore('features', v)).toBe(v);
    }
    expect(FREE_DEFAULTS.features).toBe('tiles');
    expect(LOOPED_FREE).toEqual({ features: ['flip', 'tilt', 'fan'], stats: ['count'] });
    // The free looks without a loop stay still pictures; inherited names are no group.
    expect(movesByItself('features', 'tiles')).toBe(false);
    expect(movesByItself('toString', 'flip')).toBe(false);
  });

  it("the section's pictures and loops, unmarked, a pick stored on the block, on every plan", async () => {
    plan.motionDesigns = false;
    const onUpdate = panel(site('tiles'), 'f1', 'features');
    await settled();
    for (const [name, value] of [['Flip cards', 'flip'], ['Tilting cards', 'tilt'], ['Fanned cards', 'fan']]) {
      expect(chip(name).querySelector('img')?.getAttribute('src')).toBe(`/designs/en/features-${value}.anim.webp`);
      expect(chip(name).querySelector('source')?.getAttribute('srcset')).toBe(`/designs/en/features-${value}.webp`);
      expect(chip(name).querySelector('[data-testid="paid-mark"]')).toBeNull();
    }
    fireEvent.click(chip('Fanned cards'));
    expect(onUpdate.mock.calls[0][0].blocks[0].variant).toBe('fan');
    expect(screen.queryByTestId('paid-note')).toBeNull();
  });
});

describe("the numbers section's looks", () => {
  const site = (variant?: string) => ({ design: {}, blocks: [{ id: 's1', type: 'stats', ...(variant ? { variant } : {}), props: { items: [{ value: '15+', label: 'years' }] } }] });

  it('are named, the card is its look until picked (stored as none), the colour cards and the count are free, the count loops', () => {
    // LT-765: the first look renamed (it is one card now), the colour cards beside it.
    expect(SECTIONS.stats.variants).toEqual(['band', 'cards', 'count']);
    expect(['band', 'cards', 'count'].map((v) => sectionLabel('stats', v, 'he'))).toEqual(['מספרים בכרטיס', 'כרטיסים צבעוניים', 'מספרים שסופרים']);
    expect(['band', 'cards', 'count'].map((v) => sectionLabel('stats', v, 'en'))).toEqual(['Numbers in a card', 'Colour cards', 'Counting numbers']);
    // Elsewhere 'band' and 'cards' keep their own names.
    expect(sectionLabel('features', 'band', 'en')).toBe('Band');
    expect(sectionLabel('faq', 'cards', 'en')).toBe('Cards');
    expect(DEFAULT_VARIANT.stats).toBe('band');
    expect(blockLookOf('stats', undefined, {})).toBe('band');
    expect(variantToStore('stats', 'band')).toBeUndefined();
    expect(variantToStore('stats', 'cards')).toBe('cards');
    expect(variantToStore('stats', 'count')).toBe('count');
    for (const v of ['cards', 'count']) expect(isPaidDesign('stats', v)).toBe(false);
    expect(movesByItself('stats', 'count')).toBe(true);
    expect(movesByItself('stats', 'band')).toBe(false);
    expect(movesByItself('stats', 'cards')).toBe(false);
  });

  it("the card lit until picked, the colour cards' picture, the count's loop, a pick stored on the block (the card as none)", async () => {
    const onUpdate = panel(site(), 's1', 'stats');
    await settled();
    expect(chip('Numbers in a card')).toHaveAttribute('aria-checked', 'true');
    expect(chip('Numbers in a card').querySelector('img')?.getAttribute('src')).toBe('/designs/en/stats-band.webp');
    expect(chip('Colour cards').querySelector('img')?.getAttribute('src')).toBe('/designs/en/stats-cards.webp');
    expect(chip('Counting numbers').querySelector('img')?.getAttribute('src')).toBe('/designs/en/stats-count.anim.webp');
    fireEvent.click(chip('Colour cards'));
    expect(onUpdate.mock.calls[0][0].blocks[0].variant).toBe('cards');
    fireEvent.click(chip('Counting numbers'));
    expect(onUpdate.mock.calls[1][0].blocks[0].variant).toBe('count');
  });

  it('a section in another look picks the card back: no look stored', async () => {
    for (const look of ['count', 'cards']) {
      const onUpdate = panel(site(look), 's1', 'stats');
      await settled();
      expect(chip(look === 'count' ? 'Counting numbers' : 'Colour cards')).toHaveAttribute('aria-checked', 'true');
      fireEvent.click(chip('Numbers in a card'));
      expect(onUpdate.mock.calls[0][0].blocks[0].variant).toBeUndefined();
      cleanup();
    }
  });

  it('the free plan has them too, unmarked', async () => {
    plan.motionDesigns = false;
    const onUpdate = panel(site(), 's1', 'stats');
    await settled();
    for (const name of ['Colour cards', 'Counting numbers']) expect(chip(name).querySelector('[data-testid="paid-mark"]')).toBeNull();
    fireEvent.click(chip('Colour cards'));
    expect(onUpdate.mock.calls[0][0].blocks[0].variant).toBe('cards');
  });
});
