import { TreePine } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { ManageCookiesLink } from '@/components/consent/manage-cookies-link';
import { getData } from '@/lib/data';
import { siteConfig } from '@/lib/config';
import { lt } from '@/lib/utils';
import type { Locale } from '@/lib/types';

export async function Footer() {
  const t = await getTranslations('footer');
  const tNav = await getTranslations('nav');
  const locale = (await getLocale()) as Locale;
  const courses = await getData().getCourses();

  return (
    <footer className="soft-dark soft-top surface-dark text-paper">
      <div className="container-content grid gap-10 pb-14 pt-20 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="flex items-center gap-2 font-display text-lg font-semibold">
            <TreePine className="h-5 w-5 rotate-180 text-glow" aria-hidden />
            Inverted Forest
          </p>
          <p className="mt-3 max-w-xs text-sm text-paper/70">{t('tagline')}</p>
        </div>

        <nav aria-label={t('coursesTitle')}>
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-glow">
            {t('coursesTitle')}
          </p>
          <ul className="space-y-0.5 text-sm sm:space-y-2">
            {courses.slice(0, 5).map((course) => (
              <li key={course.id}>
                <Link
                  href={`/courses/${course.slug}`}
                  className="inline-block py-1.5 text-paper/80 transition-colors hover:text-paper sm:py-0"
                >
                  {lt(course.title, locale)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label={t('schoolTitle')}>
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-glow">
            {t('schoolTitle')}
          </p>
          <ul className="space-y-0.5 text-sm sm:space-y-2">
            <li>
              <Link href="/about" className="inline-block py-1.5 text-paper/80 hover:text-paper sm:py-0">
                {tNav('about')}
              </Link>
            </li>
            <li>
              <Link href="/faq" className="inline-block py-1.5 text-paper/80 hover:text-paper sm:py-0">
                {tNav('faq')}
              </Link>
            </li>
            <li>
              <Link href="/contacts" className="inline-block py-1.5 text-paper/80 hover:text-paper sm:py-0">
                {tNav('contacts')}
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-label={t('legalTitle')}>
          <p className="mb-3 text-sm font-semibold uppercase tracking-wider text-glow">
            {t('legalTitle')}
          </p>
          <ul className="space-y-0.5 text-sm sm:space-y-2">
            <li>
              <Link href="/privacy" prefetch={false} className="inline-block py-1.5 text-paper/80 hover:text-paper sm:py-0">
                {t('privacy')}
              </Link>
            </li>
            <li>
              <Link href="/terms" prefetch={false} className="inline-block py-1.5 text-paper/80 hover:text-paper sm:py-0">
                {t('terms')}
              </Link>
            </li>
            <li>
              <ManageCookiesLink />
            </li>
            <li>
              <a
                href={`mailto:${siteConfig.contactEmail}`}
                className="inline-block py-1.5 text-paper/80 hover:text-paper sm:py-0"
              >
                {siteConfig.contactEmail}
              </a>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-paper/10">
        <div className="container-content py-6 text-sm text-paper/60 max-sm:pr-24">
          {t('copyright', { year: new Date().getFullYear() })}
        </div>
      </div>
    </footer>
  );
}
