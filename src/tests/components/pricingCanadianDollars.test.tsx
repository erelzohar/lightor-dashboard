import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import PricingSection from '../../components/ui/pricing-section-3';
import PlainPlans from '../../components/account/PlainPlans';
import type { UpgradePlan } from '../../services/paddleApi';
import type { PricingSectionProps } from '../../components/ui/pricing-section-3';

/**
 * LT-760 (Erel 2026-12-08): plan cards in Canadian dollars write a plain "$"
 * ("$39", never "CA$39") in every language, and say under each price, in one
 * small line, that it is Canadian dollars. Dollar and shekel cards are as they were.
 */
const { t } = vi.hoisted(() => ({ t: (key: string) => key }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t }) }));
// jsdom cannot run NumberFlow's custom element: this one writes what it would, from the same props.
vi.mock('@number-flow/react', () => ({
  default: ({ value, locales, format, prefix = '', suffix = '' }: { value: number; locales: string; format: Intl.NumberFormatOptions; prefix?: string; suffix?: string }) => (
    <span data-testid="price">{`${prefix}${new Intl.NumberFormat(locales, format).format(value)}${suffix}`}</span>
  ),
}));

const plans = (currency: string, plus: number, pro: number): UpgradePlan[] => [
  { plan: 'plus', priceId: 'plus_m', productName: 'Plus', formatted: `${currency} ${plus}`, amount: plus, currency, interval: 'month' },
  { plan: 'pro', priceId: 'pro_m', productName: 'Pro', formatted: `${currency} ${pro}`, amount: pro, currency, interval: 'month' },
];

const props = (list: UpgradePlan[], locale: string): PricingSectionProps => ({
  plans: list,
  leadsSite: false,
  locale,
  extraPrice: '',
  opening: null,
  actionLabel: 'upgrade',
  onFreePlan: true,
  onChoose: () => undefined,
});

const LOCALES = ['he-IL', 'en-GB', 'ar', 'fr', 'es'];

describe('plan cards in Canadian dollars (LT-760)', () => {
  it.each(LOCALES)('write a plain "$" in %s, in the shape a US-dollar card has there', (locale) => {
    const { unmount } = render(<PricingSection {...props(plans('CAD', 39, 52), locale)} />);
    const cad = screen.getAllByTestId('price').map((el) => el.textContent ?? '');
    unmount();
    render(<PricingSection {...props(plans('USD', 39, 52), locale)} />);
    const usd = screen.getAllByTestId('price').map((el) => el.textContent ?? '');
    for (const text of cad) expect(text).not.toMatch(/CA|CAD/);
    // The US dollar's own text, but for the "US" Arabic writes before its "$".
    expect(cad.map((text) => text.replace(/\s/g, ' '))).toEqual(usd.map((text) => text.replace('US$', '$').replace(/\s/g, ' ')));
  });

  it('write "$39" and "$52" in English', () => {
    render(<PricingSection {...props(plans('CAD', 39, 52), 'en-GB')} />);
    expect(screen.getAllByTestId('price').map((el) => el.textContent)).toEqual(['$0', '$39', '$52']);
  });

  it('say "in Canadian dollars" under each price, small', () => {
    render(<PricingSection {...props(plans('CAD', 39, 52), 'en-GB')} />);
    const notes = screen.getAllByTestId('pricing-currency-note');
    expect(notes).toHaveLength(3);
    for (const note of notes) {
      expect(note).toHaveTextContent('billing.pricing.inCAD');
      expect(note).toHaveClass('text-xs');
      expect(note.className).not.toMatch(/truncate|line-clamp|text-ellipsis/);
      // Right under the price row.
      expect(note.previousElementSibling?.querySelector('[data-testid="price"]')).not.toBeNull();
    }
  });

  it.each([
    ['USD', 29, 49],
    ['ILS', 89, 119],
  ])('are as they were in %s: no line, the currency format', (currency, plus, pro) => {
    render(<PricingSection {...props(plans(currency, plus, pro), 'en-GB')} />);
    expect(screen.queryByTestId('pricing-currency-note')).toBeNull();
    expect(screen.getAllByTestId('price')[1]).toHaveTextContent(
      new Intl.NumberFormat('en-GB', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(plus)
    );
  });
});

describe('the plain plan list in Canadian dollars (LT-760)', () => {
  it('writes "$39", not Paddle\'s "CA$39.00", with the small line', () => {
    render(<PlainPlans {...props(plans('CAD', 39, 52), 'en-GB')} />);
    expect(screen.getByText('$39')).toBeInTheDocument();
    expect(screen.queryByText(/CAD 39/)).toBeNull();
    expect(screen.getAllByTestId('pricing-currency-note')).toHaveLength(2);
  });

  it("keeps Paddle's own text for dollars and shekels", () => {
    render(<PlainPlans {...props(plans('USD', 29, 49), 'en-GB')} />);
    expect(screen.getByText('USD 29')).toBeInTheDocument();
    expect(screen.queryByTestId('pricing-currency-note')).toBeNull();
  });
});
