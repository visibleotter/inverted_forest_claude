/**
 * When lessons happen, in the group's own time zone. No imports, so the
 * tests can load it directly.
 */

export interface LessonGroup {
  /** 0 = Sunday. */
  weekday: number;
  /** 'HH:MM', wall-clock time in `timezone`. */
  startTime: string;
  timezone: string;
  startDate: string;
  endDate: string | null;
}

/** The calendar date (YYYY-MM-DD) of an instant in a time zone. */
export function dateIn(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(instant);
}

/** The instant at which a wall-clock date and time occur in a time zone. */
export function zonedInstant(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    })
      .formatToParts(new Date(guess))
      .map((part) => [part.type, part.value])
  );
  const seen = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return new Date(guess - (seen - guess));
}

export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

/**
 * The lesson this group has later today, if any — "today" by the group's
 * own clock. Lessons are weekly on the group's weekday, from its start
 * date to its end date inclusive. A lesson that has already begun is not
 * returned: a reminder after the fact is noise.
 */
export function lessonToday(group: LessonGroup, now: Date): { date: string; at: Date } | null {
  const date = dateIn(now, group.timezone);
  if (weekdayOf(date) !== group.weekday) return null;
  if (date < group.startDate) return null;
  if (group.endDate && date > group.endDate) return null;
  const at = zonedInstant(date, group.startTime, group.timezone);
  return at > now ? { date, at } : null;
}

/** Messages to students go out only between these hours. */
export const QUIET_HOURS = { from: 21, until: 9, timeZone: 'Asia/Jerusalem' } as const;

/** True at night, by the clock in Israel: 21:00 to 09:00. */
export function isQuietHour(now: Date): boolean {
  const hour = Number(
    new Intl.DateTimeFormat('en-US', {
      timeZone: QUIET_HOURS.timeZone,
      hour: '2-digit',
      hourCycle: 'h23'
    }).format(now)
  );
  return hour >= QUIET_HOURS.from || hour < QUIET_HOURS.until;
}
