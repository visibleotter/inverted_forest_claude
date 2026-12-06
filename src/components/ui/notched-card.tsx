import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

/**
 * A card whose cover has a rounded notch bitten out of its bottom-right
 * corner, with the "open" arrow sitting in it. The cut is concentric with
 * the arrow disc and filleted where it meets the cover's edges.
 *
 * Adapted from «NotchedProjectCard» (21st.dev). Kept: the notch, the arrow,
 * the black-and-white cover that takes its colour back on hover. Changed:
 * - The notch is cut with a mask, not painted over in the page colour — the
 *   sections here sit on soft gradients, so a painted patch would show.
 * - The card is not one big link. It carries buttons (`actions`) in place
 *   of the original's tags, and links cannot nest; the cover and the arrow
 *   lead to `href`, the title too.
 * - Palette and radii are the site's; the cover goes grey only where there
 *   is a mouse to bring the colour back.
 */

const DISC = 56; // the arrow disc, px
const BLOCK = 72; // the notch, px — leaves a 16px ring around the disc
const FILLET = 24; // the curve where the cut meets the cover's edges, px

const R = BLOCK - DISC / 2;
const C = DISC / 2;
const S = BLOCK + FILLET;
// The notch, drawn in an S×S box sitting in the cover's bottom-right corner.
const NOTCH_PATH = [
  `M${S} 0`,
  `A${FILLET} ${FILLET} 0 0 1 ${S - FILLET} ${FILLET}`,
  `L${S - C} ${FILLET}`,
  `A${R} ${R} 0 0 0 ${FILLET} ${S - C}`,
  `L${FILLET} ${S - FILLET}`,
  `A${FILLET} ${FILLET} 0 0 1 0 ${S}`,
  `L${S} ${S}Z`
].join('');
const NOTCH_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='${S}' height='${S}'><path d='${NOTCH_PATH}'/></svg>`
)}")`;

const coverMask = {
  maskImage: `linear-gradient(#000 0 0), ${NOTCH_MASK}`,
  WebkitMaskImage: `linear-gradient(#000 0 0), ${NOTCH_MASK}`,
  maskPosition: '0 0, right bottom',
  WebkitMaskPosition: '0 0, right bottom',
  maskSize: `100% 100%, ${S}px ${S}px`,
  WebkitMaskSize: `100% 100%, ${S}px ${S}px`,
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat',
  maskComposite: 'exclude',
  WebkitMaskComposite: 'xor'
} as const;

export function NotchedCard({
  href,
  title,
  description,
  image,
  badge,
  openLabel,
  actions,
  className
}: {
  href: string;
  title: string;
  description?: string;
  image: string;
  /** A pill at the top of the cover, e.g. the course's subject. */
  badge?: string;
  /** Accessible name for the arrow, e.g. "Подробнее: Греческая философия". */
  openLabel: string;
  /** Buttons under the text, in place of the original's tags. */
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <article className={cn('group flex flex-col', className)}>
      <div className="relative">
        {/* The cover: a second way to the same page, so kept out of the tab order */}
        <Link href={href} tabIndex={-1} aria-hidden className="block">
          <div
            className="relative aspect-[4/3] overflow-hidden rounded-[20px] bg-muted"
            style={coverMask}
          >
            <Image
              src={image}
              alt=""
              fill
              sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 82vw"
              className="object-cover transition-[filter,transform] duration-500 group-hover:scale-[1.04] [@media(hover:hover)]:grayscale [@media(hover:hover)]:group-focus-within:grayscale-0 [@media(hover:hover)]:group-hover:grayscale-0 motion-reduce:transition-none"
            />
            {badge && (
              <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center pt-4">
                <span className="rounded-full border border-paper/40 bg-forest/70 px-3 py-1 text-xs font-medium text-paper backdrop-blur-md">
                  {badge}
                </span>
              </div>
            )}
          </div>
        </Link>

        {/* The arrow, nested in the notch */}
        <Link
          href={href}
          aria-label={openLabel}
          className="absolute bottom-0 right-0 flex items-center justify-center rounded-full bg-muted text-foreground outline-none transition-[background-color,color,transform] duration-300 hover:scale-105 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 group-hover:bg-primary group-hover:text-primary-foreground"
          style={{ width: DISC, height: DISC }}
        >
          <ArrowUpRight
            className="h-5 w-5 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
            aria-hidden
          />
        </Link>
      </div>

      <h3 className="mt-5 text-2xl font-semibold tracking-tight">
        <Link href={href} className="outline-none hover:text-accent focus-visible:underline">
          {title}
        </Link>
      </h3>
      {description && (
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
      )}
      {actions && <div className="mt-auto flex flex-wrap gap-3 pt-5">{actions}</div>}
    </article>
  );
}
