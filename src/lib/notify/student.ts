import { siteConfig } from '@/lib/config';
import { createSupabaseAdminClient } from '@/lib/supabase/server';
import { sendMessage } from '@/lib/telegram/client';
import { weekdayName } from '@/lib/utils';
import { isQuietHour, upcomingLesson } from './lesson-time';

/**
 * Messages from the bot to a student.
 *
 * Four of them, each sent at most once per enrollment and occasion:
 *
 *  * `lesson`        — an hour before each lesson, with the meeting link.
 *  * `past_due`      — a monthly charge did not go through.
 *  * `access_ending` — the subscription was cancelled; access ends soon.
 *  * `start_confirmed` — the group's start date is now real.
 *
 * Delivery needs the student to have pressed "Start" on the bot — Telegram
 * allows nothing else — which the page after payment asks them to do.
 * Nobody who skipped it is chased by other means; email covers them once
 * an email provider is configured.
 *
 * "At most once" is a row in `student_notifications` written *before* the
 * send. A failed send deletes the row again so the next run can retry.
 *
 * Nothing but lesson reminders goes out between 21:00 and 09:00 Israel
 * time: those messages are sent by sweeps that run again in the daytime,
 * so a quiet hour only delays them. A lesson reminder is tied to its
 * lesson and cannot wait, so at night it arrives silently instead.
 */

type Kind = 'lesson' | 'past_due' | 'access_ending' | 'start_confirmed';
type Locale = 'ru' | 'en';

export interface Recipient {
  enrollmentId: string;
  chatId: string;
  locale: Locale;
  courseTitle: string;
  group: {
    weekday: number;
    startTime: string;
    timezone: string;
    startDate: string;
    endDate: string | null;
    meetingUrl: string | null;
  };
}

/** The columns every notification needs, embedded in one read. */
export const RECIPIENT_SELECT =
  'id, status, paid_through, grace_until, subscription_status, telegram_chat_id, ' +
  'students(locale), courses(title), ' +
  'study_groups(id, weekday, start_time, timezone, start_date, start_date_confirmed, end_date, status, meeting_url)';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function toRecipient(row: any): Recipient | null {
  if (!row?.telegram_chat_id || !row.study_groups) return null;
  const locale: Locale = row.students?.locale === 'en' ? 'en' : 'ru';
  const title = row.courses?.title;
  const g = row.study_groups;
  return {
    enrollmentId: row.id,
    chatId: String(row.telegram_chat_id),
    locale,
    courseTitle:
      (typeof title === 'object' && title ? title[locale] ?? title.ru : title) ?? '',
    group: {
      weekday: g.weekday,
      startTime: g.start_time,
      timezone: g.timezone || 'Asia/Jerusalem',
      startDate: g.start_date,
      endDate: g.end_date ?? null,
      meetingUrl: g.meeting_url ?? null
    }
  };
}

async function sendOnce(
  to: Recipient,
  kind: Kind,
  key: string,
  text: string,
  options: { silent?: boolean } = {}
): Promise<boolean> {
  const db = createSupabaseAdminClient();
  const { error } = await db
    .from('student_notifications')
    .insert({ enrollment_id: to.enrollmentId, kind, key });
  // A conflict means it was already sent. Any other error — the table not
  // there yet, say — means we cannot promise "once", so we do not send.
  if (error) return false;

  try {
    await sendMessage(to.chatId, text, { disableNotification: options.silent });
    return true;
  } catch (failure) {
    console.warn(`[notify] ${kind} to ${to.enrollmentId} failed`, failure);
    await db
      .from('student_notifications')
      .delete()
      .eq('enrollment_id', to.enrollmentId)
      .eq('kind', kind)
      .eq('key', key);
    return false;
  }
}

/* ── Dates ──────────────────────────────────────────────────────────── */

function longDate(date: string, locale: Locale): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString(locale === 'en' ? 'en-GB' : 'ru-RU', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC'
  });
}

function zoneNote(timeZone: string, locale: Locale): string {
  if (timeZone !== 'Asia/Jerusalem') return '';
  return locale === 'en' ? ' (Israel time)' : ' (по времени Израиля)';
}

/* ── 1. An hour before each lesson ──────────────────────────────────── */

function lessonText(to: Recipient): string {
  const time = to.group.startTime;
  const link = to.group.meetingUrl;
  if (to.locale === 'en') {
    return (
      `In an hour, at ${time}${zoneNote(to.group.timezone, 'en')}, there is a lesson of «${to.courseTitle}».` +
      (link ? `\n\nJoin here: ${link}` : '\n\nThe link to join is in the group channel.')
    );
  }
  return (
    `Через час, в ${time}${zoneNote(to.group.timezone, 'ru')}, занятие курса «${to.courseTitle}».` +
    (link ? `\n\nСсылка на занятие: ${link}` : '\n\nСсылка на занятие — в канале группы.')
  );
}

/** Called every few minutes. Returns how many reminders went out. */
export async function sendLessonReminders(now = new Date()): Promise<number> {
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from('enrollments')
    .select(RECIPIENT_SELECT)
    .in('status', ['active', 'past_due'])
    .not('telegram_chat_id', 'is', null)
    .limit(1000);
  if (error) throw error;

  let sent = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const row of (data ?? []) as any[]) {
    const g = row.study_groups;
    // Placeholder dates are not lessons; a closed group has none left.
    if (!g?.start_date_confirmed || g.status === 'cancelled' || g.status === 'completed') continue;
    const to = toRecipient(row);
    if (!to) continue;
    const lesson = upcomingLesson(to.group, now);
    if (!lesson) continue;
    const silent = isQuietHour(now);
    if (await sendOnce(to, 'lesson', lesson.date, lessonText(to), { silent })) sent += 1;
  }
  return sent;
}

