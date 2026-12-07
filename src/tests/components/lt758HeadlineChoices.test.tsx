import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SectionPanel from '../../components/siteEditor/SectionPanel';
import { TitleHeadlineChoices } from '../../components/siteEditor/HeadlineChoices';
import { HEADLINE_MOTIONS, PAID_HEADLINES, headlinesFor, optionLabel } from '../../utils/editorOptions';

/**
 * LT-758 (round 2, Erel's picks): the editor offers how the opening's title
 * moves, a picture of each: "רגילה" / "Plain", "מילה מתחלפת" / "Rotating words"
 * (a paid design), "מרקר" / "Marker" and "מילה אחרי מילה" / "Word by word", in the
 * opening's panel and in its title's, both setting `design.headlineMotion`.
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
vi.mock('../../contexts/ThemeContext', () => ({ useTheme: () => ({ language: 'en', direction: 'ltr', isDarkMode: false }) }));
vi.mock('../../services/entitlementsApi', () => ({
  fetchMyEntitlements: () => Promise.resolve({ plan: 'free', limits: { motionDesigns: plan.motionDesigns }, usage: {} }),
}));
vi.mock('../../lib/platform', async (orig) => ({ ...(await orig<typeof import('../../lib/platform')>()), canOfferPurchases: () => !app.native }));

beforeEach(() => {
  plan.motionDesigns = true;
  app.native = false;
});

// The plan arrives a moment after the panel draws.
const settled = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));
const panel = (config: object, section = 'h1', onUpdate = vi.fn()) => {
  render(
    <MemoryRouter>
      <SectionPanel config={config} section={section} sectionType="hero" fields={[]} onUpdate={onUpdate} onSelectField={vi.fn()} />
    </MemoryRouter>,
  );
  return onUpdate;
};
const site = (variant: string, headlineMotion?: string) => ({
  design: headlineMotion ? { headlineMotion } : {},
  blocks: [{ id: 'h1', type: 'hero', variant }],
  components: { hero: { visible: true, bgType: 'fog' } },
});
const list = () => screen.getByRole('radiogroup', { name: 'siteEditor.section.headline' });
const choice = (name: string) => within(list()).getByRole('radio', { name });
const names = () => within(list()).getAllByRole('radio').map((r) => r.textContent);
const crowned = (name: string) => !!choice(name).querySelector('[data-testid="paid-mark"]');

describe("the names, the paid one and the heroes that draw them (LT-758)", () => {
  it('are named in Hebrew and English as Erel gave them', () => {
    expect(Object.keys(HEADLINE_MOTIONS)).toEqual(['none', 'rotate', 'highlight', 'wordfade']);
    expect(['none', 'rotate', 'highlight', 'wordfade'].map((v) => optionLabel(HEADLINE_MOTIONS, v, 'he'))).toEqual(['רגילה', 'מילה מתחלפת', 'מרקר', 'מילה אחרי מילה']);
    expect(['none', 'rotate', 'highlight', 'wordfade'].map((v) => optionLabel(HEADLINE_MOTIONS, v, 'en'))).toEqual(['Plain', 'Rotating words', 'Marker', 'Word by word']);
    // What moves by itself is paid; what plays once is for everyone.
    expect(PAID_HEADLINES).toEqual(['rotate']);
  });

  it('every opening draws the four, but the pendulum its title as it is and the fan only the rotating line', () => {
    expect(headlinesFor('centered')).toEqual(['none', 'rotate', 'highlight', 'wordfade']);
    expect(headlinesFor(undefined)).toEqual(['none', 'rotate', 'highlight', 'wordfade']);
    expect(headlinesFor('pendulum')).toEqual(['none']);
    expect(headlinesFor('fan')).toEqual(['none', 'rotate']);
  });
});

describe("the opening's panel", () => {
  it('offers the four as pictures, lights the plain title by default, and puts a pick on the site', async () => {
    const onUpdate = panel(site('centered'));
    await settled();
    expect(names()).toEqual(['Plain', 'Rotating words', 'Marker', 'Word by word']);
    expect(choice('Plain')).toHaveAttribute('aria-checked', 'true');
    expect(choice('Marker').querySelector('img')?.getAttribute('src')).toBe('/designs/en/headline-highlight.anim.webp');
    expect(choice('Plain').querySelector('img')?.getAttribute('src')).toBe('/designs/en/headline-none.webp');
    expect(crowned('Rotating words')).toBe(true);
    expect(crowned('Marker')).toBe(false);
    fireEvent.click(choice('Marker'));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate.mock.calls[0][0].design.headlineMotion).toBe('highlight');
    fireEvent.click(choice('Rotating words'));
    expect(onUpdate.mock.calls[1][0].design.headlineMotion).toBe('rotate');
  });

  it('on the free plan: the rotating line is the plain title there, held back with the way to the plans; the free ones go on', async () => {
    plan.motionDesigns = false;
    const onUpdate = panel(site('centered', 'rotate'));
    await settled();
    expect(choice('Plain')).toHaveAttribute('aria-checked', 'true');
    expect(crowned('Rotating words')).toBe(true);
    fireEvent.click(choice('Rotating words'));
    expect(onUpdate).not.toHaveBeenCalled();
    expect(screen.getByTestId('paid-note')).toBeTruthy();
    fireEvent.click(choice('Word by word'));
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onUpdate.mock.calls[0][0].design.headlineMotion).toBe('wordfade');
    expect(screen.queryByTestId('paid-note')).toBeNull();
  });

  it('in the app on the free plan the rotating line is not offered, and nothing is crowned', async () => {
    plan.motionDesigns = false;
    app.native = true;
    panel(site('centered'));
    await settled();
    expect(names()).toEqual(['Plain', 'Marker', 'Word by word']);
    expect(list().querySelector('[data-testid="paid-mark"]')).toBeNull();
  });

  it("the pendulum offers nothing (it draws its title as it is); the fan the rotating line alone, a stored marker shown as the plain title", async () => {
    panel(site('pendulum', 'highlight'));
    await settled();
    expect(screen.queryByRole('radiogroup', { name: 'siteEditor.section.headline' })).toBeNull();
  });

  it('the fan: the plain title and the rotating line', async () => {
    panel(site('fan', 'highlight'));
    await settled();
    expect(names()).toEqual(['Plain', 'Rotating words']);
    expect(choice('Plain')).toHaveAttribute('aria-checked', 'true');
  });

  it('on the free plan a paid opening is drawn as the full picture, which draws them all', async () => {
    plan.motionDesigns = false;
    panel(site('pendulum', 'wordfade'));
    await settled();
    expect(names()).toEqual(['Plain', 'Rotating words', 'Marker', 'Word by word']);
    expect(choice('Word by word')).toHaveAttribute('aria-checked', 'true');
  });

  it('a page without blocks reads the design\'s opening', async () => {
    const onUpdate = panel({ design: { heroLayout: 'split', headlineMotion: 'wordfade' }, components: { hero: { visible: true, bgType: 'fog' } } }, 'hero');
    await settled();
    expect(choice('Word by word')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(choice('Plain'));
    expect(onUpdate.mock.calls[0][0].design.headlineMotion).toBe('none');
  });
});

describe("the title's own panel", () => {
  it('offers the same list beside the words, for the opening the site draws', async () => {
    const onChange = vi.fn();
    render(<MemoryRouter><TitleHeadlineChoices value="highlight" heroLayout="split" onChange={onChange} /></MemoryRouter>);
    await settled();
    expect(names()).toEqual(['Plain', 'Rotating words', 'Marker', 'Word by word']);
    expect(choice('Marker')).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(choice('Word by word'));
    expect(onChange).toHaveBeenCalledWith('wordfade');
  });

  it('reads the plan itself: on the free plan the rotating line is held back', async () => {
    plan.motionDesigns = false;
    const onChange = vi.fn();
    render(<MemoryRouter><TitleHeadlineChoices value={undefined} heroLayout="centered" onChange={onChange} /></MemoryRouter>);
    await settled();
    fireEvent.click(choice('Rotating words'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('paid-note')).toBeTruthy();
  });
});
