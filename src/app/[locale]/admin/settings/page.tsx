import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { isSupabaseConfigured } from '@/lib/config';
import { getCheckoutProvider } from '@/lib/payments';

export default async function AdminSettingsPage({
  params: { locale }
}: {
  params: { locale: string };
}) {
  setRequestLocale(locale);
  const t = await getTranslations('admin.settings');

  // Ask Allpay whether the keys work, live, each time the page opens. It
  // takes no money and touches no order.
  const provider = getCheckoutProvider();
  const allpayCheck = provider ? await provider.checkKeys() : null;
  const allpayNote = !allpayCheck
    ? null
    : allpayCheck.ok
      ? allpayCheck.testMode
        ? t('allpayTestMode')
        : t('allpayLiveMode')
      : `${t('allpayRejected')} ${allpayCheck.error}`;

  const integrations = [
    { label: t('supabase'), configured: isSupabaseConfigured() },
    {
      label: t('telegramBot'),
      configured: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim())
    },
    {
      label: t('telegramAlerts'),
      configured: Boolean(
        process.env.TELEGRAM_BOT_TOKEN?.trim() &&
          process.env.TELEGRAM_ADMIN_CHAT_ID?.trim()
      )
    },
    {
      label: t('allpay'),
      configured: allpayCheck?.ok === true,
      note: allpayNote
    }
  ];

  return (
    <div className="max-w-2xl">
      <h1 className="mb-2 text-2xl font-semibold">{t('title')}</h1>
      <p className="mb-6 text-sm text-muted-foreground">{t('intro')}</p>

      <Card>
        <CardContent className="divide-y divide-border p-0">
          {integrations.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between px-5 py-4"
            >
              <span className="text-sm font-medium">
                {item.label}
                {'note' in item && item.note && (
                  <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                    {item.note}
                  </span>
                )}
              </span>
              <Badge variant={item.configured ? 'success' : 'warning'} className="shrink-0 whitespace-nowrap">
                {item.configured ? t('configured') : t('notConfigured')}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <p className="mt-4 text-xs text-muted-foreground">{t('docsNote')}</p>
    </div>
  );
}
