import { shiftedCoverage } from './cohorts';
import { lastPaidPeriod } from './payments/next-period';
import { createSupabaseFreshClient } from './supabase/server';

/**
 * Keeping a group's own numbers true after something about it changed.
 * The rules are in cohorts.ts; this is the part that touches the database.
 */

/** Everyone who holds a place: paid, late with a payment, or finished. */
const HOLDS_SEAT = ['active', 'past_due', 'completed'];

/**
 * Count the seats from the enrollments instead of adjusting a counter.
 *
 * The payment webhook adds one per new student, but a move, a refund, a
 * payment recorded by hand and a deleted record all change who is in the
 * group without passing through it, and the count drifted. Counting is
 * right whatever happened, and safe to repeat.
 *
 * `full` follows only when it was the count that made it full: a group the
 * owner closed by hand with places left stays closed.
 */
export async function recountSeats(groupIds: string[]): Promise<number> {
  const db = createSupabaseFreshClient();
  let changed = 0;

  for (const id of Array.from(new Set(groupIds))) {
    const [{ data: group }, { count, error }] = await Promise.all([
      db.from('study_groups').select('seats_taken, capacity, status').eq('id', id).maybeSingle(),
      db
        .from('enrollments')
        .select('id', { count: 'exact', head: true })
        .eq('group_id', id)
        .in('status', HOLDS_SEAT)
    ]);
    if (error) throw error;
    if (!group || count === null) continue;

    const seats = Math.min(count, group.capacity as number);
    const wasFull = (group.seats_taken as number) >= (group.capacity as number);
    const isFull = seats >= (group.capacity as number);
    let status = group.status as string;
    if (status === 'enrolling' && isFull) status = 'full';
    if (status === 'full' && wasFull && !isFull) status = 'enrolling';

    if (seats === group.seats_taken && status === group.status) continue;
    const { error: updateError } = await db
      .from('study_groups')
      .update({ seats_taken: seats, status })
      .eq('id', id);
    if (updateError) throw updateError;
    changed += 1;
  }
  return changed;
}

/**
 * The group's start date was confirmed or moved: move the paid period of
 * everyone paying month by month with it. Without this a student who paid
 * while the group was still filling would be asked for month two, and then
 * removed from the channel, before the first lesson.
 *
 * Subscriptions are left alone: Allpay charges those on its own calendar,
 * from the first payment, whatever date is written here.
 */
export async function realignCoverage(
  groupId: string,
  before: { startDate: string; confirmed: boolean },
  after: { startDate: string; confirmed: boolean },
  /** Only this student, just moved in from another intake. */
  enrollmentId?: string
): Promise<number> {
  const db = createSupabaseFreshClient();
  let query = db
    .from('enrollments')
    .select('id, status, paid_through')
    .eq('group_id', groupId)
    .eq('plan', 'monthly')
    .in('status', ['active', 'past_due']);
  if (enrollmentId) query = query.eq('id', enrollmentId);
  const { data, error } = await query;
  if (error) throw error;

  const today = new Date().toISOString().slice(0, 10);
  let moved = 0;

  for (const row of data ?? []) {
    const id = row.id as string;
    const { data: payments } = await db
      .from('payments')
      .select('created_at')
      .eq('enrollment_id', id)
      .eq('status', 'succeeded')
      .order('created_at', { ascending: true });
    if (!payments?.length) continue;

    // Payments attached by hand may carry no month number.
    const paidMonths = (await lastPaidPeriod(id)) || payments.length;
    const next = shiftedCoverage({
      current: (row.paid_through as string | null) ?? null,
      before,
      after,
      firstPaid: (payments[0]!.created_at as string).slice(0, 10),
      paidMonths
    });
    if (next === row.paid_through) continue;

    const covered = row.status === 'past_due' && next >= today;
    await db
      .from('enrollments')
      .update({
        paid_through: next,
        ...(covered ? { status: 'active', grace_until: null } : {})
      })
      .eq('id', id);
    moved += 1;
  }
  return moved;
}
