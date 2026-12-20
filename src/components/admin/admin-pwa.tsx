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
 *  * Any other phone (Android without the prompt yet, or a browser
 *    inside another app): the button explains the menu route instead.
 *  * Already running as the installed app, or a desktop browser that
 *    offers no prompt: no button at all.
 *
 * The prompt fires once, early, and on a phone the button lives in a
 * drawer that is only built when opened. So the event is caught here at
 * module load and kept for whichever button asks for it later.
 */

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferredPrompt: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });
}

function isPhone(): boolean {
  return /Android|Mobi/i.test(navigator.userAgent) || window.matchMedia('(pointer: coarse)').matches;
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
  const [platform, setPlatform] = useState<'ios' | 'phone' | 'desktop'>('desktop');
  const [installed, setInstalled] = useState(true);
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    setInstalled(isStandalone());
    setPlatform(isIos() ? 'ios' : isPhone() ? 'phone' : 'desktop');
    const sync = () => {
      setPrompt(deferredPrompt);
      if (!deferredPrompt && isStandalone()) setInstalled(true);
    };
    sync();
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
    };
  }, []);

  if (installed || (!prompt && platform === 'desktop')) return null;

  async function install() {
    if (prompt) {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === 'accepted') setInstalled(true);
      deferredPrompt = null;
      notify();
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
          {platform === 'ios' ? (
            <>
              <p className="font-medium">{t('iosTitle')}</p>
              <ol className={cn('mt-1.5 list-decimal space-y-1 pl-5 text-muted-foreground')}>
                <li>
                  {t('iosStep1')}{' '}
                  <Share className="inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
                </li>
                <li>{t('iosStep2')}</li>
              </ol>
            </>
          ) : (
            <>
              <p className="font-medium">{t('androidTitle')}</p>
              <ol className={cn('mt-1.5 list-decimal space-y-1 pl-5 text-muted-foreground')}>
                <li>{t('androidStep1')}</li>
                <li>{t('androidStep2')}</li>
              </ol>
            </>
          )}
        </div>
      )}
    </div>
  );
}
