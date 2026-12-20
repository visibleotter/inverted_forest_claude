import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  parsePeriodOrderId,
  periodOrderId,
  signPayToken,
  verifyPayToken
} from './period-ids.ts';

const base = '3f2a9c1e-5b7d-4e8a-9c21-7d4e5f6a8b90';

test('a month order id round-trips and stays within Allpay’s 64 characters', () => {
  const id = periodOrderId(base, 2, 1);
  assert.equal(id, `${base}-p2-a1`);
  assert.ok(periodOrderId(base, 999, 999).length <= 64);
  assert.deepEqual(parsePeriodOrderId(id), { base, period: 2, attempt: 1 });
});

test('the enrollment’s own order id is not a month order id', () => {
  assert.equal(parsePeriodOrderId(base), null);
  assert.equal(parsePeriodOrderId(`${base}-p0-a1`), null);
});

test('a pay token verifies with its secret and nothing else', () => {
  const token = signPayToken('secret-one', base, 3);
  assert.deepEqual(verifyPayToken('secret-one', token), { enrollmentId: base, period: 3 });
  assert.equal(verifyPayToken('secret-two', token), null);
});

test('an edited token is refused', () => {
  const token = signPayToken('s', base, 2);
  const [, sig] = token.split('.');
  const forged = `${Buffer.from(`${base}.3`).toString('base64url')}.${sig}`;
  assert.equal(verifyPayToken('s', forged), null);
  assert.equal(verifyPayToken('s', `${token}.x`), null);
  assert.equal(verifyPayToken('s', 'garbage'), null);
});
