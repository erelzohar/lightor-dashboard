import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ButtonStyleSelect from '../../components/siteEditor/ButtonStyleSelect';
import { ButtonSample } from '../../components/siteEditor/ThemeSamples';
import { BUTTON_STYLES, FREE_DEFAULTS, PAID_LAYOUTS, isPaidDesign, optionLabel } from '../../utils/editorOptions';
import { choose, optionOf } from '../helpers/dropdown';

/**
 * LT-758 (round 3, Erel's picks): the main button's three new looks, "חץ שנכנס" /
 * "Arrow in" (free), "ברק" / "Shimmer" and "פועם" / "Pulse" (paid: they move by
 * themselves), each with its sample in the button list.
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
vi.mock('../../contexts/LeaveGuardContext', () => ({ useLeaveGuard: () => ({ guardLinkClick: vi.fn() }) }));
vi.mock('../../services/entitlementsApi', () => ({
  fetchMyEntitlements: () => Promise.resolve({ plan: 'free', limits: { motionDesigns: plan.motionDesigns }, usage: {} }),
}));
vi.mock('../../lib/platform', async (orig) => ({ ...(await orig<typeof import('../../lib/platform')>()), canOfferPurchases: () => !app.native }));

beforeEach(() => {
  plan.motionDesigns = true;
  app.native = false;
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
    render(<ButtonStyleSelect id="b" label="Buttons" value="" color="#a0522d" onChange={onChange} />);
    await settled();
    const trigger = screen.getByLabelText('Buttons');
    expect(optionOf(trigger, 'shimmer').querySelector('[data-testid="paid-mark"]')).not.toBeNull();
    expect(optionOf(trigger, 'pulse').querySelector('[data-testid="paid-mark"]')).not.toBeNull();
    expect(optionOf(trigger, 'arrow').querySelector('[data-testid="paid-mark"]')).toBeNull();
    expect(optionOf(trigger, 'arrow').querySelector('[data-sample="button-arrow"]')).not.toBeNull();
    choose(trigger, 'shimmer');
    expect(onChange).toHaveBeenCalledWith('shimmer');
  });

  it('the free plan: the box names the solid button the site draws, a paid pick only says where it is, the arrow goes on', async () => {
    plan.motionDesigns = false;
    const onChange = vi.fn();
    render(<MemoryRouter><ButtonStyleSelect id="b" label="Buttons" value="pulse" color="#a0522d" onChange={onChange} /></MemoryRouter>);
    await settled();
    const trigger = screen.getByLabelText('Buttons');
    expect(trigger).toHaveTextContent('Solid');
    choose(trigger, 'shimmer');
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByTestId('paid-note')).toBeInTheDocument();
    choose(trigger, 'arrow');
    expect(onChange).toHaveBeenCalledWith('arrow');
    expect(screen.queryByTestId('paid-note')).toBeNull();
  });

  it('in the app, the free plan is not offered them at all', async () => {
    plan.motionDesigns = false;
    app.native = true;
    render(<ButtonStyleSelect id="b" label="Buttons" value="" color="#a0522d" onChange={vi.fn()} />);
    await settled();
    const trigger = screen.getByLabelText('Buttons');
    expect(() => optionOf(trigger, 'shimmer')).toThrow();
    expect(() => optionOf(trigger, 'pulse')).toThrow();
    expect(optionOf(trigger, 'arrow')).toBeInTheDocument();
  });
});
