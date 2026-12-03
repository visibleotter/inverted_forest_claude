'use client';

import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Eye,
  Italic,
  Link2
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useCallback, useRef, useState } from 'react';
import { RichText } from '@/components/ui/rich-text';
import { ALIGN_MARKERS, readAlign, safeHref, type Align } from '@/lib/rich-text';
import { cn } from '@/lib/utils';

/**
 * A copy field with the basic text tools: bold, italic, link and
 * paragraph alignment, plus a preview of how the text will read.
 *
 * The tools only type the markup described in `src/lib/rich-text.ts` into
 * the box — the box stays a plain textarea, so what is saved is exactly
 * what is seen, nothing is hidden behind a visual editor, and it can be
 * fixed by hand. Edits go through the browser's own text insertion so
 * Ctrl+Z still undoes them.
 */

const ALIGNS: { align: Align; icon: typeof AlignLeft; label: string }[] = [
  { align: 'left', icon: AlignLeft, label: 'toolAlignLeft' },
  { align: 'center', icon: AlignCenter, label: 'toolAlignCenter' },
  { align: 'right', icon: AlignRight, label: 'toolAlignRight' },
  { align: 'justify', icon: AlignJustify, label: 'toolAlignJustify' }
];

/** Start of the paragraph the cursor is in: just after the last blank line. */
function paragraphStart(value: string, cursor: number): number {
  const before = value.slice(0, cursor);
  const gap = /\n[ \t]*\n/g;
  let start = 0;
  for (let m = gap.exec(before); m; m = gap.exec(before)) start = m.index + m[0].length;
  return start;
}

export function RichField({
  id,
  name,
  label,
  value,
  fallback,
  className
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  fallback: string;
  className: string;
}) {
  const t = useTranslations('admin.content');
  const ref = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(value);
  const [preview, setPreview] = useState(false);
  const [align, setAlign] = useState<Align | null>(null);

  const syncAlign = useCallback(() => {
    const box = ref.current;
    if (!box) return;
    const start = paragraphStart(box.value, box.selectionStart);
    setAlign(readAlign(box.value.slice(start)).align);
  }, []);

  /** Replace a range so that Ctrl+Z can take it back, then select. */
  const replace = (start: number, end: number, insert: string, selStart: number, selEnd: number) => {
    const box = ref.current;
    if (!box) return;
    box.focus();
    box.setSelectionRange(start, end);
    const done =
      insert.length > 0
        ? document.execCommand('insertText', false, insert)
        : document.execCommand('delete');
    if (!done) box.setRangeText(insert, start, end, 'end');
    box.setSelectionRange(selStart, selEnd);
    setText(box.value);
    syncAlign();
  };

  /** An empty box means "the shipped text"; tools work on that text. */
  const ensureText = (): HTMLTextAreaElement | null => {
    const box = ref.current;
    if (box && box.value === '' && fallback) {
      box.focus();
      box.select();
      if (!document.execCommand('insertText', false, fallback)) box.value = fallback;
      box.setSelectionRange(0, 0);
      setText(box.value);
    }
    return box;
  };

  const wrap = (mark: string, placeholder: string) => {
    const box = ensureText();
    if (!box) return;
    const { selectionStart: s, selectionEnd: e, value: v } = box;
    // Pressed again on the same words: take the marks off.
    if (v.slice(s - mark.length, s) === mark && v.slice(e, e + mark.length) === mark) {
      const inner = v.slice(s, e);
      replace(s - mark.length, e + mark.length, inner, s - mark.length, e - mark.length);
      return;
    }
    const inner = v.slice(s, e) || placeholder;
    replace(s, e, mark + inner + mark, s + mark.length, s + mark.length + inner.length);
  };

  const link = () => {
    const box = ensureText();
    if (!box) return;
    const url = window.prompt(t('linkPrompt'), 'https://');
    if (url === null) return;
    const href = safeHref(url);
    if (!href) {
      window.alert(t('linkInvalid'));
      return;
    }
    const { selectionStart: s, selectionEnd: e, value: v } = box;
    const words = v.slice(s, e) || t('toolLink').toLowerCase();
    const insert = `[${words}](${href})`;
    replace(s, e, insert, s + 1, s + 1 + words.length);
  };

  const setParagraphAlign = (next: Align) => {
    const box = ensureText();
    if (!box) return;
    const v = box.value;
    const start = paragraphStart(v, box.selectionStart);
    const paragraph = v.slice(start);
    const { align: current, rest } = readAlign(paragraph);
    const markerLength = paragraph.length - rest.length;
    // The same button again clears the marker: back to the page's own.
    const insert = current === next ? '' : `${ALIGN_MARKERS[next]} `;
    const cursor = box.selectionStart - markerLength + insert.length;
    replace(start, start + markerLength, insert, Math.max(start, cursor), Math.max(start, cursor));
  };

  const tool =
    'inline-flex h-8 w-8 items-center justify-center rounded-btn text-muted-foreground transition-colors hover:bg-muted hover:text-foreground';

  return (
    <div>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="block text-xs font-medium text-muted-foreground">
          {label}
        </label>
        <div
          role="toolbar"
          aria-label={label}
          aria-controls={id}
          className="flex flex-wrap items-center gap-0.5 rounded-btn border border-border bg-background p-0.5"
        >
          <button type="button" className={tool} title={t('toolBold')} aria-label={t('toolBold')} onClick={() => wrap('**', t('toolBold').toLowerCase())}>
            <Bold className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" className={tool} title={t('toolItalic')} aria-label={t('toolItalic')} onClick={() => wrap('*', t('toolItalic').toLowerCase())}>
            <Italic className="h-4 w-4" aria-hidden />
          </button>
          <button type="button" className={tool} title={t('toolLink')} aria-label={t('toolLink')} onClick={link}>
            <Link2 className="h-4 w-4" aria-hidden />
          </button>
          <span aria-hidden className="mx-0.5 h-5 w-px bg-border" />
          {ALIGNS.map(({ align: a, icon: Icon, label: key }) => (
            <button
              key={a}
              type="button"
              className={cn(tool, align === a && 'bg-accent/10 text-accent')}
              title={t(key as 'toolAlignLeft')}
              aria-label={t(key as 'toolAlignLeft')}
              aria-pressed={align === a}
              onClick={() => setParagraphAlign(a)}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          ))}
          <span aria-hidden className="mx-0.5 h-5 w-px bg-border" />
          <button
            type="button"
            className={cn(tool, preview && 'bg-accent/10 text-accent')}
            title={t('toolPreview')}
            aria-label={t('toolPreview')}
            aria-pressed={preview}
            onClick={() => setPreview((p) => !p)}
          >
            <Eye className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
      <textarea
        ref={ref}
        id={id}
        name={name}
        defaultValue={value}
        placeholder={fallback}
        rows={Math.min(10, Math.ceil(fallback.length / 70) + 2)}
        className={className}
        onInput={(event) => setText(event.currentTarget.value)}
        onSelect={syncAlign}
        onKeyUp={syncAlign}
        onClick={syncAlign}
      />
      {preview && (
        <div className="mt-2 rounded-btn border border-dashed border-border bg-background px-3 py-2 text-sm leading-relaxed">
          <RichText text={text || fallback} />
        </div>
      )}
    </div>
  );
}
