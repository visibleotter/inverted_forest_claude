import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FadeIn } from '@/components/ui/fade-in';
import { RichText } from '@/components/ui/rich-text';
import { SplitFaq } from '@/components/ui/split-faq';
import { FAQ_IMAGES, visibleFaq, type FaqItem } from '@/lib/content/faq';
import { plainText } from '@/lib/rich-text';

export async function generateMetadata({
  params: { locale }
}: {
  params: { locale: string };
}): Promise<Metadata> {
  const t = await getTranslations({ locale, namespace: 'meta' });
  return { title: t('faq.title'), description: t('faq.description') };
}

export default async function FaqPage({
  params: { locale }
}: {
  params: { locale: string };
}) {
  setRequestLocale(locale);
  const t = await getTranslations('faq');
  const items = visibleFaq(t.raw('items') as FaqItem[]);

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: plainText(item.a) }
    }))
  };

  return (
    <div className="container-content py-16 sm:py-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <FadeIn className="max-w-2xl">
        <h1 className="text-balance text-4xl font-semibold sm:text-5xl">
          {t('title')}
        </h1>
        <div className="mt-4 text-lg text-muted-foreground">
          <RichText text={t('intro')} />
        </div>
      </FadeIn>

      {/* The same split panel as on the home page, with every question */}
      <FadeIn className="mt-12">
        <SplitFaq items={items} images={FAQ_IMAGES} />
      </FadeIn>
    </div>
  );
}
