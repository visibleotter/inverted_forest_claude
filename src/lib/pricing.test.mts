import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fullCoursePrice, monthlyTotal } from './pricing.ts';

test('the whole course is 15% less than paying monthly, in whole shekels', () => {
  assert.equal(monthlyTotal(200, 3), 600);
  assert.equal(fullCoursePrice(200, 3), 510);
  assert.equal(fullCoursePrice(200, 2), 340);
  assert.equal(fullCoursePrice(190, 3), 485); // 484.5 rounds up
});
