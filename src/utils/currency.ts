/**
 * LT-395: the money a business's prices and income are in. The AI picks it
 * from the business's country when it builds the site, and the owner can
 * change it in Settings. A site from before has none: shekels.
 */
export const CURRENCIES = ['ILS', 'USD', 'CAD', 'EUR', 'GBP'] as const;
export type Currency = (typeof CURRENCIES)[number];

// LT-760 (Erel 2026-12-08): a Canadian dollar is a plain "$", as Canadians write it, never "CA$".
const SYMBOL: Record<Currency, string> = { ILS: '₪', USD: '$', CAD: '$', EUR: '€', GBP: '£' };

export const currencyOf = (raw: unknown): Currency => {
  const code = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return (CURRENCIES as readonly string[]).includes(code) ? (code as Currency) : 'ILS';
};

/** "₪", "$", "€" or "£" for a stored currency (or none); a Canadian dollar is "$" too. */
export const currencySymbol = (raw: unknown): string => SYMBOL[currencyOf(raw)];

/**
 * LT-415: a service with a price to show. The AI wizard's services arrive
 * without one (the owner sets it), and a bare currency sign read as a broken
 * price; "0" is a price - free.
 */
export const hasPrice = (price: unknown): boolean => price != null && String(price).trim() !== '';

/** LT-760: the currencies whose sign is written as a plain "$" whatever the language would write. */
const PLAIN_DOLLAR: ReadonlySet<string> = new Set(['CAD']);

/**
 * A billing amount in the page's locale with the narrow sign, as every
 * billing screen writes one ("$39", "39,00 $", "₪35"). LT-760: a Canadian
 * dollar takes a plain "$" in every language (Intl writes "CA$" or "$ CA" in
 * some), in the place the locale puts the sign. Other currencies come out
 * exactly as `Intl.NumberFormat` writes them.
 */
export const formatMoney = (
  amount: number,
  currency: string,
  locale: string,
  options: Intl.NumberFormatOptions = {}
): string => {
  const format = new Intl.NumberFormat(locale, { ...options, style: 'currency', currency, currencyDisplay: 'narrowSymbol' });
  if (!PLAIN_DOLLAR.has(currency)) return format.format(amount);
  return format
    .formatToParts(amount)
    .map((part) => (part.type === 'currency' ? '$' : part.value))
    .join('');
};

/**
 * LT-760: what goes before and after the number of a plain-dollar amount in
 * this locale (`formatMoney`'s shape), for an animated number drawn as a bare
 * number between the two. Null for any other currency: that one is drawn as
 * the locale's own currency format.
 */
export const plainDollarAffixes = (
  currency: string | null | undefined,
  locale: string
): { prefix: string; suffix: string } | null => {
  if (!currency || !PLAIN_DOLLAR.has(currency)) return null;
  const parts = new Intl.NumberFormat(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(1);
  const numeric = new Set(['integer', 'group', 'decimal', 'fraction', 'minusSign', 'plusSign']);
  const first = parts.findIndex((part) => numeric.has(part.type));
  let last = -1;
  parts.forEach((part, index) => {
    if (numeric.has(part.type)) last = index;
  });
  const text = (from: number, to: number) =>
    parts.slice(from, to).map((part) => (part.type === 'currency' ? '$' : part.value)).join('');
  return { prefix: text(0, first), suffix: text(last + 1, parts.length) };
};
