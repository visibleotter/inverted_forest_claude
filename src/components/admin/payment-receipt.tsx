'use client';

import { AlertCircle, ExternalLink, Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import { adminSetPaymentReceipt } from '@/lib/admin-actions';

/**
 * The owner's receipt for one payment: a link (a Google Doc) pasted in
 * once the payment has gone through the books. An empty one is shown as
 * "Нет квитанции" so the unprocessed payments stand out in the list.
 */
export function PaymentReceipt({
  paymentId,
  url,
  allpayUrl
}: {
  paymentId: string;
  url: string | null;
  /** Allpay's own receipt, if the webhook brought one — shown for reference. */
  allpayUrl: string | null;
}) {
  const t = useTranslations('admin.receipt');
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(url ?? '');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function save(next: string) {
    setError(null);
    startTransition(async () => {
      const result = await adminSetPaymentReceipt(paymentId, next);
      if (result.ok) {
        setEditing(false);
        return;
      }
      setError(
        result.error === 'bad_url'
          ? t('badUrl')
          : result.error === 'migration_0009'
            ? t('needsMigration')
            : result.error === 'demo_mode'
              ? t('demoMode')
              : result.error
      );
    });
  }

  const button =
    'rounded-btn border border-border px-2.5 py-1 text-xs transition-colors hover:border-accent hover:text-accent disabled:opacity-50';

  const allpay = allpayUrl && (
    <a
      href={allpayUrl}
      target="_blank"
      rel="noopener noreferrer"
      className="text-xs text-muted-foreground underline-offset-2 hover:underline"
    >
      {t('allpay')}
    </a>
  );

  if (!editing && url) {
    return (
      <div className="flex md:min-w-[180px] flex-col items-start gap-1">
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline"
        >
          {t('open')}
          <ExternalLink className="h-3 w-3" aria-hidden />
        </a>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="text-xs text-muted-foreground hover:text-accent"
        >
          {t('change')}
        </button>
        {allpay}
      </div>
    );
  }

  return (
    <form
      className="flex md:min-w-[240px] flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        save(value);
      }}
    >
      {!url && (
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-fern px-2 py-0.5 text-xs font-medium text-paper">
          {t('missing')}
        </span>
      )}
      <input
        type="url"
        inputMode="url"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder={t('placeholder')}
        aria-label={t('placeholder')}
        className="w-full rounded-btn border border-border bg-background px-2 py-1 text-xs"
      />
      <div className="flex flex-wrap gap-1.5">
        <button type="submit" className={button} disabled={pending || !value.trim()}>
          {pending ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : t('save')}
        </button>
        {url && (
          <>
            <button
              type="button"
              className={button}
              disabled={pending}
              onClick={() => {
                setValue(url);
                setError(null);
                setEditing(false);
              }}
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              className={button}
              disabled={pending}
              onClick={() => {
                if (window.confirm(t('confirmRemove'))) save('');
              }}
            >
              {t('remove')}
            </button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="inline-flex items-start gap-1 text-xs font-medium text-forest">
          <AlertCircle className="mt-px h-3 w-3 shrink-0" aria-hidden />
          {error}
        </p>
      )}
      {allpay}
    </form>
  );
}
