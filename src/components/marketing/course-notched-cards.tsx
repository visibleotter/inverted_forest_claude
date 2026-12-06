import { ArrowRight } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { buttonVariants } from '@/components/ui/button';
import { NotchedCard } from '@/components/ui/notched-card';
import type { Course, Locale } from '@/lib/types';
import { cn, lt } from '@/lib/utils';

/**
 * The home page's courses: a notched card per course, with "Записаться"
 * (straight to choosing a group and paying) and "Подробнее" (the course
 * page) under the one-sentence description.
 */
export async function CourseNotchedCards({ courses }: { courses: Course[] }) {
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations('courses');

  return (
    /*
      On phones a lane rather than a stack: each card takes most of the
      width and the next one shows at the edge, so the thumb knows there
      is more and swipes. From the small breakpoint up, a grid.
    */
    <ul className="scrollbar-none -mx-5 flex snap-x snap-mandatory scroll-px-5 gap-5 overflow-x-auto px-5 pb-2 sm:mx-0 sm:grid sm:snap-none sm:grid-cols-2 sm:gap-x-6 sm:gap-y-12 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-3 lg:gap-x-8">
      {courses.map((course) => {
        const title = lt(course.title, locale);
        const href = `/courses/${course.slug}`;
        return (
          <li key={course.id} className="flex w-[82%] shrink-0 snap-start sm:w-auto">
            <NotchedCard
              className="w-full"
              href={href}
              title={title}
              description={lt(course.shortDescription, locale)}
              image={course.imageUrl ?? ''}
              badge={t(`category.${course.category}`)}
              openLabel={`${t('more')}: ${title}`}
              actions={
                <>
                  <Link
                    href={`${href}/enroll`}
                    className={cn(buttonVariants({ variant: 'accent', size: 'sm' }))}
                  >
                    {t('enroll')}
                    <ArrowRight className="h-4 w-4" aria-hidden />
                  </Link>
                  <Link
                    href={href}
                    className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'rounded-full')}
                  >
                    {t('more')}
                  </Link>
                </>
              }
            />
          </li>
        );
      })}
    </ul>
  );
}
