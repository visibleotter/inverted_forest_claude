'use client';

import { Check, Copy } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

/**
 * The link a student presses to get their invite from the bot —
 * `t.me/<bot>?start=<enrollment id>`, the same one the page after payment
 * gives them. Copied from here when someone paid outside the site, or lost
 * that page. The bot itself checks that the enrollment is paid.
 */
export function StudentBotLink({
  href,
  started
}: {
  href: string | null;
  /** Pressed "Start" already, so the bot can write to them. */
  started: boolean;
}) {
  const t = useTranslations('admin.actions');
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!href) return;
    try {
      await navigator.clipboard.writeText(href);
    } catch {
      // Clipboard refused (an old browser, a non-secure context): show the
      // link so it can be copied by hand.
      window.prompt(t('botLinkPrompt'), href);
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="mt-1.5 space-y-1 text-xs">
      <p className="text-muted-foreground">{started ? t('botStarted') : t('botNotStarted')}</p>
      {href && (
        <button
          type="button"
          onClick={copy}
          className="inline-flex items-start gap-1.5 text-left text-accent hover:underline"
        >
          {copied ? (
            <Check className="mt-px h-3 w-3 shrink-0" aria-hidden />
          ) : (
            <Copy className="mt-px h-3 w-3 shrink-0" aria-hidden />
          )}
          {copied ? t('botLinkCopied') : t('copyBotLink')}
        </button>
      )}
    </div>
  );
}
