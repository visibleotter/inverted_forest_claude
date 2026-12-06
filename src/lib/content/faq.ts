export type FaqItem = { q: string; a: string };

/**
 * Pictures for the split-panel FAQ (home and /faq), one per question and
 * cycled when there are more questions: the course covers, then the hero.
 */
export const FAQ_IMAGES = [
  '/images/courses/greek-philosophy.jpg',
  '/images/courses/ancient-greece.jpg',
  '/images/courses/ancient-mythology.jpg',
  '/images/courses/prehistoric-mindset.jpg',
  '/images/hero.webp'
];

/**
 * FAQ entries kept in the catalogues but not shown on the site.
 *
 * Hidden by position rather than deleted: the admin's edits are stored
 * against positions (`faq.items.6.a`), so removing an entry from the JSON
 * would quietly move every later answer onto the wrong question.
 *
 * 4 — "What language are classes in?" (hidden 2026-12-02 at the owner's
 *     request).
 */
const HIDDEN = new Set([4]);

export function visibleFaq(items: FaqItem[]): FaqItem[] {
  return items.filter((_, i) => !HIDDEN.has(i));
}
