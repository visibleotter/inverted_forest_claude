'use client';

import { Loader2, PlugZap } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { adminConnectTelegram, type ActionResult } from '@/lib/admin-actions';
import { cn } from '@/lib/utils';

/**
 * The bot's link back to the site: where Telegram delivers its updates.
 *
 * Shows what Telegram reports right now, and one button to (re)connect.
 * Pressing it again is harmless — it re-registers the same address.
 */
export function TelegramConnect({
  connected,
  url,
  pending,
  lastError
}: {
  /** Telegram delivers to this site's webhook. */
  connected: boolean;
  /** Where Telegram delivers today, if anywhere. */
  url: string | null;
  pending: number | null;
  lastError: string | null;
}) {
  const t = useTranslations('admin.telegramConnect');
  const [busy, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  const errorText = (code: string) =>
    ['telegram_not_production', 'telegram_no_token', 'telegram_no_secret', 'telegram_bad_secret', 'demo_mode'].includes(code)
      ? t(code as 'telegram_no_secret')
      : code;

  return (
    <div className="mb-8 rounded-card border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-base font-semibold">{t('title')}</p>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t('what')}</p>
          <p
            className={cn(
              'mt-3 text-sm font-medium',
              connected ? 'text-moss' : 'text-red-500'
            )}
          >
            {connected ? t('connected') : url ? t('elsewhere', { url }) : t('notConnected')}
          </p>
          {connected && pending !== null && pending > 0 && (
            <p className="mt-1 text-xs text-muted-foreground">{t('pending', { count: pending })}</p>
          )}
          {lastError && (
            <p className="mt-1 text-xs text-muted-foreground">{t('lastError', { error: lastError })}</p>
          )}
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() =>
            startTransition(async () => setResult(await adminConnectTelegram()))
          }
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <PlugZap className="h-4 w-4" aria-hidden />
          )}
          {connected ? t('reconnect') : t('connect')}
        </Button>
      </div>
      {result && (
        <p
          role="status"
          className={cn('mt-3 text-sm', result.ok ? 'text-moss' : 'text-red-500')}
        >
          {result.ok ? t('done') : errorText(result.error)}
        </p>
      )}
    </div>
  );
}
