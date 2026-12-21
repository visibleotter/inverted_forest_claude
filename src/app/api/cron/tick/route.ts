import { NextRequest, NextResponse } from 'next/server';
import { grantAccess, revokeAccess } from '@/lib/access';
import { recountSeats } from '@/lib/cohort-sync';
import { hasStarted } from '@/lib/cohorts';
import { isDemoMode } from '@/lib/data';
import { sendPastDueEmail } from '@/lib/email/notify';
import { emit, redeliverPending } from '@/lib/events';
import {
  sendAccessEndingNotices,
  sendInviteReady,
  sendLessonReminders,
  sendNextPeriodLinks,
  sendPastDueNotices,
  sendStartNotices
} from '@/lib/notify/student';
import { getCheckoutProvider } from '@/lib/payments';
import { lastPaidPeriod, payLinkUrl } from '@/lib/payments/next-period';
import { secretsMatch } from '@/lib/security';
import { getNumericSettings } from '@/lib/settings';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { alertAdmins } from '@/lib/telegram/client';

/**
 * The sweep.
 *
 * Everything the system has to notice *without* being told lives here, in
 * one endpoint behind one cron entry. The most important of those is the
 * missed payment: Allpay documents webhooks for successful payments and
 * refunds only, so a failed monthly charge announces itself to nobody. The
 * grace period, and therefore the whole "student stops paying" path, is
 * built on polling `subscriptionstatus` rather than on an event that does
 * not exist.
 *
 * Scheduled daily at 08:00 UTC — about 10:00 in Israel in winter, 11:00 in
 * summer; Hobby crons fire somewhere within the hour — so that messages to
 * students, lesson reminders included, land in the morning, because a Vercel Hobby account allows nothing more
 * frequent. Everything here tolerates that: grace periods are measured in
 * days, an abandoned checkout holding a place for a few extra hours costs
 * nothing, and a grant that failed at payment time is already being
 * retried by Allpay itself, ten times over the following twenty-four
 * hours. If a tighter loop is ever wanted, this endpoint takes a bearer
 * token and Make.com can call it on any schedule — the Vercel cron is the
 * floor, not the ceiling.
 *
 * It is also the second net under the webhook. If Telegram was down when
 * someone paid, the payment is in the ledger and the grant is missing;
 * `retryFailedGrants` closes that on the next pass without anyone noticing.
 *
 * Every task is written to be safe to run again, and each is isolated so
 * that one failing does not stop the rest.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const today = () => new Date().toISOString().slice(0, 10);

export async function GET(request: NextRequest) {
  // Vercel Cron sends `Authorization: Bearer <CRON_SECRET>`.
  const header = request.headers.get('authorization') ?? '';
  const provided = header.startsWith('Bearer ') ? header.slice(7) : header;

  if (!secretsMatch(provided, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  if (isDemoMode()) {
    return NextResponse.json({ ok: true, skipped: 'demo mode' });
  }

  const settings = await getNumericSettings();
  const results: Record<string, number | string> = {};

  for (const [name, task] of [
    ['expiredPending', () => expirePending()],
    ['expiredInvites', () => expireInvites()],
    ['missedCharges', () => pollSubscriptions(settings.grace_period_days)],
    ['missedMonths', () => markMonthlyPastDue(settings.grace_period_days)],
    ['graceElapsed', () => enforceGrace()],
    ['retriedRemovals', () => retryRemovals()],
    ['completed', () => completeFinished()],
    ['started', () => closeEnrolmentOnStart()],
    ['seats', () => recountAllSeats()],
    ['undated', () => reportUndatedGroups()],
    // Messages to students, after the tasks that decide them. They go out
    // only in the daytime; the schedule in vercel.json is set for that.
    ['nextPeriodLinks', () => sendNextPeriodLinks()],
    ['pastDueNotices', () => sendPastDueNotices()],
    ['accessEndingNotices', () => sendAccessEndingNotices()],
    ['startNotices', () => sendStartNotices()],
    ['lessonReminders', () => sendLessonReminders()],
    ['retriedGrants', () => retryFailedGrants()],
    ['redelivered', () => redeliverPending()]
  ] as const) {
    try {
      results[name] = await task();
    } catch (error) {
      results[name] = `error: ${
        error instanceof Error ? error.message : 'unknown'
      }`;
      console.error(`[cron] ${name} failed`, error);
    }
  }

  return NextResponse.json({ ok: true, ...results });
}

/**
 * Registrations that never got paid for.
 *
 * Cancelling them keeps the students list honest and frees the uniqueness
 * constraint. A late payment is still safe: the webhook resolves an
 * enrollment by its order id, not by its status, and reactivates it.
 */
