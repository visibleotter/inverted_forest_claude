import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addMonthsClamped,
  coverageEnd,
  nextGroupId,
  nextSlug,
  nextWeekdayAfter,
  shiftedCoverage,
  slotClashes,
  type CohortLike
} from './cohorts.ts';

const group = (over: Partial<CohortLike>): CohortLike => ({
  id: 'group_1',
  weekday: 2,
  time: '20:00',
  startDate: '2027-01-05',
  startDateConfirmed: true,
  endDate: '2027-03-30',
  status: 'in_progress',
  ...over
});

test('months are added without spilling over', () => {
  assert.equal(addMonthsClamped('2027-01-31', 1), '2027-02-28');
  assert.equal(addMonthsClamped('2026-12-20', 1), '2027-01-20');
  assert.equal(addMonthsClamped('2026-12-20', 3), '2027-03-20');
});

test('coverage starts with the group, not with an early payment', () => {
  const base = { firstPaid: '2026-12-20', paidMonths: 1, startDate: '2027-02-02' };
  assert.equal(coverageEnd({ ...base, confirmed: true }), '2027-03-02');
  assert.equal(coverageEnd({ ...base, confirmed: false }), '2027-01-20');
});

test('a late joiner is covered from their own payment', () => {
  assert.equal(
    coverageEnd({ startDate: '2027-01-05', confirmed: true, firstPaid: '2027-01-25', paidMonths: 1 }),
    '2027-02-25'
  );
});

test('confirming the start moves coverage; correcting it moves it back', () => {
  const paid = { firstPaid: '2026-12-20', paidMonths: 1 };
  const placeholder = { startDate: '2026-10-06', confirmed: false };
  const typo = { startDate: '2028-02-01', confirmed: true };
  const right = { startDate: '2027-02-02', confirmed: true };
  const first = shiftedCoverage({ ...paid, current: '2027-01-20', before: placeholder, after: typo });
  assert.equal(first, '2028-03-01');
  assert.equal(shiftedCoverage({ ...paid, current: first, before: typo, after: right }), '2027-03-02');
});

test('coverage extended by hand is never shortened', () => {
  assert.equal(
    shiftedCoverage({
      current: '2027-06-01',
      before: { startDate: '2026-10-06', confirmed: false },
      after: { startDate: '2027-02-02', confirmed: true },
      firstPaid: '2026-12-20',
      paidMonths: 1
    }),
    '2027-06-01'
  );
});

test('the next intake gets the next lesson day, id and slug', () => {
  assert.equal(nextWeekdayAfter('2027-03-30', 2), '2027-04-06');
  assert.equal(nextWeekdayAfter('2027-03-31', 2), '2027-04-06');
  assert.equal(nextGroupId(['group_101', 'group_117', 'group_draft']), 'group_118');
  assert.equal(nextSlug('myth-tue-20', ['myth-tue-20']), 'myth-tue-20-n2');
  assert.equal(nextSlug('myth-tue-20-n2', ['myth-tue-20', 'myth-tue-20-n2']), 'myth-tue-20-n3');
});

test('intakes one after another in a slot do not clash; overlapping ones do', () => {
  const old = group({});
  const next = group({ id: 'group_2', startDate: '2027-04-06', endDate: '2027-06-29', status: 'enrolling' });
  assert.deepEqual(slotClashes(next, [old, next]), []);
  const early = { ...next, startDate: '2027-03-30' };
  assert.equal(slotClashes(early, [old, early])[0]?.kind, 'overlap');
});

test('an undated intake sees who holds its slot, or who else is gathering', () => {
  const undated = group({ id: 'group_2', startDateConfirmed: false, status: 'enrolling' });
  assert.deepEqual(slotClashes(undated, [group({})]), [
    { id: 'group_1', kind: 'occupied', until: '2027-03-30' }
  ]);
  const other = group({ id: 'group_3', startDateConfirmed: false, status: 'enrolling' });
  assert.equal(slotClashes(undated, [other])[0]?.kind, 'sharing');
});

test('finished groups and other times never clash', () => {
  const g = group({ id: 'group_2' });
  assert.deepEqual(
    slotClashes(g, [
      group({ status: 'completed' }),
      group({ id: 'group_4', weekday: 3 }),
      group({ id: 'group_5', time: '18:00' })
    ]),
    []
  );
});
