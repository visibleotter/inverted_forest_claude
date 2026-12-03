'use client';

import { Bot, Check, Loader2, Send, TriangleAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type State = 'checking' | 'pending' | 'ready' | 'paid_no_invite' | 'demo';

interface Props {
  enrollmentId: string;
  /** `t.me/<bot>?start=<id>` — the bot sends the invite privately. */
  botHref: string | null;
  contactHref: string;
}

/**
 * Watches an enrollment resolve after the payer comes back from Allpay.
 *
 * The webhook usually lands within a second or two, but "usually" is not
 * good enough for the one screen where someone has just handed over money.
 * So this polls, and backs off: quick at first, then slower, then it stops
 * and says something true rather than spinning forever.
 */
export function EnrollmentStatus({ enrollmentId, botHref, contactHref }: Props) {
  const t = useTranslations('enrollSuccess');
  const [state, setState] = useState<State>('checking');
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let attempt = 0;

    async function poll() {
      if (cancelled) return;
      attempt += 1;

      try {
        const response = await fetch(`/api/enroll/${enrollmentId}/status`, {
          cache: 'no-store'
        });
        const body = (await response.json()) as {
          state?: State;
          inviteLink?: string;
        };

        if (cancelled) return;

        if (body.state === 'ready' && body.inviteLink) {
          setInviteLink(body.inviteLink);
          setState('ready');
          return; // Resolved — stop asking.
        }
        if (body.state === 'demo') {
          setState('demo');
          return;
        }
        if (body.state === 'paid_no_invite') {
          setState('paid_no_invite');
        }
      } catch {
        // A dropped request is not an answer; keep trying.
      }

      // ~2s for the first half-minute, then every 5s. At ~2 min say so
      // honestly, but keep checking every 15s for another ten: Allpay's
      // webhook has landed more than a minute after the payer came back.
      if (attempt > 30) {
        setState((current) =>
          current === 'checking' ? 'pending' : current
        );
      }
      if (attempt > 70) return;
      setTimeout(poll, attempt <= 15 ? 2000 : attempt <= 30 ? 5000 : 15000);
    }

    poll();
    return () => {
      cancelled = true;
    };
  }, [enrollmentId]);

  const viaBot = (primary: boolean) =>
    botHref ? (
      <a
        href={botHref}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: primary ? 'accent' : 'outline', size: primary ? 'lg' : 'md' })}
      >
        <Bot className="mr-2 h-4 w-4" aria-hidden />
        {t('viaBot')}
      </a>
    ) : null;

  // Paid. With the bot available it is the one way in: the student presses
  // "Start", the bot sends the invite and from then on can send reminders.
  // The bot mints the invite itself if the payment webhook has not yet, so
  // "paid, invite still on its way" is the same screen.
  if (botHref && (state === 'ready' || state === 'paid_no_invite')) {
    return (
      <div className="rounded-card border border-border bg-card p-8">
        <Check className="h-7 w-7 text-accent" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold">{t('readyTitle')}</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          {t('readyTextBot')}
        </p>
        <div className="mt-6">{viaBot(true)}</div>
      </div>
    );
  }

  // No bot configured: the invite itself, as before.
  if (state === 'ready' && inviteLink) {
    return (
      <div className="rounded-card border border-border bg-card p-8">
        <Check className="h-7 w-7 text-accent" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold">{t('readyTitle')}</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          {t('readyText')}
        </p>
        <a
          href={inviteLink}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: 'accent', size: 'lg' }), 'mt-6')}
        >
          <Send className="mr-2 h-4 w-4" aria-hidden />
          {t('join')}
        </a>
      </div>
    );
  }

  if (state === 'paid_no_invite') {
    return (
      <div className="rounded-card border border-border bg-card p-8">
        <TriangleAlert className="h-7 w-7 text-accent" aria-hidden />
        <h1 className="mt-4 text-2xl font-semibold">{t('manualTitle')}</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          {t('manualText')}
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <a href={contactHref} className={buttonVariants({ variant: 'outline' })}>
            {t('contact')}
          </a>
        </div>
      </div>
    );
  }

  if (state === 'pending' || state === 'demo') {
    return (
      <div className="rounded-card border border-border bg-card p-8">
        <h1 className="text-2xl font-semibold">{t('pendingTitle')}</h1>
        <p className="mt-3 leading-relaxed text-muted-foreground">
          {t('pendingText')}
        </p>
        {state === 'pending' && botHref && (
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {t('viaBotPending')}
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          {state === 'pending' && viaBot(true)}
          <a href={contactHref} className={buttonVariants({ variant: 'outline' })}>
            {t('contact')}
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-card border border-border bg-card p-8" role="status">
      <Loader2 className="h-7 w-7 animate-spin text-accent" aria-hidden />
      <h1 className="mt-4 text-2xl font-semibold">{t('title')}</h1>
      <p className="mt-3 leading-relaxed text-muted-foreground">
        {t('waiting')}
      </p>
    </div>
  );
}
