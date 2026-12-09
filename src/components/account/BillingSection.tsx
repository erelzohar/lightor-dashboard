import React, { Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CreditCard, Check, Loader2, CalendarX, AlertTriangle, Receipt, ExternalLink } from 'lucide-react';
import type { AxiosError } from 'axios';
import type { CheckoutEventsData } from '@paddle/paddle-js';
import Card from '../ui/Card';
import Button from '../ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import {
  fetchUpgradePlans,
  createCheckout,
  openInlineCheckout,
  closeCheckout,
  onCheckoutEvent,
  fetchPortalLinks,
  cancelSubscription,
  resumeSubscription,
  UpgradePlan,
  PortalLinks,
  CheckoutTransaction,
  changePlan,
  previewPlanChange,
  PLAN_NAMES,
  type PaidPlan,
  type PlanChange,
} from '../../services/paddleApi';
import { fetchMyEntitlements, MyEntitlements, BookingsMeter } from '../../services/entitlementsApi';
import ExtraBookingsSwitch from './ExtraBookingsSwitch';
import { ExtraPrice, checkoutCountry, meterExtraPrice, offerCountryOf, offerExtraPrice } from '../../utils/extraPrice';
import PlanChangeModal from './PlanChangeModal';
import PlanCompare from './PlanCompare';
import PlainPlans from './PlainPlans';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import { canOfferPurchases } from '../../lib/platform';
import { storeSalesOn } from '../../lib/storePurchases';
import { STORE_SUBSCRIPTIONS_URL } from '../../lib/storeLinks';
import StorePlans from './StorePlans';
import { lazyOr } from '../../lib/lazyOr';
import { useBusinessFormats } from '../../hooks/useBusinessFormats';
import { formatMoney } from '../../utils/currency';
import { lightorPageUrl } from '../../i18n/language';

// Activation is webhook-driven, so after a completed checkout the server is
// re-read on this cadence until the subscription flips. Sandbox webhooks
// usually land within seconds; a lost webhook gives up after the full window
// rather than spinning forever.
const POLL_INTERVAL_MS = 2500;
const POLL_MAX_TRIES = 24;

// The element Paddle draws the embedded checkout into (LT-303).
const CHECKOUT_FRAME = 'paddle-checkout-frame';

/**
 * Subscription state + upgrade checkout (LT-004).
 *
 * Renders what the *server* says the subscription is; the upgrade button opens
 * Paddle's overlay and that is the extent of this component's authority.
 * Activation arrives asynchronously via the Paddle→backend webhook, which is
 * why completing a checkout shows "processing" rather than flipping the badge
 * locally — the badge changes when the server's user record does.
 *
 * LT-265: the plans are on offer during the free Plus period too — a
 * subscription bought then is first charged when the period ends — and the
 * payment method and invoices are managed in Paddle's customer portal.
 */
interface BillingSectionProps {
  /**
   * A leads site (LT-199, `isLeadsSite`): it takes no bookings, so its plan is
   * measured by the leads meter alone.
   */
  leadsSite?: boolean;
}

// LT-512: on sale only on the web (LT-130), so the apps never fetch this chunk.
const PricingSection = lazyOr(() => import('../ui/pricing-section-3'), PlainPlans);

