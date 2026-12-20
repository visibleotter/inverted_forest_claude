import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { AdminTable } from '@/components/admin/admin-table';
import { EnrollmentActions } from '@/components/admin/enrollment-actions';
import { OrphanResolve } from '@/components/admin/orphan-resolve';
import { StatusBadge } from '@/components/admin/status-badge';
import { StudentBotLink } from '@/components/admin/student-bot-link';
import { getData } from '@/lib/data';
import { getBotUsername } from '@/lib/telegram/client';
import type { Locale } from '@/lib/types';
import { lt, weekdayName } from '@/lib/utils';

/**
 * Enrollments, not students.
 *
 * The unit of work here is one person in one group: a parent with two
 * children has one email and two enrollments, and every action on this
 * page — grant, revoke, cancel — applies to an enrollment, never to a
 * person. Listing people instead would make those two children a single
 * ambiguous row.
 */
export default async function AdminEnrollmentsPage({
  params: { locale }
}: {
  params: { locale: string };
}) {
  setRequestLocale(locale);
  const l = (await getLocale()) as Locale;
  const t = await getTranslations('admin');
  const data = getData();
  const [enrollments, orphans, groups, courses, bot] = await Promise.all([
    data.getEnrollments(),
    data.getOrphanPayments(),
    data.getAllGroups(),
    data.getCourses(),
    getBotUsername()
  ]);

  const botLink = (enrollmentId: string) =>
    bot ? `https://t.me/${bot}?start=${enrollmentId}` : null;

  // Where an unmatched payment can go: any enrollment not already closed.
  const attachable = enrollments
    .filter((row) => row.status !== 'cancelled' && row.status !== 'refunded')
    .map((row) => ({
      id: row.id,
      email: row.email.toLowerCase(),
      label: `${row.studentName} · ${row.email} · ${row.groupId} · ${t(`status.${row.status}` as 'status.active')}`
    }));

  // A move is only ever to another slot of the same course: a different
  // course is a different price and a different subscription, which is a
  // refund and a new registration, not a move.
  const moveTargetsFor = (courseId: string, groupId: string) =>
    groups
      .filter(
        (group) =>
          group.courseId === courseId &&
          group.id !== groupId &&
          group.status === 'enrolling'
      )
      .map((group) => ({
        id: group.id,
        label: `${group.id} · ${weekdayName(group.weekday, l)} ${group.time}`
      }));

  const dateFormat = (value: string | null) =>
    value ? new Date(value).toLocaleDateString(l === 'ru' ? 'ru-RU' : 'en-US') : '—';

  return (
    <div className="space-y-10">
      <div>
        <h1 className="mb-6 text-2xl font-semibold">{t('enrollments.title')}</h1>
        <AdminTable
          headers={[
            t('table.name'),
            t('enrollments.participant'),
            t('table.email'),
            t('table.course'),
            t('table.group'),
            t('table.status'),
            t('enrollments.plan'),
            t('enrollments.paidThrough'),
            t('enrollments.access'),
            t('actions.title')
          ]}
          rows={enrollments.map((row) => [
            <div key="n">
              <p className="font-medium">{row.studentName}</p>
              <Link
                href={`/admin/students/${row.studentId}`}
                className="text-xs text-accent hover:underline"
              >
                {t('actions.editContacts')}
              </Link>
            </div>,
            row.participantName ?? '—',
            <div key="e" className="text-xs">
              <p>{row.email}</p>
              {/* How to reach someone whose registration came in without a
                  payment link — and whose invite later goes astray. */}
              {row.telegramContact && (
                <p className="mt-0.5 text-muted-foreground">
                  TG {row.telegramContact}
                </p>
              )}
              {row.phone && (
                <p className="mt-0.5 text-muted-foreground">{row.phone}</p>
              )}
            </div>,
            lt(row.courseTitle, l),
            <code key="g" className="text-xs">
              {row.groupId}
            </code>,
            <StatusBadge key="s" status={row.status} />,
            row.plan === 'monthly'
              ? t('enrollments.planMonthly')
              : row.plan === 'subscription'
                ? t('enrollments.planSubscription')
                : t('enrollments.planFull'),
            dateFormat(row.paidThrough),
            <div key="a" className="md:min-w-[11rem]">
              <StatusBadge status={row.telegramAccessStatus} />
              <StudentBotLink
                href={
                  ['active', 'past_due', 'completed'].includes(row.status)
                    ? botLink(row.id)
                    : null
                }
                started={row.botStarted}
              />
            </div>,
            <EnrollmentActions
              key="act"
              enrollmentId={row.id}
              telegramAccessStatus={row.telegramAccessStatus}
              plan={row.plan}
              subscriptionCancellable={
                row.status === 'active' || row.status === 'past_due'
              }
              moveTargets={moveTargetsFor(row.courseId, row.groupId)}
              defaultAmount={
                courses.find((c) => c.id === row.courseId)?.monthlyPrice ?? 0
              }
              currency={
                courses.find((c) => c.id === row.courseId)?.currency ?? 'ILS'
              }
            />
          ])}
        />
      </div>

      <div>
        <h2 className="mb-2 text-lg font-semibold">
          {t('enrollments.orphansTitle')}
        </h2>
        <p className="mb-4 max-w-2xl text-sm text-muted-foreground">
          {t('enrollments.orphansIntro')}
        </p>
        {orphans.length === 0 ? (
          <p className="rounded-card border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
            {t('enrollments.orphansEmpty')}
          </p>
        ) : (
          <AdminTable
            headers={[
              t('table.date'),
              'order_id',
              t('table.amount'),
              t('table.email'),
              t('actions.title')
            ]}
            rows={orphans.map((row) => [
              dateFormat(row.createdAt),
              <code key="o" className="text-xs">
                {row.orderId ?? '—'}
              </code>,
              row.amount === null
                ? '—'
                : `${row.amount} ${row.currency ?? ''}`.trim(),
              row.clientEmail ?? '—',
              <OrphanResolve
                key="r"
                orphanId={row.id}
                options={attachable.map(({ id, label }) => ({ id, label }))}
                suggested={
                  attachable.find(
                    (option) => option.email === row.clientEmail?.toLowerCase()
                  )?.id ?? null
                }
              />
            ])}
          />
        )}
      </div>
    </div>
  );
}
