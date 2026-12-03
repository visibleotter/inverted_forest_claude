import type { Metadata } from 'next';
import { setRequestLocale } from 'next-intl/server';
import { EnrollmentStatus } from '@/components/marketing/enrollment-status';
import { siteConfig } from '@/lib/config';
import { getBotUsername } from '@/lib/telegram/client';

/**
 * Where Allpay sends the payer back to.
 *
 * Deliberately noindex: it is a personal, transient page keyed to one
 * enrollment, and there is nothing here for a search engine.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EnrollSuccessPage({
  params: { locale, id }
}: {
  params: { locale: string; id: string };
}) {
  setRequestLocale(locale);

  // "Get the link in Telegram": the bot can only write to someone who has
  // started it, so the student starts it with this enrollment attached and
  // the bot answers with the invite. See handleStart in the bot webhook.
  const bot = UUID.test(id) ? await getBotUsername() : null;
  const botHref = bot ? `https://t.me/${bot}?start=${id}` : null;

  return (
    <div className="container-content py-20 sm:py-28">
      <div className="mx-auto max-w-xl">
        <EnrollmentStatus
          enrollmentId={id}
          botHref={botHref}
          // Telegram, not mailto: a mailto link does nothing on a
          // computer without a mail program, and Telegram is where we answer.
          contactHref={siteConfig.telegramUrl}
        />
      </div>
    </div>
  );
}
