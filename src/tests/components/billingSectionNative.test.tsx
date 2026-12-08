import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import toast from 'react-hot-toast';
import BillingSection from '../../components/account/BillingSection';
import {
  changePlan,
  previewPlanChange,
  fetchUpgradePlans,
  createCheckout,
  openInlineCheckout,
  closeCheckout,
  fetchPortalLinks,
  type PortalLinks,
} from '../../services/paddleApi';
import { stubLocation } from '../helpers/location';

const { t } = vi.hoisted(() => ({ t: vi.fn((key: string) => key) }));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t, i18n: { language: 'en' } }) }));
vi.mock('react-hot-toast', () => ({ default: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));

const authState = vi.hoisted(() => ({
  subscription: { status: 'free' } as Record<string, unknown>,
  refreshUser: vi.fn(),
}));
vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    auth: { user: { email: 'owner@biz.co', subscription: authState.subscription } },
    refreshUser: authState.refreshUser,
  }),
}));
// The embedded checkout's events (LT-303): the test plays Paddle.
const checkoutEvents = vi.hoisted(() => ({ emit: (() => {}) as (event: { name: string; data?: unknown }) => void }));
vi.mock('../../services/paddleApi', () => ({
  PLAN_NAMES: { plus: 'Lightor+', pro: 'Lightor Pro' },
  previewPlanChange: vi.fn(),
  changePlan: vi.fn(),
  fetchUpgradePlans: vi.fn(() =>
    Promise.resolve([{ plan: 'pro', priceId: 'p1', productName: 'Plus', formatted: '₪49', interval: 'month' }])
  ),
  createCheckout: vi.fn(),
  openInlineCheckout: vi.fn(() => Promise.resolve(true)),
  closeCheckout: vi.fn(),
  onCheckoutEvent: vi.fn((listener: (event: { name: string; data?: unknown }) => void) => {
    checkoutEvents.emit = listener;
    return () => {};
  }),
  fetchPortalLinks: vi.fn(),
  cancelSubscription: vi.fn(),
  resumeSubscription: vi.fn(),
}));
// What /entitlements/me answers: a free account with no pilot grant unless a
// test says otherwise.
const entitlementsState = vi.hoisted(() => ({ data: {} as Record<string, unknown> }));
const freeEntitlements = (): Record<string, unknown> => ({
  plan: 'free',
  limits: { monthlyAppointments: 30 },
  usage: { appointmentsThisMonth: 12 },
  pilot: null,
});
// A custom element jsdom cannot run: its update throws. The number itself is what matters here.
vi.mock('@number-flow/react', () => ({ default: ({ value }: { value: number }) => <span>{value}</span> }));

vi.mock('../../services/entitlementsApi', () => ({
  fetchMyEntitlements: vi.fn(() => Promise.resolve(entitlementsState.data)),
}));

const w = window as unknown as { Capacitor?: unknown };
const inApp = () => {
  w.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' };
};

beforeEach(() => {
  vi.mocked(fetchUpgradePlans).mockClear();
  vi.mocked(createCheckout).mockReset();
  vi.mocked(openInlineCheckout).mockClear();
  vi.mocked(closeCheckout).mockClear();
  vi.mocked(fetchPortalLinks).mockReset();
  vi.mocked(toast).mockClear();
  vi.mocked(toast.error).mockClear();
  authState.refreshUser.mockReset();
  authState.subscription = { status: 'free' };
  entitlementsState.data = freeEntitlements();
});
afterEach(() => {
  delete w.Capacitor;
  vi.restoreAllMocks();
});

/**
 * In the app the subscription card only reports the plan (LT-130, App Store
 * 3.1.1): no prices, no upgrade, no cancel or resume. On the web every one of
 * those stays.
 */
describe('BillingSection', () => {
  it('offers plans and checkout on the web', async () => {
    render(<BillingSection />);
    expect(await screen.findByText('billing.upgrade')).toBeInTheDocument();
    expect(screen.getByText('₪49')).toBeInTheDocument();
    expect(fetchUpgradePlans).toHaveBeenCalled();
  });

  it('shows a free account its plan and usage in the app, and nothing to buy', async () => {
    inApp();
    render(<BillingSection />);
    expect(await screen.findByText('billing.usageMeter')).toBeInTheDocument();
    expect(screen.getByText('billing.freeDescNative')).toBeInTheDocument();
    expect(screen.queryByText('billing.freeDesc')).not.toBeInTheDocument();
    expect(screen.queryByText('billing.upgrade')).not.toBeInTheDocument();
    expect(screen.queryByText('₪49')).not.toBeInTheDocument();
    // Prices are never even fetched in the app.
    expect(fetchUpgradePlans).not.toHaveBeenCalled();
  });

  it('shows a paying account its plan in the app without cancel', async () => {
    inApp();
    authState.subscription = { status: 'active', nextBillDate: '2026-10-01' };
    render(<BillingSection />);
    expect(screen.getByText('billing.activeDesc')).toBeInTheDocument();
    expect(screen.queryByText('billing.cancelCta')).not.toBeInTheDocument();
    await waitFor(() => expect(fetchUpgradePlans).not.toHaveBeenCalled());
  });

  it('offers no resume in the app when a cancellation is scheduled', () => {
    inApp();
    authState.subscription = { status: 'active', cancelAtPeriodEnd: true, nextBillDate: '2026-10-01' };
    render(<BillingSection />);
    expect(screen.queryByText('billing.resumeCta')).not.toBeInTheDocument();
  });
});

/**
 * Pilot grant (LT-187): the server resolves a fresh account to Plus and says
 * until when. The card then states that in place of the free-plan copy —
 * which would claim a cap the account does not have — dated in the UI's
 * language. A statement about the account, not an offer, so it shows in the
 * app as well.
 */