const BillingSection: React.FC<BillingSectionProps> = ({ leadsSite = false }) => {
  const { auth, refreshUser } = useAuth();
  const { t, i18n } = useTranslation();
  const [plans, setPlans] = useState<UpgradePlan[]>([]);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [opening, setOpening] = useState<string | null>(null);
  const [awaitingWebhook, setAwaitingWebhook] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [portalOpening, setPortalOpening] = useState<keyof PortalLinks | null>(null);
  const [entitlements, setEntitlements] = useState<MyEntitlements | null>(null);
  // LT-303: the checkout embedded in this card — the plan picked and the
  // transaction the server prepared for it — and the checkout's own numbers,
  // from Paddle's events.
  const [checkout, setCheckout] = useState<{ plan: UpgradePlan; transaction: CheckoutTransaction } | null>(null);
  const [checkoutData, setCheckoutData] = useState<CheckoutEventsData | null>(null);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // LT-504: the move to the other plan, once Paddle has said what it costs.
  const [planMove, setPlanMove] = useState<{ plan: PaidPlan; change: PlanChange } | null>(null);
  const [planMoving, setPlanMoving] = useState(false);

  const status = auth.user?.subscription?.status ?? 'free';
  const isPaid = status === 'active';
  // LT-310: Plus that is not bought (the server says so; the operator's account).
  const complimentary = entitlements?.complimentary === true;
  // LT-662: a plan the operator set by hand, on an account that pays nothing:
  // shown as any active plan (Erel: no "given by Lightor"), with its end when
  // it has one, and nothing to pay, cancel or manage.
  const manualPlan = entitlements?.manualPlan ?? null;
  const onManual = !!manualPlan && !complimentary && !isPaid && status !== 'past_due' && entitlements?.plan !== 'free';
  const cancelScheduled = auth.user?.subscription?.cancelAtPeriodEnd === true;
  const nextBillDate = auth.user?.subscription?.nextBillDate;
  // In the app this card only reports the plan (LT-130, App Store 3.1.1): no
  // prices, no upgrade, and no cancel, resume or payment management either,
  // since each of those is managing a purchase made outside Apple. The usage
  // meter stays — it is the account's own usage, not an offer.
  const canSell = canOfferPurchases();
  // LT-580: in the apps the plans and the booking packs are the stores' (RevenueCat), when on.
  const storeSales = storeSalesOn();
  // Paddle's customer portal (LT-265) is for an account Paddle knows as a
  // customer: /auth/me says so with customerId, and the statuses stand in for
  // a record without one. Should Paddle not know it after all, the server
  // answers 400 and the button says so.
  const hasBillingAccount =
    !!auth.user?.subscription?.customerId || ['active', 'past_due', 'canceled'].includes(status);

  useEffect(() => {
    let cancelled = false;
    fetchMyEntitlements().then((data) => {
      if (cancelled) return;
      setEntitlements(data);
      // The plans are on offer all through the free days (LT-458; before it
      // only in their last week, LT-290): a card added early starts a trial
      // of the days left. Not for an account whose Plus is not bought
      // (LT-310), nor when the account's plan could not be read (LT-315):
      // unknown is not "open", so nothing is offered.
      if (data && !data.complimentary && canOfferPurchases()) {
        // LT-695: a business outside Israel is shown its own country's prices;
        // LT-770: any other country outside Israel dollars, as its checkout sells.
        fetchUpgradePlans(checkoutCountry(offerCountryOf(data)))
          // A failure to load Paddle reads as no plans: "unavailable", never
          // a spinner that turns forever (LT-315).
          .catch((): UpgradePlan[] => [])
          .then((fetched) => {
            if (!cancelled) {
              setPlans(fetched);
              setLoadingPlans(false);
            }
          });
      } else {
        setLoadingPlans(false);
      }
    }).catch(() => {
      if (!cancelled) setLoadingPlans(false);
    });
    return () => {
      cancelled = true;
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  }, []);

  // LT-580: after a store purchase or restore the server has read RevenueCat: the account again.
  const reloadAccount = async () => {
    await refreshUser();
    const data = await fetchMyEntitlements();
    if (data) setEntitlements(data);
  };
  const storePlans = storeSales && entitlements && !complimentary
    ? <StorePlans entitlements={entitlements} leadsSite={leadsSite} onChanged={reloadAccount} />
    : null;
  // LT-612: who bills the subscription is known before the plan loads - the
  // signed-in account says (`provider`) - so the web never offers Paddle's
  // buttons, not even for a moment, for one the App Store or Google Play bills.
  // Once the plan is read, the server's word (`store.billedBy`) is the one.
  const provider = auth.user?.subscription?.provider;
  const storeBilledBy: 'apple' | 'google' | null = entitlements
    ? (entitlements.store?.billedBy ?? null)
    : (provider === 'apple' || provider === 'google') && (status === 'active' || status === 'past_due') ? provider : null;
  const billedByStore = !!storeBilledBy;
  const storeName = t(storeBilledBy === 'google' ? 'billing.store.googlePlay' : 'billing.store.appStore');
  // Where the web sends a store subscription (LT-612, Erel 2026-11-08): the
  // app shows this in its own store part; the web had nothing to say.
  const storeManage = storeBilledBy ? (
    <a
      href={STORE_SUBSCRIPTIONS_URL[storeBilledBy]}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1.5 rounded-xl border border-primary/40 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/5 transition-colors"
      data-testid="store-manage-web"
    >
      <ExternalLink size={14} className="shrink-0" aria-hidden="true" />
      {t('billing.store.manage', { store: storeName })}
    </a>
  ) : null;
  const storeNote = storeBilledBy ? (
    <div className="space-y-2" data-testid="store-billed-web">
      <p>{t('billing.store.billedBy', { store: storeName })}</p>
      <div>{storeManage}</div>
    </div>
  ) : null;

  const appointmentCap = entitlements?.limits.monthlyAppointments ?? null;
  const appointmentsUsed = entitlements?.usage.appointmentsThisMonth ?? 0;
  const capRatio = appointmentCap ? Math.min(appointmentsUsed / appointmentCap, 1) : 0;
  // Contact-form leads (LT-197): the second meter on a capped plan.
  const leadsCap = entitlements?.limits.monthlyLeads ?? null;
  const leadsUsed = entitlements?.usage.leadsThisMonth ?? 0;
  const leadsRatio = leadsCap ? Math.min(leadsUsed / leadsCap, 1) : 0;
  // Pilot grant (LT-187): the server says the account has Plus free until a
  // date although the subscription still reads 'free'. Dated in the UI's
  // language, as the Customers page formats its dates.
  const pilot = entitlements?.pilot ?? null;
  // LT-702: dates as the business writes them (an American one: month first).
  const fmt = useBusinessFormats(i18n?.language);
  const dateLocale = fmt.dateLocale;
  const pilotDate = pilot ? new Date(pilot.until).toLocaleDateString(dateLocale) : null;
  // LT-458: the bookings this period - a subscriber's 500 (past them the
  // owner's switch decides, LT-465: extras billed, or booking closed until
  // the next period) or a free-period month's 200 (then the site stops
  // taking bookings until a card is added).
  const bookings = entitlements?.bookings ?? null;
  const extras = bookings?.kind === 'plus' ? bookings.extras : undefined;
  // LT-504: Lightor+ has no extras; its period closes at the 200.
  const onPlus = entitlements?.plan === 'plus' && isPaid;
  // LT-580: an app subscription's booking packs keep the site open past the included bookings.
  const packsOpen = bookings?.packs ? !bookings.packs.closed : false;
  const plusFull = onPlus && bookings?.kind === 'plus' && bookings.used >= bookings.included && !packsOpen;
  const includedClosed = extras?.closed === true || plusFull || bookings?.packs?.closed === true;
  const bookingsRatio = bookings && bookings.included > 0 ? Math.min(bookings.used / bookings.included, 1) : 0;
  const extraBookings = bookings ? Math.max(0, bookings.used - bookings.included) : 0;
  const freeMonthFull = bookings?.kind === 'freePeriod' && bookings.used >= bookings.included;
  const bookingsPeriodEnd = bookings ? new Date(bookings.periodEnd).toLocaleDateString(dateLocale) : null;
  const bookingTerms = entitlements?.bookingTerms;

  // Payment confirmed on Paddle's side; now chase the webhook. Each round
  // re-reads /auth/me — the badge flips through context state the moment the
  // server record does, no manual refresh needed.
  const pollUntilActive = (tries: number) => {
    pollTimer.current = setTimeout(async () => {
      const user = await refreshUser();
      if (user?.subscription?.status === 'active') {
        setAwaitingWebhook(false);
        toast.success(t('billing.activated'), { duration: 6000 });
        void fetchMyEntitlements().then((data) => { if (data) setEntitlements(data); });
        return;
      }
      if (tries + 1 >= POLL_MAX_TRIES) {
        setAwaitingWebhook(false);
        toast(t('billing.stillProcessing'), { icon: '⏳', duration: 8000 });
        return;
      }
      pollUntilActive(tries + 1);
    }, POLL_INTERVAL_MS);
  };

  // Cancellation is confirmed the same way an upgrade is: Paddle answers the
  // server through the webhook, which sets cancelAtPeriodEnd; re-read until
  // it lands. Timing out is harmless — the flag appears on the next refresh.
  const pollUntilCancelScheduled = (tries: number) => {
    pollTimer.current = setTimeout(async () => {
      const user = await refreshUser();
      if (user?.subscription?.cancelAtPeriodEnd || user?.subscription?.status === 'canceled') {
        return;
      }
      if (tries + 1 < POLL_MAX_TRIES) pollUntilCancelScheduled(tries + 1);
    }, POLL_INTERVAL_MS);
  };

  // The mirror image of cancelling: Paddle drops the scheduled change, the
  // webhook clears cancelAtPeriodEnd, and the poll below picks that up. A 409
  // means the plan already ended — refreshUser flips the card to the upgrade
  // state, which is the correct path back for a fully-ended subscription.
  const pollUntilResumed = (tries: number) => {
    pollTimer.current = setTimeout(async () => {
      const user = await refreshUser();
      if (user && !user.subscription?.cancelAtPeriodEnd) {
        setResuming(false);
        toast.success(t('billing.resumed'), { duration: 6000 });
        return;
      }
      if (tries + 1 >= POLL_MAX_TRIES) {
        setResuming(false);
        toast(t('billing.stillProcessing'), { icon: '⏳', duration: 8000 });
        return;
      }
      pollUntilResumed(tries + 1);
    }, POLL_INTERVAL_MS);
  };

  // LT-504: the same chase for a move between the plans.
  const pollUntilPlan = (plan: PaidPlan, tries: number) => {
    pollTimer.current = setTimeout(async () => {
      const data = await fetchMyEntitlements();
      if (data?.plan === plan) {
        setEntitlements(data);
        setPlanMove(null);
        setPlanMoving(false);
        toast.success(t('billing.change.moved', { plan: PLAN_NAMES[plan] }), { duration: 6000 });
        return;
      }
      if (tries + 1 >= POLL_MAX_TRIES) {
        setPlanMove(null);
        setPlanMoving(false);
        toast(t('billing.stillProcessing'), { icon: '⏳', duration: 8000 });
        return;
      }
      pollUntilPlan(plan, tries + 1);
    }, POLL_INTERVAL_MS);
  };

  const planMoveError = (error: unknown) => {
    const response = (error as AxiosError<{ code?: string }>)?.response;
    if (response?.data?.code === 'OVER_PLUS_BOOKINGS') {
      toast.error(t('billing.change.overBookings', { n: bookingTerms?.plusIncluded ?? 200 }), { duration: 8000 });
    } else if (response?.data?.code === 'OVER_PLUS_LEADS') {
      toast.error(t('billing.change.overLeads'), { duration: 8000 });
    } else if (response?.data?.code === 'PLAN_CHANGE_PAYMENT_FAILED') {
      toast.error(t('billing.change.paymentFailed'), { duration: 8000 });
    } else {
      toast.error(t('billing.change.failed'));
    }
  };

  // Paddle says first what the move costs today, and the owner confirms.
  const askPlanMove = async (plan: PaidPlan) => {
    setPlanMoving(true);
    try {
      setPlanMove({ plan, change: await previewPlanChange(plan) });
    } catch (error) {
      planMoveError(error);
    } finally {
      setPlanMoving(false);
    }
  };

  const confirmPlanMove = async () => {
    if (!planMove) return;
    setPlanMoving(true);
    try {
      await changePlan(planMove.plan);
      pollUntilPlan(planMove.plan, 0);
    } catch (error) {
      setPlanMove(null);
      setPlanMoving(false);
      planMoveError(error);
    }
  };

  const handleResumeSubscription = async () => {
    setResuming(true);
    try {
      await resumeSubscription();
      pollUntilResumed(0);
    } catch (error: any) {
      setResuming(false);
      if (error?.response?.status === 409) {
        toast.error(t('billing.resumeTooLate'));
        await refreshUser();
      } else {
        toast.error(t('billing.resumeFailed'));
      }
    }
  };

  const handleCancelSubscription = async () => {
    setCancelling(true);
    try {
      const { activeUntil } = await cancelSubscription();
      setCancelModalOpen(false);
      const until = activeUntil ?? nextBillDate;
      toast.success(
        until
          ? t('billing.cancelScheduledToast', { date: new Date(until).toLocaleDateString(dateLocale) })
          : t('billing.cancelScheduledToastNoDate'),
        { duration: 8000 }
      );
      pollUntilCancelScheduled(0);
    } catch {
      toast.error(t('billing.cancelFailed'));
    } finally {
      setCancelling(false);
    }
  };

  // Picking a plan asks the server for the transaction (when the first charge
  // comes is its to say), then the card makes room for the checkout; the
  // effect below opens Paddle into it.
  const handleUpgrade = async (plan: UpgradePlan) => {
    setOpening(plan.priceId);
    try {
      const transaction = await createCheckout(plan.priceId);
      setCheckoutData(null);
      setCheckout({ plan, transaction });
    } catch (error) {
      const response = (error as AxiosError<{ code?: string }>)?.response;
      if (response?.status === 409 && (response.data?.code === 'TOO_EARLY' || response.data?.code === 'COMPLIMENTARY')) {
        // Not "already subscribed" (LT-315): nothing to buy yet, or Plus is
        // given. Re-read the plan and the card stops offering.
        toast.error(t('billing.checkoutUnavailable'));
        void fetchMyEntitlements().then((data) => { if (data) setEntitlements(data); });
      } else if (response?.status === 409) {
        // Subscribed already — in another tab, or by a webhook this page has
        // not seen yet: re-read the account and the card follows.
        toast(t('billing.alreadySubscribed'));
        await refreshUser();
      } else {
        toast.error(t('billing.checkoutUnavailable'));
      }
    } finally {
      setOpening(null);
    }
  };

  // LT-303: Paddle draws the checkout once its element is on the page, and it
  // goes with the panel — back to the plans, a finished payment, leaving.
  const checkoutTransactionId = checkout?.transaction.transactionId;
  useEffect(() => {
    if (!checkoutTransactionId) return;
    const off = onCheckoutEvent((event) => {
      if ((event.name === 'checkout.loaded' || event.name === 'checkout.updated') && event.data) {
        setCheckoutData(event.data);
      }
    });
    void openInlineCheckout({
      transactionId: checkoutTransactionId,
      email: auth.user?.email,
      language: i18n.language,
      frameTarget: CHECKOUT_FRAME,
      theme: document.documentElement.classList.contains('dark') ? 'dark' : 'light',
      // Only a *completed* checkout means anything is processing.
      onCompleted: () => {
        setCheckout(null);
        toast(t('billing.processingHint'), { icon: '⏳', duration: 6000 });
        setAwaitingWebhook(true);
        pollUntilActive(0);
      },
    }).then((opened) => {
      if (opened) return;
      setCheckout(null);
      toast.error(t('billing.checkoutUnavailable'));
    });
    return () => {
      off();
      closeCheckout();
    };
    // The checkout belongs to its transaction; nothing else re-opens it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutTransactionId]);

  // Paddle's numbers in the page's language; the currency is the checkout's.
  const money = (amount: number, currency: string) => {
    try {
      // The narrow sign: "$" for dollars in every language (never "US$"); "₪" is the same either way.
      // LT-760: a Canadian dollar is a plain "$" too (formatMoney), never "CA$".
      return formatMoney(amount, currency, fmt.numberLocale);
    } catch {
      return `${amount} ${currency}`;
    }
  };
  // What one extra booking costs (LT-465), in the currency it is charged in
  // (LT-695). A subscriber's own price is the subscription's (`meterPrice`);
  // beside the plans on offer it is the one in the currency their prices are
  // shown in (`offerPrice`), so a business in the United States reads dollars
  // in both, and the two can never disagree. Null where no extra booking is
  // sold in that currency: the texts then name no price.
  const plansCurrency = plans.find((plan) => plan.currency)?.currency ?? null;
  const meterPrice = meterExtraPrice(bookings);
  // Until Paddle's prices arrive a business outside Israel has no currency to
  // go by, and none is guessed: a shekel price must not flash before dollars.
  const offerCurrency =
    plansCurrency ?? meterPrice?.currency ?? (checkoutCountry(offerCountryOf(entitlements)) ? null : 'ILS');
  const offerPrice: ExtraPrice | null = offerCurrency
    ? offerExtraPrice(bookingTerms, offerCurrency) ??
      // As before LT-695: in shekels the price is said even while the server names none.
      (offerCurrency === 'ILS' ? { amount: 35, currency: 'ILS' } : null)
    : null;
  const priceText = (price: ExtraPrice | null) => (price ? money(price.amount / 100, price.currency) : '');
  const termsLine = (included: number) =>
    offerPrice
      ? t('billing.planBookingTerms', { included, price: priceText(offerPrice) })
      : t('billing.planBookingTermsNoPrice', { included });
  // For the plans on offer, and for the subscriber's own plan and switch.
  const extraPrice = priceText(offerPrice);
  const ownExtraPrice = priceText(meterPrice ?? offerPrice);
  // The smallest total charged (₪10, or the dollar one); a whole amount drops its ".00".
  const extraFloor = (() => {
    const floor = meterPrice?.floor ?? (meterPrice?.currency === 'ILS' ? 1000 : null);
    if (!meterPrice || !floor) return '';
    try {
      return formatMoney(floor / 100, meterPrice.currency, fmt.numberLocale, {
        minimumFractionDigits: floor % 100 === 0 ? 0 : 2,
      });
    } catch {
      return `${floor / 100} ${meterPrice.currency}`;
    }
  })();
  // LT-511: what a plan includes, in what this site does: bookings or inquiries.
  const plusTermsLine = leadsSite
    ? t('billing.planLeadTermsPlus')
    : t('billing.planBookingTermsPlus', { included: bookingTerms?.plusIncluded ?? 200 });
  const proTermsLine = leadsSite
    ? t('billing.planLeadTermsPro')
    : bookingTerms?.extraAgorot != null ? termsLine(bookingTerms.included) : null;
  const currentPlan = entitlements && entitlements.plan !== 'free' ? entitlements.plan : null;
  const otherPlan: PaidPlan = currentPlan === 'plus' ? 'pro' : 'plus';
  const meterChanged = (next: BookingsMeter) =>
    setEntitlements((current) => (current ? { ...current, bookings: next } : current));
  const firstChargeDate = checkout?.transaction.firstChargeAt
    ? new Date(checkout.transaction.firstChargeAt).toLocaleDateString(dateLocale)
    : null;

  // Each visit to the portal gets a fresh, short-lived link from the server,
  // so the tab is opened blank inside the click — the one moment a popup
  // blocker allows it — and sent on once the link arrives. Blocked anyway,
  // the portal opens in this tab instead.
  const openPortal = async (link: keyof PortalLinks) => {
    const tab = window.open('', '_blank');
    if (tab) tab.opener = null;
    setPortalOpening(link);
    try {
      const links = await fetchPortalLinks();
      const url = links[link] ?? links.overview;
      if (tab) tab.location.href = url;
      else window.location.assign(url);
    } catch (error) {
      tab?.close();
      toast.error(
        t((error as AxiosError)?.response?.status === 400 ? 'billing.portalNoAccount' : 'billing.portalUnavailable')
      );
    } finally {
      setPortalOpening(null);
    }
  };

  const statusLabel: Record<string, string> = {
    free: t('billing.statusFree'),
    active: t('billing.statusActive'),
    past_due: t('billing.statusPastDue'),
    canceled: t('billing.statusCanceled'),
    deleted: t('billing.statusCanceled'),
  };

  const badgeClasses = isPaid || onManual
    ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
    : status === 'past_due'
      ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
      : 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200';

  const manageButton =
    canSell && hasBillingAccount ? (
      <Button
        variant="outline"
        size="sm"
        onClick={() => void openPortal('overview')}
        disabled={portalOpening !== null}
        leftIcon={<Receipt size={14} />}
      >
        {portalOpening === 'overview' ? t('billing.opening') : t('billing.manageBilling')}
      </Button>
    ) : null;

  const meters = (
    <>
      {/* A leads site has no bookings to count (LT-199). */}
      {appointmentCap !== null && !leadsSite && (
        <div className="space-y-1.5" data-testid="appointments-meter">
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-700 dark:text-gray-200 font-medium">
              {t('billing.usageMeter', { used: appointmentsUsed, cap: appointmentCap })}
            </span>
            {capRatio >= 0.8 && (
              <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                {capRatio >= 1 ? t('billing.usageFull') : t('billing.usageNearCap')}
              </span>
            )}
          </div>
          <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                capRatio >= 1
                  ? 'bg-red-500'
                  : capRatio >= 0.8
                    ? 'bg-amber-500'
                    : 'bg-primary'
              }`}
              style={{ width: `${Math.round(capRatio * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Contact-form leads (LT-197). */}
      {leadsCap !== null && (
        <div className="space-y-1.5" data-testid="leads-meter">
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-700 dark:text-gray-200 font-medium">
              {t('billing.leadsMeter', { used: leadsUsed, cap: leadsCap })}
            </span>
            {leadsRatio >= 0.8 && (
              <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                {leadsRatio >= 1 ? t('billing.leadsFull') : t('billing.usageNearCap')}
              </span>
            )}
          </div>
          <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                leadsRatio >= 1
                  ? 'bg-red-500'
                  : leadsRatio >= 0.8
                    ? 'bg-amber-500'
                    : 'bg-primary'
              }`}
              style={{ width: `${Math.round(leadsRatio * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* The bookings made this period, cancelled ones included (LT-458). A
          leads site takes none (LT-199). */}
      {bookings && !leadsSite && (
        <div className="space-y-1.5" data-testid="bookings-meter">
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-gray-700 dark:text-gray-200 font-medium">
              {t(bookings.kind === 'plus' ? 'billing.bookingsMeter' : 'billing.bookingsMeterFree', {
                used: bookings.used,
                included: bookings.included,
              })}
            </span>
            {bookingsRatio >= 0.8 && (
              <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 text-end">
                {bookings.kind === 'freePeriod'
                  ? freeMonthFull ? t('billing.bookingsFreeFull') : t('billing.usageNearCap')
                  : includedClosed
                    ? t('billing.extras.closedShort')
                    : extraBookings > 0 && !onPlus
                      ? t('billing.bookingsExtraCount', { n: extraBookings })
                      : t('billing.bookingsNearIncluded')}
              </span>
            )}
          </div>
          <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                freeMonthFull || includedClosed ? 'bg-red-500' : bookingsRatio >= 0.8 ? 'bg-amber-500' : 'bg-primary'
              }`}
              style={{ width: `${Math.round(bookingsRatio * 100)}%` }}
            />
          </div>
          {bookings.kind === 'plus' ? (
            <>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {/* With the switch (LT-465) the price is said beside it. */}
                {meterPrice && !extras &&
                  `${t('billing.bookingsExtraPrice', {
                    included: bookings.included,
                    price: priceText(meterPrice),
                  })} `}
                {t('billing.bookingsResets', { date: bookingsPeriodEnd })}
              </p>
              {plusFull && (
                // Moving to Pro is a call to buy, so the app states the fact only (LT-130).
                <p className="text-xs text-red-600 dark:text-red-400" data-testid="plus-month-full">
                  {t(canSell ? 'billing.plusFullDesc' : 'billing.extras.closedDescNative', { date: bookingsPeriodEnd })}
                </p>
              )}
              <ExtraBookingsSwitch
                bookings={bookings}
                price={ownExtraPrice}
                floor={extraFloor}
                periodEnd={bookingsPeriodEnd}
                dateLocale={dateLocale}
                canSell={canSell}
                onChanged={meterChanged}
              />
            </>
          ) : freeMonthFull ? (
            // Adding a card is a call to buy, so the app states the fact only (LT-130).
            <p className="text-xs text-red-600 dark:text-red-400" data-testid="free-month-full">
              {canSell
                ? t('billing.bookingsFreeFullDesc', { date: pilotDate })
                : t('billing.bookingsFreeFullNative', { date: bookingsPeriodEnd })}
            </p>
          ) : null}
        </div>
      )}
    </>
  );

  return (
    <Card>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CreditCard className="text-primary w-5 h-5 shrink-0" />
            <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
              {t('billing.title')}
            </h2>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-semibold ${complimentary ? 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300' : badgeClasses}`}>
            {complimentary ? <bdi>Pro</bdi> : onManual ? statusLabel.active : (statusLabel[status] ?? status)}
          </span>
        </div>

        {/* LT-310: the operator's own account — Plus for good, nothing to buy,
            cancel or manage, whatever an old subscription record says. */}
        {complimentary ? (
          <p className="text-sm text-gray-600 dark:text-gray-300" data-testid="billing-complimentary">
            {t('billing.complimentary')}
          </p>
        ) : onManual ? (
          // LT-662: the plan set by hand, as any active plan.
          <div className="text-sm text-gray-600 dark:text-gray-300 space-y-3" data-testid="billing-manual">
            <div className="space-y-1">
              <p className="flex items-center gap-2">
                <Check size={16} className="text-green-600 shrink-0" />
                {t('billing.activeDesc')}
              </p>
              {currentPlan && (
                <p data-testid="billing-plan">
                  {t('billing.activePlan')} <bdi className="font-medium">{PLAN_NAMES[currentPlan]}</bdi>
                </p>
              )}
              {manualPlan?.until && (
                <p data-testid="billing-manual-until">
                  {t('billing.activeUntil', { date: new Date(manualPlan.until).toLocaleDateString(dateLocale) })}
                </p>
              )}
            </div>
            {meters}
            {currentPlan && <PlanCompare mode="includes" plan={currentPlan} price={ownExtraPrice} leadsSite={leadsSite} />}
          </div>
        ) : isPaid ? (
          <div className="text-sm text-gray-600 dark:text-gray-300 space-y-3">
            {cancelScheduled ? (
              <div className="space-y-3">
                <p className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                  <CalendarX size={16} className="shrink-0" />
                  {nextBillDate
                    ? t('billing.cancelScheduledDesc', {
                        date: new Date(nextBillDate).toLocaleDateString(dateLocale),
                      })
                    : t('billing.cancelScheduledDescNoDate')}
                </p>
                {meters}
                {/* LT-580: renewing again is the store's, from its page. */}
                {billedByStore && (storePlans ?? storeNote)}
                {canSell && !billedByStore && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      onClick={handleResumeSubscription}
                      disabled={resuming}
                    >
                      {resuming ? t('billing.resuming') : t('billing.resumeCta')}
                    </Button>
                    {manageButton}
                  </div>
                )}
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  <p className="flex items-center gap-2">
                    <Check size={16} className="text-green-600 shrink-0" />
                    {t('billing.activeDesc')}
                  </p>
                  {currentPlan && (
                    <p data-testid="billing-plan">
                      {t('billing.activePlan')} <bdi className="font-medium">{PLAN_NAMES[currentPlan]}</bdi>
                    </p>
                  )}
                  {nextBillDate && (
                    <p>
                      {t('billing.nextBill')}{' '}
                      {new Date(nextBillDate).toLocaleDateString(dateLocale)}
                    </p>
                  )}
                </div>
                {/* LT-458: the bookings beside the subscription (Erel: only here). */}
                {meters}
                {/* What the plan includes (LT-465), in place of "no monthly limits". */}
                {currentPlan && <PlanCompare mode="includes" plan={currentPlan} price={ownExtraPrice} leadsSite={leadsSite} />}
                {/* LT-580: an app subscription is managed in its store, with its booking packs. */}
                {billedByStore && (storePlans ?? storeNote)}
                {/* LT-504: to the other plan, on the web only (LT-130). */}
                {canSell && !billedByStore && currentPlan && !manualPlan && (
                  <div>
                    <Button
                      variant={currentPlan === 'plus' ? 'primary' : 'outline'}
                      size="sm"
                      onClick={() => void askPlanMove(otherPlan)}
                      disabled={planMoving}
                      data-testid="plan-change"
                    >
                      {planMoving ? t('billing.opening') : t('billing.change.to', { plan: PLAN_NAMES[otherPlan] })}
                    </Button>
                  </div>
                )}
                {manageButton && !billedByStore && <div>{manageButton}</div>}
                {canSell && !billedByStore && (
                  <button
                    type="button"
                    onClick={() => setCancelModalOpen(true)}
                    className="text-xs text-gray-400 dark:text-gray-500 underline hover:text-red-500 dark:hover:text-red-400 transition-colors"
                  >
                    {t('billing.cancelCta')}
                  </button>
                )}
              </>
            )}
          </div>
        ) : status === 'past_due' ? (
          <>
            {/* A renewal Paddle could not collect (LT-265): until it is paid
                the site takes no bookings or inquiries and the customers'
                reminders stop (LT-458); a leads site hears of inquiries only
                (LT-544). The app states it without the way to pay (LT-130). */}
            <div
              className="flex items-start gap-2 rounded-lg border border-red-200 dark:border-red-800/60 bg-red-50 dark:bg-red-900/20 p-3 text-sm text-red-800 dark:text-red-200"
              data-testid="billing-past-due"
            >
              <AlertTriangle size={16} className="shrink-0 mt-0.5" />
              <p>
                {/* LT-607: a store renewal that failed is fixed in that store. */}
                {billedByStore
                  ? t(leadsSite ? 'billing.pastDueStoreLeads' : 'billing.pastDueStore', {
                      store: storeName,
                    })
                  : canSell
                    ? t(leadsSite ? 'billing.pastDueDescLeads' : 'billing.pastDueDesc')
                    : t(leadsSite ? 'billing.pastDueDescNativeLeads' : 'billing.pastDueDescNative')}
              </p>
            </div>
            {meters}
            {billedByStore && (storePlans ?? <div>{storeManage}</div>)}
            {canSell && !billedByStore && <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                onClick={() => void openPortal('updatePaymentMethod')}
                disabled={portalOpening !== null}
                leftIcon={<CreditCard size={16} />}
              >
                {portalOpening === 'updatePaymentMethod' ? t('billing.opening') : t('billing.updatePaymentMethod')}
              </Button>
              {manageButton}
            </div>}
          </>
        ) : (
          <>
            {/* Under the pilot grant the free-plan copy would claim a cap the
                account does not have, so the pilot line stands in for it. A
                statement about the account, not an offer, so it shows in the
                app as well (LT-130). */}
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {pilotDate
                ? t('billing.pilotLine', { date: pilotDate })
                : canSell
                  ? t(leadsSite ? 'billing.freeDescLeads' : 'billing.freeDesc')
                  : t(leadsSite ? 'billing.freeDescNativeLeads' : 'billing.freeDescNative')}
            </p>
            {/* The free period this account did not get, and why (LT-360). */}
            {!pilotDate && auth.user?.freePeriod?.state === 'withheld' && (
              <p className="text-sm text-gray-500 dark:text-gray-400" data-testid="free-period-used">{t('billing.freePeriodUsed')}</p>
            )}
            {!pilotDate && auth.user?.freePeriod?.state === 'pending' && (
              <p className="text-sm text-gray-500 dark:text-gray-400">{t('billing.freePeriodPending')}</p>
            )}
            {meters}

            {/* LT-580: in the apps, the stores' plans. */}
            {!canSell && storePlans}

            {/* On sale all through the free days (LT-458): Lightor+ is first
                charged at the grant's end, Lightor Pro today (LT-589). */}
            {!canSell ? null : awaitingWebhook ? (
              <div className="flex items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                <Loader2 size={16} className="animate-spin shrink-0" />
                {t('billing.processingHint')}
              </div>
            ) : loadingPlans ? (
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <Loader2 size={16} className="animate-spin shrink-0" />
                {t('billing.loadingPlans')}
              </div>
            ) : plans.length === 0 ? (
              <p className="text-sm text-gray-500">{t('billing.plansUnavailable')}</p>
            ) : checkout ? (
              <div className="space-y-4" data-testid="inline-checkout">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-gray-900 dark:text-white">
                    {t('billing.checkout.title')}
                  </h3>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setCheckout(null)}
                  >
                    {t('billing.checkout.back')}
                  </Button>
                </div>
                <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start">
                  {/* Paddle draws only the payment form in the page, so the
                      summary is ours — with the checkout's own numbers. */}
                  <div
                    className="rounded-lg border border-gray-200 dark:border-gray-700 p-4 space-y-3 text-sm"
                    data-testid="checkout-summary"
                  >
                    <div className="font-medium text-gray-900 dark:text-white">
                      {/* "Lightor+" beside Hebrew reads "+Lightor" without an isolate. */}
                      <bdi>{PLAN_NAMES[checkout.plan.plan]}</bdi>
                      {checkout.plan.interval && (
                        <span className="font-normal text-gray-500 dark:text-gray-400">
                          {' · '}
                          {t(`billing.per_${checkout.plan.interval}`)}
                        </span>
                      )}
                    </div>
                    {checkoutData ? (
                      <>
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="text-gray-600 dark:text-gray-300">{t('billing.checkout.dueToday')}</span>
                          <span className="text-lg font-bold text-gray-900 dark:text-white" data-testid="checkout-due-today">
                            {money(checkoutData.totals.total, checkoutData.currency_code)}
                          </span>
                        </div>
                        {firstChargeDate && checkoutData.recurring_totals && (
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-gray-600 dark:text-gray-300">
                              {t('billing.checkout.firstCharge', { date: firstChargeDate })}
                            </span>
                            <span className="font-semibold text-gray-900 dark:text-white" data-testid="checkout-first-charge">
                              {money(checkoutData.recurring_totals.total, checkoutData.currency_code)}
                            </span>
                          </div>
                        )}
                        {checkout.plan.plan === 'plus' ? (
                          <p className="text-xs text-gray-600 dark:text-gray-300" data-testid="checkout-booking-terms">
                            {plusTermsLine}
                          </p>
                        ) : proTermsLine && (
                          <p className="text-xs text-gray-600 dark:text-gray-300" data-testid="checkout-booking-terms">
                            {proTermsLine}
                          </p>
                        )}
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {firstChargeDate
                            ? t('billing.checkout.cancelBefore', { date: firstChargeDate })
                            : t(`billing.checkout.renews_${checkout.plan.interval === 'year' ? 'year' : 'month'}`)}
                        </p>
                      </>
                    ) : (
                      <div className="flex items-center gap-2 text-gray-500">
                        <Loader2 size={14} className="animate-spin shrink-0" />
                        {t('billing.checkout.loading')}
                      </div>
                    )}
                    <a
                      href={lightorPageUrl('refund', i18n?.language)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block text-xs text-gray-500 dark:text-gray-400 underline hover:text-primary"
                    >
                      {t('billing.refundPolicy')}
                    </a>
                  </div>
                  {/* Paddle needs 312px; on a phone the frame takes the card's padding too. */}
                  <div className={`${CHECKOUT_FRAME} -mx-6 sm:mx-0 min-w-0`} data-testid="checkout-frame" />
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {pilotDate && (
                  <p className="text-sm text-gray-700 dark:text-gray-200">
                    {t('billing.pilotSubscribeNote', { date: pilotDate })}
                  </p>
                )}
                <Suspense fallback={<div className="h-96" />}>
                  <PricingSection
                    plans={plans}
                    leadsSite={leadsSite}
                    locale={fmt.numberLocale}
                    extraPrice={extraPrice}
                    opening={opening}
                    actionLabel={pilotDate ? t('billing.subscribe') : t('billing.upgrade')}
                    onFreePlan={!pilotDate}
                    onChoose={handleUpgrade}
                  />
                </Suspense>
                {/* What the plan includes, and what a booking over it costs (LT-458, LT-511). */}
                {plans.some((plan) => plan.plan === 'plus') && (
                  <p className="text-xs text-gray-600 dark:text-gray-300" data-testid="plan-booking-terms-plus">
                    <bdi>{PLAN_NAMES.plus}</bdi>: {plusTermsLine}
                  </p>
                )}
                {proTermsLine && (
                  <p className="text-xs text-gray-600 dark:text-gray-300" data-testid="plan-booking-terms">
                    <bdi>{PLAN_NAMES.pro}</bdi>: {proTermsLine}
                  </p>
                )}
                {/* Paddle asks for the seller's own refund terms beside the plans (LT-265). */}
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  <a
                    href={lightorPageUrl('refund', i18n?.language)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-primary"
                  >
                    {t('billing.refundPolicy')}
                  </a>
                </p>
              </div>
            )}

            {/* The plans side by side (LT-465): web only, as the plans are,
                and said even when Paddle's prices could not be read. */}
            {canSell && !checkout && <PlanCompare mode="compare" price={extraPrice} leadsSite={leadsSite} />}

            {/* A plan that ended still has its invoices (LT-265). */}
            {manageButton && <div>{manageButton}</div>}
          </>
        )}
      </div>

      {planMove && (
        <PlanChangeModal
          plan={planMove.plan}
          change={planMove.change}
                    money={money}
          dateLocale={dateLocale}
          moving={planMoving}
          onConfirm={() => void confirmPlanMove()}
          onClose={() => setPlanMove(null)}
        />
      )}

      {/* LT-708: on <body>. In this card (glass-card: its backdrop-filter makes
          it the containing block of a fixed child) "fixed inset-0" filled only the card. */}
      {cancelModalOpen && createPortal(
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 overlay-safe"
          onClick={() => !cancelling && setCancelModalOpen(false)}
          data-testid="cancel-modal"
        >
          <div
            className="w-full max-w-md rounded-2xl glass-modal p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              {t('billing.cancelModalTitle')}
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              {nextBillDate
                ? t('billing.cancelModalBody', {
                    date: new Date(nextBillDate).toLocaleDateString(dateLocale),
                  })
                : t('billing.cancelModalBodyNoDate')}
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="secondary"
                onClick={() => setCancelModalOpen(false)}
                disabled={cancelling}
              >
                {t('billing.cancelModalKeep')}
              </Button>
              <Button
                variant="danger"
                onClick={handleCancelSubscription}
                disabled={cancelling}
              >
                {cancelling ? t('billing.cancelling') : t('billing.cancelModalConfirm')}
              </Button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </Card>
  );
};

export default BillingSection;