async function expirePending(): Promise<number> {
  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('enrollments')
    .update({ status: 'cancelled', cancel_reason: 'abandoned_checkout' })
    .eq('status', 'pending_payment')
    .lt('pending_expires_at', new Date().toISOString())
    .select('id');
  return data?.length ?? 0;
}

/** An invite that was never used stops being a way in. */
async function expireInvites(): Promise<number> {
  const db = createSupabaseAdminClient();
  const now = new Date().toISOString();

  const { data } = await db
    .from('telegram_invites')
    .update({ status: 'expired' })
    .eq('status', 'active')
    .lt('expires_at', now)
    .select('enrollment_id');

  for (const row of data ?? []) {
    await db
      .from('enrollments')
      .update({ telegram_access_status: 'expired' })
      .eq('id', row.enrollment_id)
      .eq('telegram_access_status', 'invite_created');
  }
  return data?.length ?? 0;
}

/**
 * The charge that never arrived.
 *
 * An active monthly enrollment whose coverage has run out either got a new
 * charge — in which case the webhook already moved `paid_through` — or it
 * did not. Asking Allpay directly is the only way to tell the difference,
 * because a failure is silent.
 */
async function pollSubscriptions(graceDays: number): Promise<number> {
  const provider = getCheckoutProvider();
  if (!provider) return 0;

  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('enrollments')
    .select('id, order_id, paid_through, plan')
    .eq('status', 'active')
    .eq('plan', 'subscription')
    .lt('paid_through', today())
    .limit(100);

  let flagged = 0;

  for (const enrollment of data ?? []) {
    if (!enrollment.order_id) continue;

    let state = 'unknown';
    try {
      const subscription = await provider.getSubscriptionStatus(
        enrollment.order_id as string
      );
      state = subscription.state;
    } catch (error) {
      // A provider we cannot reach is not a student who has not paid.
      // Leave the enrollment alone and try again next hour.
      console.warn(`[cron] subscriptionstatus failed for ${enrollment.id}`, error);
      continue;
    }

    if (state === 'completed') {
      // The course was paid to its end; completion is handled separately
      // once the group's own end date passes.
      continue;
    }

    const graceUntil = new Date(
      new Date(`${enrollment.paid_through}T00:00:00Z`).getTime() +
        graceDays * 24 * 60 * 60 * 1000
    ).toISOString();

    await db
      .from('enrollments')
      .update({
        status: 'past_due',
        subscription_status: state === 'cancelled' ? 'cancelled' : 'error',
        grace_until: graceUntil
      })
      .eq('id', enrollment.id)
      .eq('status', 'active');

    await emit('enrollment.past_due', enrollment.id as string, {
      paid_through: enrollment.paid_through,
      grace_until: graceUntil,
      subscription_state: state
    });

    // Told before their access goes, not after. There is no self-serve way
    // to re-enter card details on an Allpay subscription, so the email
    // points at us rather than pretending there is a button to press.
    await sendPastDueEmail(enrollment.id as string, graceDays, null);
    flagged += 1;
  }

  if (flagged > 0) {
    await alertAdmins(`ℹ️ ${flagged} enrollment(s) went past due this hour.`);
  }
  return flagged;
}

/**
 * A month paid on its own that was not paid for.
 *
 * Nothing at Allpay to ask: the month is either in our ledger or not. An
 * active monthly enrollment whose paid period has ended, with months of
 * the course still to go, goes past due with the usual grace period. The
 * student has had the link from the bot five days, one day and on the day
 * before; the past-due notice and email carry it again.
 *
 * Not while the group has no confirmed start: a month that was paid while
 * the group was filling is the first month of lessons, whenever they
 * begin. Confirming the date moves the paid period (realignCoverage).
 */