describe('BillingSection pilot grant', () => {
  const PILOT_UNTIL = '2026-11-21T10:00:00.000Z';
  // LT-290: the plans open a week before the grant ends; `open` puts today in that week.
  const pilotEntitlements = (open = false): Record<string, unknown> => ({
    plan: 'pro',
    limits: { monthlyAppointments: null },
    usage: { appointmentsThisMonth: 12 },
    pilot: {
      until: PILOT_UNTIL,
      upgradeFrom: open ? new Date(Date.now() - 60_000).toISOString() : new Date(Date.now() + 86_400_000).toISOString(),
    },
  });

  it('says nothing about a pilot when the server reports none', async () => {
    render(<BillingSection />);
    expect(await screen.findByText('billing.usageMeter')).toBeInTheDocument();
    expect(screen.getByText('billing.freeDesc')).toBeInTheDocument();
    expect(screen.queryByText('billing.pilotLine')).not.toBeInTheDocument();
    expect(screen.queryByText('billing.pilotSubscribeNote')).not.toBeInTheDocument();
  });

  it('shows the dated pilot line instead of the free-plan copy while the grant applies', async () => {
    entitlementsState.data = pilotEntitlements();
    render(<BillingSection />);
    expect(await screen.findByText('billing.pilotLine')).toBeInTheDocument();
    expect(t).toHaveBeenCalledWith('billing.pilotLine', {
      date: new Date(PILOT_UNTIL).toLocaleDateString('en-GB'),
    });
    expect(screen.queryByText('billing.freeDesc')).not.toBeInTheDocument();
    // No cap under the grant, so no meter either.
    expect(screen.queryByText('billing.usageMeter')).not.toBeInTheDocument();
  });

  /**
   * LT-265 + LT-458: an owner may subscribe at any point in the free days
   * (before LT-458 only in their last week, LT-290); the first charge comes
   * when the free period ends. So the plans are on offer, under a line saying
   * when the first charge is - whatever `upgradeFrom` says.
   */
  it.each([false, true])('offers the plans on the web all through the free days (last week: %s)', async (lastWeek) => {
    entitlementsState.data = pilotEntitlements(lastWeek);
    render(<BillingSection />);
    expect(await screen.findByText('billing.pilotSubscribeNote')).toBeInTheDocument();
    expect(t).toHaveBeenCalledWith('billing.pilotSubscribeNote', {
      date: new Date(PILOT_UNTIL).toLocaleDateString('en-GB'),
    });
    expect(screen.getByText('₪49')).toBeInTheDocument();
    // "Subscribe", not "Upgrade": the account has Plus already.
    expect(screen.getByRole('button', { name: 'billing.subscribe' })).toBeInTheDocument();
    expect(screen.queryByText('billing.upgrade')).not.toBeInTheDocument();
  });

  it('shows the pilot line in the app too, still with nothing to buy', async () => {
    inApp();
    entitlementsState.data = pilotEntitlements();
    render(<BillingSection />);
    expect(await screen.findByText('billing.pilotLine')).toBeInTheDocument();
    expect(screen.queryByText('billing.freeDescNative')).not.toBeInTheDocument();
    expect(screen.queryByText('billing.upgrade')).not.toBeInTheDocument();
    expect(screen.queryByText('billing.subscribe')).not.toBeInTheDocument();
    expect(screen.queryByText('billing.pilotSubscribeNote')).not.toBeInTheDocument();
    expect(fetchUpgradePlans).not.toHaveBeenCalled();
  });
});

/** The leads meter (LT-197): a second meter on a capped plan, none on Plus. */
describe('BillingSection leads meter', () => {
  it('shows the month’s leads against the cap on a free plan', async () => {
    entitlementsState.data = {
      ...freeEntitlements(),
      limits: { monthlyAppointments: 30, monthlyLeads: 15 },
      usage: { appointmentsThisMonth: 12, leadsThisMonth: 15 },
    };
    render(<BillingSection />);
    expect(await screen.findByTestId('leads-meter')).toBeInTheDocument();
    expect(t).toHaveBeenCalledWith('billing.leadsMeter', { used: 15, cap: 15 });
    expect(screen.getByText('billing.leadsFull')).toBeInTheDocument();
  });

  it('hides it when leads are unlimited', async () => {
    entitlementsState.data = { ...freeEntitlements(), limits: { monthlyAppointments: 30, monthlyLeads: null } };
    render(<BillingSection />);
    expect(await screen.findByText('billing.usageMeter')).toBeInTheDocument();
    expect(screen.queryByTestId('leads-meter')).not.toBeInTheDocument();
  });
});

/**
 * A leads site (LT-199) takes no bookings: its card measures the plan by the
 * leads meter alone, in copy that fits either kind of site.
 */
describe('BillingSection on a leads site', () => {
  const capped = (): Record<string, unknown> => ({
    ...freeEntitlements(),
    limits: { monthlyAppointments: 30, monthlyLeads: 15 },
    usage: { appointmentsThisMonth: 12, leadsThisMonth: 4 },
  });

  it('shows the leads meter and no appointments meter', async () => {
    entitlementsState.data = capped();
    render(<BillingSection leadsSite />);
    expect(await screen.findByTestId('leads-meter')).toBeInTheDocument();
    expect(t).toHaveBeenCalledWith('billing.leadsMeter', { used: 4, cap: 15 });
    expect(screen.queryByTestId('appointments-meter')).not.toBeInTheDocument();
    expect(screen.queryByText('billing.usageMeter')).not.toBeInTheDocument();
    expect(screen.getByText('billing.freeDescLeads')).toBeInTheDocument();
  });

  it('keeps both meters on a booking site', async () => {
    entitlementsState.data = capped();
    render(<BillingSection />);
    expect(await screen.findByTestId('leads-meter')).toBeInTheDocument();
    expect(screen.getByTestId('appointments-meter')).toBeInTheDocument();
  });
});

/**
 * The checkout (LT-265, LT-303): the server prepares the transaction, the card
 * makes room and Paddle draws the checkout into it, with the order summary
 * beside it in Paddle's own numbers; the card says what a refusal means.
 */
describe('BillingSection checkout', () => {
  const trial = { transactionId: 'txn_1', trialDays: 5, firstChargeAt: '2026-10-18T13:48:00.000Z' };
  const loaded = {
    name: 'checkout.loaded',
    data: {
      currency_code: 'ILS',
      totals: { subtotal: 0, tax: 0, discount: 0, total: 0 },
      recurring_totals: { subtotal: 119, tax: 0, discount: 0, total: 119 },
      items: [] as unknown[],
    },
  };

  it('draws the checkout into the card for the chosen plan, the signed-in owner and the dashboard language', async () => {
    vi.mocked(createCheckout).mockResolvedValue({ transactionId: 'txn_1', trialDays: 0, firstChargeAt: null });
    render(<BillingSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'billing.upgrade' }));

    expect(await screen.findByTestId('inline-checkout')).toBeInTheDocument();
    expect(createCheckout).toHaveBeenCalledWith('p1');
    await waitFor(() => expect(openInlineCheckout).toHaveBeenCalledTimes(1));
    expect(openInlineCheckout).toHaveBeenCalledWith(
      expect.objectContaining({
        transactionId: 'txn_1',
        email: 'owner@biz.co',
        language: 'en',
        frameTarget: 'paddle-checkout-frame',
        theme: 'light',
      })
    );
    expect(document.querySelector('.paddle-checkout-frame')).not.toBeNull();
    expect(toast.error).not.toHaveBeenCalled();
  });

  it("sums the order up in Paddle's numbers, with the first charge on the server's date", async () => {
    vi.mocked(createCheckout).mockResolvedValue(trial);
    render(<BillingSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'billing.upgrade' }));
    await waitFor(() => expect(openInlineCheckout).toHaveBeenCalled());
    expect(screen.getByText('billing.checkout.loading')).toBeInTheDocument();

    act(() => checkoutEvents.emit(loaded));
    expect(screen.getByTestId('checkout-due-today')).toHaveTextContent(/0\.00/);
    expect(screen.getByTestId('checkout-first-charge')).toHaveTextContent(/119\.00/);
    expect(t).toHaveBeenCalledWith('billing.checkout.firstCharge', { date: '18/10/2026' });
    expect(t).toHaveBeenCalledWith('billing.checkout.cancelBefore', { date: '18/10/2026' });
  });

  it('goes back to the plans and closes the checkout', async () => {
    vi.mocked(createCheckout).mockResolvedValue(trial);
    render(<BillingSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'billing.upgrade' }));
    fireEvent.click(await screen.findByRole('button', { name: 'billing.checkout.back' }));

    expect(screen.queryByTestId('inline-checkout')).toBeNull();
    expect(closeCheckout).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'billing.upgrade' })).toBeInTheDocument();
  });

  it('waits for the webhook once the payment is done', async () => {
    vi.mocked(createCheckout).mockResolvedValue(trial);
    render(<BillingSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'billing.upgrade' }));
    await waitFor(() => expect(openInlineCheckout).toHaveBeenCalled());

    const { onCompleted } = vi.mocked(openInlineCheckout).mock.calls[0][0];
    act(() => onCompleted?.());
    expect(screen.queryByTestId('inline-checkout')).toBeNull();
    expect(screen.getByText('billing.processingHint')).toBeInTheDocument();
  });

  it('says so and re-reads the account when it is subscribed already (409)', async () => {
    vi.mocked(createCheckout).mockRejectedValue({ response: { status: 409 } });
    render(<BillingSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'billing.upgrade' }));
    await waitFor(() => expect(toast).toHaveBeenCalledWith('billing.alreadySubscribed'));
    expect(authState.refreshUser).toHaveBeenCalled();
    expect(openInlineCheckout).not.toHaveBeenCalled();
  });

  it('reports an unavailable checkout when billing is down (503)', async () => {
    vi.mocked(createCheckout).mockRejectedValue({ response: { status: 503 } });
    render(<BillingSection />);
    fireEvent.click(await screen.findByRole('button', { name: 'billing.upgrade' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('billing.checkoutUnavailable'));
    // The button is free again for another try.
    await waitFor(() => expect(screen.getByRole('button', { name: 'billing.upgrade' })).toBeEnabled());
  });
});

