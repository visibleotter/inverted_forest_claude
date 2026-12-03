'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Fragment, useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * Circuit lines running out from a call to action, with pulses of light
 * travelling along them toward the button.
 *
 * Adapted from a "pulse beams" showcase: the neon gradient is replaced by
 * the palette and the drawing is fixed to one composition, sized around a
 * 300×100 pill in its centre. The drawing is
 * 858×434 and wider than a phone; the frame crops its outer ends there,
 * which keeps the lines meeting the button. Reduced motion leaves the
 * lines and drops the pulses.
 *
 * `tone` picks the colours for the ground it sits on: fern lines on the
 * light page, glow lines on a dark band — the warm light never goes on a
 * light ground.
 */

type Axis = 'x1' | 'x2' | 'y1' | 'y2';
type From = Record<Axis, string>;
type To = Record<Axis, string | string[]>;

interface Beam {
  path: string;
  from: From;
  to: To;
  delay: number;
  ends: { cx: number; cy: number; r: number }[];
}

const UP_RIGHT: Pick<Beam, 'from' | 'to'> = {
  from: { x1: '0%', x2: '0%', y1: '80%', y2: '100%' },
  to: { x1: ['20%', '100%', '100%'], x2: ['0%', '90%', '90%'], y1: ['80%', '80%', '-20%'], y2: ['100%', '100%', '0%'] }
};

const BEAMS: Beam[] = [
  {
    path: 'M269 220.5H16.5C10.9772 220.5 6.5 224.977 6.5 230.5V398.5',
    from: { x1: '0%', x2: '0%', y1: '80%', y2: '100%' },
    to: { x1: ['0%', '0%', '200%'], x2: ['0%', '0%', '180%'], y1: ['80%', '0%', '0%'], y2: ['100%', '20%', '20%'] },
    delay: 0.3,
    ends: [{ cx: 6.5, cy: 398.5, r: 6 }, { cx: 269, cy: 220.5, r: 6 }]
  },
  {
    path: 'M568 200H841C846.523 200 851 195.523 851 190V40',
    ...UP_RIGHT,
    delay: 1.1,
    ends: [{ cx: 851, cy: 34, r: 6.5 }, { cx: 568, cy: 200, r: 6 }]
  },
  {
    path: 'M425.5 274V333C425.5 338.523 421.023 343 415.5 343H152C146.477 343 142 347.477 142 353V426.5',
    ...UP_RIGHT,
    delay: 0.7,
    ends: [{ cx: 142, cy: 427, r: 6.5 }, { cx: 425.5, cy: 274, r: 6 }]
  },
  {
    path: 'M493 274V333.226C493 338.749 497.477 343.226 503 343.226H760C765.523 343.226 770 347.703 770 353.226V427',
    from: { x1: '40%', x2: '50%', y1: '160%', y2: '180%' },
    to: { x1: '0%', x2: '10%', y1: '-40%', y2: '-20%' },
    delay: 1.6,
    ends: [{ cx: 770, cy: 427, r: 6.5 }, { cx: 493, cy: 274, r: 6 }]
  },
  {
    path: 'M380 168V17C380 11.4772 384.477 7 390 7H414',
    from: { x1: '-40%', x2: '-10%', y1: '0%', y2: '20%' },
    to: { x1: ['40%', '0%', '0%'], x2: ['10%', '0%', '0%'], y1: ['0%', '0%', '180%'], y2: ['20%', '20%', '200%'] },
    delay: 0.2,
    ends: [{ cx: 420.5, cy: 6.5, r: 6 }, { cx: 380, cy: 168, r: 6 }]
  }
];

const TONES = {
  light: {
    line: 'rgb(var(--c-fern) / 0.16)',
    ring: 'rgb(var(--c-moss) / 0.45)',
    dot: 'rgb(var(--c-paper))',
    pulse: ['rgb(var(--c-moss))', 'rgb(var(--c-fern))', 'rgb(var(--c-forest))']
  },
  dark: {
    line: 'rgb(var(--c-sage) / 0.18)',
    ring: 'rgb(var(--c-sage) / 0.5)',
    dot: 'rgb(var(--c-forest))',
    pulse: ['rgb(var(--c-sage))', 'rgb(var(--c-glow))', 'rgb(var(--c-paper))']
  }
} as const;

export function PulseBeams({
  tone = 'light',
  className,
  children
}: {
  tone?: keyof typeof TONES;
  className?: string;
  children: React.ReactNode;
}) {
  // Applied after mount: the server cannot know the preference, and the
  // first client render has to match its markup.
  const prefersReduced = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const reduce = mounted && prefersReduced;
  const c = TONES[tone];

  return (
    <div
      className={cn(
        'relative flex h-[434px] w-full items-center justify-center overflow-hidden',
        className
      )}
    >
      <div aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <svg
          width={858}
          height={434}
          viewBox="0 0 858 434"
          fill="none"
          className="shrink-0"
        >
          {BEAMS.map((beam, i) => (
            <Fragment key={i}>
              <path d={beam.path} stroke={c.line} strokeWidth="1" />
              {!reduce && (
                <path
                  d={beam.path}
                  stroke={`url(#pulse-${tone}-${i})`}
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              )}
              {beam.ends.map((end, j) => (
                <circle key={j} {...end} fill={c.dot} stroke={c.ring} />
              ))}
            </Fragment>
          ))}
          <defs>
            {BEAMS.map((beam, i) => (
              <motion.linearGradient
                key={i}
                id={`pulse-${tone}-${i}`}
                gradientUnits="userSpaceOnUse"
                initial={beam.from}
                animate={beam.to}
                transition={{
                  duration: 2,
                  repeat: Infinity,
                  repeatType: 'loop',
                  ease: 'linear',
                  repeatDelay: 2,
                  delay: beam.delay
                }}
              >
                <stop offset="0%" stopColor={c.pulse[0]} stopOpacity="0" />
                <stop offset="20%" stopColor={c.pulse[0]} stopOpacity="1" />
                <stop offset="50%" stopColor={c.pulse[1]} stopOpacity="1" />
                <stop offset="100%" stopColor={c.pulse[2]} stopOpacity="0" />
              </motion.linearGradient>
            ))}
          </defs>
        </svg>
      </div>
      <div className="relative z-10">{children}</div>
    </div>
  );
}
