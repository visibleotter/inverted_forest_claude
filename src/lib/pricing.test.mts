import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  fullCoursePrice,
  monthlyTotal,
  subscriptionMonthlyPrice,
  subscriptionTotal
} from './pricing.ts';

test('the subscription is 15% less per month, in whole shekels', () => {
  assert.equal(subscriptionMonthlyPrice(200), 170);
  assert.equal(subscriptionMonthlyPrice(220), 187);
  assert.equal(subscriptionMonthlyPrice(190), 162); // 161.5 rounds up
  assert.equal(subscriptionTotal(200, 3), 510);
  assert.equal(subscriptionTotal(220, 2), 374);
});

test('paying month by month adds up at the full price', () => {
  assert.equal(monthlyTotal(200, 3), 600);
});

test('the old whole-course price is still readable', () => {
  assert.equal(fullCoursePrice(200, 3), 510);
  assert.equal(fullCoursePrice(190, 3), 485);
});
