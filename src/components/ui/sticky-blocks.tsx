'use client';

import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue
} from 'framer-motion';
import Image from 'next/image';
import { useRef, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * A pinned two-panel walk through a list: the text of one block on the
 * left, its picture on the right. Scrolling wipes the picture upward to
 * reveal the next one while the text changes over.
 *
 * Adapted from «StickyContentWrapper» (21st.dev). Kept: the pin, the
 * upward clip-path wipe, the slow zoom-out of each picture, the text
 * leaving upward as the next arrives. Changed:
 * - framer-motion, already on the site, instead of adding GSAP;
 * - no scroll snapping — it takes the scroll away from the reader;
 * - numbered steps on the left that jump to a block, in place of the
 *   fixed "scroll" hint, which sat over the whole page;
 * - sized by the site's container and type, not by viewport widths;
 * - wide screens only: below `lg` the caller shows a plain list, since a
 *   block with many topics does not fit a pinned half-screen on a phone.
 *   The caller keeps that list for screen readers on wide screens too
 *   (`lg:sr-only`), so this visual version is hidden from them: read in
 *   order, it would offer one block and skip the rest.
 */

export type StickyBlock = {
  label: string;
  title: string;
  topics: string[];
  image: string;
  /** Which part of the picture to show — used when blocks share one. */
  objectPosition?: string;
};

/** Scroll per block, in viewport heights. */
const STEP_VH = 90;

export function StickyBlocks({ items }: { items: StickyBlock[] }) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion() ?? false;
  const [active, setActive] = useState(0);
  const n = items.length;
  const last = Math.max(1, n - 1);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end end']
  });

  useMotionValueEvent(scrollYProgress, 'change', (p) => {
    const next = Math.min(n - 1, Math.max(0, Math.round(p * last)));
    if (next !== active) setActive(next);
  });

  function goTo(index: number) {
    const section = sectionRef.current;
    if (!section) return;
    const top = section.getBoundingClientRect().top + window.scrollY;
    const travel = section.offsetHeight - window.innerHeight;
    window.scrollTo({
      top: top + (travel * index) / last,
      behavior: reduce ? 'auto' : 'smooth'
    });
  }

  return (
    <div
      ref={sectionRef}
      className="relative"
      aria-hidden
      style={{ height: `calc(${n * STEP_VH}vh + ${100 - STEP_VH}vh)` }}
    >
      <div className="sticky top-0 flex h-screen items-center">
        <div className="container-content grid w-full grid-cols-[minmax(0,5fr)_minmax(0,6fr)] items-center gap-12 xl:gap-20">
          {/* Text */}
          <div className="flex min-h-[26rem] gap-8">
            <div className="flex flex-col gap-1 pt-1">
              {items.map((item, i) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => goTo(i)}
                  tabIndex={-1}
                  className={cn(
                    'rounded-btn px-2 py-1 text-left text-xs font-semibold tabular-nums tracking-wider transition-colors',
                    active === i
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-accent'
                  )}
                >
                  {String(i + 1).padStart(2, '0')}
                </button>
              ))}
            </div>

            <div className="relative min-w-0 flex-1">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={active}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 28 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? { opacity: 0 } : { opacity: 0, y: -28 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                >
                  <p className="text-xs font-semibold uppercase tracking-widest text-accent">
                    {items[active].label}
                  </p>
                  <h3 className="mt-3 text-balance text-4xl font-semibold leading-tight xl:text-5xl">
                    {items[active].title}
                  </h3>
                  <ul className="mt-8 space-y-4 text-lg text-muted-foreground">
                    {items[active].topics.map((topic) => (
                      <li key={topic} className="flex items-start gap-3">
                        <span className="mt-3 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                        {topic}
                      </li>
                    ))}
                  </ul>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>

          {/* Pictures, stacked: the current one on top, wiped away upward */}
          <div
            className="relative h-[min(78vh,44rem)] overflow-hidden rounded-[20px] bg-muted"
          >
            {items.map((item, i) => (
              <Layer
                key={item.label}
                item={item}
                index={i}
                count={n}
                progress={scrollYProgress}
                active={active === i}
                reduce={reduce}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function Layer({
  item,
  index,
  count,
  progress,
  active,
  reduce
}: {
  item: StickyBlock;
  index: number;
  count: number;
  progress: MotionValue<number>;
  active: boolean;
  reduce: boolean;
}) {
  const last = Math.max(1, count - 1);
  const at = index / last;
  const next = (index + 1) / last;
  const prev = (index - 1) / last;

  // The last picture is never wiped: it is what the others uncover.
  const clipPath = useTransform(
    progress,
    [at, next],
    index === count - 1
      ? ['inset(0% 0% 0% 0%)', 'inset(0% 0% 0% 0%)']
      : ['inset(0% 0% 0% 0%)', 'inset(0% 0% 100% 0%)']
  );
  // Waiting underneath it is zoomed in; it settles as it is uncovered and
  // keeps easing out while it is read.
  const scale = useTransform(progress, [prev, at, next], [1.35, 1.15, 1]);

  return (
    <motion.div
      className="absolute inset-0"
      style={
        reduce
          ? { zIndex: count - index, opacity: active ? 1 : 0, transition: 'opacity 0.4s' }
          : { zIndex: count - index, clipPath }
      }
    >
      <motion.div className="absolute inset-0" style={reduce ? undefined : { scale }}>
        <Image
          src={item.image}
          alt=""
          fill
          sizes="(min-width: 1024px) 55vw, 100vw"
          className="object-cover"
          style={item.objectPosition ? { objectPosition: item.objectPosition } : undefined}
        />
      </motion.div>
    </motion.div>
  );
}
