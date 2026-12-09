import apiClient from './apiClient';
import globals from './globals';

/**
 * The caller's plan, limits and current usage (LT-032). Read-only: limits
 * come from the same server module that enforces them, so whatever this
 * returns is what the API will actually allow.
 */

export interface PlanLimits {
  monthlyAppointments: number | null;
  maxServices: number | null;
  hourlyReminder: boolean;
  aiGenerationsPerMonth: number;
  aiEditsPerMonth: number;
  /** Gemini tokens per month; null = unlimited (every current plan). */
  aiTokensPerMonth: number | null;
  showBranding: boolean;
  /** Customers page: top-customers ranking and CSV export are Plus (LT-125). */
  customerInsights: boolean;
  customerExport: boolean;
  /** Contact-form leads per month (LT-197); null = unlimited. Absent on an older API. */
  monthlyLeads?: number | null;
  /**
   * The owner's own alerts by SMS or WhatsApp (LT-213) — Plus. Absent on an
   * older API, which reads as allowed: the server decides the channel anyway.
   */
  ownerTextAlerts?: boolean;
  /** LT-489: on the free plan the phone carries the morning digest only. Absent on an older API. */
  ownerTextDigestOnly?: boolean;
  /** LT-489: the editor's "create with AI" picture - Plus. Absent on an older API, which reads as allowed. */
  aiImagesInEditor?: boolean;
  /**
   * LT-570: whether the live site moves its moving designs (editorOptions
   * MOTION_LAYOUTS); false on the free plan. Absent on an older API: moving.
   */
  motionDesigns?: boolean;
  /**
   * LT-600: false in the free days - no WhatsApp to the customers or the
   * owner, so the Account page offers none. Absent on an older API: offered.
   */
  whatsapp?: boolean;
  /** LT-610: the blog (Pro). Absent on an older API: no blog. */
  blog?: boolean;
  blogDraftsPerMonth?: number;
  /**
   * LT-661: the site on the owner's own domain - Lightor+ and Pro, the free
   * days too. Absent on an older API. The Settings row itself reads `allowed`
   * from `GET /api/domain`, which is this same entitlement.
   */
  customDomain?: boolean;
}

export interface MyEntitlements {
  /** The resolved plan: under the pilot grant 'plus' with a free subscription. */
  plan: 'free' | 'plus' | 'pro';
  limits: PlanLimits;
  usage: {
    appointmentsThisMonth: number;
    servicesCount: number;
    aiGenerationsThisMonth: number;
    aiTokensThisMonth: number;
    /** LT-197; absent on an older API. */
    leadsThisMonth?: number;
  };
  /**
   * Pilot grant (LT-187): while set, the account has every Plus feature free
   * until this ISO date although nothing was bought — `plan` above already
   * reflects it. Null on a paid plan, once the window lapses, or with the
   * grant off. Optional so an API deployed before this build still parses.
   * `upgradeFrom` (LT-290): when the plans open — a week before `until`.
   */
  pilot?: { until: string; upgradeFrom?: string | null } | null;
  /**
   * LT-310: Plus that is not bought — the operator's own account. Nothing is
   * offered or managed for it. Optional so an older API still parses.
   */
  complimentary?: boolean;
  /**
   * LT-662: a plan the operator set by hand, while it runs (`plan` above
   * already reflects it): the Account page shows it as the active plan, with
   * its end when it has one, and nothing to pay, cancel or manage. Null or
   * absent otherwise (an older API).
   */
  manualPlan?: { until: string | null } | null;
  /**
   * LT-458: the bookings made this period, cancelled ones included - a
   * subscriber's month of 500, or a free-period month of 200 (at 200 the
   * site stops taking bookings until a card is added). Null on the free
   * plan, whose own cap is `limits.monthlyAppointments`. `extraAgorot`: what
   * a booking over the 500 costs; null when nothing is charged for it.
   * Optional so an older API still parses.
   */
  bookings?: BookingsMeter | null;
  /**
   * LT-458: what Lightor+ includes, said beside the plans on offer:
   * `included` bookings a month, then `extraAgorot` each (null while nothing
   * is charged for them). Optional so an older API still parses.
   */
  bookingTerms?: {
    included: number;
    plusIncluded?: number;
    extraAgorot: number | null;
    /**
     * LT-695: the same price in every currency it is sold in, in minor units
     * ({ ILS: 35, USD: 17, CAD: 15 }, LT-760); null while nothing is charged. Absent on an older API.
     */
    extraPrices?: Record<string, number> | null;
  };
  /**
   * LT-695: the country the business is in (its business phone's: "IL",
   * "US", "CA" since LT-760); the plans' prices and the checkout are asked for it. Null with no
   * business phone; absent on an older API.
   */
  billingCountry?: string | null;
  /**
   * LT-770: the country the plans are offered and sold for: the business's,
   * or with no business phone the one the request came from. Absent on an
   * older API (then `billingCountry`).
   */
  offerCountry?: string | null;
  /**
   * LT-580: the apps' store - who bills the subscription now ('apple' /
   * 'google', null for the web's card or none), which store products sell
   * each plan and the booking pack, and a pack's bookings. Absent on an older API.
   */
  store?: { billedBy: 'apple' | 'google' | null; products: { plus: string[]; pro: string[]; bookingPack: string[] }; packBookings: number };
  /** LT-521: what the plan hides now (older than `limits.historyMonths`); an upgrade brings it back. Absent on an older API. */
  hiddenHistory?: { bookings: number; leads: number };
  /** LT-458: Paddle is retrying a failed payment - no bookings, inquiries or reminders until it is paid. */
  paymentFailed?: boolean;
}

