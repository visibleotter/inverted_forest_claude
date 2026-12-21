import {
  BookOpenText,
  CalendarCheck,
  CreditCard,
  MessagesSquare,
  Send,
  Sparkles,
  Users,
  Video
} from 'lucide-react';
import type { Metadata } from 'next';
import Image from 'next/image';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { SplitFaq } from '@/components/ui/split-faq';
import { buttonVariants } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FadeIn } from '@/components/ui/fade-in';
import { RichText } from '@/components/ui/rich-text';
import { Section } from '@/components/ui/section';
import { CourseNotchedCards } from '@/components/marketing/course-notched-cards';
import { ManifestoCard } from '@/components/marketing/manifesto-card';
import { SmoothScrollHero } from '@/components/ui/smooth-scroll-hero';
// import { NewsletterForm } from '@/components/marketing/newsletter-form';
import { FAQ_IMAGES, visibleFaq, type FaqItem } from '@/lib/content/faq';
import { getData } from '@/lib/data';
import { carryAlign } from '@/lib/rich-text';
import { splitInTwo } from '@/lib/split-text';
import { cn } from '@/lib/utils';

export async function generateMetadata({
  params: { locale }
}: {
  params: { locale: string };
}): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'meta' });
  return {
    title: { absolute: t('home.title') },
    description: t('home.description')
  };
}

/*
 * The hero painting. Phones get a resized copy from the image optimiser
 * (~4× lighter, cached for good) instead of the 272 KB original, and both
 * are preloaded with the page: as a CSS background it was found late and
 * fetched behind the scripts, so on a slow connection the window opened
 * onto an empty dark frame.
 */
const HERO_DESKTOP = '/_next/image?url=%2Fimages%2Fhero.webp&w=1920&q=75';
const HERO_MOBILE = '/_next/image?url=%2Fimages%2Fhero.webp&w=750&q=60';

