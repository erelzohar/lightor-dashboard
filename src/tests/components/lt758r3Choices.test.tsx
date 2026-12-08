import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ButtonStyleSelect from '../../components/siteEditor/ButtonStyleSelect';
import PagePanel from '../../components/siteEditor/PagePanel';
import SectionPanel from '../../components/siteEditor/SectionPanel';
import { ButtonSample } from '../../components/siteEditor/ThemeSamples';
import { movesByItself } from '../../components/siteEditor/DesignChoices';
import { BUTTON_STYLES, DEFAULT_VARIANT, FREE_DEFAULTS, PAID_LAYOUTS, SECTIONS, blockLookOf, isPaidDesign, optionLabel, sectionLabel, variantToStore } from '../../utils/editorOptions';
import { choose, optionOf } from '../helpers/dropdown';

/**
 * LT-758 (round 3, Erel's picks): the main button's three new looks, "חץ שנכנס" /
 * "Arrow in" (free), "ברק" / "Shimmer" and "פועם" / "Pulse" (paid: they move by
 * themselves), each with its sample in the button list; and the notice line's
 * looks, "פס מודגש" / "Bold strip" (as it always was) and "הודעה עם ברק" /
 * "Shining notice" (paid), each a picture.
 */

const { t, plan, app, asked } = vi.hoisted(() => ({
  t: (k: string) => k,
  plan: { motionDesigns: true as boolean | undefined },
  app: { native: false },
  asked: { count: 0 },
}));
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t, i18n: { language: 'en' } }),
  initReactI18next: { type: '3rdParty', init: () => {} },
}));
vi.mock('../../contexts/ThemeContext', () => ({ useTheme: () => ({ language: 'en', direction: 'ltr', isDarkMode: false }) }));
vi.mock('../../contexts/LeaveGuardContext', () => ({ useLeaveGuard: () => ({ guardLinkClick: vi.fn() }) }));
vi.mock('../../services/entitlementsApi', () => ({
  fetchMyEntitlements: () => {
    asked.count += 1;
    return Promise.resolve({ plan: 'free', limits: { motionDesigns: plan.motionDesigns }, usage: {} });
  },
}));
vi.mock('../../components/siteEditor/SiteChat', () => ({ default: (): null => null }));
vi.mock('../../services/aiApi', () => ({ aiService: { restyle: vi.fn() } }));
vi.mock('../../lib/platform', async (orig) => ({ ...(await orig<typeof import('../../lib/platform')>()), canOfferPurchases: () => !app.native }));

beforeEach(() => {
  plan.motionDesigns = true;
  app.native = false;
  asked.count = 0;
});

// The plan arrives a moment after the list draws.
const settled = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));

describe("the main button's new looks", () => {
  it('are named as Erel gave them; the two that move by themselves are paid, the arrow is not', () => {
    expect(Object.keys(BUTTON_STYLES)).toEqual(['solid', 'gradient', 'outline', 'ghost', 'splash', 'arrow', 'shimmer', 'pulse']);
    expect(['arrow', 'shimmer', 'pulse'].map((v) => optionLabel(BUTTON_STYLES, v, 'he'))).toEqual(['חץ שנכנס', 'ברק', 'פועם']);
    expect(['arrow', 'shimmer', 'pulse'].map((v) => optionLabel(BUTTON_STYLES, v, 'en'))).toEqual(['Arrow in', 'Shimmer', 'Pulse']);
    expect(PAID_LAYOUTS.button).toEqual(['shimmer', 'pulse']);
    expect(isPaidDesign('button', 'arrow')).toBe(false);
    expect(isPaidDesign('button', 'splash')).toBe(false);
    expect(FREE_DEFAULTS.button).toBe('solid');
  });

  it('draws each as a sample: the arrow with its dot and arrow, the light turning round the edge, the rings', () => {
    const { container } = render(<>
      <ButtonSample style="arrow" color="#a0522d" />
      <ButtonSample style="shimmer" color="#a0522d" />
      <ButtonSample style="pulse" color="#a0522d" />
    </>);
    const at = (key: string) => container.querySelector<HTMLElement>(`[data-sample="${key}"]`)!;
    expect(at('button-arrow').style.border).toContain('solid');
    expect(at('button-arrow').querySelector('svg')).not.toBeNull();
    expect(at('button-shimmer').querySelector('.lt-sample-turn')).not.toBeNull();
    expect(at('button-pulse').querySelector('.lt-sample-ring')).not.toBeNull();
    expect(at('button-pulse').style.background).toContain('rgb(160, 82, 45)');
  });

  it('a plan with them: crowned in the list, and a pick goes on the site', async () => {
    const onChange = vi.fn();
    render(<ButtonStyleSelect id="b" label="Buttons" value="" color="#a0522d" held={false} heroLayout="centered" onChange={onChange} />);
    const trigger = screen.getByLabelText('Buttons');
    expect(optionOf(trigger, 'shimmer').querySelector('[data-testid="paid-mark"]')).not.toBeNull();
    expect(optionOf(trigger, 'pulse').querySelector('[data-testid="paid-mark"]')).not.toBeNull();
    expect(optionOf(trigger, 'arrow').querySelector('[data-testid="paid-mark"]')).toBeNull();
    expect(optionOf(trigger, 'arrow').querySelector('[data-sample="button-arrow"]')).not.toBeNull();
    choose(trigger, 'shimmer');
    expect(onChange).toHaveBeenCalledWith('shimmer');
  });

  it('the free plan: the box names the solid button the site draws, a paid pick only says where it is, the arrow goes on', async () => {
    const onChange = vi.fn();
    render(<MemoryRouter><ButtonStyleSelect id="b" label="Buttons" value="pulse" color="#a0522d" held heroLayout="centered" onChange={onChange} /></MemoryRouter>);
    const trigger = screen.getByLabelText('Buttons');
    expect(trigger).toHaveTextContent('Solid');
    choose(trigger, 'shimmer');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('paid-note')).toBeInTheDocument();
    choose(trigger, 'arrow');
    expect(onChange).toHaveBeenCalledWith('arrow');
    expect(screen.queryByTestId('paid-note')).toBeNull();
  });

  it("the design tab reads the plan it already asks for (no second request): on the free plan a stored running light is the solid button", async () => {
    plan.motionDesigns = false;
    render(<MemoryRouter><PagePanel config={{ defaultLanguage: 'he', design: { buttonStyle: 'shimmer' } }} onUpdate={vi.fn()} /></MemoryRouter>);
    await settled();
    expect(screen.getByLabelText('siteEditor.theme.buttons')).toHaveTextContent('Solid');
    expect(asked.count).toBe(1);
  });

  it('in the app, the free plan is not offered them at all', async () => {
    app.native = true;
    render(<ButtonStyleSelect id="b" label="Buttons" value="" color="#a0522d" held heroLayout="centered" onChange={vi.fn()} />);
    const trigger = screen.getByLabelText('Buttons');
    expect(() => optionOf(trigger, 'shimmer')).toThrow();
    expect(() => optionOf(trigger, 'pulse')).toThrow();
    expect(optionOf(trigger, 'arrow')).toBeInTheDocument();
  });
});

