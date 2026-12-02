import assert from 'node:assert/strict';
import { test } from 'node:test';
import { splitInTwo } from './split-text.ts';

test('breaks on the sentence boundary nearest the middle', () => {
  const text = 'One two three. Four five six. Seven eight nine. Ten.';
  assert.deepEqual(splitInTwo(text), [
    'One two three. Four five six.',
    'Seven eight nine. Ten.'
  ]);
});

test('never changes a word: the halves rejoin into the original', () => {
  const text =
    'Цель наших курсов - мягкое знакомство с прошлым. Встреча с „совершенно иным“ - будь то архаический мир - освобождает. Подлинный диалог требует выхода. Ведь самый короткий путь лежит через длинную дорогу.';
  const parts = splitInTwo(text);
  assert.equal(parts.length, 2);
  assert.equal(parts.join(' '), text);
});

test('does not break after a quote that closes mid-sentence', () => {
  const text = 'Встреча с „иным“ - освобождает. Второе предложение здесь.';
  const parts = splitInTwo(text);
  assert.equal(parts[0], 'Встреча с „иным“ - освобождает.');
});

test('a blank line the editor left wins over the middle', () => {
  const text = 'Short.\n\nA much longer second part. With two sentences in it.';
  assert.deepEqual(splitInTwo(text), [
    'Short.',
    'A much longer second part. With two sentences in it.'
  ]);
});

test('a single sentence stays whole', () => {
  assert.deepEqual(splitInTwo('  Just one sentence here.  '), [
    'Just one sentence here.'
  ]);
});
