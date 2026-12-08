import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SectionPanel from '../../components/siteEditor/SectionPanel';
import { movesByItself } from '../../components/siteEditor/DesignChoices';
import { FREE_DEFAULTS, LAYOUTS, LOOPED_FREE, SECTIONS, isPaidDesign, optionLabel, sectionLabel, variantToStore } from '../../utils/editorOptions';

/**
 * LT-758 (round 4, Erel's picks, all free): the highlights as "כרטיס מתהפך" /
 * "Flip cards" (they turn over to their words), "כרטיס נוטה" / "Tilting cards"
 * (they tilt toward a mouse) and "תמונות במניפה" / "Fanned pictures". Each a
 * picture, and a loop: their motion is the point.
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
    expect(['flip', 'tilt', 'fan'].map((v) => sectionLabel('features', v, 'en'))).toEqual(['Flip cards', 'Tilting cards', 'Fanned pictures']);
    // 'fan' keeps the opening's own name there.
    expect(sectionLabel('hero', 'fan', 'he')).toBe('מניפת תמונות');
    expect(optionLabel(LAYOUTS, 'flip', 'en')).toBe('Flip cards');
    for (const v of ['flip', 'tilt', 'fan']) {
      expect({ v, paid: isPaidDesign('features', v), loop: movesByItself('features', v) }).toEqual({ v, paid: false, loop: true });
      expect(variantToStore('features', v)).toBe(v);
    }
    expect(FREE_DEFAULTS.features).toBe('tiles');
    expect(LOOPED_FREE).toEqual({ features: ['flip', 'tilt', 'fan'] });
    // The free looks without a loop stay still pictures; inherited names are no group.
    expect(movesByItself('features', 'tiles')).toBe(false);
    expect(movesByItself('toString', 'flip')).toBe(false);
  });

  it("the section's pictures and loops, unmarked, a pick stored on the block, on every plan", async () => {
    plan.motionDesigns = false;
    const onUpdate = panel(site('tiles'), 'f1', 'features');
    await settled();
    for (const [name, value] of [['Flip cards', 'flip'], ['Tilting cards', 'tilt'], ['Fanned pictures', 'fan']]) {
      expect(chip(name).querySelector('img')?.getAttribute('src')).toBe(`/designs/en/features-${value}.anim.webp`);
      expect(chip(name).querySelector('source')?.getAttribute('srcset')).toBe(`/designs/en/features-${value}.webp`);
      expect(chip(name).querySelector('[data-testid="paid-mark"]')).toBeNull();
    }
    fireEvent.click(chip('Fanned pictures'));
    expect(onUpdate.mock.calls[0][0].blocks[0].variant).toBe('fan');
    expect(screen.queryByTestId('paid-note')).toBeNull();
  });
});
