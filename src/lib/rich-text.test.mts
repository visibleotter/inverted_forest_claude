import assert from 'node:assert/strict';
import { test } from 'node:test';
import { carryAlign, parseInline, parseRich, plainText, safeHref } from './rich-text.ts';

test('plain text is one paragraph of text', () => {
  assert.deepEqual(parseRich('Just words.'), [
    { align: null, children: [{ type: 'text', value: 'Just words.' }] }
  ]);
});

test('a blank line starts a paragraph, a single break stays inside', () => {
  const blocks = parseRich('One\ntwo\n\nThree');
  assert.equal(blocks.length, 2);
  assert.deepEqual(blocks[0]!.children, [
    { type: 'text', value: 'One' },
    { type: 'br' },
    { type: 'text', value: 'two' }
  ]);
});

test('bold, italic and nesting', () => {
  assert.deepEqual(parseInline('a **b *c* e** d'), [
    { type: 'text', value: 'a ' },
    {
      type: 'strong',
      children: [
        { type: 'text', value: 'b ' },
        { type: 'em', children: [{ type: 'text', value: 'c' }] },
        { type: 'text', value: ' e' }
      ]
    },
    { type: 'text', value: ' d' }
  ]);
});

test('alignment marker opens a paragraph, in Russian or English', () => {
  const blocks = parseRich('[по центру] Centred.\n\n[right]\nRight.\n\nLeft.');
  assert.deepEqual(
    blocks.map((b) => b.align),
    ['center', 'right', null]
  );
  assert.deepEqual(blocks[0]!.children, [{ type: 'text', value: 'Centred.' }]);
  assert.deepEqual(blocks[1]!.children, [{ type: 'text', value: 'Right.' }]);
});

test('a link at the start of a paragraph is not an alignment marker', () => {
  const [block] = parseRich('[center](/courses) is a link');
  assert.equal(block!.align, null);
  assert.equal(block!.children[0]!.type, 'link');
});

test('links: safe addresses only', () => {
  assert.equal(safeHref('https://t.me/x'), 'https://t.me/x');
  assert.equal(safeHref('/courses'), '/courses');
  assert.equal(safeHref('mailto:a@b.c'), 'mailto:a@b.c');
  assert.equal(safeHref('javascript:alert(1)'), null);
  assert.equal(safeHref('//evil.example'), null);
  assert.deepEqual(parseInline('[x](javascript:alert(1))').map((n) => n.type), ['text', 'text']);
});

test('an unmatched asterisk stays as text', () => {
  assert.deepEqual(parseInline('5 * 3'), [{ type: 'text', value: '5 * 3' }]);
});

test('plainText drops the markup and keeps the words', () => {
  assert.equal(
    plainText('[по центру] **Hello** *there*\n\nSee [courses](/courses).'),
    'Hello there See courses.'
  );
});

test('a piece cut off without a marker takes the alignment before it', () => {
  const [first, second] = carryAlign(['[по центру] One. Two.', 'Three. Four.']);
  assert.equal(first, '[по центру] One. Two.');
  assert.equal(parseRich(second!)[0]!.align, 'center');
  assert.deepEqual(parseRich(second!)[0]!.children, [{ type: 'text', value: 'Three. Four.' }]);
});

test('a piece with its own marker keeps it, and nothing is added without one', () => {
  assert.deepEqual(carryAlign(['[center] A.', '[справа] B.']), ['[center] A.', '[справа] B.']);
  assert.deepEqual(carryAlign(['A.', 'B.']), ['A.', 'B.']);
});
