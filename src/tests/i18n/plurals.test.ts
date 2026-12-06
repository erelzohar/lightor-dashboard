import { describe, it, expect, beforeAll } from 'vitest';
import i18n from '../../i18n/config';

/**
 * LT-601: the home's counts read right for one and for many - "1 appointments"
 * was on the English demo's income cards, "1 תורים" on the Hebrew ones. The
 * app's own i18next (Hebrew fallback and all), the real strings, every form a
 * language has: Hebrew one/two/other, Arabic's six (0, 1, 2, 3-10, 11-99, 100+).
 */
beforeAll(async () => {
  await i18n.changeLanguage('en');
});

const say = (lng: string, key: string, count: number) => i18n.getFixedT(lng)(key, { count });

const APPOINTMENTS: Record<string, Record<number, string>> = {
  en: { 0: '0 appointments', 1: '1 appointment', 2: '2 appointments', 12: '12 appointments' },
  he: { 0: '0 תורים', 1: 'תור אחד', 2: '2 תורים', 12: '12 תורים', 20: '20 תורים' },
  ar: {
    0: 'لا مواعيد', 1: 'موعد واحد', 2: 'موعدان', 3: '3 مواعيد', 10: '10 مواعيد',
    11: '11 موعدًا', 99: '99 موعدًا', 100: '100 موعد', 103: '103 مواعيد',
  },
  es: { 0: '0 citas', 1: '1 cita', 2: '2 citas', 12: '12 citas' },
  fr: { 0: '0 rendez-vous', 1: '1 rendez-vous', 2: '2 rendez-vous', 12: '12 rendez-vous' },
};

describe('count texts in every language (LT-601)', () => {
  it.each(Object.keys(APPOINTMENTS))('%s: the income cards, the services chart and the home list', (lng) => {
    for (const [count, text] of Object.entries(APPOINTMENTS[lng])) {
      expect(say(lng, 'incomeStats.appointments', Number(count))).toBe(text);
      expect(say(lng, 'dashboardList.total', Number(count))).toBe(text);
    }
  });

  it.each([
    ['en', { 1: '1 participant', 12: '12 participants' }],
    ['he', { 1: 'משתתף אחד', 2: '2 משתתפים', 12: '12 משתתפים' }],
    ['ar', { 0: 'لا مشاركين', 1: 'مشارك واحد', 2: 'مشاركان', 5: '5 مشاركين', 12: '12 مشاركًا', 100: '100 مشارك' }],
    ['es', { 1: '1 participante', 12: '12 participantes' }],
    ['fr', { 0: '0 participant', 1: '1 participant', 12: '12 participants' }],
  ] as const)("%s: a class's headcount", (lng, texts) => {
    for (const [count, text] of Object.entries(texts)) {
      expect(say(lng, 'appointments.session.participants', Number(count))).toBe(text);
    }
  });

  it.each([
    ['en', { 1: '1 cancelled', 3: '3 cancelled' }],
    ['he', { 1: 'ביטול אחד', 3: '3 ביטולים' }],
    ['ar', { 1: 'إلغاء واحد', 2: 'إلغاءان', 3: '3 إلغاءات', 11: '11 إلغاءً', 100: '100 إلغاء' }],
    ['es', { 1: '1 cancelado', 3: '3 cancelados' }],
    ['fr', { 1: '1 annulé', 3: '3 annulés' }],
  ] as const)("%s: a class's cancelled bookings", (lng, texts) => {
    for (const [count, text] of Object.entries(texts)) {
      expect(say(lng, 'appointments.session.cancelledCount', Number(count))).toBe(text);
    }
  });
});

/**
 * LT-749: the rest of the dashboard's count texts, the same way: a customer's
 * visits and the customers count, products (per category, the toasts, the
 * count), the block hint and toast, Lighty's hours / minutes / days and its
 * many-appointments titles, hidden history, the leads card's response time,
 * blog posts kept, packs left, the chat's picture limit and the admin pages.
 */
