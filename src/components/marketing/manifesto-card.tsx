import { FadeIn } from '@/components/ui/fade-in';
import { RichText } from '@/components/ui/rich-text';
import { cn } from '@/lib/utils';

/**
 * A pane of the manifesto by the fire: frosted glass over a skewed slab of
 * colour that straightens on hover, with two small glass motes drifting
 * out from behind it.
 *
 * Adapted from a "skew card" showcase. Its neon gradients are swapped for
 * the palette (the warm glow and the misty sage, each falling to fern),
 * and its translucent white pane for a forest one: paper text needs the
 * dark ground under it, whatever colour shows through. No call to action —
 * this is reading matter. The geometry and the hover live in globals.css
 * under `.manifesto-card`.
 */

const TONES = {
  glow: 'linear-gradient(315deg, rgb(var(--c-glow)), rgb(var(--c-fern)))',
  sage: 'linear-gradient(315deg, rgb(var(--c-sage)), rgb(var(--c-fern)))'
} as const;

export function ManifestoCard({
  tone,
  delay = 0,
  className,
  text
}: {
  tone: keyof typeof TONES;
  delay?: number;
  className?: string;
  /** The admin's copy, formatting markup and all. */
  text: string;
}) {
  const slab = { background: TONES[tone] };
  return (
    <div className={cn('manifesto-card group', className)}>
      <span aria-hidden className="manifesto-card-slab" style={slab} />
      <span
        aria-hidden
        className="manifesto-card-slab manifesto-card-slab--haze"
        style={slab}
      />
      <span aria-hidden className="manifesto-card-motes">
        <span className="manifesto-card-mote manifesto-card-mote--a" />
        <span className="manifesto-card-mote manifesto-card-mote--b" />
      </span>
      {/*
        FadeIn sits inside the pane, not around the card: it animates a
        blur filter, and a filtered ancestor would stop the pane's
        backdrop-blur from seeing the slab behind it.
      */}
      <div className="manifesto-card-pane">
        <FadeIn delay={delay}>
          <RichText
            text={text}
            className="text-pretty text-lg leading-relaxed text-paper/90"
          />
        </FadeIn>
      </div>
    </div>
  );
}
