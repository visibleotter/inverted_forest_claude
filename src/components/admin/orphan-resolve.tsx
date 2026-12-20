'use client';

import { Loader2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState, useTransition } from 'react';
import {
  adminDismissOrphan,
  adminResolveOrphan,
  type ActionResult
} from '@/lib/admin-actions';
import { cn } from '@/lib/utils';

/**
 * Attach a payment that matched no enrollment to the one it belongs to —
 * which records it, marks the enrollment paid and creates the invite — or
 * hide it (a test, or a payment already recorded by hand).
 */
export function OrphanResolve({
  orphanId,
  options,
  suggested
}: {
  orphanId: string;
  options: { id: string; label: string }[];
  /** An enrollment whose email matches the payer's, if there is one. */
  suggested: string | null;
}) {
  const t = useTranslations('admin.enrollments');
  const [target, setTarget] = useState(suggested ?? '');
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<ActionResult | null>(null);

  function run(action: () => Promise<ActionResult>, confirmText: string) {
    if (!window.confirm(confirmText)) return;
    setResult(null);
    startTransition(async () => setResult(await action()));
  }

  const button =
    'rounded-btn border border-border px-2.5 py-1 text-xs transition-colors hover:border-accent hover:text-accent disabled:opacity-50';

  return (
    <div className="flex md:min-w-[240px] flex-col gap-1.5">
      <select
        value={target}
        onChange={(event) => setTarget(event.target.value)}
        className="w-full rounded-btn border border-border bg-background px-2 py-1 text-xs"
        aria-label={t('orphanPick')}
      >
        <option value="">{t('orphanPick')}</option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          className={button}
          disabled={pending || !target}
          onClick={() =>
            run(() => adminResolveOrphan(orphanId, target), t('orphanConfirmAttach'))
          }
        >
          {pending ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : t('orphanAttach')}
        </button>
        <button
          type="button"
          className={button}
          disabled={pending}
          onClick={() => run(() => adminDismissOrphan(orphanId), t('orphanConfirmDismiss'))}
        >
          {t('orphanDismiss')}
        </button>
      </div>
      {result && (
        <p className={cn('text-xs', result.ok ? 'text-moss' : 'text-red-500')}>
          {result.ok ? t('orphanDone') : result.error}
        </p>
      )}
    </div>
  );
}
