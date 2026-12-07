import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import he from '../../i18n/locales/he.json';
import en from '../../i18n/locales/en.json';
import es from '../../i18n/locales/es.json';
import fr from '../../i18n/locales/fr.json';
import ar from '../../i18n/locales/ar.json';
import { PLAN_ROWS, PLAN_ROW_HAS } from '../../components/account/PlanCompare';
import PricingSection from '../../components/ui/pricing-section-3';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('@number-flow/react', () => ({ default: ({ value }: { value: number }) => <span>{value}</span> }));

/**
 * LT-755 (Erel 2026-12-07): a plan card showed a check beside "בלי בלוג באתר".
 * What a plan lacks gets a minus, what it has a check, both from PLAN_ROW_HAS.
 */
const LOCALES = { he, en, es, fr, ar } as const;
// A row whose text opens with one of these says the plan lacks something.
const NEGATIVE = /^(בלי|ללא|No |Without |Sin |Pas |Sans |بدون)/;
// Gains worded as an absence: no "built with Lightor" badge on a paid plan's site.
const GAIN_WORDED_AS_ABSENCE = new Set(['badge.plus', 'badge.pro']);
// Limitations worded as a presence: the badge shown on the free plan's site.
const LIMIT_WORDED_AS_PRESENCE = new Set(['badge.free']);

type Rows = Record<string, Record<string, string>>;
const rowsOf = (locale: (typeof LOCALES)[keyof typeof LOCALES]) =>
  (locale as unknown as { billing: { pricing: { rows: Rows } } }).billing.pricing.rows;
// A text's plan: `plusStore` and `proNoPrice` are Lightor+'s and Pro's.
const columnOf = (variant: string) => (['free', 'plus', 'pro'] as const).find((column) => variant.startsWith(column));

describe("a plan card's icon", () => {
  for (const [name, locale] of Object.entries(LOCALES)) {
    it(`matches each row's ${name} text: a minus for what a plan lacks, a check for what it has`, () => {
      const rows = rowsOf(locale);
      for (const row of PLAN_ROWS) {
        for (const [variant, text] of Object.entries(rows[row])) {
          const column = columnOf(variant);
          expect(column, `${row}.${variant}`).toBeDefined();
          const key = `${row}.${column}`;
          const has = PLAN_ROW_HAS[row][column!];
          const worded = NEGATIVE.test(text) !== GAIN_WORDED_AS_ABSENCE.has(key) !== LIMIT_WORDED_AS_PRESENCE.has(key);
          expect(has, `${name} ${row}.${variant}: "${text}"`).toBe(!worded);
        }
      }
    });
  }

  it('is a minus beside the blog on the free and Lightor+ cards, a check on Pro', () => {
    const plans = (['plus', 'pro'] as const).map((plan) => ({ plan, priceId: plan, formatted: '₪1', amount: 1, currency: 'ILS', productName: plan }));
    render(
      <PricingSection plans={plans} leadsSite={false} locale="he" extraPrice="₪0.35" opening={null} actionLabel="go" onFreePlan onChoose={() => {}} />
    );
    const blogRow = (column: string) =>
      within(screen.getByTestId(`pricing-card-${column}`)).getByText('billing.pricing.rows.blog.' + column).closest('li')!;
    expect(blogRow('free').dataset.has).toBe('false');
    expect(blogRow('free').querySelector('svg')?.getAttribute('class')).toContain('lucide-minus');
    expect(blogRow('plus').dataset.has).toBe('false');
    expect(blogRow('plus').querySelector('svg')?.getAttribute('class')).toContain('lucide-minus');
    expect(blogRow('pro').dataset.has).toBe('true');
    expect(blogRow('pro').querySelector('svg')?.getAttribute('class')).toContain('lucide-check-check');
  });
});
