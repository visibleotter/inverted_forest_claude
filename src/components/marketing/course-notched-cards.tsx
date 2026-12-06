import { ArrowRight } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { NotchedCard } from '@/components/ui/notched-card';
import type { Course, Locale } from '@/lib/types';
import { cn, lt } from '@/lib/utils';

// Not buttonVariants: its `transition-colors` utility would override the
// transitions .btn-lift and .btn-rise (globals.css) are made of.
const BUTTON =
  'inline-flex h-9 items-center justify-center gap-2 rounded-full px-4 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-background';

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
                  <Link href={`${href}/enroll`} className={cn(BUTTON, 'btn-pulse btn-lift font-semibold')}>
                    {t('enroll')}
                    <span className="arrow-swap" aria-hidden>
                      <ArrowRight />
                      <ArrowRight />
                    </span>
                  </Link>
                  <Link
                    href={href}
                    className={cn(
                      BUTTON,
                      'btn-rise border border-border font-medium text-foreground hover:border-fern hover:text-paper focus-visible:border-fern focus-visible:text-paper'
                    )}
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
