import { describe, it, expect } from 'vitest';
import en from '../../i18n/locales/en.json';
import he from '../../i18n/locales/he.json';
import ar from '../../i18n/locales/ar.json';
import fr from '../../i18n/locales/fr.json';
import es from '../../i18n/locales/es.json';

/** LT-746: the email code's texts, in every language, with no em-dash. */
const KEYS = {
  emailCode: ['label', 'confirm', 'wrong', 'expired', 'tooMany', 'failed', 'resend', 'resendIn', 'resent'],
  emailCodeGate: ['title', 'body', 'sendCode', 'spam'],
  verifyGate: ['codeHint'],
} as const;

const locales = { he, en, ar, fr, es } as unknown as Record<string, Record<string, Record<string, unknown>>>;

describe('email code texts (LT-746)', () => {
  it.each(Object.keys(locales))('%s has every key, filled, with no em-dash', (lang) => {
    for (const [group, keys] of Object.entries(KEYS)) {
      for (const key of keys) {
        const text = locales[lang][group]?.[key];
        expect(typeof text, `${lang} ${group}.${key}`).toBe('string');
        expect((text as string).trim()).not.toBe('');
        expect(text as string).not.toContain('—');
      }
    }
    expect(locales[lang].emailCodeGate.body).toContain('{{email}}');
    expect(locales[lang].emailCode.resendIn).toContain('{{s}}');
  });
});