export default async function HomePage({
  params: { locale }
}: {
  params: { locale: string };
}) {
  setRequestLocale(locale);

  const t = await getTranslations('home');
  const tFaq = await getTranslations('faq');
  const courses = await getData().getCourses();

  const why = [
    { icon: Sparkles, title: t('why1Title'), text: t('why1Text') },
    { icon: Users, title: t('why2Title'), text: t('why2Text') },
    { icon: Video, title: t('why3Title'), text: t('why3Text') },
    { icon: MessagesSquare, title: t('why4Title'), text: t('why4Text') }
  ];

  const how = [
    { icon: CalendarCheck, title: t('how1Title'), text: t('how1Text') },
    { icon: CreditCard, title: t('how2Title'), text: t('how2Text') },
    { icon: Send, title: t('how3Title'), text: t('how3Text') },
    { icon: Video, title: t('how4Title'), text: t('how4Text') }
  ];

  // The editor centres the manifesto as a whole; both cards keep it.
  const manifesto = carryAlign(splitInTwo(t('manifesto')));
  const faqItems = visibleFaq(tFaq.raw('items') as FaqItem[]);

  return (
    <>
      {/* One of the two, by screen width — ReactDOM.preload drops `media`
          and a phone would fetch both. */}
      <link rel="preload" as="image" href={HERO_MOBILE} media="(max-width: 767px)" fetchPriority="high" />
      <link rel="preload" as="image" href={HERO_DESKTOP} media="(min-width: 768px)" fetchPriority="high" />

      {/* Hero — the image opens on scroll, then the copy rises into it */}
      <SmoothScrollHero
        scrollHeight={1800}
        desktopImage={HERO_DESKTOP}
        mobileImage={HERO_MOBILE}
        // Opens from nothing: a zero-area window at rest, so the first
        // screen carries no image at all until the reader scrolls.
        initialClipPercentage={50}
        finalClipPercentage={50}
        scrollHint={t('scrollHint')}
        // The manifesto below is a dark band as well; no light gap between.
        continueDark
        className="surface-dark text-paper"
      >
        {/* Sized for the phone first: the whole block has to fit the
            visible part of the screen below the header, button included,
            down to a 568px-tall SE — and to a phone held sideways. */}
        <div className="hero-copy container-content flex flex-col items-start gap-4 py-6 sm:gap-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-accent sm:text-sm">
            {t('heroEyebrow')}
          </p>
          <h1 className="max-w-3xl text-balance text-3xl font-semibold leading-tight sm:text-5xl lg:text-6xl">
            {t('heroTitle')}
          </h1>
          <div className="max-w-2xl text-base leading-relaxed text-paper/80 sm:text-lg">
            <RichText text={t('heroSubtitle')} />
          </div>
          <Link
            href="/courses"
            className={cn(
              buttonVariants({ variant: 'accent', size: 'lg' }),
              'mt-2 sm:mt-4'
            )}
          >
            {t('heroCtaPrimary')}
          </Link>
        </div>
      </SmoothScrollHero>

      {/*
        Manifesto — a conversation by the fire. The copy is the owner's,
        edited in the admin, so it is split for the layout, never rewritten:
        a blank line in the admin sets the break, otherwise it falls on the
        sentence nearest the middle.
      */}
      <Section className="campfire-band soft-dark soft-bottom surface-dark overflow-hidden text-paper">
        <FadeIn className="mx-auto max-w-3xl text-center">
          <BookOpenText
            className="mx-auto mb-6 h-8 w-8 text-accent"
            aria-hidden
          />
          <h2 className="text-balance text-3xl font-semibold sm:text-4xl">
            {t('manifestoTitle')}
          </h2>
        </FadeIn>
        {/*
          Two voices at one height, side by side on a wide screen and
          stacked below that, with the fire behind them as the ground they
          stand on: it glows through the gap and around the edges, blurred
          so it lights the scene rather than competing with the words.

          The fire's black ground is dropped with a screen blend, so only
          the flame lands on the forest. Nothing between it and the section
          may carry a filter, mask, opacity, transform or z-index — any of
          them makes a stacking context, the flame then blends against
          nothing and the black square comes back. Hence the centring by
          flex rather than translate, and no z-index: the cards paint over
          it simply by coming later. Visitors who asked for reduced motion
          get a single still frame.
        */}
        <div className="relative mx-auto mt-8 max-w-2xl sm:mt-12 lg:max-w-6xl">
          <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
            {/* As tall as the cards and no taller (36rem at most): below
                them the band's ground fades into the page, and the film
                over a fading ground shows its black. */}
            <div className="relative aspect-square h-full max-h-[36rem] shrink-0">
              <span className="campfire-glow" />
              <picture>
                <source
                  srcSet="/images/flame-still.webp"
                  media="(prefers-reduced-motion: reduce)"
                />
                <img
                  src="/images/flame.webp"
                  alt=""
                  width={480}
                  height={480}
                  decoding="async"
                  loading="lazy"
                  className="campfire-flame relative block h-auto w-full select-none"
                />
              </picture>
            </div>
          </div>
          <div className="grid gap-2 lg:grid-cols-2 lg:gap-6">
            {manifesto.map((part, i) => (
              <ManifestoCard
                key={i}
                tone={i === 0 ? 'glow' : 'sage'}
                delay={i * 0.15}
                text={part}
              />
            ))}
          </div>
        </div>
      </Section>

      {/* Featured courses */}
      <Section
        className="section-soft"
        title={t('featuredTitle')}
        subtitle={t('featuredSubtitle')}
      >
        <CourseNotchedCards courses={courses} />
        <FadeIn className="mt-10">
          <Link href="/courses" className={buttonVariants({ variant: 'outline' })}>
            {t('allCourses')}
          </Link>
        </FadeIn>
      </Section>

      {/* Why study here */}
      <Section title={t('whyTitle')}>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {why.map((item, i) => (
            <FadeIn key={item.title} delay={i * 0.08}>
              <Card className="h-full">
                <CardContent>
                  <item.icon className="mb-4 h-6 w-6 text-accent" aria-hidden />
                  <h3 className="font-sans text-base font-semibold">
                    {item.title}
                  </h3>
                  <RichText
                    text={item.text}
                    className="mt-2 text-sm leading-relaxed text-muted-foreground"
                  />
                </CardContent>
              </Card>
            </FadeIn>
          ))}
        </div>
      </Section>

      {/* How learning works */}
      <Section
        className="soft-dark soft-top soft-bottom surface-dark text-paper"
        title={t('howTitle')}
      >
        <ol className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {how.map((step, i) => (
            <FadeIn key={step.title} delay={i * 0.08}>
              <li className="relative">
                <span
                  className="mb-4 flex h-10 w-10 items-center justify-center rounded-full bg-accent font-display text-lg font-semibold text-forest"
                  aria-hidden
                >
                  {i + 1}
                </span>
                <h3 className="font-sans text-base font-semibold text-paper">
                  {step.title}
                </h3>
                <RichText
                  text={step.text}
                  as="div"
                  className="mt-2 text-sm leading-relaxed text-paper/70"
                />
              </li>
            </FadeIn>
          ))}
        </ol>
      </Section>

      {/*
        Testimonial — one real message from a parent, shown as the
        screenshot it is. The image is Russian, so its words are also the
        alt text, and the English page shows a translation under it.
      */}
      <Section title={t('testimonialsTitle')}>
        <FadeIn>
          <figure className="mx-auto max-w-[38rem]">
            <div className="rounded-card border border-border bg-card p-3 shadow-[0_24px_60px_-36px_rgb(22_40_31/0.45)] sm:p-4">
              <Image
                src="/images/review-main.png"
                alt={t('reviewText')}
                width={601}
                height={137}
                sizes="(min-width: 640px) 36rem, 100vw"
                className="h-auto w-full rounded-md"
              />
            </div>
            {locale !== 'ru' && (
              <blockquote className="mt-5 border-l-2 border-accent pl-4 text-base leading-relaxed text-muted-foreground">
                {t('reviewText')}
              </blockquote>
            )}
            <figcaption className="mt-6 text-balance text-center font-display text-xl italic text-foreground sm:text-2xl">
              {t('reviewCaption')}
            </figcaption>
          </figure>
        </FadeIn>
      </Section>

      {/* FAQ preview */}
      <Section className="section-soft" title={t('faqTitle')}>
        <FadeIn>
          <SplitFaq items={faqItems.slice(0, 4)} images={FAQ_IMAGES} />
          <Link
            href="/faq"
            className={cn(buttonVariants({ variant: 'outline' }), 'mt-6')}
          >
            {t('faqMore')}
          </Link>
        </FadeIn>
      </Section>

      {/*
        Newsletter — parked until email delivery exists.
        The form posts to subscribeNewsletter, which in demo mode accepts an
        address and stores nothing, so shipping it would collect sign-ups
        that go nowhere and promise letters nobody can send. Restore this
        block, and the import above, once a mail provider is wired up.
        Everything it needs is still in place: the component, the server
        action, the newsletter_subscribers table and the home.newsletter*
        strings in both catalogues.

      <Section>
        <FadeIn className="mx-auto flex max-w-2xl flex-col items-center gap-4 text-center">
          <h2 className="text-3xl font-semibold">{t('newsletterTitle')}</h2>
          <p className="text-muted-foreground">{t('newsletterText')}</p>
          <NewsletterForm />
        </FadeIn>
      </Section>
      */}
    </>
  );
}
