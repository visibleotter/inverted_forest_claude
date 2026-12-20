'use client';

import { Download, Share, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * The admin as an app on the phone.
 *
 * Registers /admin-sw.js for this locale's admin (it caches nothing; see
 * the file) and offers installation where the browser allows it:
 *
 *  * Chrome, Edge, Android: the browser hands over its own install prompt
 *    (`beforeinstallprompt`), and the button opens it.
 *  * iPhone and iPad: there is no prompt to open. The button explains the
 *    two taps in Safari instead.
 *  * Already running as the installed app, or a browser that can do
 *    neither: no button at all.
 */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  const ua = navigator.userAgent;
  // iPadOS 13+ reports itself as a Mac; touch gives it away.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function AdminServiceWorker() {
  const locale = useLocale();
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register('/admin-sw.js', { scope: `/${locale}/admin` })
      .catch((error) => console.warn('[admin] service worker not registered', error));
  }, [locale]);
  return null;
}

export function InstallAppButton({ className }: { className?: string }) {
  const t = useTranslations('admin.pwa');
  const [prompt, setPrompt] = useState<InstallPromptEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [installed, setInstalled] = useState(true);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    setIos(isIos());
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed || (!prompt && !ios)) return null;

  async function install() {
    if (prompt) {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
      setPrompt(null);
      return;
    }
    setShowHelp((open) => !open);
  }

  return (
    <div className={className}>
      <button
        type="button"
        onClick={install}
        className="flex w-full items-center gap-3 rounded-btn px-3 py-2 text-sm text-accent transition-colors hover:bg-muted"
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden />
        {t('install')}
      </button>
      {showHelp && (
        <div
          role="note"
          className="relative mt-2 rounded-card border border-border bg-background p-3 pr-8 text-sm leading-relaxed"
        >
          <button
            type="button"
            onClick={() => setShowHelp(false)}
            aria-label={t('close')}
            className="absolute right-2 top-2 rounded-btn p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
          <p className="font-medium">{t('iosTitle')}</p>
          <ol className={cn('mt-1.5 list-decimal space-y-1 pl-5 text-muted-foreground')}>
            <li>
              {t('iosStep1')}{' '}
              <Share className="inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
            </li>
            <li>{t('iosStep2')}</li>
          </ol>
        </div>
      )}
    </div>
  );
}