async function markMonthlyPastDue(graceDays: number): Promise<number> {
  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('enrollments')
    .select(
      'id, paid_through, students(locale), courses(duration_months), study_groups(status, start_date_confirmed)'
    )
    .eq('status', 'active')
    .eq('plan', 'monthly')
    .lt('paid_through', today())
    .limit(100);

  let flagged = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const enrollment of (data ?? []) as any[]) {
    const months = Number(enrollment.courses?.duration_months ?? 0);
    const paid = await lastPaidPeriod(enrollment.id as string);
    // The whole course is paid; completion closes it when the group ends.
    if (months > 0 && paid >= months) continue;
    if (
      !hasStarted({
        status: enrollment.study_groups?.status ?? 'in_progress',
        startDateConfirmed: enrollment.study_groups?.start_date_confirmed !== false
      })
    ) {
      continue;
    }

    // Normally counted from the day the paid period ended. When that is
    // long past (the date was confirmed late), the grace period starts now:
    // otherwise the next task would remove the student in this same run,
    // before anyone had told them.
    const graceMs = graceDays * 24 * 60 * 60 * 1000;
    const fromPaid = new Date(`${enrollment.paid_through}T00:00:00Z`).getTime() + graceMs;
    const graceUntil = new Date(
      fromPaid > Date.now() ? fromPaid : Date.now() + graceMs
    ).toISOString();

    const { data: updated } = await db
      .from('enrollments')
      .update({ status: 'past_due', subscription_status: 'none', grace_until: graceUntil })
      .eq('id', enrollment.id)
      .eq('status', 'active')
      .select('id');
    if (!updated?.length) continue;

    await emit('enrollment.past_due', enrollment.id as string, {
      paid_through: enrollment.paid_through,
      grace_until: graceUntil,
      plan: 'monthly',
      unpaid_period: paid + 1
    });

    const locale = enrollment.students?.locale === 'en' ? 'en' : 'ru';
    await sendPastDueEmail(
      enrollment.id as string,
      graceDays,
      payLinkUrl(enrollment.id as string, paid + 1, locale)
    );
    flagged += 1;
  }

  if (flagged > 0) {
    await alertAdmins(`ℹ️ ${flagged} monthly enrollment(s) went past due: next month not paid.`);
  }
  return flagged;
}

/** Grace is over: the seat in the channel goes back. */
async function enforceGrace(): Promise<number> {
  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('enrollments')
    .select('id')
    .eq('status', 'past_due')
    .lt('grace_until', new Date().toISOString())
    .neq('telegram_access_status', 'removed')
    .limit(100);

  for (const enrollment of data ?? []) {
    await revokeAccess(enrollment.id as string, 'grace_period_elapsed');
  }
  return data?.length ?? 0;
}

/**
 * Finished or refunded, yet still in the chat: Telegram refused the first
 * time. The next intake waits for the chat to be empty, so try again.
 */
async function retryRemovals(): Promise<number> {
  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('enrollments')
    .select('id')
    .in('status', ['completed', 'refunded'])
    .eq('telegram_access_status', 'joined')
    .limit(50);
  for (const enrollment of data ?? []) {
    await revokeAccess(enrollment.id as string, 'removal_retry');
  }
  return data?.length ?? 0;
}

/**
 * The course ended.
 *
 * Anchored on the group's end date rather than on a payment count, so a
 * student who paid in full and one who paid monthly finish together.
 *
 * The group itself is closed too. It used to keep its status, so a group
 * that ended with a free place went on taking registrations, and whoever
 * paid was put in with the finished students and removed next morning.
 */
async function completeFinished(): Promise<number> {
  const db = createSupabaseAdminClient();

  // Only groups whose dates are real. A group that starts "when it fills"
  // carries placeholder dates; its placeholder end passing would have
  // closed every enrollment and revoked access before the first class.
  const { data: finishedGroups } = await db
    .from('study_groups')
    .select('id')
    .eq('start_date_confirmed', true)
    .not('end_date', 'is', null)
    .lt('end_date', today())
    .neq('status', 'cancelled');

  const ids = (finishedGroups ?? []).map((g) => g.id as string);
  if (ids.length === 0) return 0;

  const { data } = await db
    .from('enrollments')
    .select('id')
    .in('group_id', ids)
    .in('status', ['active', 'past_due'])
    .limit(200);

  for (const enrollment of data ?? []) {
    await db
      .from('enrollments')
      .update({ status: 'completed', subscription_status: 'completed' })
      .eq('id', enrollment.id);
    await revokeAccess(enrollment.id as string, 'course_completed');
    await emit('enrollment.completed', enrollment.id as string, {});
  }

  await db
    .from('study_groups')
    .update({ status: 'completed' })
    .in('id', ids)
    .in('status', ['enrolling', 'full', 'in_progress']);
  return data?.length ?? 0;
}

