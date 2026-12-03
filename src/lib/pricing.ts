/**
 * What a course costs, in one place, because two places must agree on it:
 * the plan picker the student sees and the amount sent to Allpay.
 *
 * Paying for the whole course at once is cheaper. It is also the only plan
 * that can be paid with Bit, Apple Pay or Google Pay — Allpay subscriptions
 * take cards only — which is why the form says so next to the price.
 * No imports, so the tests can load it directly.
 */

export const FULL_PAYMENT_DISCOUNT_PERCENT = 15;

/** The whole course in one payment: every month, less the discount, in whole units. */
export function fullCoursePrice(monthlyPrice: number, months: number): number {
  return Math.round((monthlyPrice * months * (100 - FULL_PAYMENT_DISCOUNT_PERCENT)) / 100);
}

/** What paying month by month adds up to, for the crossed-out comparison. */
export function monthlyTotal(monthlyPrice: number, months: number): number {
  return monthlyPrice * months;
}
