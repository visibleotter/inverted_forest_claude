import { ArrowLeft } from 'lucide-react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FULL_PAYMENT_DISCOUNT_PERCENT } from '@/lib/pricing';
import { Link } from '@/i18n/navigation';
import { FadeIn } from '@/components/ui/fade-in';
import { ScheduleSlots } from '@/components/marketing/schedule-slots';
import { getData } from '@/lib/data';
import type { Locale } from '@/lib/types';
import { formatPrice, lt } from '@/lib/utils';

/**
 * Enrolment, step one: choose a group.
 *
 * Every "Enrol" button lands here — the course cards, the course page's
 * hero and its travelling price card — so the path to paying is the same
 * three steps from anywhere: a group, a short form, the payment page. It
 * used to be a jump down the course page to its schedule, which read as
 * the page lurching rather than as a step forward.
 */

interface Props {
  params: { locale: string; slug: string };
}

export async function generateMetadata({
  params: { locale, slug }
}: Props): Promise<Metadata> {
  const course = await getData().getCourseBySlug(slug);
  if (!course) return {};
  const t = await getTranslations({ locale, namespace: 'course' });
  return {
    title: t('enrollTitle', { title: lt(course.title, locale as Locale) }),
    robots: { index: false }
  };
}

export default async function EnrollPage({ params: { locale, slug } }: Props) {
  setRequestLocale(locale);
  const l = locale as Locale;
  const data = getData();

  const course = await data.getCourseBySlug(slug);
  if (!course || course.status !== 'published') notFound();

  const [groups, t, tCourses, tRegister] = await Promise.all([
    data.getGroupsForCourse(course.id),
    getTranslations('course'),
    getTranslations('courses'),
    getTranslations('register')
  ]);

  return (
    <div className="container-content py-14 sm:py-20">
      <Link
        href={`/courses/${course.slug}`}
        className="-my-2 mb-6 inline-flex items-center gap-1.5 py-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        {tRegister('backToCourse')}
      </Link>

      <FadeIn className="mb-10 max-w-2xl">
        <h1 className="text-balance text-4xl font-semibold">
          {t('enrollTitle', { title: lt(course.title, l) })}
        </h1>
        <p className="mt-3 text-muted-foreground sm:text-lg">{t('enrollSubtitle')}</p>
      </FadeIn>

      <FadeIn>
        <ScheduleSlots groups={groups} />
      </FadeIn>

      <p className="mt-8 text-sm text-muted-foreground">
        {t('pricingNote', {
          months: tCourses('months', { count: course.durationMonths })
        })}{' '}
        <span className="font-semibold text-foreground">
          {formatPrice(course.monthlyPrice, course.currency, l)}
        </span>{' '}
        {tCourses('perMonth')}.{' '}
        {t('fullDiscount', { percent: FULL_PAYMENT_DISCOUNT_PERCENT })}.
      </p>
    </div>
  );
}
