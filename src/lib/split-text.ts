/**
 * Split a block of copy into two halves for a two-part layout, without
 * changing a word of it.
 *
 * The copy is edited in the admin, so the layout cannot assume where the
 * break goes. An editor who wants a specific break leaves a blank line
 * there, and that wins. Otherwise the break falls on the sentence boundary
 * that leaves the two halves closest in length — never inside a sentence,
 * and a text of one sentence stays whole.
 */
export function splitInTwo(text: string): [string, string] | [string] {
  const trimmed = text.trim();

  const explicit = trimmed.split(/\n\s*\n/);
  if (explicit.length >= 2) {
    const [first, ...rest] = explicit;
    return [first.trim(), rest.join('\n\n').trim()];
  }

  // A boundary is end punctuation, optionally a closing quote or bracket,
  // then space, then the next sentence. Initials and abbreviations are
  // rare in this copy, and a near-miss only moves the break a sentence.
  const boundary = /[.!?…]["»“”)]?\s+(?=["«„“(]?[A-ZА-ЯЁ0-9])/g;
  const cuts: number[] = [];
  for (let match = boundary.exec(trimmed); match; match = boundary.exec(trimmed)) {
    cuts.push(match.index + match[0].length);
  }
  if (cuts.length === 0) return [trimmed];

  const half = trimmed.length / 2;
  const cut = cuts.reduce((best, c) =>
    Math.abs(c - half) < Math.abs(best - half) ? c : best
  );
  return [trimmed.slice(0, cut).trim(), trimmed.slice(cut).trim()];
}
