/**
 * The small markup the admin's text tools write, and its parser.
 *
 * Body copy edited in the admin can carry a little formatting. It is kept
 * as plain characters in the string itself, not HTML, so it survives the
 * catalogue, the database and ICU formatting untouched, reads sensibly in
 * a bare textarea, and can never inject markup into the page:
 *
 *   a blank line            starts a new paragraph
 *   a single line break     breaks the line inside a paragraph
 *   **words**               bold
 *   *words*                 italic
 *   [words](https://…)      a link — http(s), mailto:, tel:, a site path
 *                           like /courses, or an #anchor; anything else
 *                           shows its words without a link
 *   [по центру] at the start of a paragraph aligns that paragraph;
 *   likewise [по правому краю], [по ширине], [по левому краю]
 *   (or [center], [right], [justify], [left])
 *
 * Nothing here uses braces or angle brackets, so the markup can never be
 * mistaken for an ICU placeholder or a rich-text tag.
 */

export type Align = 'left' | 'center' | 'right' | 'justify';

export type Inline =
  | { type: 'text'; value: string }
  | { type: 'br' }
  | { type: 'strong'; children: Inline[] }
  | { type: 'em'; children: Inline[] }
  | { type: 'link'; href: string; children: Inline[] };

export interface Block {
  align: Align | null;
  children: Inline[];
}

/** The marker the toolbar writes for each alignment, in the editor's words. */
export const ALIGN_MARKERS: Record<Align, string> = {
  left: '[по левому краю]',
  center: '[по центру]',
  right: '[по правому краю]',
  justify: '[по ширине]'
};

const ALIGN_WORDS: Record<string, Align> = {
  'по левому краю': 'left',
  'слева': 'left',
  left: 'left',
  'по центру': 'center',
  'центр': 'center',
  center: 'center',
  'по правому краю': 'right',
  'справа': 'right',
  right: 'right',
  'по ширине': 'justify',
  justify: 'justify'
};

const ALIGN_PREFIX = /^\s*\[([^\]\n]+)\][ \t]*\n?/;

/** A paragraph's alignment marker, if it opens with one. */
export function readAlign(paragraph: string): { align: Align | null; rest: string } {
  const match = ALIGN_PREFIX.exec(paragraph);
  if (match) {
    const align = ALIGN_WORDS[match[1]!.trim().toLowerCase()];
    // A bracket that is a link, `[words](url)`, is not a marker.
    const isLink = paragraph[paragraph.indexOf(']') + 1] === '(';
    if (align && !isLink) {
      return { align, rest: paragraph.slice(match[0].length) };
    }
  }
  return { align: null, rest: paragraph };
}

/**
 * For copy cut into pieces shown apart (the two manifesto cards): a piece
 * that opens with no alignment marker takes the one the piece before it
 * opened with. The editor aligns the text as a whole; cutting it in two
 * should not leave the second half behind.
 */
export function carryAlign(parts: string[]): string[] {
  let carried: Align | null = null;
  return parts.map((part) => {
    const { align } = readAlign(part);
    if (align) {
      carried = align;
      return part;
    }
    return carried ? `${ALIGN_MARKERS[carried]} ${part}` : part;
  });
}

export function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Only addresses a reader can safely be sent to. */
export function safeHref(url: string): string | null {
  const href = url.trim();
  if (/^(https?:\/\/|mailto:|tel:)/i.test(href)) return href;
  if (href.startsWith('/') && !href.startsWith('//')) return href;
  if (/^#[\w-]+$/.test(href)) return href;
  return null;
}

const INLINE = /\*\*([\s\S]+?)\*\*|\*([^*\n]+?)\*|\[([^\]\n]+)\]\(([^)\s]+)\)/g;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const pushText = (value: string) => {
    value.split('\n').forEach((line, i) => {
      if (i > 0) out.push({ type: 'br' });
      if (line) out.push({ type: 'text', value: line });
    });
  };

  let last = 0;
  INLINE.lastIndex = 0;
  for (let m = INLINE.exec(text); m; m = INLINE.exec(text)) {
    if (m.index > last) pushText(text.slice(last, m.index));
    if (m[1] !== undefined) {
      out.push({ type: 'strong', children: parseInline(m[1]) });
    } else if (m[2] !== undefined) {
      out.push({ type: 'em', children: parseInline(m[2]) });
    } else {
      const href = safeHref(m[4]!);
      const children = parseInline(m[3]!);
      if (href) out.push({ type: 'link', href, children });
      else out.push(...children);
    }
    last = m.index + m[0].length;
    // Recursion shares the global regex; put the cursor back.
    INLINE.lastIndex = last;
  }
  if (last < text.length) pushText(text.slice(last));
  return out;
}

export function parseRich(text: string): Block[] {
  return splitParagraphs(text).map((paragraph) => {
    const { align, rest } = readAlign(paragraph);
    return { align, children: parseInline(rest.trim()) };
  });
}

/** The words alone — for alt text, structured data and search snippets. */
export function plainText(text: string): string {
  const flat = (nodes: Inline[]): string =>
    nodes
      .map((n) =>
        n.type === 'text' ? n.value : n.type === 'br' ? ' ' : flat(n.children)
      )
      .join('');
  return parseRich(text)
    .map((block) => flat(block.children))
    .join(' ');
}
