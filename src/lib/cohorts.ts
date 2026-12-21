/**
 * The rules that keep one intake from mixing with the next.
 *
 * A row in study_groups is one intake: one set of students, one count of
 * seats, one pair of dates. The Telegram group may be shared with the
 * intakes before and after it; chat-handoff.ts keeps those apart. A slot — "Tuesday,
 * 20:00" — is not a row at all; it is what several intakes share, one
 * after another. When an intake ends its row stays as history and the next
 * one gets a row of its own.
 *
 * Everything here is pure and imports nothing from the app, so the tests
 * can load it directly. Dates are ISO strings, which compare correctly.
 */

export interface CohortLike {
  id: string;
  weekday: number;
  time: string;
  startDate: string;
  startDateConfirmed: boolean;
  endDate: string | null;
  status: string;
}

const DAY = 86_400_000;

function toUtc(date: string): number {
  return new Date(`${date}T00:00:00Z`).getTime();
}

function iso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** Same day of a later month, clamped: 31 January + 1 → 28 February. */
export function addMonthsClamped(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return iso(Date.UTC(y, m - 1 + months, Math.min(d, last)));
}

/** Its dates are a commitment: confirmed by the owner, or already running. */
export function hasStarted(group: Pick<CohortLike, 'startDateConfirmed' | 'status'>): boolean {
  return group.startDateConfirmed || group.status === 'in_progress';
}

/**
 * How far a student paying month by month is covered.
 *
 * Months run from the later of the group's start and the first payment. A
 * start that is not confirmed yet is a placeholder and does not count.
 */
export function coverageEnd(input: {
  startDate: string;
  confirmed: boolean;
  firstPaid: string;
  paidMonths: number;
}): string {
  const start =
    input.confirmed && input.startDate > input.firstPaid ? input.startDate : input.firstPaid;
  return addMonthsClamped(start, input.paidMonths);
}

/**
 * Coverage after the group's start date was confirmed or moved.
 *
 * Someone who paid in December for a group that begins in February has
 * paid for February, not for December. If the current date is what the old
 * start produced, it is replaced outright, in either direction, so a typo
 * in the date can be corrected. If it is anything else (an admin extended
 * it by hand), it is only ever moved later.
 */
export function shiftedCoverage(input: {
  current: string | null;
  before: { startDate: string; confirmed: boolean };
  after: { startDate: string; confirmed: boolean };
  firstPaid: string;
  paidMonths: number;
}): string {
  const { current, before, after, firstPaid, paidMonths } = input;
  const next = coverageEnd({ ...after, firstPaid, paidMonths });
  if (!current) return next;
  const expected = coverageEnd({ ...before, firstPaid, paidMonths });
  if (current === expected) return next;
  return next > current ? next : current;
}

/** The first `weekday` strictly after `date`. */
export function nextWeekdayAfter(date: string, weekday: number): string {
  const from = toUtc(date);
  const step = (weekday - new Date(from).getUTCDay() + 7) % 7 || 7;
  return iso(from + step * DAY);
}

/** group_101, group_109, group_117 → group_118. */
export function nextGroupId(ids: string[]): string {
  const numbers = ids
    .map((id) => /^group_(\d+)$/.exec(id)?.[1])
    .filter((n): n is string => Boolean(n))
    .map(Number);
  return `group_${Math.max(100, ...numbers) + 1}`;
}

/** mythology-tue-20 → mythology-tue-20-n2 → -n3; never one already used. */
export function nextSlug(slug: string, taken: string[]): string {
  const base = slug.replace(/-n\d+$/, '');
  let n = 2;
  while (taken.includes(`${base}-n${n}`)) n += 1;
  return `${base}-n${n}`;
}

export type SlotClash = {
  id: string;
  /**
   *  overlap  — both have real dates and they run at the same time
   *  occupied — the other one is running here; this one has no date yet
   *  sharing  — both are still gathering people for the same time
   */
  kind: 'overlap' | 'occupied' | 'sharing';
  until: string | null;
};

const OPEN = ['enrolling', 'full', 'in_progress'];

function minutes(time: string): number {
  const [h, m] = time.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

/** One ends strictly before the other begins. No end date is "never". */
export function datesApart(
  a: Pick<CohortLike, 'startDate' | 'endDate'>,
  b: Pick<CohortLike, 'startDate' | 'endDate'>
): boolean {
  return (
    (a.endDate !== null && a.endDate < b.startDate) ||
    (b.endDate !== null && b.endDate < a.startDate)
  );
}

/** Other open intakes, of any course, within an hour of this one's slot. */
export function slotClashes(group: CohortLike, all: CohortLike[]): SlotClash[] {
  if (!OPEN.includes(group.status)) return [];
  const clashes: SlotClash[] = [];

  for (const other of all) {
    if (other.id === group.id || !OPEN.includes(other.status)) continue;
    if (other.weekday !== group.weekday) continue;
    if (Math.abs(minutes(other.time) - minutes(group.time)) >= 60) continue;

    const mine = hasStarted(group);
    const theirs = hasStarted(other);
    if (mine && theirs) {
      if (!datesApart(group, other)) clashes.push({ id: other.id, kind: 'overlap', until: other.endDate });
    } else if (theirs) {
      clashes.push({ id: other.id, kind: 'occupied', until: other.endDate });
    } else if (!mine) {
      clashes.push({ id: other.id, kind: 'sharing', until: null });
    }
  }
  return clashes;
}
