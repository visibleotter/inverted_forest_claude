import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { buttonVariants } from '@/components/ui/button';
import { siteConfig } from '@/lib/config';
import { openPaymentForPeriod, peekPeriod, readPayToken } from '@/lib/payments/next-period';
import { formatDate } from '@/lib/utils';

/**
 * The link the bot (and later the mailing list) sends for the next month.
 *
 * Never a direct Allpay address, so that the same link opened twice — from
 * Telegram and then from an email — cannot become two payments. Each visit
 * asks `openPaymentForPeriod` what is true now: an already paid month
 * shows "already paid", an unpaid one goes to the month's single Allpay
 * page. See that function for the rules.
 *
 * Personal and transient, so not indexed. Dynamic, because the answer
 * changes the moment a payment lands.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function PayPage({
  params: { locale, token },
  searchParams
}: {
  params: { locale: string; token: string };
  searchParams: { done?: string };
}) {
  setRequestLocale(locale);
  const t = await getTranslations('pay');
  const lang = locale === 'en' ? 'en' : 'ru';

  const target = readPayToken(token);
  if (!target) {
    return <Message title={t('invalidTitle')} text={t('invalidText')} contact={t('contact')} />;
  }

  // Back from Allpay. The webhook may not have landed yet, and the month's
  // link is still "open" in our table, so asking openPaymentForPeriod would
  // send the payer straight back to Allpay. Only read here.
  if (searchParams?.done) {
    const peek = await peekPeriod(target.enrollmentId, target.period, lang);
    if (peek.paid) {
      return (
        <Message
          title={t('paidTitle')}
          text={t('paidText', { month: target.period, course: peek.courseTitle })}
          extra={peek.paidThrough ? t('paidUntil', { date: formatDate(peek.paidThrough, lang) }) : null}
        />
      );
    }
    return <Message title={t('doneTitle')} text={t('doneText')} />;
  }

  const outcome = await openPaymentForPeriod(target.enrollmentId, target.period, lang);

  if (outcome.kind === 'checkout') redirect(outcome.url);

  if (outcome.kind === 'paid') {
    // Back from Allpay before the webhook has been processed is the usual
    // case for `done`; by the time this renders it often has been.
    return (
      <Message
        title={t('paidTitle')}
        text={t('paidText', { month: outcome.period, course: outcome.courseTitle })}
        extra={outcome.paidThrough ? t('paidUntil', { date: formatDate(outcome.paidThrough, lang) }) : null}
      />
    );
  }

  if (outcome.kind === 'busy') {
    return (
      <Message
        title={t('busyTitle')}
        text={t('busyText')}
        action={outcome.url ? { href: outcome.url, label: t('busyButton') } : undefined}
      />
    );
  }

  if (outcome.kind === 'not_applicable') {
    return <Message title={t('invalidTitle')} text={t('invalidText')} contact={t('contact')} />;
  }

  return <Message title={t('unavailableTitle')} text={t('unavailableText')} contact={t('contact')} />;
}

function Message({
  title,
  text,
  extra,
  action,
  contact
}: {
  title: string;
  text: string;
  extra?: string | null;
  action?: { href: string; label: string };
  contact?: string;
}) {
  return (
    <div className="container-content py-20 sm:py-28">
      <div className="mx-auto max-w-xl text-center">
        <h1 className="font-display text-3xl font-semibold">{title}</h1>
        <p className="mt-4 leading-relaxed text-muted-foreground">{text}</p>
        {extra && <p className="mt-2 leading-relaxed text-muted-foreground">{extra}</p>}
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          {action && (
            <a href={action.href} className={buttonVariants()}>
              {action.label}
            </a>
          )}
          {contact && (
            <a href={siteConfig.telegramUrl} className={buttonVariants({ variant: 'outline' })}>
              {contact}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
