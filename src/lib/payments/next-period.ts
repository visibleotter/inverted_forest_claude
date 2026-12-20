import { createHmac } from 'node:crypto';
import { siteConfig } from '@/lib/config';
import { createSupabaseFreshClient } from '@/lib/supabase/server';
import { getCheckoutProvider, vatRate, webhookUrl } from './index';
import { parsePeriodOrderId, periodOrderId, signPayToken, verifyPayToken } from './period-ids';

/**
 * Months paid one at a time (plan 'monthly').
 *
 * Month 1 is paid at registration. For every later month the bot (and,
 * once there is one, the mailing list) sends the student a link to
 * `/<locale>/pay/<token>` on this site. That page calls
 * `openPaymentForPeriod`, which is the one place that decides what the
 * student sees:
 *
 *  * the month is already paid       → "already paid", no checkout
 *  * a link for it is open and fresh → the same Allpay page again
 *  * the open link has expired       → cancelled at Allpay, then a new one
 *  * nothing yet                     → a new Allpay payment for this month
 *
 * So the Telegram link and an email link for the same month lead to one
 * Allpay payment, and once it is paid both say so. Allpay itself refuses a
 * second payment on a paid link; the partial unique index on
 * payment_requests refuses a second live link. The webhook is the last
 * net: a second payment for a paid month is recorded, does not extend
 * access, and is reported to the admins for a refund.
 */

/** How long one Allpay link for a month stays payable. */
const LINK_DAYS = 3;

/**
 * The key the tokens are signed with. `PAY_LINK_SECRET` when set;
 * otherwise derived from the service-role key, which every deployment
 * already has and which never leaves the server. Rotating either one
 * invalidates links already sent, which only means a student asks for a
 * new one.
 */
function payLinkSecret(): string | null {
  const explicit = process.env.PAY_LINK_SECRET?.trim();
  if (explicit) return explicit;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!service) return null;
  return createHmac('sha256', service).update('inverted-forest/pay-link').digest('hex');
}

export function payLinkUrl(enrollmentId: string, period: number, locale: string): string | null {
  const secret = payLinkSecret();
  if (!secret) return null;
  const lang = locale === 'en' ? 'en' : 'ru';
  return `${siteConfig.url}/${lang}/pay/${signPayToken(secret, enrollmentId, period)}`;
}

export function readPayToken(token: string): { enrollmentId: string; period: number } | null {
  const secret = payLinkSecret();
  return secret ? verifyPayToken(secret, token) : null;
}

export type PeriodOutcome =
  | { kind: 'paid'; period: number; paidThrough: string | null; courseTitle: string }
  | { kind: 'checkout'; url: string }
  /** Someone is paying this very link right now; send them to it. */
  | { kind: 'busy'; url: string | null }
  /** The course has no such month, or this enrollment is not paid monthly. */
  | { kind: 'not_applicable'; courseTitle: string }
  /** Allpay is not configured or did not answer. */
  | { kind: 'unavailable'; courseTitle: string };

interface EnrollmentForPeriod {
  id: string;
  plan: string;
  status: string;
  order_id: string | null;
  group_id: string;
  paid_through: string | null;
  students: { first_name: string; last_name: string; email: string; phone: string | null; locale: string } | null;
  courses: {
    slug: string;
    monthly_price: number;
    currency: string;
    duration_months: number;
    course_translations: { locale: string; title: string }[];
  } | null;
}

function titleOf(row: EnrollmentForPeriod, locale: string): string {
  const list = row.courses?.course_translations ?? [];
  return (
    list.find((t) => t.locale === locale)?.title ??
    list.find((t) => t.locale === 'ru')?.title ??
    ''
  );
}

async function loadEnrollment(enrollmentId: string): Promise<EnrollmentForPeriod | null> {
  const db = createSupabaseFreshClient();
  const { data } = await db
    .from('enrollments')
    .select(
      'id, plan, status, order_id, group_id, paid_through, ' +
        'students(first_name, last_name, email, phone, locale), ' +
        'courses(slug, monthly_price, currency, duration_months, course_translations(locale, title))'
    )
    .eq('id', enrollmentId)
    .maybeSingle();
  return (data as unknown as EnrollmentForPeriod | null) ?? null;
}