/**
 * Paddle's customer portal (LT-265): payment method and invoices for an
 * account Paddle knows. Its links are fresh per visit, so the new tab is
 * opened inside the click and sent on when the link arrives.
 */
describe('BillingSection payment management', () => {
  const OVERVIEW = 'https://customer-portal.paddle.com/cpl_1?action=overview';
  const UPDATE = 'https://customer-portal.paddle.com/cpl_1?action=update';
  const blankTab = () => ({ opener: window as unknown, location: { href: '' }, close: vi.fn() });

  it('opens the portal in a new tab opened inside the click', async () => {
    authState.subscription = { status: 'active', customerId: 'ctm_1', nextBillDate: '2026-11-21' };
    let answer!: (links: PortalLinks) => void;
    vi.mocked(fetchPortalLinks).mockReturnValue(new Promise((resolve) => { answer = resolve; }));
    const tab = blankTab();
    const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    render(<BillingSection />);

    fireEvent.click(screen.getByRole('button', { name: 'billing.manageBilling' }));
    // Before the link exists: the click is the one moment a popup is allowed.
    expect(open).toHaveBeenCalledWith('', '_blank');
    expect(tab.opener).toBeNull();
    expect(fetchPortalLinks).toHaveBeenCalledTimes(1);

    answer({ overview: OVERVIEW, updatePaymentMethod: UPDATE });
    await waitFor(() => expect(tab.location.href).toBe(OVERVIEW));
  });

  it('opens the portal in this tab when the popup is blocked', async () => {
    authState.subscription = { status: 'canceled', customerId: 'ctm_1' };
    vi.mocked(fetchPortalLinks).mockResolvedValue({ overview: OVERVIEW });
    vi.spyOn(window, 'open').mockReturnValue(null);
    const { assign } = stubLocation('https://dashboard.lightor.app/account');
    render(<BillingSection />);

    // A plan that ended still has its invoices.
    fireEvent.click(await screen.findByRole('button', { name: 'billing.manageBilling' }));
    await waitFor(() => expect(assign).toHaveBeenCalledWith(OVERVIEW));
  });

  it('says when Paddle has no customer for the account yet (400), and closes the blank tab', async () => {
    authState.subscription = { status: 'active' };
    vi.mocked(fetchPortalLinks).mockRejectedValue({ response: { status: 400 } });
    const tab = blankTab();
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    render(<BillingSection />);

    fireEvent.click(screen.getByRole('button', { name: 'billing.manageBilling' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('billing.portalNoAccount'));
    expect(tab.close).toHaveBeenCalled();
    expect(tab.location.href).toBe('');
  });

  it('is not offered to an account that never paid', async () => {
    render(<BillingSection />);
    expect(await screen.findByText('billing.upgrade')).toBeInTheDocument();
    expect(screen.queryByText('billing.manageBilling')).not.toBeInTheDocument();
  });

  it('warns a past-due account and opens the payment-method update', async () => {
    authState.subscription = { status: 'past_due', customerId: 'ctm_1' };
    vi.mocked(fetchPortalLinks).mockResolvedValue({ overview: OVERVIEW, updatePaymentMethod: UPDATE });
    const tab = blankTab();
    vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window);
    render(<BillingSection />);

    expect(screen.getByText('billing.pastDueDesc')).toBeInTheDocument();
    expect(screen.getByText('billing.statusPastDue')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'billing.manageBilling' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'billing.updatePaymentMethod' }));
    await waitFor(() => expect(tab.location.href).toBe(UPDATE));
    // Buying again is not the way back: no plans while a payment is due.
    await waitFor(() => expect(fetchUpgradePlans).toHaveBeenCalled());
    expect(screen.queryByText('billing.upgrade')).not.toBeInTheDocument();
    expect(screen.queryByText('billing.freeDesc')).not.toBeInTheDocument();
  });

  it('tells a leads site of inquiries only when a payment fails (LT-544)', async () => {
    authState.subscription = { status: 'past_due', customerId: 'ctm_1' };
    vi.mocked(fetchPortalLinks).mockResolvedValue({ overview: OVERVIEW, updatePaymentMethod: UPDATE });
    const { unmount } = render(<BillingSection leadsSite />);
    expect(screen.getByText('billing.pastDueDescLeads')).toBeInTheDocument();
    expect(screen.queryByText('billing.pastDueDesc')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'billing.updatePaymentMethod' })).toBeInTheDocument();
    unmount();

    inApp();
    render(<BillingSection leadsSite />);
    expect(await screen.findByText('billing.pastDueDescNativeLeads')).toBeInTheDocument();
    expect(screen.queryByText('billing.pastDueDescNative')).not.toBeInTheDocument();
  });

  it('offers no payment management in the app, past due or paying', async () => {
    inApp();
    authState.subscription = { status: 'past_due', customerId: 'ctm_1' };
    const { unmount } = render(<BillingSection />);
    // LT-458: what a failed payment stops is a fact about the account, so
    // the app says it too - without the way to pay.
    expect(await screen.findByText('billing.pastDueDescNative')).toBeInTheDocument();
    expect(screen.queryByText('billing.freeDescNative')).not.toBeInTheDocument();
    expect(screen.queryByText('billing.pastDueDesc')).not.toBeInTheDocument();
    expect(screen.queryByText('billing.updatePaymentMethod')).not.toBeInTheDocument();
    expect(screen.queryByText('billing.manageBilling')).not.toBeInTheDocument();
    unmount();

    authState.subscription = { status: 'active', customerId: 'ctm_1', nextBillDate: '2026-11-21' };
    render(<BillingSection />);
    expect(screen.getByText('billing.activeDesc')).toBeInTheDocument();
    expect(screen.queryByText('billing.manageBilling')).not.toBeInTheDocument();
  });
});

