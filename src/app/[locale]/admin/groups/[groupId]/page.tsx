import { notFound } from 'next/navigation';
import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { GroupForm } from '@/components/admin/group-form';
import { nextGroupId, nextSlug, nextWeekdayAfter } from '@/lib/cohorts';
import { getData } from '@/lib/data';
import type { Locale, StudyGroup } from '@/lib/types';
import { lt } from '@/lib/utils';

/**
 * `/admin/groups/new` creates; `/admin/groups/group_101` edits.
 *
 * One route rather than two, because the form is the same form — the only
 * difference is whether the id field is writable.
 *
 * `/admin/groups/new?from=group_101` is the next intake in the same slot:
 * course, audience, time and size are copied, while everything that belongs
 * to one set of students (id, dates, meeting link, seats) is not. The
 * Telegram group comes along; a channel does not, because newcomers would
 * read everything the previous intake was sent.
 */
function nextIntake(from: StudyGroup, all: StudyGroup[]): StudyGroup {
  const today = new Date().toISOString().slice(0, 10);
  const after = from.endDate && from.endDate > today ? from.endDate : today;
  return {
    ...from,
    id: nextGroupId(all.map((g) => g.id)),
    slug: nextSlug(
      from.slug,
      all.map((g) => g.slug)
    ),
    startDate: nextWeekdayAfter(after, from.weekday),
    startDateConfirmed: false,
    endDate: null,
    seatsTaken: 0,
    seatsHeld: 0,
    paymentUrl: null,
    telegramChannelId: from.telegramChatType === 'supergroup' ? from.telegramChannelId : null,
    telegramChatType: 'supergroup',
    meetingUrl: null,
    status: 'enrolling'
  };
}

export default async function AdminGroupEditPage({
  params: { locale, groupId },
  searchParams
}: {
  params: { locale: string; groupId: string };
  searchParams: { from?: string };
}) {
  setRequestLocale(locale);
  const l = (await getLocale()) as Locale;
  const t = await getTranslations('admin.groupForm');
  const data = getData();

  const isNew = groupId === 'new';
  const [existing, courses, all] = await Promise.all([
    isNew ? Promise.resolve(null) : data.getGroupById(groupId),
    data.getCourses(),
    isNew ? data.getAllGroups() : Promise.resolve([])
  ]);

  if (!isNew && !existing) notFound();

  const source = isNew ? (all.find((g) => g.id === searchParams.from) ?? null) : null;
  const group = existing ?? (source ? nextIntake(source, all) : null);

  // Resolved here: a function cannot be handed to a client component, and
  // the bilingual title record has no business crossing that boundary.
  const courseOptions = courses.map((course) => ({
    id: course.id,
    label: lt(course.title, l)
  }));
  // A group of a hidden course: without its own course in the list the
  // select would fall to the first one, and saving would move the group.
  if (group && !courseOptions.some((course) => course.id === group.courseId)) {
    const hidden = await data.getCourseById(group.courseId);
    courseOptions.unshift({
      id: group.courseId,
      label: hidden ? lt(hidden.title, l) : group.courseId
    });
  }

  return (
    <div>
      <h1 className="mb-1 text-2xl font-semibold">
        {source ? t('nextIntake') : isNew ? t('new') : t('edit')}
      </h1>
      {source && (
        <p className="mb-6 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {t('nextIntakeIntro', { group: source.id })}
        </p>
      )}
      {existing && group && (
        <p className="mb-6 font-mono text-sm text-muted-foreground">
          {group.id}
        </p>
      )}
      <div className={group ? '' : 'mt-6'}>
        <GroupForm group={group} isNew={isNew} courses={courseOptions} />
      </div>
    </div>
  );
}
