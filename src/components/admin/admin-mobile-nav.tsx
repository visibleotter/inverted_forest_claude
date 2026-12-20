'use client';

import { Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from '@/i18n/navigation';
import { Portal } from '@/components/ui/portal';

/**
 * The admin's navigation on a phone: a slim top bar and a drawer with the
 * same links the desktop sidebar shows (rendered by the server layout and
 * passed in as `children`, so the two lists cannot drift apart).
 *
 * Closes on navigation, on Escape and on a tap outside. Sits under the
 * iPhone's notch and home bar when the admin runs as an installed app.
 */
export function AdminMobileNav({
  title,
  menuLabel,
  closeLabel,
  children
}: {
  title: string;
  menuLabel: string;
  closeLabel: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-border bg-card/95 px-4 pb-2 pt-[calc(0.5rem+env(safe-area-inset-top))] backdrop-blur md:hidden">
        <p className="font-display text-base font-semibold">{title}</p>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={open}
          aria-label={menuLabel}
          className="-mr-2 flex h-11 w-11 items-center justify-center rounded-btn text-foreground hover:bg-muted"
        >
          <Menu className="h-5 w-5" aria-hidden />
        </button>
      </div>

      {open && (
        <Portal>
          <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label={menuLabel}>
            <button
              type="button"
              aria-hidden
              tabIndex={-1}
              onClick={() => setOpen(false)}
              className="absolute inset-0 bg-forest/40"
            />
            <div className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col overflow-y-auto bg-card px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-[calc(0.75rem+env(safe-area-inset-top))] shadow-xl">
              <div className="mb-2 flex items-center justify-between">
                <p className="px-3 font-display text-lg font-semibold">{title}</p>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={closeLabel}
                  className="flex h-11 w-11 items-center justify-center rounded-btn text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="h-5 w-5" aria-hidden />
                </button>
              </div>
              {children}
            </div>
          </div>
        </Portal>
      )}
    </>
  );
}
