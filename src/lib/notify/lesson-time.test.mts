import assert from 'node:assert/strict';
import { test } from 'node:test';
import { upcomingLesson, zonedInstant } from './lesson-time.ts';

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
