import {
  ArrowLeft,
  Check,
  CircleDollarSign,
  MessagesSquare,
  Send,
  Users,
  Video
} from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FULL_PAYMENT_DISCOUNT_PERCENT } from '@/lib/pricing';
import { Link } from '@/i18n/navigation';
import { AccordionItem } from '@/components/ui/accordion';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FadeIn } from '@/components/ui/fade-in';
import { AudioFragments } from '@/components/marketing/audio-fragments';
import { IlluminatedInitial } from '@/components/marketing/illuminated-initial';
import { ScheduleSlots } from '@/components/marketing/schedule-slots';
import { StickyBlocks } from '@/components/ui/sticky-blocks';
import { siteConfig } from '@/lib/config';
import { getData } from '@/lib/data';
import type { Locale } from '@/lib/types';
import { formatPrice, lt } from '@/lib/utils';

/**
 * A section inside the course page's reading column: the same rhythm and
 * heading as the site's full-width sections, without their own container,
 * so it can sit beside the travelling price card.
 */
function Block({
  id,
  title,
  subtitle,
  children
}: {
  id?: string;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-20 py-16 sm:py-20">
      <div className="mb-10 max-w-2xl">
        <h2 className="text-balance text-3xl font-semibold sm:text-4xl">{title}</h2>
        {subtitle && (
          <p className="mt-4 text-base text-muted-foreground sm:text-lg">{subtitle}</p>
        )}
      </div>
      {children}
    </section>
  );
}

/** Where to look in the cover for blocks without a picture of their own. */
const COVER_DETAILS = ['50% 50%', '12% 35%', '88% 60%', '30% 85%', '72% 15%', '50% 100%'];

interface Props {
  params: { locale: string; slug: string };
}

export async function generateMetadata({
  params: { locale, slug }
}: Props): Promise<Metadata> {
  const course = await getData().getCourseBySlug(slug);
  if (!course) return {};
  const l = locale as Locale;
  return {
    title: lt(course.title, l),
    description: lt(course.shortDescription, l),
    alternates: {
      canonical: `/${locale}/courses/${slug}`,
      languages: { ru: `/ru/courses/${slug}`, en: `/en/courses/${slug}` }
    },
    openGraph: {
      title: lt(course.title, l),
      description: lt(course.shortDescription, l),
      images: course.imageUrl ? [course.imageUrl] : undefined
    }
  };
}

