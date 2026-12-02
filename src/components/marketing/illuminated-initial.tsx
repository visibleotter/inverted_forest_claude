import { cn } from '@/lib/utils';

/**
 * An illuminated initial in the manner of Insular manuscripts — a dark
 * panel framed by a two-strand interlace with true over-and-under
 * crossings, a triskele roundel in each corner, and the letter itself in
 * the warm light of the palette, outlined in a row of dots the way the
 * scribes outlined theirs.
 *
 * Original drawing, generated from geometry so it works for any letter,
 * Cyrillic or Latin. Palette only: glow sits on forest, never on paper.
 *
 * On hover the page wakes a little: the roundels turn a third of a turn
 * (a triskele lands back on itself), a thread of light runs along the
 * interlace, the dots shimmer and the letter lifts. Reduced motion keeps
 * it still. The visible letter is hidden from assistive technology; the
 * real letter stays in the text for screen readers.
 */

const SIZE = 120;
const BAND = 10.5; // centre line of the interlace band
const AMP = 3.1; // strand amplitude
const EDGE_FROM = 20;
const EDGE_TO = 100;
const TWISTS = 6; // full periods along one edge
const PERIOD = (EDGE_TO - EDGE_FROM) / TWISTS;

/** One strand along a horizontal edge at y = BAND, as polyline points. */
function strand(phase: 1 | -1, from = EDGE_FROM, to = EDGE_TO): string {
  const pts: string[] = [];
  const steps = Math.round((to - from) * 2);
  for (let i = 0; i <= steps; i++) {
    const x = from + ((to - from) * i) / steps;
    const y = BAND + phase * AMP * Math.sin((2 * Math.PI * (x - EDGE_FROM)) / PERIOD);
    pts.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return `M${pts.join('L')}`;
}

const STRAND_A = strand(1);
const STRAND_B = strand(-1);

/**
 * Crossings fall every half period. Strand B is drawn over A along its
 * whole length; at every other crossing a short piece of A is drawn again
 * on top, so the two strands genuinely weave.
 */
const A_OVER: string[] = [];
for (let k = 0; k <= TWISTS * 2; k += 2) {
  const cx = EDGE_FROM + (k * PERIOD) / 2;
  const from = Math.max(EDGE_FROM, cx - PERIOD / 4);
  const to = Math.min(EDGE_TO, cx + PERIOD / 4);
  if (to > from) A_OVER.push(strand(1, from, to));
}

/** A triskele: three arms spiralling out of the centre. */
function triskele(r: number): string {
  const arms: string[] = [];
  for (let k = 0; k < 3; k++) {
    const pts: string[] = [];
    for (let i = 0; i <= 40; i++) {
      const t = i / 40;
      const a = (2 * Math.PI * k) / 3 + t * 2.1 * Math.PI;
      const rr = r * (0.12 + 0.88 * t);
      pts.push(`${(rr * Math.cos(a)).toFixed(2)},${(rr * Math.sin(a)).toFixed(2)}`);
    }
    arms.push(`M${pts.join('L')}`);
  }
  return arms.join(' ');
}

const TRISKELE = triskele(5);

/** The four edges are one band drawn four times, rotated about the centre. */
const EDGES = [0, 90, 180, 270];
const CORNERS: [number, number][] = [
  [BAND, BAND],
  [SIZE - BAND, BAND],
  [SIZE - BAND, SIZE - BAND],
  [BAND, SIZE - BAND]
];

/** Wide letters need a smaller size to sit inside the field. */
const WIDE = /[ШЩЖМЮЫФWMÆŒ]/;

export function IlluminatedInitial({
  letter,
  className
}: {
  letter: string;
  className?: string;
}) {
  const fontSize = WIDE.test(letter) ? 54 : 66;

  return (
    <span
      aria-hidden
      className={cn(
        'illum float-left mb-1 mr-4 mt-1.5 block h-28 w-28 select-none sm:h-32 sm:w-32',
        className
      )}
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="h-full w-full" role="presentation">
        <defs>
          {/* Faint dot field inside the letter panel. */}
          <pattern id="illum-field" width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="0.55" fill="rgb(var(--c-moss))" />
          </pattern>
        </defs>

        {/* Ground and frame */}
        <rect x="1" y="1" width="118" height="118" rx="7" fill="rgb(var(--c-forest))" />
        <rect x="3.5" y="3.5" width="113" height="113" rx="5" fill="none" stroke="rgb(var(--c-glow))" strokeWidth="0.7" />
        <rect x="17.5" y="17.5" width="85" height="85" rx="2" fill="rgb(var(--c-fern))" />
        <rect x="17.5" y="17.5" width="85" height="85" rx="2" fill="url(#illum-field)" />
        <rect x="17.5" y="17.5" width="85" height="85" rx="2" fill="none" stroke="rgb(var(--c-glow))" strokeWidth="0.7" />

        {/* Interlace: the same woven band on all four edges */}
        {EDGES.map((deg) => (
          <g key={deg} transform={`rotate(${deg} 60 60)`} fill="none" strokeLinecap="round">
            <path d={STRAND_A} stroke="rgb(var(--c-forest))" strokeWidth="4.2" />
            <path d={STRAND_A} stroke="rgb(var(--c-sage))" strokeWidth="2.2" />
            <path d={STRAND_B} stroke="rgb(var(--c-forest))" strokeWidth="4.2" />
            <path d={STRAND_B} stroke="rgb(var(--c-sage))" strokeWidth="2.2" />
            {A_OVER.map((d, i) => (
              <g key={i}>
                <path d={d} stroke="rgb(var(--c-forest))" strokeWidth="4.2" />
                <path d={d} stroke="rgb(var(--c-sage))" strokeWidth="2.2" />
              </g>
            ))}
            {/* The thread of light that runs along the strands on hover. */}
            <path className="illum-flow" d={STRAND_A} stroke="rgb(var(--c-glow))" strokeWidth="0.6" />
            <path className="illum-flow" d={STRAND_B} stroke="rgb(var(--c-glow))" strokeWidth="0.6" />
          </g>
        ))}

        {/* Corner roundels */}
        {CORNERS.map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${y})`}>
            <circle r="7.2" fill="rgb(var(--c-forest))" stroke="rgb(var(--c-glow))" strokeWidth="0.8" />
            <g className="illum-spiral">
              <path d={TRISKELE} fill="none" stroke="rgb(var(--c-glow))" strokeWidth="0.9" strokeLinecap="round" />
              <circle r="0.9" fill="rgb(var(--c-glow))" />
            </g>
          </g>
        ))}

        {/* The letter, its dotted contour, and a dark keyline between them */}
        <g className="illum-letter font-display" fontWeight="700" fontSize={fontSize} textAnchor="middle">
          <text x="60" y="60" dy="0.35em" fill="rgb(var(--c-glow))" stroke="rgb(var(--c-forest))" strokeWidth="1.2" paintOrder="stroke">
            {letter}
          </text>
          <text
            className="illum-dots"
            x="60"
            y="60"
            dy="0.35em"
            fill="none"
            stroke="rgb(var(--c-paper))"
            strokeWidth="1.5"
            strokeDasharray="0 4.2"
            strokeLinecap="round"
          >
            {letter}
          </text>
        </g>
      </svg>
    </span>
  );
}
