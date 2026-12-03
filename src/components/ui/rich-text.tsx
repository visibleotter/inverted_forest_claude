import { Fragment } from 'react';
import { Link } from '@/i18n/navigation';
import { parseRich, type Align, type Inline } from '@/lib/rich-text';
import { cn } from '@/lib/utils';

/**
 * Body copy with the admin's formatting applied — paragraphs, line
 * breaks, bold, italic, links and per-paragraph alignment. The markup is
 * described in `src/lib/rich-text.ts`.
 *
 * Renders one element per paragraph with the caller's classes, so it can
 * stand in for an existing `<p className=…>{t('key')}</p>` without
 * changing the layout around it; paragraphs after the first get a gap
 * scaled to the type. Works on the server and in client components.
 */

const ALIGN_CLASS: Record<Align, string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
  justify: 'text-justify'
};

function renderInline(nodes: Inline[]): React.ReactNode {
  return nodes.map((node, i) => {
    switch (node.type) {
      case 'text':
        return <Fragment key={i}>{node.value}</Fragment>;
      case 'br':
        return <br key={i} />;
      case 'strong':
        return (
          <strong key={i} className="font-semibold">
            {renderInline(node.children)}
          </strong>
        );
      case 'em':
        return <em key={i}>{renderInline(node.children)}</em>;
      case 'link': {
        const className =
          'font-medium text-accent underline underline-offset-4 transition-colors hover:no-underline';
        // Site paths go through the locale-aware link, so /courses stays
        // in the reader's language.
        if (node.href.startsWith('/')) {
          return (
            <Link key={i} href={node.href} className={className}>
              {renderInline(node.children)}
            </Link>
          );
        }
        const external = /^https?:/i.test(node.href);
        return (
          <a
            key={i}
            href={node.href}
            className={className}
            {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          >
            {renderInline(node.children)}
          </a>
        );
      }
    }
  });
}

export function RichText({
  text,
  className,
  as: Tag = 'p'
}: {
  text: string;
  className?: string;
  as?: 'p' | 'div' | 'span';
}) {
  const blocks = parseRich(text);
  return (
    <>
      {blocks.map((block, i) => (
        <Tag
          key={i}
          className={cn(
            className,
            i > 0 && 'mt-[0.8em]',
            block.align && ALIGN_CLASS[block.align]
          )}
        >
          {renderInline(block.children)}
        </Tag>
      ))}
    </>
  );
}