export interface BookingsMeter {
  kind: 'plus' | 'freePeriod';
  used: number;
  included: number;
  periodStart: string;
  periodEnd: string;
  extraAgorot: number | null;
  /**
   * LT-695: the price in the subscription's own currency (minor units) and
   * the smallest total charged; null where `extraAgorot` is, and on a
   * subscription in a currency with no price. Absent on an older API.
   */
  extraPrice?: { amount: number; currency: string; floor: number } | null;
  /** LT-465, a subscriber's period only; absent on an older API. */
  extras?: ExtrasSwitch;
  /** LT-580: the booking packs' bookings left past the included ones, a pack's size, and whether booking is closed now. */
  packs?: { left: number; size: number; closed: boolean };
  /** LT-580: 'apple' / 'google' when the app's store bills the subscription. */
  billedBy?: 'apple' | 'google';
}

/**
 * The owner's switch for the bookings over the 500 (LT-465): `chosen` is the
 * switch, `on` whether extras are taken now, `blockedBy` why they cannot be
 * turned on, `closed` whether online booking stopped at the 500.
 */
export interface ExtrasSwitch {
  chosen: boolean;
  on: boolean;
  // LT-466: an unpaid extras charge, and the free days with a card (the choice is kept, it starts with the first payment).
  blockedBy: 'billingOff' | 'notSubscribed' | 'paymentFailed' | 'chargeFailed' | 'cancelScheduled' | 'trialing' | 'storeBilled' | null;
  changedAt: string | null;
  closed: boolean;
}

/** Turn the extras on or off (LT-465); the meter as it is now. Throws, unlike the read above. */
export const setExtraBookings = async (autoCharge: boolean): Promise<BookingsMeter | null> => {
  const token = localStorage.getItem('lightor');
  const response = await apiClient.patch(
    `${globals.entitlementsUrl}extra-bookings`,
    { autoCharge },
    { withCredentials: true, ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}) }
  );
  return (response.data?.data?.bookings as BookingsMeter | null) ?? null;
};

export const fetchMyEntitlements = async (): Promise<MyEntitlements | null> => {
  // LT-009: the cookie authenticates; the Bearer is a pre-cookie shim (2027-02).
  const token = localStorage.getItem('lightor');
  try {
    const response = await apiClient.get(`${globals.entitlementsUrl}me`, {
      withCredentials: true,
      ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
    });
    return response.data?.success ? (response.data.data as MyEntitlements) : null;
  } catch {
    // The meter is decoration; a failed fetch must never break the page.
    return null;
  }
};