describe("the notice line's looks", () => {
  const site = (variant?: string) => ({ design: {}, blocks: [{ id: 'a1', type: 'announcement', ...(variant ? { variant } : {}), props: { text: 'Open on Friday' } }] });
  const panel = (config: object, onUpdate = vi.fn()) => {
    render(<MemoryRouter><SectionPanel config={config} section="a1" sectionType="announcement" fields={[]} onUpdate={onUpdate} onSelectField={vi.fn()} /></MemoryRouter>);
    return onUpdate;
  };
  const layouts = () => screen.getByRole('radiogroup', { name: 'siteEditor.section.layout' });
  const chip = (name: string) => within(layouts()).getByRole('radio', { name });

  it('are named, the plain strip is its look until picked, the shine is paid and moves in its picture', () => {
    expect(SECTIONS.announcement.variants).toEqual(['plain', 'shine']);
    expect(['plain', 'shine'].map((v) => sectionLabel('announcement', v, 'he'))).toEqual(['פס מודגש', 'הודעה עם ברק']);
    expect(['plain', 'shine'].map((v) => sectionLabel('announcement', v, 'en'))).toEqual(['Bold strip', 'Shining notice']);
    // Elsewhere 'plain' keeps its own name.
    expect(sectionLabel('intro', 'plain', 'en')).toBe('Plain');
    expect(DEFAULT_VARIANT.announcement).toBe('plain');
    expect(blockLookOf('announcement', undefined, {})).toBe('plain');
    expect(variantToStore('announcement', 'plain')).toBeUndefined();
    expect(variantToStore('announcement', 'shine')).toBe('shine');
    expect(isPaidDesign('announcement', 'shine')).toBe(true);
    expect(FREE_DEFAULTS.announcement).toBe('plain');
    expect(movesByItself('announcement', 'shine')).toBe(true);
    expect(movesByItself('announcement', 'plain')).toBe(false);
  });

  it("a plan with it: the section's pictures, the plain one lit, a pick stored on the block (the plain one as none)", async () => {
    const onUpdate = panel(site());
    await settled();
    expect(chip('Bold strip')).toHaveAttribute('aria-checked', 'true');
    expect(chip('Bold strip').querySelector('img')?.getAttribute('src')).toBe('/designs/en/announcement-plain.webp');
    expect(chip('Shining notice').querySelector('img')?.getAttribute('src')).toBe('/designs/en/announcement-shine.anim.webp');
    expect(chip('Shining notice').querySelector('[data-testid="paid-mark"]')).not.toBeNull();
    fireEvent.click(chip('Shining notice'));
    expect(onUpdate.mock.calls[0][0].blocks[0].variant).toBe('shine');
  });

  it('the free plan: a stored shine is lit as the plain strip the site draws, and tapping it only says where it is', async () => {
    plan.motionDesigns = false;
    const onUpdate = panel(site('shine'));
    await settled();
    expect(chip('Bold strip')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(chip('Shining notice'));
    expect(onUpdate).not.toHaveBeenCalled();
    expect(screen.getByTestId('paid-note')).toBeInTheDocument();
  });
});
