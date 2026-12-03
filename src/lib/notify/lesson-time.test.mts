import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isQuietHour, upcomingLesson, zonedInstant } from './lesson-time.ts';

// A Tuesday-evening group in Israel. 2026-12-08 is a Tuesday (winter, UTC+2).
const group = {
  weekday: 2,
  startTime: '19:00',
  timezone: 'Asia/Jerusalem',
  startDate: '2026-12-01',
  endDate: '2027-03-30'
};

test('wall-clock time in Israel becomes the right instant, winter and summer', () => {
  assert.equal(zonedInstant('2026-12-08', '19:00', 'Asia/Jerusalem').toISOString(), '2026-12-08T17:00:00.000Z');
  assert.equal(zonedInstant('2027-06-08', '19:00', 'Asia/Jerusalem').toISOString(), '2027-06-08T16:00:00.000Z');
});

test('a lesson an hour away is due, at its own date', () => {
  const lesson = upcomingLesson(group, new Date('2026-12-08T16:00:00Z')); // 18:00 local
  assert.equal(lesson?.date, '2026-12-08');
});

test('too early, already started, or the wrong day: nothing', () => {
  assert.equal(upcomingLesson(group, new Date('2026-12-08T15:30:00Z')), null); // 17:30, 90 min ahead
  assert.equal(upcomingLesson(group, new Date('2026-12-08T17:05:00Z')), null); // started
  assert.equal(upcomingLesson(group, new Date('2026-12-09T16:00:00Z')), null); // Wednesday
});

test('no reminders before the start date or after the end date', () => {
  assert.equal(upcomingLesson({ ...group, startDate: '2026-12-15' }, new Date('2026-12-08T16:00:00Z')), null);
  assert.equal(upcomingLesson({ ...group, endDate: '2026-12-01' }, new Date('2026-12-08T16:00:00Z')), null);
});

test('a lesson just after midnight is reminded the evening before', () => {
  const late = { ...group, weekday: 3, startTime: '00:30' }; // Wednesday 00:30 local
  const lesson = upcomingLesson(late, new Date('2026-12-08T21:45:00Z')); // Tue 23:45 local
  assert.equal(lesson?.date, '2026-12-09');
});

test('quiet hours are 21:00 to 09:00 in Israel, winter and summer', () => {
  assert.equal(isQuietHour(new Date('2026-12-08T06:59:00Z')), true); // 08:59 winter
  assert.equal(isQuietHour(new Date('2026-12-08T07:00:00Z')), false); // 09:00
  assert.equal(isQuietHour(new Date('2026-12-08T18:59:00Z')), false); // 20:59
  assert.equal(isQuietHour(new Date('2026-12-08T19:00:00Z')), true); // 21:00
  assert.equal(isQuietHour(new Date('2027-06-08T06:30:00Z')), false); // 09:30 summer
  assert.equal(isQuietHour(new Date('2027-06-08T05:30:00Z')), true); // 08:30 summer
});
