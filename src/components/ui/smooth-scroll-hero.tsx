'use client';

import {
  motion,
  useMotionTemplate,
  useReducedMotion,
  useScroll,
  useTransform
} from 'framer-motion';
import * as React from 'react';
import { cn } from '@/lib/utils';

/**
 * Smooth-scroll hero: a sticky full-height image that opens out of a
 * clipped window as the page scrolls. Once it has fully opened, the copy
 * rises into it — so the first screen reads as one continuous gesture,
 * and only after the text has arrived does the page scroll on.
 *
 * Adapted from the supplied source:
 *  - `bg-black` became `bg-forest` to stay in the palette.
 *  - A `children` slot: the original renders background only, and this
 *    hero has to carry the eyebrow, headline, subtitle and button.
 *  - The copy is scroll-driven rather than revealed on mount, and is inert
 *    while invisible so its link cannot be tabbed to or clicked early.
 *  - A veil under the copy for contrast, faded in with it. A veil present
 *    from the start hides the artwork and makes the reveal invisible — a
 *    dark rectangle widening against a dark page.
 *  - The original's 170%→100% background zoom is gone. The clip is a
 *    linear ramp, so it opens at one constant rate; a strong zoom running
 *    alongside it added a second motion that made the first moments read
 *    as a lurch while the window was still small. What remains is a
 *    barely-there settle.
 *  - prefers-reduced-motion shows the final state at once and collapses
 *    the section to one screen.
 *  - Phones (2026-12-06 audit). The picture fills the large viewport, but
 *    the copy and the hint are laid out in the *small* one (`svh`) below
 *    the header: on iOS Safari `100vh` reaches behind the toolbars, so
 *    centred copy sat partly under them and the button could not be seen
 *    on an SE or with the toolbars showing. The copy centres "safely" —
 *    if it is ever taller than the space, it starts at the top instead of
 *    spilling over both edges. And the scroll budget is at most two
 *    screens, so a short phone does not swipe through three before the
 *    words arrive.
 */

interface SmoothScrollHeroProps {
  /** Scroll distance the whole first-screen gesture occupies, in pixels. */
  scrollHeight?: number;
  desktopImage: string;
  mobileImage?: string;
  initialClipPercentage?: number;
  finalClipPercentage?: number;
  /** Shown at the centre, where the image is about to open, until scrolling starts. */
  scrollHint?: string;
  children?: React.ReactNode;
  className?: string;
  /**
   * The section after the hero is dark too. The strip below then carries
   * the forest straight on instead of fading out to the page — a fade
   * there leaves a band of light between two dark blocks.
   */
  continueDark?: boolean;
}