/** The highest month this enrollment has a succeeded payment for; 0 if none. */
export async function lastPaidPeriod(enrollmentId: string): Promise<number> {
  const db = createSupabaseFreshClient();
  const { data } = await db
    .from('payments')
    .select('period_index')
    .eq('enrollment_id', enrollmentId)
    .eq('status', 'succeeded')
    .order('period_index', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  return Number(data?.period_index ?? 0);
}

async function isPeriodPaid(enrollmentId: string, period: number): Promise<boolean> {
  const db = createSupabaseFreshClient();
  const [{ count: payments }, { count: requests }] = await Promise.all([
    db
      .from('payments')
      .select('id', { count: 'exact', head: true })
      .eq('enrollment_id', enrollmentId)
      .eq('status', 'succeeded')
      .eq('period_index', period),
    db
      .from('payment_requests')
      .select('id', { count: 'exact', head: true })
      .eq('enrollment_id', enrollmentId)
      .eq('period_index', period)
      .eq('status', 'paid')
  ]);
  return (payments ?? 0) > 0 || (requests ?? 0) > 0;
}

/**
 * Read-only: is this month paid, as far as we know yet? For the page the
 * payer comes back to from Allpay, which must not open or cancel links.
 */
export async function peekPeriod(
  enrollmentId: string,
  period: number,
  locale: string
): Promise<{ paid: boolean; paidThrough: string | null; courseTitle: string }> {
  const enrollment = await loadEnrollment(enrollmentId);
  const courseTitle = enrollment ? titleOf(enrollment, locale) : '';
  const paid = enrollment ? await isPeriodPaid(enrollmentId, period) : false;
  return { paid, paidThrough: enrollment?.paid_through ?? null, courseTitle };
}

/**
 * What a student who opened the link for `period` should get. Safe to call
 * any number of times, including by link-preview robots: it never creates
 * a second live link for the same month.
 */
export async function openPaymentForPeriod(
  enrollmentId: string,
  period: number,
  locale: string
): Promise<PeriodOutcome> {
  const enrollment = await loadEnrollment(enrollmentId);
  const courseTitle = enrollment ? titleOf(enrollment, locale) : '';
  if (!enrollment || !enrollment.courses || !enrollment.students) {
    return { kind: 'not_applicable', courseTitle };
  }

  if (await isPeriodPaid(enrollmentId, period)) {
    return { kind: 'paid', period, paidThrough: enrollment.paid_through, courseTitle };
  }

  const months = Number(enrollment.courses.duration_months);
  const payable =
    enrollment.plan === 'monthly' &&
    period >= 2 &&
    period <= months &&
    ['active', 'past_due'].includes(enrollment.status) &&
    Boolean(enrollment.order_id);
  if (!payable) return { kind: 'not_applicable', courseTitle };

  const provider = getCheckoutProvider();
  if (!provider) return { kind: 'unavailable', courseTitle };

  const db = createSupabaseFreshClient();
  const { data: existing } = await db
    .from('payment_requests')
    .select('id, order_id, payment_url, status, expires_at, attempt')
    .eq('enrollment_id', enrollmentId)
    .eq('period_index', period)
    .order('attempt', { ascending: false });

  const live = (existing ?? []).find((row) => row.status === 'open' || row.status === 'paid');
  const freshUntil = Date.now() + 10 * 60 * 1000;

  if (live?.status === 'paid') {
    return { kind: 'paid', period, paidThrough: enrollment.paid_through, courseTitle };
  }

  if (live && live.payment_url && live.expires_at && new Date(live.expires_at).getTime() > freshUntil) {
    return { kind: 'checkout', url: live.payment_url as string };
  }

  if (live) {
    // Expired, nearly expired, or never got its URL. Close it at Allpay
    // before making another, so the old one cannot be paid as well.
    let closed: 'cancelled' | 'paid' | 'busy';
    try {
      closed = await provider.cancelPayment(live.order_id as string);
    } catch (error) {
      console.error(`[pay] cancel failed for ${live.order_id}`, error);
      return { kind: 'unavailable', courseTitle };
    }
    if (closed === 'busy') return { kind: 'busy', url: (live.payment_url as string) ?? null };
    if (closed === 'paid') {
      // Paid just now; the webhook will record it. Say so rather than
      // offering a second payment.
      return { kind: 'paid', period, paidThrough: enrollment.paid_through, courseTitle };
    }
    await db
      .from('payment_requests')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('id', live.id)
      .eq('status', 'open');
  }

  const attempt = Math.max(0, ...(existing ?? []).map((row) => Number(row.attempt))) + 1;
  const orderId = periodOrderId(enrollment.order_id as string, period, attempt);
  const price = Number(enrollment.courses.monthly_price);
  const currency = enrollment.courses.currency || 'ILS';
  const expiresAt = new Date(Date.now() + LINK_DAYS * 24 * 60 * 60 * 1000);

  // Claim the month first. If another request got here a moment earlier,
  // the unique index refuses this row and we use theirs.
  const { data: claimed, error: claimError } = await db
    .from('payment_requests')
    .insert({
      enrollment_id: enrollmentId,
      period_index: period,
      attempt,
      order_id: orderId,
      amount: price,
      currency,
      status: 'open',
      expires_at: expiresAt.toISOString()
    })
    .select('id')
    .single();

  if (claimError) {
    if (claimError.code === '23505') {
      const { data: other } = await db
        .from('payment_requests')
        .select('payment_url, status')
        .eq('enrollment_id', enrollmentId)
        .eq('period_index', period)
        .in('status', ['open', 'paid'])
        .maybeSingle();
      if (other?.status === 'paid') {
        return { kind: 'paid', period, paidThrough: enrollment.paid_through, courseTitle };
      }
      return { kind: 'busy', url: (other?.payment_url as string) ?? null };
    }
    console.error(`[pay] could not claim ${orderId}`, claimError);
    return { kind: 'unavailable', courseTitle };
  }

  const student = enrollment.students;
  const lang = locale === 'en' ? 'en' : 'ru';
  const token = signPayToken(payLinkSecret() as string, enrollmentId, period);

  try {
    const session = await provider.createCheckout({
      orderId,
      groupId: enrollment.group_id,
      currency,
      items: [
        {
          name:
            lang === 'en'
              ? `${courseTitle} · month ${period} of ${months}`
              : `${courseTitle} · месяц ${period} из ${months}`,
          price,
          qty: 1,
          vat: vatRate()
        }
      ],
      client: {
        name: `${student.first_name} ${student.last_name}`,
        email: student.email,
        phone: student.phone ?? undefined
      },
      locale: lang,
      plan: 'monthly',
      installments: 1,
      expiresAt,
      webhookUrl: webhookUrl(),
      successUrl: `${siteConfig.url}/${lang}/pay/${token}?done=1`,
      backlinkUrl: `${siteConfig.url}/${lang}/courses/${enrollment.courses.slug}`
    });

    await db
      .from('payment_requests')
      .update({ payment_url: session.paymentUrl, updated_at: new Date().toISOString() })
      .eq('id', claimed.id);

    return { kind: 'checkout', url: session.paymentUrl };
  } catch (error) {
    console.error(`[pay] allpay failed for ${orderId}`, error);
    // Nothing was created at Allpay that anyone can pay; free the month.
    await db
      .from('payment_requests')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() })
      .eq('id', claimed.id);
    return { kind: 'unavailable', courseTitle };
  }
}

/**
 * The webhook's side: which enrollment and month an order id stands for.
 * Null when it is not a month order id (month 1, a subscription, or an old
 * whole-course payment all use the enrollment's own order id).
 */
export function periodFromOrderId(orderId: string): { baseOrderId: string; period: number } | null {
  const parsed = parsePeriodOrderId(orderId);
  return parsed ? { baseOrderId: parsed.base, period: parsed.period } : null;
}
