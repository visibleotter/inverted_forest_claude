import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Order ids and link tokens for months paid one at a time.
 *
 * No imports from the app, so the tests can load it directly.
 *
 * Order ids: month 1 is paid at registration under the enrollment's own
 * order id. Every later month gets `<base>-p<month>-a<attempt>`. Allpay
 * never accepts a paid or cancelled order id again, so a link that expired
 * and was cancelled is replaced by the next attempt, never reused.
 *
 * Tokens: the link a student gets in Telegram or by email is
 * `/pay/<token>`, not Allpay's own address. The token names the enrollment
 * and the month and carries an HMAC, so it cannot be guessed or edited
 * into someone else's month. It carries no expiry on purpose: an old
 * message opened late still lands on a page that knows whether the month
 * is paid.
 */

const PERIOD_ORDER = /^(.+)-p(\d{1,3})-a(\d{1,3})$/;

export function periodOrderId(base: string, period: number, attempt: number): string {
  return `${base}-p${period}-a${attempt}`;
}

export function parsePeriodOrderId(
  orderId: string
): { base: string; period: number; attempt: number } | null {
  const match = PERIOD_ORDER.exec(orderId);
  if (!match) return null;
  const period = Number(match[2]);
  const attempt = Number(match[3]);
  if (period < 1 || attempt < 1) return null;
  return { base: match[1], period, attempt };
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function mac(secret: string, body: string): string {
  return createHmac('sha256', secret).update(`pay-link:${body}`).digest().subarray(0, 16).toString('base64url');
}

export function signPayToken(secret: string, enrollmentId: string, period: number): string {
  const body = b64url(`${enrollmentId}.${period}`);
  return `${body}.${mac(secret, body)}`;
}

export function verifyPayToken(
  secret: string,
  token: string
): { enrollmentId: string; period: number } | null {
  const [body, signature, extra] = token.split('.');
  if (!body || !signature || extra !== undefined) return null;

  const expected = Buffer.from(mac(secret, body));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

  const decoded = Buffer.from(body, 'base64url').toString('utf8');
  const dot = decoded.lastIndexOf('.');
  if (dot <= 0) return null;
  const enrollmentId = decoded.slice(0, dot);
  const period = Number(decoded.slice(dot + 1));
  if (!Number.isInteger(period) || period < 1) return null;
  return { enrollmentId, period };
}