/* ── 2. A monthly charge did not go through ─────────────────────────── */

/**
 * Daily, after the sweep has marked missed charges. Everyone past due who
 * has not been told about this paid-through date is told now.
 */
export async function sendPastDueNotices(now = new Date()): Promise<number> {
  if (isQuietHour(now)) return 0;
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from('enrollments')
    .select(RECIPIENT_SELECT)
    .eq('status', 'past_due')
    .not('telegram_chat_id', 'is', null)
    .limit(500);
  if (error) throw error;

  let sent = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const row of (data ?? []) as any[]) {
    if (!row.paid_through || !row.grace_until) continue;
    if (await notifyPastDue(row, row.grace_until, row.subscription_status)) sent += 1;
  }
  return sent;
}

async function notifyPastDue(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  row: any,
  graceUntil: string,
  subscriptionState: string
): Promise<boolean> {
  const to = toRecipient(row);
  const paidThrough = row.paid_through as string;
  if (!to) return false;

  const until = longDate(graceUntil.slice(0, 10), to.locale);
  const contact = siteConfig.telegramUrl;
  const cancelled = subscriptionState === 'cancelled';

  const text =
    to.locale === 'en'
      ? cancelled
        ? `The paid period of «${to.courseTitle}» has ended. You keep access to the group channel until ${until}. To continue, write to us: ${contact}`
        : `The monthly payment for «${to.courseTitle}» did not go through. You keep access to the group channel until ${until}. Write to us and we will send a new payment link: ${contact}`
      : cancelled
        ? `Оплаченный период курса «${to.courseTitle}» закончился. Доступ к каналу группы сохранится до ${until}. Чтобы продолжить, напишите нам: ${contact}`
        : `Не получилось списать оплату за следующий месяц курса «${to.courseTitle}». Доступ к каналу группы сохранится до ${until}. Напишите нам — пришлём новую ссылку на оплату: ${contact}`;

  return sendOnce(to, 'past_due', paidThrough, text);
}

/* ── 3. A cancelled subscription is about to run out ────────────────── */

const ENDING_NOTICE_DAYS = 3;

/** Daily. Returns how many notices went out. */
export async function sendAccessEndingNotices(now = new Date()): Promise<number> {
  if (isQuietHour(now)) return 0;
  const today = now.toISOString().slice(0, 10);
  const soon = new Date(now.getTime() + ENDING_NOTICE_DAYS * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from('enrollments')
    .select(RECIPIENT_SELECT)
    .eq('status', 'active')
    .eq('subscription_status', 'cancelled')
    .gte('paid_through', today)
    .lte('paid_through', soon)
    .not('telegram_chat_id', 'is', null)
    .limit(500);
  if (error) throw error;

  let sent = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const row of (data ?? []) as any[]) {
    const to = toRecipient(row);
    if (!to) continue;
    const until = longDate(row.paid_through, to.locale);
    const contact = siteConfig.telegramUrl;
    const text =
      to.locale === 'en'
        ? `Your subscription to «${to.courseTitle}» is cancelled. You have access to the group channel until ${until}. If you would like to continue, write to us: ${contact}`
        : `Подписка на курс «${to.courseTitle}» отменена. Доступ к каналу группы сохранится до ${until}. Если захотите продолжить — напишите нам: ${contact}`;
    if (await sendOnce(to, 'access_ending', row.paid_through, text)) sent += 1;
  }
  return sent;
}

/* ── 4. The start date is confirmed ─────────────────────────────────── */

export async function notifyStartConfirmed(groupId: string, now = new Date()): Promise<number> {
  // At night this waits for the morning sweep, sendStartNotices.
  if (isQuietHour(now)) return 0;
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from('enrollments')
    .select(RECIPIENT_SELECT)
    .eq('group_id', groupId)
    .in('status', ['active', 'past_due'])
    .not('telegram_chat_id', 'is', null)
    .limit(500);
  if (error) throw error;

  let sent = 0;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  for (const row of (data ?? []) as any[]) {
    const to = toRecipient(row);
    if (!to) continue;
    const g = to.group;
    const day = weekdayName(g.weekday, to.locale);
    const zone = zoneNote(g.timezone, to.locale);
    const text =
      to.locale === 'en'
        ? `The start date is confirmed: «${to.courseTitle}» begins on ${longDate(g.startDate, 'en')}. Lessons are every ${day} at ${g.startTime}${zone}. I will remind you an hour before each one.`
        : `Дата старта подтверждена: курс «${to.courseTitle}» начинается ${longDate(g.startDate, 'ru')}. Занятия — каждую неделю, ${day}, в ${g.startTime}${zone}. Я напомню за час до каждого занятия.`;
    if (await sendOnce(to, 'start_confirmed', g.startDate, text)) sent += 1;
  }
  return sent;
}

/**
 * Daily: groups whose confirmed start is still ahead. Catches a date
 * confirmed at night, and a student who paid after it was confirmed.
 */
export async function sendStartNotices(now = new Date()): Promise<number> {
  if (isQuietHour(now)) return 0;
  const db = createSupabaseAdminClient();
  const { data, error } = await db
    .from('study_groups')
    .select('id')
    .eq('start_date_confirmed', true)
    .gte('start_date', now.toISOString().slice(0, 10))
    .not('status', 'in', '(cancelled,completed)');
  if (error) throw error;

  let sent = 0;
  for (const group of data ?? []) sent += await notifyStartConfirmed(group.id as string, now);
  return sent;
}
