import React from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../ui/Button';
import { PLAN_NAMES } from '../../services/paddleApi';
import type { PricingSectionProps } from '../ui/pricing-section-3';
import { formatMoney, plainDollarAffixes } from '../../utils/currency';

/**
 * The plans with nothing to load (LT-512): when the pricing section's chunk
 * cannot be fetched (lazyOr), the owner can still see the prices and pay.
 */
const PlainPlans: React.FC<PricingSectionProps> = ({ plans, locale, opening, actionLabel, onChoose }) => {
  const { t } = useTranslation();
  // LT-760: a Canadian price is written with a plain "$" (Paddle's own text says "CA$"), and one small line says which dollar.
  const plainDollar = (plan: (typeof plans)[number]) => !!plainDollarAffixes(plan.currency, locale) && typeof plan.amount === 'number';
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {plans.map((plan) => (
        <div
          key={plan.priceId}
          className="border border-gray-200 dark:border-gray-700 rounded-lg p-4 flex flex-col gap-2"
        >
          <span className="text-sm font-medium text-gray-900 dark:text-white">
            <bdi>{PLAN_NAMES[plan.plan]}</bdi>
          </span>
          <span className="text-2xl font-bold text-gray-900 dark:text-white">
            {plainDollar(plan)
              ? formatMoney(plan.amount as number, plan.currency as string, locale, {
                  minimumFractionDigits: Number.isInteger(plan.amount) ? 0 : 2,
                  maximumFractionDigits: Number.isInteger(plan.amount) ? 0 : 2,
                })
              : plan.formatted}
            {plan.interval && (
              <span className="text-sm font-normal text-gray-500">
                {' / '}
                {t(`billing.per_${plan.interval}`)}
              </span>
            )}
          </span>
          {plainDollar(plan) && (
            <span data-testid="pricing-currency-note" className="-mt-1.5 text-xs text-gray-600 dark:text-gray-300">
              {t('billing.pricing.inCAD')}
            </span>
          )}
          <Button variant="primary" onClick={() => onChoose(plan)} disabled={opening !== null}>
            {opening === plan.priceId ? t('billing.opening') : actionLabel}
          </Button>
        </div>
      ))}
    </div>
  );
};

export default PlainPlans;