export function SmoothScrollHero({
  scrollHeight = 1800,
  desktopImage,
  mobileImage,
  initialClipPercentage = 50,
  finalClipPercentage = 50,
  scrollHint,
  children,
  className,
  continueDark = false
}: SmoothScrollHeroProps) {
  // The server cannot know the visitor's motion preference, so the first
  // client render must match its markup; the preference applies one render
  // later. Reading it straight away broke hydration for everyone who has
  // "reduce motion" switched on.
  const prefersReduced = useReducedMotion();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const reduce = mounted && prefersReduced;
  const { scrollY } = useScroll();

  // At most two screens of scroll, so the gesture takes the same share of
  // a short phone as of a desktop. Measured once (and on rotation): on iOS
  // the height changes as the toolbars slide, and a budget that followed
  // it would move the animation under the reader's finger.
  const [budget, setBudget] = React.useState(scrollHeight);
  const budgetRef = React.useRef(scrollHeight);
  React.useEffect(() => {
    const measure = () => {
      const next = Math.round(Math.min(scrollHeight, window.innerHeight * 2));
      budgetRef.current = next;
      setBudget(next);
    };
    measure();
    window.addEventListener('orientationchange', measure);
    return () => window.removeEventListener('orientationchange', measure);
  }, [scrollHeight]);

  // Every phase below is a share of the budget, read through the ref, so
  // a changed budget needs no new transforms.
  const progress = useTransform(scrollY, (v) => v / budgetRef.current);

  /*
   * Four phases inside the sticky section's own scroll budget. At the
   * default 1800px these work out at roughly:
   *   0 .. 0.48     ~865px  the image opens, at one even rate
   *   0.50 .. 0.64  ~900-1150px  the copy rises into the opened image
   *   0.64 .. 1     ~650px  the frame simply holds
   *
   * That last stretch is the point of the whole budget: a finished frame
   * that stays put for the better part of a screen, so a fast flick cannot
   * carry the reader past the one thing the hero has to say. Everything
   * must land before 1.0 — that is where the sticky releases.
   *
   * The budget is also what sets the *perceived* speed of the rest of the
   * page. A sticky hero shows one screen of content however far you scroll
   * it, so every pixel spent here is a pixel where nothing goes by. Spend
   * too many and the page that follows reads as a blur by contrast — which
   * is exactly what 2400 did: 4.3 screens of hero against 5.6 of content.
   */
  const imageDone = 0.48;
  const copyFrom = 0.5;
  const copyTo = 0.64;

  const clipStart = useTransform(
    progress,
    [0, imageDone],
    [initialClipPercentage, 0]
  );
  /*
   * The window the picture opens through: rounded corners from the clip,
   * and a soft edge from a mask — two crossed linear ramps, so the
   * painting dissolves into the dark ground instead of ending on a line.
   *
   * The feather is in pixels, the same on all four sides — a percentage
   * made the long edges of a phone soft and its short ones hard. It is a
   * quarter of the window's shorter side, up to 48px: a fixed width would
   * be wider than the window in the first moments and the ramps would
   * cross into a hard step. Everything is derived from scrollY alone, so
   * the four stops can never come from different frames.
   */
  const clipPath = useMotionTemplate`inset(${clipStart}% round 24px)`;
  const edgeMask = useTransform(progress, (v) => {
    const p = Math.min(1, Math.max(0, v / imageDone));
    const s = initialClipPercentage * (1 - p);
    const e = finalClipPercentage + (100 - finalClipPercentage) * p;
    const shorter =
      typeof window === 'undefined'
        ? 0
        : Math.min(window.innerWidth, window.innerHeight);
    const f = Math.min(48, (((e - s) / 100) * shorter) / 4);
    const ramp = (dir: string) =>
      `linear-gradient(to ${dir}, transparent ${s}%, #000 calc(${s}% + ${f}px), #000 calc(${e}% - ${f}px), transparent ${e}%)`;
    return `${ramp('right')}, ${ramp('bottom')}`;
  });

  /*
   * A whisper of settle rather than the original zoom. It is a scale over
   * a `cover` image, not a background-size: '100%' sizes the painting to
   * the frame's width only, so on a phone or any window taller than the
   * painting's 5:4 it stopped short of the bottom and ended on a hard
   * line above a band of plain forest.
   */
  const imageScale = useTransform(progress, [0, imageDone], [1.12, 1]);

  const contentOpacity = useTransform(progress, [copyFrom, copyTo], [0, 1]);
  const contentY = useTransform(progress, [copyFrom, copyTo], [28, 0]);
  const contentBlur = useTransform(
    progress,
    [copyFrom, copyTo],
    ['blur(6px)', 'blur(0px)']
  );
  // Invisible copy must not be clickable or tabbable.
  const contentPointer = useTransform(progress, (v) =>
    v > copyFrom ? 'auto' : 'none'
  );
  const veilOpacity = useTransform(progress, [copyFrom, copyTo], [0, 1]);

  /*
   * The hint sits at the exact point the image opens from, wrapped in a
   * faint glow — the light on the water the palette is named after. It
   * melts while the window opens rather than vanishing at the first
   * pixel: fading, growing a little and blurring over the first half of
   * the opening, so the glow reads as becoming the picture.
   */
  const hintEnd = imageDone * 0.55;
  const hintOpacity = useTransform(progress, [0, hintEnd], [1, 0]);
  const hintScale = useTransform(progress, [0, hintEnd], [1, 1.12]);
  const hintBlur = useTransform(progress, [0, hintEnd], ['blur(0px)', 'blur(8px)']);

  const mobile = mobileImage ?? desktopImage;

  return (
    <>
      <div
        className={cn('relative w-full', className)}
        style={{ height: reduce ? '100vh' : `calc(${budget}px + 100vh)` }}
      >
        <div className="sticky top-0 h-screen w-full overflow-hidden bg-forest">
          <motion.div
            className="absolute inset-0"
            style={
              reduce
                ? undefined
                : {
                    clipPath,
                    maskImage: edgeMask,
                    WebkitMaskImage: edgeMask,
                    // Visible only where both ramps are: the four soft edges.
                    maskComposite: 'intersect',
                    WebkitMaskComposite: 'source-in'
                    // No will-change here: Safari can keep a promoted
                    // layer's first clip and mask — a zero-size window —
                    // and never repaint it, which leaves a dark screen.
                  }
            }
          >
            <motion.div
              aria-hidden
              className="absolute inset-0 md:hidden"
              style={{
                backgroundImage: `url(${mobile})`,
                backgroundSize: 'cover',
                scale: reduce ? 1 : imageScale,
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat'
              }}
            />
            <motion.div
              aria-hidden
              className="absolute inset-0 hidden md:block"
              style={{
                backgroundImage: `url(${desktopImage})`,
                backgroundSize: 'cover',
                scale: reduce ? 1 : imageScale,
                backgroundPosition: 'center',
                backgroundRepeat: 'no-repeat'
              }}
            />

            <motion.div
              aria-hidden
              className="absolute inset-0 bg-gradient-to-r from-forest/95 via-forest/60 to-forest/15"
              style={reduce ? undefined : { opacity: veilOpacity }}
            />
          </motion.div>

          {children && (
            <motion.div
              // The small viewport, below the header; `my-auto` on the
              // child centres it without ever pushing its top out of view.
              className="hero-safe relative flex flex-col pt-16 [&>*]:my-auto"
              style={
                reduce
                  ? undefined
                  : {
                      opacity: contentOpacity,
                      y: contentY,
                      filter: contentBlur,
                      pointerEvents: contentPointer
                    }
              }
            >
              {children}
            </motion.div>
          )}

          {scrollHint && !reduce && (
            <motion.div
              aria-hidden
              style={{ opacity: hintOpacity, scale: hintScale, filter: hintBlur }}
              className="hero-safe pointer-events-none absolute inset-x-0 top-0 flex items-center justify-center pt-16"
            >
              <div className="relative flex flex-col items-center">
                {/* The glow: a soft ellipse of warm light that slowly breathes.
                    Centred through x/y rather than translate classes, which
                    the breathing scale would otherwise overwrite. */}
                <motion.span
                  className="absolute left-1/2 top-1/2 h-56 w-80 rounded-full bg-[radial-gradient(ellipse_at_center,rgb(199_187_116/0.28),rgb(199_187_116/0.08)_45%,transparent_70%)] blur-2xl"
                  style={{ x: '-50%', y: '-50%' }}
                  animate={{ opacity: [0.6, 1, 0.6], scale: [0.94, 1.06, 0.94] }}
                  transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut' }}
                />
                {/* pl- balances the trailing letter-spacing, so the word
                    centres on its letters rather than on its box. */}
                <span className="relative pl-[0.4em] text-xs font-medium uppercase tracking-[0.4em] text-glow/90 [text-shadow:0_0_16px_rgb(199_187_116/0.55)]">
                  {scrollHint}
                </span>
                {/* The trail: a thread of light running down from the word. */}
                <motion.span
                  className="relative mt-4 block h-12 w-px origin-top bg-gradient-to-b from-glow/80 to-transparent"
                  animate={{ scaleY: [0.35, 1, 0.35], opacity: [0.4, 1, 0.4] }}
                  transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
                />
              </div>
            </motion.div>
          )}
        </div>
      </div>
      {/* The hero's lower edge, carried softly into the page: its sticky
          frame must stay solid while it plays, so the fade is a strip
          after it rather than a mask on it. It tucks 1px under the hero:
          butted edge to edge, the two left a hairline of page showing
          through at some scroll positions. */}
      <div
        aria-hidden
        className={cn(
          'relative -mt-px h-[calc(3rem+1px)]',
          // Dark to dark, it also tucks 4px under the next section: butted
          // edge to edge, the page showed through as a light hairline.
          continueDark ? '-mb-1 bg-forest' : 'fade-from-forest'
        )}
      />
    </>
  );
}

export default SmoothScrollHero;