/**
 * LT-310 — the operator's account is Plus for good: the card says so and
 * offers nothing to buy, cancel or manage, even over an old subscription
 * record left from the sandbox days.
 */
describe('BillingSection for the admin account', () => {
  it('shows Pro and nothing to buy, cancel or manage', async () => {
    entitlementsState.data = { ...freeEntitlements(), plan: 'pro', complimentary: true, limits: { monthlyAppointments: null } };
    authState.subscription = { status: 'active', subscriptionId: 'sub_old', customerId: 'ctm_old' };
    render(<BillingSection />);

    expect(await screen.findByTestId('billing-complimentary')).toHaveTextContent('billing.complimentary');
    expect(screen.getByText('Pro')).toBeInTheDocument();
    expect(fetchUpgradePlans).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'billing.upgrade' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'billing.subscribe' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'billing.manageBilling' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'billing.cancelCta' })).toBeNull();
  });
});

/** LT-315 (M6 and a Low): Paddle.js or the plan failing to load never leaves a spinner, or an offer. */
describe('BillingSection when something fails to load', () => {
  it('says the plans are unavailable when Paddle.js does not load', async () => {
    vi.mocked(fetchUpgradePlans).mockRejectedValueOnce(new Error('Failed to load Paddle.js'));
    render(<BillingSection />);
    expect(await screen.findByText('billing.plansUnavailable')).toBeInTheDocument();
    expect(screen.queryByText('billing.loadingPlans')).not.toBeInTheDocument();
  });

  it('offers nothing when the account plan could not be read', async () => {
    entitlementsState.data = null as unknown as Record<string, unknown>;
    render(<BillingSection />);
    await waitFor(() => expect(screen.queryByText('billing.loadingPlans')).not.toBeInTheDocument());
    expect(fetchUpgradePlans).not.toHaveBeenCalled();
    expect(screen.queryByText('₪49')).not.toBeInTheDocument();
  });

  it('does not call a 409 TOO_EARLY "already subscribed"', async () => {
    vi.mocked(createCheckout).mockRejectedValue(
      Object.assign(new Error('Conflict'), { response: { status: 409, data: { code: 'TOO_EARLY' } } })
    );
    render(<BillingSection />);
    fireEvent.click(await screen.findByText('billing.upgrade'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('billing.checkoutUnavailable'));
    expect(toast).not.toHaveBeenCalledWith('billing.alreadySubscribed');
    expect(authState.refreshUser).not.toHaveBeenCalled();
  });
});


/**
 * LT-458: the bookings made this period, beside the subscription and only
 * there. A subscriber's 500 never close the site (what is over them is
 * charged); a free-period month's 200 do, until a card is added.
 */
describe('BillingSection bookings meter', () => {
  const meter = (b: Record<string, unknown>) => ({
    kind: 'plus', used: 120, included: 500,
    periodStart: '2026-10-05T10:00:00.000Z', periodEnd: '2026-11-05T10:00:00.000Z', extraAgorot: 35, ...b,
  });
  const plus = (b: Record<string, unknown>): Record<string, unknown> => ({
    plan: 'pro', limits: { monthlyAppointments: null }, usage: { appointmentsThisMonth: 0 }, pilot: null,
    bookings: meter(b),
  });
  const freePeriod = (used: number): Record<string, unknown> => ({
    plan: 'plus', limits: { monthlyAppointments: null }, usage: { appointmentsThisMonth: 0 },
    pilot: { until: '2026-11-21T10:00:00.000Z', upgradeFrom: '2026-11-14T10:00:00.000Z' },
    bookings: meter({ kind: 'freePeriod', used, included: 200, extraAgorot: null }),
  });

  it('shows a subscriber the period, the price of an extra booking and when the count restarts', async () => {
    authState.subscription = { status: 'active', customerId: 'ctm_1', nextBillDate: '2026-11-05' };
    entitlementsState.data = plus({});
    render(<BillingSection />);
    expect(await screen.findByTestId('bookings-meter')).toBeInTheDocument();
    expect(t).toHaveBeenCalledWith('billing.bookingsMeter', { used: 120, included: 500 });
    expect(t).toHaveBeenCalledWith('billing.bookingsExtraPrice', { included: 500, price: expect.stringContaining('0.35') });
    expect(t).toHaveBeenCalledWith('billing.bookingsResets', { date: new Date('2026-11-05T10:00:00.000Z').toLocaleDateString('en-GB') });
    expect(screen.queryByText('billing.bookingsNearIncluded')).not.toBeInTheDocument();
  });

  it('counts the extra bookings past the 500, and names no price while nothing is charged', async () => {
    authState.subscription = { status: 'active', customerId: 'ctm_1' };
    entitlementsState.data = plus({ used: 530, extraAgorot: null });
    t.mockClear();
    render(<BillingSection />);
    expect(await screen.findByText('billing.bookingsExtraCount')).toBeInTheDocument();
    expect(t).toHaveBeenCalledWith('billing.bookingsExtraCount', { n: 30 });
    expect(t).not.toHaveBeenCalledWith('billing.bookingsExtraPrice', expect.anything());
  });

  it('a full free month asks for a card on the web, under the plans', async () => {
    entitlementsState.data = freePeriod(200);
    render(<BillingSection />);
    expect(await screen.findByTestId('free-month-full')).toBeInTheDocument();
    expect(t).toHaveBeenCalledWith('billing.bookingsMeterFree', { used: 200, included: 200 });
    expect(t).toHaveBeenCalledWith('billing.bookingsFreeFullDesc', { date: new Date('2026-11-21T10:00:00.000Z').toLocaleDateString('en-GB') });
    expect(screen.getByText('billing.bookingsFreeFull')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'billing.subscribe' })).toBeInTheDocument();
  });

  it('in the app a full free month is a fact: closed until the next month', async () => {
    inApp();
    entitlementsState.data = freePeriod(200);
    render(<BillingSection />);
    expect(await screen.findByText('billing.bookingsFreeFullNative')).toBeInTheDocument();
    expect(t).toHaveBeenCalledWith('billing.bookingsFreeFullNative', { date: new Date('2026-11-05T10:00:00.000Z').toLocaleDateString('en-GB') });
    expect(screen.queryByText('billing.bookingsFreeFullDesc')).not.toBeInTheDocument();
    expect(fetchUpgradePlans).not.toHaveBeenCalled();
  });

  it('a free month under 200 says nothing more; a leads site has no bookings meter', async () => {
    entitlementsState.data = freePeriod(40);
    const { unmount } = render(<BillingSection />);
    expect(await screen.findByTestId('bookings-meter')).toBeInTheDocument();
    expect(screen.queryByTestId('free-month-full')).not.toBeInTheDocument();
    unmount();

    render(<BillingSection leadsSite />);
    expect(await screen.findByText('billing.pilotLine')).toBeInTheDocument();
    expect(screen.queryByTestId('bookings-meter')).not.toBeInTheDocument();
  });
});

