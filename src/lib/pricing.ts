/**
 * What a course costs, in one place, because two places must agree on it:
 * the plan picker the student sees and the amount sent to Allpay.
 *
 * Two ways to pay (from 2026-12):
 *
 *  * Month by month, at the full monthly price, one payment per month by
 *    any method Allpay offers (card, Bit, Apple Pay, Google Pay). The bot
 *    sends the link for each next month.
 *  * A subscription for the whole course: the card is charged every month
 *    automatically, at the monthly price less the discount, and the
 *    subscription ends with the course. Allpay subscriptions take cards only.
 *
 * Enrollments made before 2026-12 may carry the plan 'full' (the whole
 * course in one payment); `fullCoursePrice` stays for reading those.
 * No imports, so the tests can load it directly.
 */

export const SUBSCRIPTION_DISCOUNT_PERCENT = 15;

/** @deprecated The whole-course plan is no longer offered; kept for old enrollments. */
export const FULL_PAYMENT_DISCOUNT_PERCENT = SUBSCRIPTION_DISCOUNT_PERCENT;

/** One month on the subscription: the monthly price less the discount, in whole units. */
export function subscriptionMonthlyPrice(monthlyPrice: number): number {
  return Math.round((monthlyPrice * (100 - SUBSCRIPTION_DISCOUNT_PERCENT)) / 100);
}

/** The whole course on the subscription. */
export function subscriptionTotal(monthlyPrice: number, months: number): number {
  return subscriptionMonthlyPrice(monthlyPrice) * months;
}

/** The whole course in one payment, as the old 'full' plan charged it. */
export function fullCoursePrice(monthlyPrice: number, months: number): number {
  return Math.round((monthlyPrice * months * (100 - SUBSCRIPTION_DISCOUNT_PERCENT)) / 100);
}

/** What paying month by month adds up to, for the crossed-out comparison. */
export function monthlyTotal(monthlyPrice: number, months: number): number {
  return monthlyPrice * months;
}
