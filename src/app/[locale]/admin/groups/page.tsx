import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { AdminTable } from '@/components/admin/admin-table';
import { buttonVariants } from '@/components/ui/button';
import { StatusBadge } from '@/components/admin/status-badge';
import { slotClashes } from '@/lib/cohorts';
import { getData } from '@/lib/data';
import type { Locale, StudyGroup } from '@/lib/types';
import { formatDate, lt, weekdayName } from '@/lib/utils';

export default async function AdminGroupsPage({
  params: { locale }
}: {
  params: { locale: string };
}) {
  setRequestLocale(locale);
  const l = (await getLocale()) as Locale;
  const t = await getTranslations('admin');
  const tCourses = await getTranslations('courses');
  const data = getData();
  const [groups, courses] = await Promise.all([
    data.getAllGroups(),
    data.getCourses()
  ]);

  // Hidden courses take no registrations, so they compete for no slot.
  const onSale = groups.filter((g) => courses.some((c) => c.id === g.courseId));
  const isClosed = (g: StudyGroup) => g.status === 'completed' || g.status === 'cancelled';
  const current = groups.filter((g) => !isClosed(g));
  const past = groups.filter(isClosed).reverse();

  const headers = [
    'ID',
    t('table.course'),
    t('table.schedule'),
    t('groupForm.dates'),
    t('table.capacity'),
    t('table.status'),
    t('actions.title')
  ];

  const row = (group: StudyGroup) => {
    const course = courses.find((c) => c.id === group.courseId);
    const clashes = course ? slotClashes(group, onSale) : [];
    return [
      <Link
        key="id"
        href={`/admin/groups/${group.id}`}
        className="font-mono text-xs font-semibold text-accent hover:underline"
      >
        {group.id}
      </Link>,
      <div key="course">
        <p>{course ? lt(course.title, l) : group.courseId}</p>
        <p className="text-xs text-muted-foreground">{tCourses(`ageGroup.${group.audience}`)}</p>
      </div>,
      <div key="sch">
        <p className="capitalize">
          {weekdayName(group.weekday, l)} {group.time}
        </p>
        {clashes.map((clash) => (
          <p
            key={clash.id}
            className={
              clash.kind === 'overlap'
                ? 'mt-1 text-xs font-semibold text-foreground'
                : 'mt-1 text-xs text-muted-foreground'
            }
          >
            {clash.kind === 'overlap' && '⚠️ '}
            {clash.kind === 'occupied' && clash.until
              ? t('groupForm.clash.occupiedUntil', {
                  group: clash.id,
                  date: formatDate(clash.until, l)
                })
              : t(`groupForm.clash.${clash.kind}`, { group: clash.id })}
          </p>
        ))}
      </div>,
      <div key="dates">
        {group.startDateConfirmed || group.status === 'in_progress' ? (
          <>
            <p>{formatDate(group.startDate, l)}</p>
            <p className="text-xs text-muted-foreground">
              {group.endDate
                ? t('groupForm.until', { date: formatDate(group.endDate, l) })
                : t('groupForm.noEnd')}
            </p>
          </>
        ) : (
          <p className="text-muted-foreground">{t('groupForm.undated')}</p>
        )}
      </div>,
      `${group.seatsTaken}/${group.capacity}`,
      <StatusBadge key="s" status={group.status} />,
      <div key="edit" className="flex flex-wrap gap-2 whitespace-nowrap md:flex-col md:items-start">
        <Link
          href={`/admin/groups/${group.id}`}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          {t('actions.edit')}
        </Link>
        <Link
          href={`/admin/groups/new?from=${group.id}`}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
        >
          {t('groupForm.nextIntake')}
        </Link>
      </div>
    ];
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">{t('nav.groups')}</h1>
        <Link
          href="/admin/groups/new"
          className={buttonVariants({ variant: 'accent' })}
        >
          {t('groupForm.new')}
        </Link>
      </div>
      <p className="mb-6 max-w-2xl text-sm leading-relaxed text-muted-foreground">
        {t('groupForm.listIntro')}{' '}
        <Link href="/admin/guide#intakes" className="text-accent hover:underline">
          {t('groupForm.guideLink')}
        </Link>
      </p>
      <AdminTable headers={headers} rows={current.map(row)} />
      {past.length > 0 && (
        <details className="mt-8">
          <summary className="cursor-pointer text-lg font-semibold">
            {t('groupForm.past', { count: past.length })}
          </summary>
          <div className="mt-4">
            <AdminTable headers={headers} rows={past.map(row)} />
          </div>
        </details>
      )}
    </div>
  );
}
