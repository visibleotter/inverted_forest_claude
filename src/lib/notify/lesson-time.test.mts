import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isQuietHour, lessonToday, zonedInstant } from './lesson-time.ts';

// A Tuesday-evening group in Israel. 2026-12-08 is a Tuesday (winter, UTC+2).
const group = {
  weekday: 2,
  startTime: '19:00',
  timezone: 'Asia/Jerusalem',
  startDate: '2026-12-01',
  endDate: '2027-03-30'
};
const tuesdayMorning = new Date('2026-12-08T08:00:00Z'); // 10:00 local

test('wall-clock time in Israel becomes the right instant, winter and summer', () => {
  assert.equal(zonedInstant('2026-12-08', '19:00', 'Asia/Jerusalem').toISOString(), '2026-12-08T17:00:00.000Z');
  assert.equal(zonedInstant('2027-06-08', '19:00', 'Asia/Jerusalem').toISOString(), '2027-06-08T16:00:00.000Z');
});

test('the morning of a lesson day finds that lesson', () => {
  const lesson = lessonToday(group, tuesdayMorning);
  assert.equal(lesson?.date, '2026-12-08');
  assert.equal(lesson?.at.toISOString(), '2026-12-08T17:00:00.000Z');
});

test('another weekday, or a lesson already begun: nothing', () => {
  assert.equal(lessonToday(group, new Date('2026-12-09T08:00:00Z')), null); // Wednesday
  assert.equal(lessonToday({ ...group, startTime: '09:30' }, tuesdayMorning), null); // began at 09:30
});

test('no reminders before the start date or after the end date', () => {
  assert.equal(lessonToday({ ...group, startDate: '2026-12-15' }, tuesdayMorning), null);
  assert.equal(lessonToday({ ...group, endDate: '2026-12-01' }, tuesdayMorning), null);
});

test('quiet hours are 21:00 to 09:00 in Israel, winter and summer', () => {
  assert.equal(isQuietHour(new Date('2026-12-08T06:59:00Z')), true); // 08:59 winter
  assert.equal(isQuietHour(new Date('2026-12-08T07:00:00Z')), false); // 09:00
  assert.equal(isQuietHour(new Date('2026-12-08T18:59:00Z')), false); // 20:59
  assert.equal(isQuietHour(new Date('2026-12-08T19:00:00Z')), true); // 21:00
  assert.equal(isQuietHour(new Date('2027-06-08T06:30:00Z')), false); // 09:30 summer
  assert.equal(isQuietHour(new Date('2027-06-08T05:30:00Z')), true); // 08:30 summer
});
