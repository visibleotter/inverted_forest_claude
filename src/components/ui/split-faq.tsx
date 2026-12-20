'use client';

import Image from 'next/image';
import { useId, useState } from 'react';
import { RichText } from '@/components/ui/rich-text';
import { cn } from '@/lib/utils';

/**
 * Split-panel FAQ: the questions on a dark willow panel to the left, a
 * picture to the right that cross-fades and comes into focus as each
 * question opens. One open at a time; closing it leaves the last picture.
 *
 * Adapted from Cue «Split Panel Image-Synced FAQ» (cue122): the motion and
 * the layout are kept; its global body styles, Google Fonts import, black
 * and white and the Pinterest images are not — the site's own type, the
 * palette in CLAUDE.md and the course pictures take their place.
 */

export type SplitFaqItem = { q: string; a: string };

const EASE = 'ease-[cubic-bezier(0.22,1,0.36,1)]';

export function SplitFaq({
  items,
  images,
  eyebrow,
  defaultOpen = 0
}: {
  items: SplitFaqItem[];
  /** Cycled when there are fewer pictures than questions. */
  images: string[];
  eyebrow?: string;
  defaultOpen?: number;
}) {
  const id = useId();
  const [active, setActive] = useState<number | null>(defaultOpen);
  const [shown, setShown] = useState(defaultOpen);

  const toggle = (i: number) => {
    if (active === i) {
      setActive(null);
      return;
    }
    setActive(i);
    setShown(i);
  };

  return (
    <div className="surface-dark grid overflow-hidden rounded-card bg-forest text-paper shadow-[0_30px_60px_-30px_rgb(22_40_31/0.6)] lg:min-h-[34rem] lg:grid-cols-2">
      {/* Picture — a band above the list on phones, the right half on desktop */}
      <div className="relative h-48 overflow-hidden sm:h-64 lg:order-last lg:h-auto" aria-hidden>
        {items.map((item, i) => (
          <Image
            key={item.q}
            src={images[i % images.length]}
            alt=""
            fill
            sizes="(min-width: 1024px) 50vw, (min-width: 640px) 100vw, 82vw"
            draggable={false}
            className={cn(
              'object-cover transition-[opacity,transform,filter] duration-[1000ms] motion-reduce:duration-150',
              EASE,
              shown === i
                ? 'scale-105 opacity-100 blur-0 saturate-100'
                : 'scale-[1.18] opacity-0 blur-2xl saturate-150'
            )}
          />
        ))}
        {/* Morning mist over the picture, warm light from the upper left */}
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(80%_60%_at_40%_35%,rgb(199_187_116/0.18),transparent_60%),linear-gradient(to_right,rgb(22_40_31/0.55),transparent_35%)]" />
      </div>

      <div className="flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-10 lg:px-12 lg:py-12">
        {eyebrow && (
          <p className="mb-8 text-xs font-semibold uppercase tracking-widest text-accent lg:mb-auto">
            {eyebrow}
          </p>
        )}

        <div className={cn(eyebrow && 'lg:mt-8')}>
          {items.map((item, i) => {
            const open = active === i;
            const num = String(i + 1).padStart(2, '0');
            return (
              <div key={item.q} className="group border-b border-paper/15 last:border-b-0">
                <h3>
                  <button
                    type="button"
                    id={`${id}-q${i}`}
                    aria-expanded={open}
                    aria-controls={`${id}-a${i}`}
                    onClick={() => toggle(i)}
                    className={cn(
                      // Closed rows recede by colour, not opacity: dimming the
                      // whole row took the sage numbers down to 3.3:1.
                      'grid w-full grid-cols-[2.25rem_1fr_1rem] items-center gap-x-4 py-5 text-left transition-colors duration-300',
                      EASE,
                      open ? 'text-paper' : 'text-paper/70 hover:text-paper'
                    )}
                  >
                    <span
                      className={cn(
                        'text-xs font-semibold tabular-nums tracking-wider',
                        open ? 'text-accent' : 'text-sage'
                      )}
                    >
                      {num}
                    </span>
                    <span className="text-base font-medium leading-snug sm:text-lg">
                      {item.q}
                    </span>
                    <span className="relative h-3.5 w-3.5 justify-self-end" aria-hidden>
                      <span
                        className={cn(
                          'absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-current transition-transform duration-300',
                          EASE,
                          open && 'rotate-90'
                        )}
                      />
                      <span
                        className={cn(
                          'absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-current transition-transform duration-300',
                          EASE,
                          open && 'rotate-180'
                        )}
                      />
                    </span>
                  </button>
                </h3>
                <div
                  id={`${id}-a${i}`}
                  role="region"
                  aria-labelledby={`${id}-q${i}`}
                  className={cn(
                    // visibility keeps a closed answer's links out of the tab order;
                    // it flips at the end of the collapse, not the start.
                    'grid transition-[grid-template-rows,visibility] duration-500 motion-reduce:duration-150',
                    EASE,
                    open ? 'visible grid-rows-[1fr]' : 'invisible grid-rows-[0fr]'
                  )}
                >
                  <div className="min-h-0 overflow-hidden">
                    <RichText
                      text={item.a}
                      className="pb-6 pl-[3.25rem] pr-8 text-sm leading-relaxed text-sage sm:text-[0.9375rem]"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