/**
 * The first lesson is today: stop taking registrations.
 *
 * From here on a newcomer belongs to the next intake. Only on the day
 * itself, so an owner who reopens the group for a late joiner is not
 * overruled the next morning.
 */
async function closeEnrolmentOnStart(): Promise<number> {
  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('study_groups')
    .update({ status: 'in_progress' })
    .eq('start_date_confirmed', true)
    .eq('start_date', today())
    .in('status', ['enrolling', 'full'])
    .select('id');
  return data?.length ?? 0;
}

/** Seats counted from enrollments, in case anything let them drift. */
async function recountAllSeats(): Promise<number> {
  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('study_groups')
    .select('id')
    .in('status', ['enrolling', 'full', 'in_progress']);
  return recountSeats((data ?? []).map((g) => g.id as string));
}

/**
 * Paid a month ago, and the group still has no confirmed date.
 *
 * Nobody is billed or removed while that is so, which is right for a group
 * still filling and wrong for one that quietly began. Only the owner knows
 * which, so ask, once, on the day after the paid month would have ended.
 */
async function reportUndatedGroups(): Promise<number> {
  const db = createSupabaseAdminClient();
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data } = await db
    .from('enrollments')
    .select('group_id, study_groups(status, start_date_confirmed)')
    .eq('status', 'active')
    .eq('plan', 'monthly')
    .eq('paid_through', yesterday);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const waiting = ((data ?? []) as any[]).filter(
    (row) =>
      row.study_groups &&
      !hasStarted({
        status: row.study_groups.status,
        startDateConfirmed: row.study_groups.start_date_confirmed
      })
  );
  const ids = Array.from(new Set(waiting.map((row) => row.group_id as string)));
  for (const id of ids) {
    await alertAdmins(
      `ℹ️ ${id}: ученики оплатили месяц назад, а дата старта не подтверждена.\n` +
        'Если занятия уже идут — поставьте в группе дату и галочку «Дата старта подтверждена», иначе ссылки на следующий месяц не уйдут.\n' +
        'Если группа ещё набирается — ничего делать не нужно: оплаченный месяц начнётся с первого занятия.'
    );
  }
  return ids.length;
}

/**
 * Paid for, but never let in.
 *
 * The gap this closes: Telegram was unreachable when the webhook ran, the
 * group had no channel id configured, or the grant simply threw. The money
 * is recorded either way, so the student must not be left outside.
 *
 * It is also how the next intake enters a Telegram group shared with the
 * previous one: this runs after `completeFinished` has emptied it.
 */
async function retryFailedGrants(): Promise<number> {
  const db = createSupabaseAdminClient();
  const { data } = await db
    .from('enrollments')
    .select('id, group_id, telegram_access_status, study_groups(start_date, start_date_confirmed)')
    .eq('status', 'active')
    .in('telegram_access_status', ['not_granted', 'expired'])
    .limit(50);

  let granted = 0;
  const lateGroups = new Set<string>();
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const enrollment of (data ?? []) as any[]) {
    try {
      const result = await grantAccess(enrollment.id as string);
      if (result.status === 'invite') {
        granted += 1;
        // Not for an expired invite: they had the link and can ask again.
        if (!result.reused && enrollment.telegram_access_status === 'not_granted') {
          await sendInviteReady(enrollment.id as string, result.inviteLink, result.expiresAt);
        }
      } else if (
        result.status === 'unavailable' &&
        result.reason === 'chat_occupied' &&
        enrollment.study_groups?.start_date_confirmed &&
        enrollment.study_groups.start_date <= tomorrow
      ) {
        lateGroups.add(enrollment.group_id as string);
      }
    } catch (error) {
      console.error(`[cron] retry grant failed for ${enrollment.id}`, error);
    }
  }

  for (const id of Array.from(lateGroups)) {
    await alertAdmins(
      `⚠️ Набор ${id} вот-вот начнётся или уже идёт, а в его Telegram-группе ещё другой набор. Новые ученики ждут приглашения.\n` +
        'Проверьте дату окончания у прошлого набора: бот убирает людей на следующее утро после неё.'
    );
  }
  return granted;
}