export default async function CoursePage({ params: { locale, slug } }: Props) {
  setRequestLocale(locale);
  const l = locale as Locale;
  const data = getData();

  const course = await data.getCourseBySlug(slug);
  if (!course || course.status !== 'published') notFound();

  const [teacher, groups, t, tCourses] = await Promise.all([
    data.getTeacherById(course.teacherId),
    data.getGroupsForCourse(course.id),
    getTranslations('course'),
    getTranslations('courses')
  ]);

  // The largest group on offer, for the price card's "up to N".
  // The description opens with an illuminated initial when it starts with
  // a letter; a quote mark or a digit is left as it is.
  const description = lt(course.description, l);
  const first = description.charAt(0);
  // A letter is anything with case — Cyrillic and Latin alike.
  const initial = first && first.toLowerCase() !== first.toUpperCase() ? first : null;

  const capacity = groups.length
    ? Math.max(...groups.map((group) => group.capacity))
    : null;

  const format = [
    { icon: Video, text: t('format1') },
    { icon: MessagesSquare, text: t('format2') },
    { icon: Users, text: t('format3') },
    { icon: CircleDollarSign, text: t('format4') }
  ];

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Course',
    name: lt(course.title, l),
    description: lt(course.shortDescription, l),
    inLanguage: locale,
    provider: {
      '@type': 'Organization',
      name: siteConfig.name,
      url: siteConfig.url
    },
    offers: {
      '@type': 'Offer',
      price: course.monthlyPrice,
      priceCurrency: course.currency,
      category: 'Subscription'
    }
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Hero */}
      <section className="soft-dark soft-top soft-bottom surface-dark text-paper">
        <div className="container-content grid items-center gap-10 pb-20 pt-16 sm:pb-24 sm:pt-20 lg:grid-cols-2">
          <FadeIn>
            <Link
              href="/courses"
              className="-my-2 mb-4 inline-flex items-center gap-1.5 py-2 text-sm text-paper/70 transition-colors hover:text-paper"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              {t('backToCourses')}
            </Link>
            <div className="mb-4 flex flex-wrap gap-2">
              <Badge variant="accent">
                {tCourses(`category.${course.category}`)}
              </Badge>
              <Badge className="bg-paper/10 text-paper/90">
                {tCourses(`difficulty.${course.difficulty}`)}
              </Badge>
              {course.ageGroups.map((age) => (
                <Badge key={age} className="bg-paper/10 text-paper/90">
                  {tCourses(`ageGroup.${age}`)}
                </Badge>
              ))}
            </div>
            <h1 className="text-balance text-4xl font-semibold sm:text-5xl">
              {lt(course.title, l)}
            </h1>
            <p className="mt-4 text-lg leading-relaxed text-paper/80">
              {lt(course.shortDescription, l)}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <Link
                href={`/courses/${course.slug}/enroll`}
                className={buttonVariants({ variant: 'accent', size: 'lg' })}
              >
                {t('registerCta')}
              </Link>
              <p className="text-paper/80">
                <span className="font-display text-2xl font-semibold text-paper">
                  {formatPrice(course.monthlyPrice, course.currency, l)}
                </span>{' '}
                {tCourses('perMonth')} ·{' '}
                {tCourses('months', { count: course.durationMonths })}
              </p>
            </div>
          </FadeIn>
          {course.imageUrl && (
            <FadeIn delay={0.15}>
              <div className="relative aspect-[4/3] overflow-hidden rounded-card shadow-2xl">
                <Image
                  src={course.imageUrl}
                  alt={lt(course.title, l)}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  className="object-cover"
                />
              </div>
            </FadeIn>
          )}
        </div>
      </section>

      {/*
        Two columns from here down: the reading on the left, and on wide
        screens a price card on the right that travels with it — so the
        price and the way to a group are never more than a glance away,
        however deep into the programme someone has read.
      */}
      <div className="container-content grid gap-x-12 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {/* Description + outcomes */}
          <Block title={t('aboutTitle')}>
            <FadeIn>
              {/* An illuminated initial, as in a manuscript. The drawn
                  letter is decoration; the real one stays in the text
                  (visually hidden) so the first word reads whole. */}
              <p className="text-lg leading-relaxed text-muted-foreground after:clear-both after:block after:content-['']">
                {initial ? (
                  <>
                    <IlluminatedInitial letter={initial} />
                    <span className="sr-only">{initial}</span>
                    {description.slice(initial.length)}
                  </>
                ) : (
                  description
                )}
              </p>

              <h3 className="mt-10 text-xl font-semibold">{t('outcomesTitle')}</h3>
              <ul className="mt-4 space-y-3">
                {course.outcomes[l].map((item) => (
                  <li key={item} className="flex items-start gap-3">
                    <Check className="mt-1 h-4 w-4 shrink-0 text-accent" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </FadeIn>

            <FadeIn delay={0.1} className="mt-10">
              <Card>
                <CardContent className="grid gap-8 md:grid-cols-2">
                  <div>
                    <h3 className="text-lg font-semibold">{t('audienceTitle')}</h3>
                    <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
                      {course.audience[l].map((item) => (
                        <li key={item} className="flex items-start gap-3">
                          <Users className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold">{t('formatTitle')}</h3>
                    <ul className="mt-4 space-y-3 text-sm text-muted-foreground">
                      {format.map((item) => (
                        <li key={item.text} className="flex items-start gap-3">
                          <item.icon className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
                          <span>{item.text}</span>
                        </li>
                      ))}
                    </ul>
                    {course.publicTelegramUrl && (
                      <a
                        href={course.publicTelegramUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-6 inline-flex items-center gap-2 text-sm font-medium text-accent hover:underline"
                      >
                        <Send className="h-4 w-4" aria-hidden />
                        {t('telegramPublic')}
                      </a>
                    )}
                  </div>
                </CardContent>
              </Card>
            </FadeIn>
          </Block>

          {/* Audio fragments */}
          {course.audio.length > 0 && (
            <Block id="listen" title={t('listenTitle')} subtitle={t('listenSubtitle')}>
              <FadeIn>
                <AudioFragments
                  clips={course.audio.map((clip) => ({
                    url: clip.url,
                    title: lt(clip.title, l),
                    durationSec: clip.durationSec
                  }))}
                  labels={{
                    play: t('listenPlay'),
                    pause: t('listenPause'),
                    seek: t('listenSeek')
                  }}
                />
              </FadeIn>
            </Block>
          )}

          {/* Schedule */}
          <Block id="schedule" title={t('scheduleTitle')} subtitle={t('scheduleSubtitle')}>
            <FadeIn>
              <ScheduleSlots groups={groups} />
            </FadeIn>
            <FadeIn className="mt-8">
              <p className="text-sm text-muted-foreground">
                {t('pricingNote', {
                  months: tCourses('months', { count: course.durationMonths })
                })}{' '}
                <span className="font-semibold text-foreground">
                  {formatPrice(course.monthlyPrice, course.currency, l)}
                </span>{' '}
                {tCourses('perMonth')}.{' '}
                {t('fullDiscount', { percent: FULL_PAYMENT_DISCOUNT_PERCENT })}.
              </p>
            </FadeIn>
          </Block>

        </div>

        {/* The travelling price card — wide screens only. */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 pb-16 pt-16 sm:pt-20">
            <Card>
              <CardContent className="space-y-5">
                <div>
                  <p className="text-sm text-muted-foreground">{t('pricingTitle')}</p>
                  <p className="mt-1">
                    <span className="font-display text-3xl font-semibold">
                      {formatPrice(course.monthlyPrice, course.currency, l)}
                    </span>{' '}
                    <span className="text-sm text-muted-foreground">{tCourses('perMonth')}</span>
                  </p>
                </div>
                <ul className="space-y-2 border-t border-border pt-4 text-sm text-muted-foreground">
                  <li>{tCourses('months', { count: course.durationMonths })}</li>
                  <li className="font-medium text-accent">
                    {t('fullDiscount', { percent: FULL_PAYMENT_DISCOUNT_PERCENT })}
                  </li>
                  {capacity && <li>{t('groupSizeShort', { capacity })}</li>}
                  <li>{t('onceAWeek')}</li>
                </ul>
                {/* Straight to the enrolment page — group, form, payment —
                    rather than a jump down this page to the schedule. */}
                <Link
                  href={`/courses/${course.slug}/enroll`}
                  className={buttonVariants({ variant: 'accent', className: 'w-full' })}
                >
                  {t('chooseGroup')}
                </Link>
                {course.audio.length > 0 && (
                  <a
                    href="#listen"
                    className="block text-center text-sm font-medium text-accent hover:underline"
                  >
                    {t('listenLink')}
                  </a>
                )}
              </CardContent>
            </Card>
          </div>
        </aside>
      </div>

      {/*
        The programme, full width: on wide screens a pinned walk through the
        blocks (StickyBlocks), one at a time beside its picture. On phones,
        and for screen readers everywhere, the plain list of cards.
      */}
      {course.curriculum.length > 0 && (
        <section className="scroll-mt-20 py-16 sm:py-20">
          <div className="container-content mb-10 max-w-2xl">
            <h2 className="text-balance text-3xl font-semibold sm:text-4xl">
              {t('curriculumTitle')}
            </h2>
          </div>
          <div className="container-content lg:sr-only">
            <div className="grid gap-6 sm:grid-cols-2">
              {course.curriculum.map((module, i) => (
                <FadeIn key={i} delay={i * 0.08}>
                  <Card className="h-full">
                    <CardContent>
                      <p className="text-xs font-semibold uppercase tracking-widest text-accent">
                        {t('moduleLabel', { number: i + 1 })}
                      </p>
                      <h3 className="mt-2 text-lg font-semibold">{lt(module.title, l)}</h3>
                      <ul className="mt-4 space-y-2.5 text-sm text-muted-foreground">
                        {module.topics[l].map((topic) => (
                          <li key={topic} className="flex items-start gap-2.5">
                            <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-accent" aria-hidden />
                            {topic}
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                </FadeIn>
              ))}
            </div>
          </div>
          <div className="hidden lg:block">
            <StickyBlocks
              items={course.curriculum.map((module, i) => ({
                label: t('moduleLabel', { number: i + 1 }),
                title: lt(module.title, l),
                topics: module.topics[l],
                // A block without its own picture shows a part of the
                // cover — a different part for each, so the wipe still
                // reveals something new.
                image: module.image || course.imageUrl || '/images/hero.webp',
                objectPosition: module.image
                  ? undefined
                  : COVER_DETAILS[i % COVER_DETAILS.length]
              }))}
            />
          </div>
        </section>
      )}

      <div className="container-content grid gap-x-12 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0">
          {/* Teacher — hidden while there is one; see siteConfig.showTeachers */}
          {siteConfig.showTeachers && teacher && (
            <Block title={t('teacherTitle')}>
              <FadeIn>
                <Card>
                  <CardContent className="sm:p-8">
                    <h3 className="text-2xl font-semibold">{lt(teacher.name, l)}</h3>
                    <p className="mt-1 text-sm font-medium text-accent">{lt(teacher.title, l)}</p>
                    <p className="mt-4 leading-relaxed text-muted-foreground">{lt(teacher.bio, l)}</p>
                  </CardContent>
                </Card>
              </FadeIn>
            </Block>
          )}

          {/* Course FAQ */}
          {course.faq.length > 0 && (
            <Block title={t('faqTitle')}>
              <FadeIn className="rounded-card border border-border bg-card px-6">
                {course.faq.map((item, i) => (
                  <AccordionItem
                    key={i}
                    question={lt(item.question, l)}
                    answer={lt(item.answer, l)}
                  />
                ))}
              </FadeIn>
            </Block>
          )}
        </div>
        {/* Keeps this column as wide as the one above it */}
        <div className="hidden lg:block" aria-hidden />
      </div>
    </>
  );
}