const LT749 = [
  'customers.subtitle', 'customers.top.visits', 'customers.block.cancelUpcomingHint', 'customers.block.doneWithCancelled',
  'products.draftsMade', 'products.fromGallery.hint', 'products.fromGallery.body', 'products.fromGallery.done',
  'products.categoriesPanel.count', 'products.categoriesPanel.renamed', 'products.categoriesPanel.joined',
  'products.categoriesPanel.cleared', 'products.countOnly',
  'lighty.action.hoursN', 'lighty.action.minutesN', 'lighty.action.daysN', 'lighty.action.title.cancelMany',
  'lighty.action.title.completeMany', 'lighty.action.title.moveMany', 'lighty.action.textsMany',
  'billing.hiddenHistory.bookings', 'billing.hiddenHistory.leads', 'dashboard.leadsStats.hours', 'dashboard.leadsStats.days',
  'admin.users.subtitle', 'admin.appointments.subtitle', 'admin.costs.kinds.messages', 'admin.messages.confirm',
  'admin.messages.sent', 'admin.messages.recipients', 'admin.messages.pushed', 'admin.messages.audience.count',
  'admin.appInstalls.subtitle', 'admin.overview.kpi.ofBusinesses', 'blog.locked.kept', 'billing.store.packsLeft',
  'siteEditor.chat.dropImages', 'siteEditor.chat.imagesLimit',
];

// Where a language uses the same words for 1 and 5: "upcoming" / "à venir",
// French "rendez-vous", and the leads card's abbreviations ("h", "j", "س").
const SAME_WORDS: Record<string, string[]> = {
  en: ['customers.block.cancelUpcomingHint'],
  ar: ['dashboard.leadsStats.hours'],
  fr: [
    'customers.block.cancelUpcomingHint', 'lighty.action.title.cancelMany', 'lighty.action.title.moveMany',
    'dashboard.leadsStats.hours', 'dashboard.leadsStats.days', 'admin.appointments.subtitle',
  ],
  es: ['dashboard.leadsStats.hours'],
};

describe('the rest of the count texts (LT-749)', () => {
  const values = (count: number) => ({ count, value: String(count), name: 'Rings', days: 30 });

  it.each(['en', 'he', 'ar', 'fr', 'es'])('%s: every one says one thing for 1 and another for 5, never the bare key', (lng) => {
    const t = i18n.getFixedT(lng);
    const same = LT749.filter((key) => {
      const one = t(key, values(1)).replace('1', '#');
      const five = t(key, values(5)).replace('5', '#');
      expect(one).not.toBe(key);
      expect(five).not.toBe(key);
      return one === five;
    });
    expect(same).toEqual(SAME_WORDS[lng] ?? []);
  });

  it.each([
    ['en', { 1: '1 visit', 3: '3 visits' }],
    ['he', { 1: 'ביקור אחד', 2: '2 ביקורים', 12: '12 ביקורים' }],
    ['ar', { 0: 'لا زيارات', 1: 'زيارة واحدة', 2: 'زيارتان', 3: '3 زيارات', 11: '11 زيارةً', 100: '100 زيارة' }],
    ['fr', { 0: '0 visite', 1: '1 visite', 2: '2 visites' }],
    ['es', { 1: '1 visita', 2: '2 visitas' }],
  ] as const)("%s: a customer's visits", (lng, texts) => {
    for (const [count, text] of Object.entries(texts)) expect(say(lng, 'customers.top.visits', Number(count))).toBe(text);
  });

  it.each([
    ['en', 'lighty.action.hoursN', { 1: '1 hour', 2: '2 hours' }],
    ['he', 'lighty.action.hoursN', { 1: 'שעה אחת', 2: 'שעתיים', 3: '3 שעות' }],
    ['he', 'lighty.action.daysN', { 2: 'יומיים', 4: '4 ימים' }],
    ['ar', 'lighty.action.daysN', { 2: 'يومان', 4: '4 أيام', 14: '14 يومًا' }],
    ['he', 'products.categoriesPanel.count', { 1: 'מוצר אחד', 7: '7 מוצרים' }],
    ['en', 'billing.hiddenHistory.bookings', { 1: '1 older booking is hidden on your plan.', 4: '4 older bookings are hidden on your plan.' }],
    ['he', 'admin.messages.recipients', { 1: 'חשבון אחד', 40: '40 חשבונות' }],
    ['es', 'products.draftsMade', { 1: '1 borrador creado', 3: '3 borradores creados' }],
  ] as const)('%s: %s', (lng, key, texts) => {
    for (const [count, text] of Object.entries(texts)) expect(say(lng, key, Number(count))).toBe(text);
  });

  it("the leads card's response time: the form by the number, the number as shown", () => {
    const t = i18n.getFixedT('en');
    expect(t('dashboard.leadsStats.hours', { count: 1, value: '1' })).toBe('1 hour');
    expect(t('dashboard.leadsStats.hours', { count: 2.5, value: '2.5' })).toBe('2.5 hours');
    expect(i18n.getFixedT('he')('dashboard.leadsStats.hours', { count: 1, value: '1' })).toBe('1 שעה');
  });
});
