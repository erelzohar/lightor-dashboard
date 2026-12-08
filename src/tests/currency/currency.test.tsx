import { describe, it, expect, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import webConfigReducer from '../../store/slices/webConfigSlice';
import { CURRENCIES, currencyOf, currencySymbol, formatMoney, plainDollarAffixes } from '../../utils/currency';
import { useCurrencySymbol } from '../../hooks/useCurrencySymbol';
import IncomeStats from '../../components/dashboard/IncomeStats';

/**
 * LT-395 — money in the business's own currency, from its site; shekels for
 * a site made before the currency, and for a screen with no store around it.
 */
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }));

const storeWith = (currency?: string) =>
  configureStore({
    reducer: combineReducers({ webConfig: webConfigReducer }),
    preloadedState: { webConfig: { data: { _id: 'wc1', ...(currency ? { currency } : {}) }, loading: false, error: null } } as never,
  });

function Symbol() {
  return <span data-testid="symbol">{useCurrencySymbol()}</span>;
}

describe('the business currency (LT-395)', () => {
  it('reads a stored currency, and anything else as shekels', () => {
    expect([currencySymbol('USD'), currencySymbol('EUR'), currencySymbol('GBP'), currencySymbol('ILS')]).toEqual(['$', '€', '£', '₪']);
    expect(currencySymbol(undefined)).toBe('₪');
    expect(currencyOf('usd')).toBe('USD');
    expect(currencyOf('JPY')).toBe('ILS');
  });

  it("shows the site's currency, and follows it when it changes", () => {
    const store = storeWith('USD');
    render(<Provider store={store}><Symbol /></Provider>);
    expect(screen.getByTestId('symbol')).toHaveTextContent('$');
    act(() => {
      store.dispatch({ type: 'webConfig/update/fulfilled', payload: { _id: 'wc1', currency: 'EUR' } });
    });
    expect(screen.getByTestId('symbol')).toHaveTextContent('€');
  });

  it('is shekels for an older site and with no store at all', () => {
    render(<Provider store={storeWith()}><Symbol /></Provider>);
    expect(screen.getByTestId('symbol')).toHaveTextContent('₪');
    render(<Symbol />);
    expect(screen.getAllByTestId('symbol')[1]).toHaveTextContent('₪');
  });

  it("puts the home page's income in dollars for a business in dollars", () => {
    vi.useFakeTimers({ toFake: ['Date'] }).setSystemTime(new Date(2026, 9, 14, 12, 0));
    const appt = { _id: 'a1', status: 'completed', timestamp: String(Date.now() - 60 * 60 * 1000), type: { _id: 't1', name: 'Gel', price: '45' } };
    render(<Provider store={storeWith('USD')}><IncomeStats appointments={[appt] as never} /></Provider>);
    expect(screen.getAllByText(/^\$45$/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/₪/)).toBeNull();
    vi.useRealTimers();
  });
});

/** LT-760 (Erel 2026-12-08): a Canadian dollar is written with a plain "$", never "CA$". */
describe('the Canadian dollar (LT-760)', () => {
  const LOCALES = ['he-IL', 'en-GB', 'ar', 'fr', 'es'];

  it('is a site currency, beside the US dollar, with a plain "$"', () => {
    expect(CURRENCIES).toEqual(['ILS', 'USD', 'CAD', 'EUR', 'GBP']);
    expect(currencyOf('cad')).toBe('CAD');
    expect(currencySymbol('CAD')).toBe('$');
  });

  it.each(LOCALES)('writes CAD in %s in the shape USD has there, with "$" alone', (locale) => {
    for (const [amount, options] of [
      [39, { maximumFractionDigits: 0 }],
      [389, { maximumFractionDigits: 0 }],
      [0.15, {}],
      [4.4, { minimumFractionDigits: 2 }],
    ] as const) {
      const cad = formatMoney(amount, 'CAD', locale, options);
      expect(cad).not.toMatch(/CA|CAD|US/);
      expect(cad).toContain('$');
      // The same characters as the US dollar's, but for its "US$" in Arabic.
      expect(cad).toBe(formatMoney(amount, 'USD', locale, options).replace('US$', '$'));
    }
  });

  it('writes "$39", "$389" and "$0.15" in English', () => {
    expect(formatMoney(39, 'CAD', 'en-GB', { maximumFractionDigits: 0 })).toBe('$39');
    expect(formatMoney(389, 'CAD', 'en-GB', { maximumFractionDigits: 0 })).toBe('$389');
    expect(formatMoney(0.15, 'CAD', 'en-GB')).toBe('$0.15');
  });

  it('leaves every other currency exactly as Intl writes it', () => {
    for (const locale of LOCALES) {
      for (const currency of ['ILS', 'USD', 'EUR']) {
        expect(formatMoney(35, currency, locale)).toBe(
          new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).format(35)
        );
      }
    }
  });

  it("gives a CAD price's sides for an animated number, and none for other currencies", () => {
    expect(plainDollarAffixes('CAD', 'en-GB')).toEqual({ prefix: '$', suffix: '' });
    expect(plainDollarAffixes('CAD', 'fr')?.suffix.trim()).toBe('$');
    for (const locale of LOCALES) {
      const sides = plainDollarAffixes('CAD', locale);
      expect(`${sides?.prefix}${sides?.suffix}`).not.toMatch(/CA/);
    }
    expect(plainDollarAffixes('USD', 'en-GB')).toBeNull();
    expect(plainDollarAffixes('ILS', 'he-IL')).toBeNull();
    expect(plainDollarAffixes(null, 'he-IL')).toBeNull();
  });
});
