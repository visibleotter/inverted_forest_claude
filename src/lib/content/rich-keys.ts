/**
 * The strings the site renders through `RichText`, and so the ones the
 * admin offers formatting tools for.
 *
 * Kept to body copy: paragraphs a reader reads. Headings, buttons, menu
 * items and form labels stay plain — formatting there would fight the
 * design, and their components print the string as it is, so markup
 * typed into them would show as stray asterisks.
 *
 * Adding a key here is half the job: its component must render it with
 * `<RichText>` as well.
 */
const RICH: (string | RegExp)[] = [
  'home.heroSubtitle',
  'home.manifesto',
  /^home\.why\dText$/,
  /^home\.how\dText$/,
  'about.intro',
  /^about\.story\d$/,
  'about.ctaText',
  'courses.intro',
  'contacts.intro',
  'faq.intro',
  /^faq\.items\.\d+\.a$/
];

export function isRichKey(key: string): boolean {
  return RICH.some((rule) => (typeof rule === 'string' ? rule === key : rule.test(key)));
}