/** LT-458: beside the plans, what Lightor+ includes and what an extra booking costs. */
describe('BillingSection plan terms', () => {
  it('names the included bookings and the extra booking`s price under the plans', async () => {
    entitlementsState.data = { ...freeEntitlements(), bookingTerms: { included: 500, extraAgorot: 35 } };
    render(<BillingSection />);
    expect(await screen.findByTestId('plan-booking-terms')).toBeInTheDocument();
    expect(t).toHaveBeenCalledWith('billing.planBookingTerms', { included: 500, price: expect.stringContaining('0.35') });
  });

  it('says nothing about a price while nothing is charged', async () => {
    entitlementsState.data = { ...freeEntitlements(), bookingTerms: { included: 500, extraAgorot: null } };
    render(<BillingSection />);
    expect(await screen.findByText('billing.upgrade')).toBeInTheDocument();
    expect(screen.queryByTestId('plan-booking-terms')).not.toBeInTheDocument();
  });
});

/** LT-504: two paid plans, and the move between them. */
describe('BillingSection with two plans', () => {
  const paid = (plan: string, bookings: Record<string, unknown> = {}): Record<string, unknown> => ({
    plan,
    limits: { monthlyAppointments: null },
    usage: { appointmentsThisMonth: 0 },
    pilot: null,
    bookingTerms: { included: 500, plusIncluded: 200, extraAgorot: 35 },
    bookings: {
      kind: 'plus',
      used: 40,
      included: plan === 'plus' ? 200 : 500,
      periodStart: '2026-10-05T10:00:00.000Z',
      periodEnd: '2026-11-05T10:00:00.000Z',
      extraAgorot: plan === 'plus' ? null : 35,
      ...bookings,
    },
  });
  const change = { chargedNow: 15.5, recurring: 119, nextCharge: 119, currency: 'ILS', nextBilledAt: '2026-11-05T10:00:00.000Z' };

  beforeEach(() => {
    authState.subscription = { status: 'active', customerId: 'ctm_1', subscriptionId: 'sub_1', nextBillDate: '2026-11-05' };
    vi.mocked(previewPlanChange).mockReset();
    vi.mocked(changePlan).mockReset();
  });

  it('offers both plans with what each includes', async () => {
    authState.subscription = { status: 'free' };
    entitlementsState.data = { ...paid('free'), bookings: null };
    vi.mocked(fetchUpgradePlans).mockResolvedValueOnce([
      { plan: 'plus', priceId: 'p_plus', productName: 'Paddle name', formatted: '₪89', interval: 'month' },
      { plan: 'pro', priceId: 'p_pro', productName: 'Paddle name', formatted: '₪119', interval: 'month' },
    ]);
    render(<BillingSection />);
    expect(await screen.findByTestId('plan-booking-terms-plus')).toHaveTextContent('Lightor+');
    expect(t).toHaveBeenCalledWith('billing.planBookingTermsPlus', { included: 200 });
    expect(screen.getByTestId('plan-booking-terms')).toHaveTextContent('Lightor Pro');
    expect(screen.queryByText('Paddle name')).toBeNull();
  });

  describe('the terms follow what the site does (LT-511)', () => {
    const summary = {
      name: 'checkout.loaded',
      data: {
        currency_code: 'ILS',
        totals: { subtotal: 89, tax: 0, discount: 0, total: 89 },
        recurring_totals: { subtotal: 89, tax: 0, discount: 0, total: 89 },
        items: [] as unknown[],
      },
    };
    const offerPlans = () => {
      authState.subscription = { status: 'free' };
      entitlementsState.data = { ...paid('free'), bookings: null };
      vi.mocked(fetchUpgradePlans).mockResolvedValueOnce([
        { plan: 'plus', priceId: 'p_plus', productName: 'Plus', formatted: '₪89', interval: 'month' },
        { plan: 'pro', priceId: 'p_pro', productName: 'Pro', formatted: '₪119', interval: 'month' },
      ]);
      vi.mocked(createCheckout).mockResolvedValue({ transactionId: 'txn_1', trialDays: 0, firstChargeAt: null });
    };
    const openCheckout = async (plan: number) => {
      fireEvent.click((await screen.findAllByRole('button', { name: 'billing.upgrade' }))[plan]);
      await waitFor(() => expect(openInlineCheckout).toHaveBeenCalled());
      act(() => checkoutEvents.emit(summary));
      return screen.getByTestId('checkout-booking-terms');
    };

    it('speaks of inquiries on a leads site, under the plans and in the checkout', async () => {
      offerPlans();
      render(<BillingSection leadsSite />);
      expect(await screen.findByTestId('plan-booking-terms-plus')).toHaveTextContent('billing.planLeadTermsPlus');
      expect(screen.getByTestId('plan-booking-terms')).toHaveTextContent('billing.planLeadTermsPro');
      expect(await openCheckout(0)).toHaveTextContent('billing.planLeadTermsPlus');
    });

    it('tells a leads site on Pro that its inquiries are unlimited, in the checkout too', async () => {
      offerPlans();
      render(<BillingSection leadsSite />);
      expect(await openCheckout(1)).toHaveTextContent('billing.planLeadTermsPro');
    });

    it('speaks of bookings on a bookings site, and not of inquiries', async () => {
      offerPlans();
      render(<BillingSection />);
      expect(await screen.findByTestId('plan-booking-terms-plus')).toHaveTextContent('billing.planBookingTermsPlus');
      expect(screen.getByTestId('plan-booking-terms')).toHaveTextContent('billing.planBookingTerms');
      expect(await openCheckout(0)).toHaveTextContent('billing.planBookingTermsPlus');
    });
  });

  describe('the pricing section (LT-512)', () => {
    const fourPrices = () => {
      authState.subscription = { status: 'free' };
      entitlementsState.data = { ...paid('free'), bookings: null };
      vi.mocked(fetchUpgradePlans).mockResolvedValueOnce([
        { plan: 'plus', priceId: 'plus_m', productName: 'Plus', formatted: '₪89', amount: 89, currency: 'ILS', interval: 'month' },
        { plan: 'plus', priceId: 'plus_y', productName: 'Plus', formatted: '₪890', amount: 890, currency: 'ILS', interval: 'year' },
        { plan: 'pro', priceId: 'pro_m', productName: 'Pro', formatted: '₪119', amount: 119, currency: 'ILS', interval: 'month' },
        { plan: 'pro', priceId: 'pro_y', productName: 'Pro', formatted: '₪1,190', amount: 1190, currency: 'ILS', interval: 'year' },
      ]);
      vi.mocked(createCheckout).mockResolvedValue({ transactionId: 'txn_1', trialDays: 0, firstChargeAt: null });
    };

    it('buys the monthly price first, and the yearly one after the switch', async () => {
      fourPrices();
      render(<BillingSection />);
      fireEvent.click((await screen.findAllByRole('button', { name: 'billing.upgrade' }))[0]);
      await waitFor(() => expect(createCheckout).toHaveBeenCalledWith('plus_m'));
    });

    it('sells the year it shows', async () => {
      fourPrices();
      render(<BillingSection />);
      fireEvent.click(await screen.findByRole('button', { name: /billing\.pricing\.yearly/ }));
      fireEvent.click(screen.getAllByRole('button', { name: 'billing.upgrade' })[1]);
      await waitFor(() => expect(createCheckout).toHaveBeenCalledWith('pro_y'));
    });

    it('counts what a year saves from the two prices', async () => {
      fourPrices();
      render(<BillingSection />);
      await screen.findByTestId('pricing-section');
      expect(t).toHaveBeenCalledWith('billing.pricing.saveMonths', { months: 2 });
    });

    it('lists bookings on a bookings site, and inquiries on a leads site', async () => {
      fourPrices();
      const { unmount } = render(<BillingSection />);
      const booking = await screen.findByTestId('pricing-card-plus');
      expect(booking).toHaveTextContent('billing.pricing.rows.bookings.plus');
      expect(booking).not.toHaveTextContent('billing.pricing.rows.inquiries.plus');
      unmount();

      fourPrices();
      render(<BillingSection leadsSite />);
      const lead = await screen.findByTestId('pricing-card-plus');
      expect(lead).toHaveTextContent('billing.pricing.rows.inquiries.plus');
      expect(lead).not.toHaveTextContent('billing.pricing.rows.bookings.plus');
      expect(lead).not.toHaveTextContent('billing.pricing.rows.texts.plus');
      expect(screen.getByTestId('plan-compare')).not.toHaveTextContent('billing.compare.rows.bookings.label');
    });

    // LT-565: a products site is a leads site, so its cards name the products;
    // the comparison has them on every site.
    it('names the products on a leads site`s cards, and in the comparison on every site', async () => {
      fourPrices();
      const { unmount } = render(<BillingSection />);
      expect(await screen.findByTestId('pricing-card-plus')).not.toHaveTextContent('billing.pricing.rows.products.plus');
      expect(screen.getByTestId('plan-compare')).toHaveTextContent('billing.compare.rows.products.label');
      unmount();

      fourPrices();
      render(<BillingSection leadsSite />);
      expect(await screen.findByTestId('pricing-card-free')).toHaveTextContent('billing.pricing.rows.products.free');
      expect(screen.getByTestId('pricing-card-plus')).toHaveTextContent('billing.pricing.rows.products.plus');
      expect(screen.getByTestId('pricing-card-pro')).toHaveTextContent('billing.pricing.rows.products.pro');
      expect(screen.getByTestId('plan-compare')).toHaveTextContent('billing.compare.rows.products.label');
    });

    // LT-661: the owner's own domain on every card - a booking site's and a leads site's.
    it('names the own domain on each card: not on the free plan, on Lightor+ and Pro', async () => {
      for (const leadsSite of [false, true]) {
        fourPrices();
        const { unmount } = render(<BillingSection leadsSite={leadsSite} />);
        expect(await screen.findByTestId('pricing-card-free')).toHaveTextContent('billing.pricing.rows.domain.free');
        expect(screen.getByTestId('pricing-card-plus')).toHaveTextContent('billing.pricing.rows.domain.plus');
        expect(screen.getByTestId('pricing-card-pro')).toHaveTextContent('billing.pricing.rows.domain.pro');
        expect(screen.getByTestId('plan-compare')).toHaveTextContent('billing.compare.rows.domain.label');
        unmount();
      }
    });

    it('says the badge in one sentence on each card', async () => {
      fourPrices();
      render(<BillingSection />);
      expect(await screen.findByTestId('pricing-card-free')).toHaveTextContent('billing.pricing.rows.badge.free');
      expect(screen.getByTestId('pricing-card-plus')).toHaveTextContent('billing.pricing.rows.badge.plus');
      expect(screen.getByTestId('pricing-card-pro')).toHaveTextContent('billing.pricing.rows.badge.pro');
      expect(screen.getByTestId('pricing-card-pro')).not.toHaveTextContent('billing.compare.rows');
    });

    it('marks Pro as the best value, and no other plan', async () => {
      fourPrices();
      render(<BillingSection />);
      expect(await screen.findByTestId('pricing-card-pro')).toHaveTextContent('billing.pricing.bestValue');
      expect(screen.getByTestId('pricing-card-plus')).not.toHaveTextContent('billing.pricing.bestValue');
      expect(screen.getByTestId('pricing-card-free')).not.toHaveTextContent('billing.pricing.bestValue');
    });

    it('calls the free plan the current one only when it is', async () => {
      fourPrices();
      const { unmount } = render(<BillingSection />);
      expect(await screen.findByTestId('pricing-current')).toHaveTextContent('billing.pricing.current');
      unmount();

      fourPrices();
      entitlementsState.data = { ...paid('plus'), bookings: null, pilot: { until: '2026-12-01T00:00:00.000Z' } };
      render(<BillingSection />);
      await screen.findByTestId('pricing-section');
      expect(screen.queryByTestId('pricing-current')).toBeNull();
      expect(screen.getAllByRole('button', { name: 'billing.subscribe' })).toHaveLength(2);
    });
  });

  it('leaves bookings out of what a leads site`s subscription includes (LT-511)', async () => {
    entitlementsState.data = paid('plus');
    const { unmount } = render(<BillingSection />);
    expect(await screen.findByTestId('plan-includes')).toHaveTextContent('billing.pricing.rows.bookings.plus');
    unmount();

    render(<BillingSection leadsSite />);
    const includes = await screen.findByTestId('plan-includes');
    expect(includes).toHaveTextContent('billing.pricing.rows.inquiries.plus');
    expect(includes).not.toHaveTextContent('billing.pricing.rows.bookings.plus');
    expect(includes).not.toHaveTextContent('billing.pricing.rows.texts.plus');
  });

  it('says the plan, moves up with Paddle`s numbers first, and waits for the webhook', async () => {
    entitlementsState.data = paid('plus');
    vi.mocked(previewPlanChange).mockResolvedValue(change);
    vi.mocked(changePlan).mockResolvedValue();
    render(<BillingSection />);
    expect(await screen.findByTestId('billing-plan')).toHaveTextContent('Lightor+');
    fireEvent.click(await screen.findByTestId('plan-change'));
    expect(previewPlanChange).toHaveBeenCalledWith('pro');
    expect(await screen.findByTestId('plan-change-now')).toHaveTextContent('15.50');
    expect(screen.getByTestId('plan-change-recurring')).toHaveTextContent('119');
    expect(screen.getByText('billing.change.noteUp')).toBeInTheDocument();
    expect(changePlan).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'billing.change.confirm' }));
    await waitFor(() => expect(changePlan).toHaveBeenCalledWith('pro'));
  });

  // LT-708: the billing card is glass (a backdrop-filter), which makes it the
  // containing block of a fixed child: inside it both overlays filled only the card.
  it('draws the plan-move and cancel dialogs on <body>, outside the card', async () => {
    entitlementsState.data = paid('plus');
    vi.mocked(previewPlanChange).mockResolvedValue(change);
    const { container } = render(<BillingSection />);
    fireEvent.click(await screen.findByTestId('plan-change'));
    const move = (await screen.findByTestId('plan-change-modal')).parentElement!;
    expect(move.parentElement).toBe(document.body);
    expect(container.contains(move)).toBe(false);
    fireEvent.click(move);
    expect(screen.queryByTestId('plan-change-modal')).toBeNull();

    fireEvent.click(screen.getByText('billing.cancelCta'));
    const cancel = screen.getByTestId('cancel-modal');
    expect(cancel.parentElement).toBe(document.body);
    expect(container.contains(cancel)).toBe(false);
    expect(cancel).toHaveTextContent('billing.cancelModalTitle');
    fireEvent.click(cancel);
    expect(screen.queryByTestId('cancel-modal')).toBeNull();
  });

  it('tells the owner when a move down must wait for the next period', async () => {
    entitlementsState.data = paid('pro', { used: 240 });
    vi.mocked(previewPlanChange).mockRejectedValue({ response: { status: 409, data: { code: 'OVER_PLUS_BOOKINGS' } } });
    render(<BillingSection />);
    fireEvent.click(await screen.findByTestId('plan-change'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('billing.change.overBookings', expect.anything()));
    expect(screen.queryByTestId('plan-change-modal')).toBeNull();
  });

  it('names only leads in the free plan`s line on a leads site (LT-516)', async () => {
    authState.subscription = { status: 'free' };
    entitlementsState.data = { ...paid('free'), bookings: null };
    const { unmount } = render(<BillingSection />);
    expect(await screen.findByText('billing.freeDesc')).toBeInTheDocument();
    unmount();

    render(<BillingSection leadsSite />);
    expect(await screen.findByText('billing.freeDescLeads')).toBeInTheDocument();
    expect(screen.queryByText('billing.freeDesc')).toBeNull();
  });

  it('tells the owner when a move down must wait for next month, over the inquiries (LT-506)', async () => {
    entitlementsState.data = paid('pro');
    vi.mocked(previewPlanChange).mockRejectedValue({ response: { status: 409, data: { code: 'OVER_PLUS_LEADS' } } });
    render(<BillingSection />);
    fireEvent.click(await screen.findByTestId('plan-change'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('billing.change.overLeads', expect.anything()));
    expect(screen.queryByTestId('plan-change-modal')).toBeNull();
  });

  it('says a declined card left the plan as it was', async () => {
    entitlementsState.data = paid('plus');
    vi.mocked(previewPlanChange).mockResolvedValue(change);
    vi.mocked(changePlan).mockRejectedValue({ response: { status: 402, data: { code: 'PLAN_CHANGE_PAYMENT_FAILED' } } });
    render(<BillingSection />);
    fireEvent.click(await screen.findByTestId('plan-change'));
    fireEvent.click(await screen.findByRole('button', { name: 'billing.change.confirm' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith('billing.change.paymentFailed', expect.anything()));
    expect(screen.queryByTestId('plan-change-modal')).toBeNull();
  });

  it('closes a full Lightor+ month, with the way out on the web and the fact alone in the app', async () => {
    entitlementsState.data = paid('plus', { used: 200 });
    const { unmount } = render(<BillingSection />);
    expect(await screen.findByTestId('plus-month-full')).toHaveTextContent('billing.plusFullDesc');
    expect(screen.queryByText('billing.bookingsExtraCount')).toBeNull();
    unmount();

    inApp();
    render(<BillingSection />);
    expect(await screen.findByTestId('plus-month-full')).toHaveTextContent('billing.extras.closedDescNative');
    expect(screen.queryByTestId('plan-change')).toBeNull();
  });
});

/**
 * LT-695 (the US plan's phase 2): a business in the United States sees and
 * pays dollars. The plans' prices are asked of Paddle for the business's
 * country (the server sells that country's price), and an extra booking is priced in the
 * currency the plans are shown in (or, for a subscriber, the subscription's).
 */
describe('BillingSection for a business in the United States (LT-695)', () => {
  const dollars = () =>
    vi.mocked(fetchUpgradePlans).mockResolvedValueOnce([
      { plan: 'plus', priceId: 'plus_m', productName: 'Plus', formatted: '$29.00', amount: 29, currency: 'USD', interval: 'month' },
      { plan: 'pro', priceId: 'pro_m', productName: 'Pro', formatted: '$49.00', amount: 49, currency: 'USD', interval: 'month' },
    ]);
  const american = (terms: Record<string, unknown> = {}): Record<string, unknown> => ({
    ...freeEntitlements(),
    billingCountry: 'US',
    bookingTerms: { included: 500, plusIncluded: 200, extraAgorot: 35, extraPrices: { ILS: 35, USD: 17 }, ...terms },
  });

  beforeEach(() => {
    authState.subscription = { status: 'free' };
    vi.mocked(fetchUpgradePlans).mockClear();
    vi.mocked(openInlineCheckout).mockClear();
    t.mockClear();
  });

  it('asks Paddle for the United States prices, and prices an extra booking in dollars', async () => {
    entitlementsState.data = american();
    dollars();
    render(<BillingSection />);
    expect(await screen.findByTestId('plan-booking-terms')).toBeInTheDocument();
    expect(fetchUpgradePlans).toHaveBeenCalledWith('US');
    expect(t).toHaveBeenCalledWith('billing.planBookingTerms', { included: 500, price: '$0.17' });
    expect(t).not.toHaveBeenCalledWith('billing.planBookingTerms', expect.objectContaining({ price: expect.stringContaining('₪') }));
  });

  it('names no price where no extra booking is sold in dollars, and never a shekel one', async () => {
    entitlementsState.data = american({ extraPrices: { ILS: 35 } });
    dollars();
    render(<BillingSection />);
    expect(await screen.findByTestId('plan-booking-terms')).toBeInTheDocument();
    expect(t).toHaveBeenCalledWith('billing.planBookingTermsNoPrice', { included: 500 });
    expect(t).not.toHaveBeenCalledWith('billing.planBookingTerms', expect.anything());
    expect(t).toHaveBeenCalledWith('billing.compare.rows.bookings.proNoPrice', { price: '' });
  });

  it('an Israeli business names no country: Paddle is asked as it always was, and the price is in shekels', async () => {
    entitlementsState.data = { ...american(), billingCountry: 'IL' };
    render(<BillingSection />);
    expect(await screen.findByTestId('plan-booking-terms')).toBeInTheDocument();
    expect(fetchUpgradePlans).toHaveBeenCalledWith(null);
    expect(t).toHaveBeenCalledWith('billing.planBookingTerms', { included: 500, price: '₪0.35' });
  });

  it('a dollar subscriber reads the dollar price and the dollar floor beside the switch', async () => {
    authState.subscription = { status: 'active', customerId: 'ctm_1', nextBillDate: '2026-11-05' };
    entitlementsState.data = {
      plan: 'pro', limits: { monthlyAppointments: null }, usage: { appointmentsThisMonth: 0 }, pilot: null, billingCountry: 'US',
      bookingTerms: { included: 500, plusIncluded: 200, extraAgorot: 35, extraPrices: { ILS: 35, USD: 17 } },
      bookings: {
        kind: 'plus', used: 120, included: 500,
        periodStart: '2026-10-05T10:00:00.000Z', periodEnd: '2026-11-05T10:00:00.000Z',
        extraAgorot: null, extraPrice: { amount: 17, currency: 'USD', floor: 300 },
        extras: { chosen: true, on: false, blockedBy: 'trialing', changedAt: null, closed: false },
      },
    };
    dollars();
    render(<BillingSection />);
    expect(await screen.findByTestId('bookings-meter')).toBeInTheDocument();
    await waitFor(() =>
      expect(t).toHaveBeenCalledWith('billing.extras.confirmOnBody', { included: 500, price: '$0.17', floor: '$3' })
    );
  });

  it('a shekel subscriber reads ₪0.35 and ₪10, from a server of before too', async () => {
    authState.subscription = { status: 'active', customerId: 'ctm_1', nextBillDate: '2026-11-05' };
    entitlementsState.data = {
      plan: 'pro', limits: { monthlyAppointments: null }, usage: { appointmentsThisMonth: 0 }, pilot: null,
      bookingTerms: { included: 500, plusIncluded: 200, extraAgorot: 35 },
      bookings: {
        kind: 'plus', used: 120, included: 500,
        periodStart: '2026-10-05T10:00:00.000Z', periodEnd: '2026-11-05T10:00:00.000Z',
        extraAgorot: 35,
        extras: { chosen: true, on: false, blockedBy: 'trialing', changedAt: null, closed: false },
      },
    };
    render(<BillingSection />);
    expect(await screen.findByTestId('bookings-meter')).toBeInTheDocument();
    await waitFor(() =>
      expect(t).toHaveBeenCalledWith('billing.extras.confirmOnBody', { included: 500, price: '₪0.35', floor: '₪10' })
    );
  });
});

/**
 * LT-760: a business in Canada sees and pays Canadian dollars, written with a
 * plain "$" (Erel 2026-12-08); a small line on the plan cards says which dollar.
 */
describe('BillingSection for a business in Canada (LT-760)', () => {
  const canadian = () =>
    vi.mocked(fetchUpgradePlans).mockResolvedValueOnce([
      { plan: 'plus', priceId: 'plus_m', productName: 'Plus', formatted: 'CA$39.00', amount: 39, currency: 'CAD', interval: 'month' },
      { plan: 'plus', priceId: 'plus_y', productName: 'Plus', formatted: 'CA$389.00', amount: 389, currency: 'CAD', interval: 'year' },
      { plan: 'pro', priceId: 'pro_m', productName: 'Pro', formatted: 'CA$52.00', amount: 52, currency: 'CAD', interval: 'month' },
      { plan: 'pro', priceId: 'pro_y', productName: 'Pro', formatted: 'CA$519.00', amount: 519, currency: 'CAD', interval: 'year' },
    ]);
  const inCanada = (terms: Record<string, unknown> = {}): Record<string, unknown> => ({
    ...freeEntitlements(),
    billingCountry: 'CA',
    bookingTerms: { included: 500, plusIncluded: 200, extraAgorot: 35, extraPrices: { ILS: 35, USD: 17, CAD: 15 }, ...terms },
  });

  beforeEach(() => {
    authState.subscription = { status: 'free' };
    vi.mocked(fetchUpgradePlans).mockClear();
    t.mockClear();
  });

  it('asks Paddle for the Canadian prices, prices an extra booking "$0.15", and says "Canadian dollars" on each card', async () => {
    entitlementsState.data = inCanada();
    canadian();
    render(<BillingSection />);
    expect(await screen.findByTestId('plan-booking-terms')).toBeInTheDocument();
    expect(fetchUpgradePlans).toHaveBeenCalledWith('CA');
    expect(t).toHaveBeenCalledWith('billing.planBookingTerms', { included: 500, price: '$0.15' });
    expect(t).not.toHaveBeenCalledWith('billing.planBookingTerms', expect.objectContaining({ price: expect.stringMatching(/₪|CA|0\.17/) }));
    // The free card and the two paid ones.
    expect(await screen.findAllByTestId('pricing-currency-note')).toHaveLength(3);
    for (const note of screen.getAllByTestId('pricing-currency-note')) expect(note).toHaveTextContent('billing.pricing.inCAD');
  });

  it('names no price where no extra booking is sold in Canadian dollars, never the shekel or US one', async () => {
    entitlementsState.data = inCanada({ extraPrices: { ILS: 35, USD: 17 } });
    canadian();
    render(<BillingSection />);
    expect(await screen.findByTestId('plan-booking-terms')).toBeInTheDocument();
    expect(t).toHaveBeenCalledWith('billing.planBookingTermsNoPrice', { included: 500 });
    expect(t).not.toHaveBeenCalledWith('billing.planBookingTerms', expect.anything());
  });

  it('a Canadian subscriber reads "$0.15" and the "$4.40" floor beside the switch', async () => {
    authState.subscription = { status: 'active', customerId: 'ctm_1', nextBillDate: '2026-11-05' };
    entitlementsState.data = {
      plan: 'pro', limits: { monthlyAppointments: null }, usage: { appointmentsThisMonth: 0 }, pilot: null, billingCountry: 'CA',
      bookingTerms: { included: 500, plusIncluded: 200, extraAgorot: 35, extraPrices: { ILS: 35, USD: 17, CAD: 15 } },
      bookings: {
        kind: 'plus', used: 120, included: 500,
        periodStart: '2026-10-05T10:00:00.000Z', periodEnd: '2026-11-05T10:00:00.000Z',
        extraAgorot: null, extraPrice: { amount: 15, currency: 'CAD', floor: 440 },
        extras: { chosen: true, on: false, blockedBy: 'trialing', changedAt: null, closed: false },
      },
    };
    canadian();
    render(<BillingSection />);
    expect(await screen.findByTestId('bookings-meter')).toBeInTheDocument();
    await waitFor(() =>
      expect(t).toHaveBeenCalledWith('billing.extras.confirmOnBody', { included: 500, price: '$0.15', floor: '$4.40' })
    );
  });

  it('puts no such line on dollar or shekel cards', async () => {
    entitlementsState.data = { ...inCanada(), billingCountry: 'US' };
    vi.mocked(fetchUpgradePlans).mockResolvedValueOnce([
      { plan: 'plus', priceId: 'plus_m', productName: 'Plus', formatted: '$29.00', amount: 29, currency: 'USD', interval: 'month' },
      { plan: 'pro', priceId: 'pro_m', productName: 'Pro', formatted: '$49.00', amount: 49, currency: 'USD', interval: 'month' },
    ]);
    const { unmount } = render(<BillingSection />);
    expect(await screen.findByTestId('pricing-card-pro')).toBeInTheDocument();
    expect(screen.queryByTestId('pricing-currency-note')).toBeNull();
    unmount();

    entitlementsState.data = { ...inCanada(), billingCountry: 'IL' };
    vi.mocked(fetchUpgradePlans).mockResolvedValueOnce([
      { plan: 'pro', priceId: 'pro_m', productName: 'Pro', formatted: '₪119.00', amount: 119, currency: 'ILS', interval: 'month' },
    ]);
    render(<BillingSection />);
    expect(await screen.findByTestId('pricing-card-pro')).toBeInTheDocument();
    expect(screen.queryByTestId('pricing-currency-note')).toBeNull();
    expect(t).not.toHaveBeenCalledWith('billing.pricing.inCAD');
  });
});
