'use server';

import { headers } from 'next/headers';
import { z } from 'zod';
import { legalLastUpdated, siteConfig } from './config';
import { getData } from './data';
import { clientIpFrom, maskEmail, rateLimit } from './security';
import type { Locale } from './types';
import { seatsRemaining } from './types';
import { normalizeTelegramContact } from './telegram-contact';
import { alertAdmins } from './telegram/client';
import { HONEYPOT_FIELD } from './honeypot';

const registrationSchema = z.object({
  groupId: z.string().min(1).max(64),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  email: z.string().trim().max(320).email(),
  phone: z.string().trim().max(30).optional().or(z.literal('')),
  // Required: it is how the admin finds someone whose invite went astray.
  telegramContact: z
    .string()
    .max(100)
    .transform((value) => normalizeTelegramContact(value))
    .refine((value): value is string => value !== null),
  // Enforced here and not only in the browser: a form can be posted
  // without the page, and consent nobody gave is not consent.
  agreement: z.literal('on'),
  locale: z.enum(['ru', 'en']),
  // Monthly is the default so a form that omits the field still works.
  plan: z.enum(['monthly', 'subscription']).default('monthly'),
  // Present only for children's and teens' groups, where the person who
  // pays is not the person who attends.
  participantName: z.string().trim().max(200).optional().or(z.literal('')),
  participantBirthYear: z.coerce
    .number()
    .int()
    .min(1900)
    .max(2100)
    .optional()
    .or(z.literal(''))
    .transform((value) => (typeof value === 'number' ? value : undefined))
});

export type RegistrationState =
  | { status: 'idle' }
  | {
      status: 'error';
      code: 'validation' | 'group_full' | 'rate_limited' | 'unknown';
    }
  | { status: 'success'; paymentUrl: string | null; enrollmentId: string };

/**
 * Registration flow: validate → persist enrollment → notify the
 * Make.com pipeline → hand the payment URL back to the client for redirect.
 * The site never processes payments itself.
 */
export async function submitRegistration(
  _prev: RegistrationState,
  formData: FormData
): Promise<RegistrationState> {
  // Honeypot: a hidden field real users never see. Bots fill every input,
  // so anything here means automation. Answer as a plain validation error
  // rather than revealing that the trap exists. Its name means nothing to
  // autofill on purpose: it was once `website`, which password managers
  // filled for real people and turned them away without a word.
  // The trap is a signal, not a gate. It was a gate twice, and both times
  // it turned away a real person paying on the site: autofill reaches
  // hidden fields whatever they are called. A person lost at checkout costs
  // more than a bot getting as far as the payment page — which it cannot
  // pass, and the rate limit below still applies. So the enrolment goes
  // through and the admins are told, to look at it if it looks odd.
  const trap = String(formData.get(HONEYPOT_FIELD) ?? '');
  const trapFilled = trap !== '';
  if (trapFilled) {
    console.warn(`[registration] honeypot filled (${trap.length} chars), letting it through`);
  }

  const ip = clientIpFrom(headers());
  const limit = rateLimit(`register:${ip}`, 5, 10 * 60_000);
  if (!limit.allowed) return { status: 'error', code: 'rate_limited' };

  const parsed = registrationSchema.safeParse({
    groupId: formData.get('groupId'),
    firstName: formData.get('firstName'),
    lastName: formData.get('lastName'),
    email: formData.get('email'),
    phone: formData.get('phone'),
    telegramContact: formData.get('telegramContact') ?? '',
    agreement: formData.get('agreement'),
    locale: formData.get('locale'),
    plan: formData.get('plan') ?? 'monthly',
    participantName: formData.get('participantName') ?? '',
    participantBirthYear: formData.get('participantBirthYear') ?? ''
  });

  if (!parsed.success) {
    // Field names only — never the values someone typed.
    const fields = Array.from(
      new Set(parsed.error.issues.map((issue) => issue.path.join('.') || '?'))
    ).join(', ');
    await reportRejection(`не прошли проверку поля: ${fields}`);
    return { status: 'error', code: 'validation' };
  }
  const input = parsed.data;

  try {
    const data = getData();
    const group = await data.getGroupById(input.groupId);
    if (!group) {
      await reportRejection(`группа ${input.groupId} не найдена`);
      return { status: 'error', code: 'unknown' };
    }

    // The page already refuses a hidden course, but a form can be posted
    // without ever loading that page.
    const course = await data.getCourseById(group.courseId);
    if (!course || course.status !== 'published') {
      await reportRejection(
        `курс ${group.courseId} ${course ? `в статусе ${course.status}` : 'не найден'} (группа ${group.id})`
      );
      return { status: 'error', code: 'unknown' };
    }

    if (group.status !== 'enrolling' || seatsRemaining(group) === 0) {
      return { status: 'error', code: 'group_full' };
    }

    // The browser asks for the child's name in these groups; the server
    // has to insist too, or the group list fills with nameless entries.
    if (group.audience !== 'adults' && !input.participantName) {
      await reportRejection(`нет имени ученика (группа ${group.id})`);
      return { status: 'error', code: 'validation' };
    }

    const result = await data.createRegistration({
      groupId: input.groupId,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: input.phone || undefined,
      telegramContact: input.telegramContact,
      termsVersion: legalLastUpdated,
      locale: input.locale as Locale,
      plan: input.plan,
      participantName: input.participantName || undefined,
      participantBirthYear: input.participantBirthYear
    });

    // The automation pipeline needs the real contact details — that is the
    // point of the integration — but our own logs only ever see masked data.
    await notifyMake('registration.created', {
      enrollment_id: result.enrollmentId,
      group_id: group.id,
      course_id: group.courseId,
      first_name: input.firstName,
      last_name: input.lastName,
      email: input.email,
      phone: input.phone || null,
      telegram_contact: input.telegramContact,
      terms_version: legalLastUpdated,
      locale: input.locale,
      plan: input.plan,
      participant_name: input.participantName || null
    });

    // The owner hears about a sign-up the moment it happens, in Telegram,
    // instead of finding it the next time they open the admin. It goes
    // only to the owner's own chat; nothing here is logged.
    const who = `${input.firstName} ${input.lastName}`.trim();
    const lines = [
      '🌲 Новая запись — ещё не оплачена',
      `${course.title.ru} — ${AUDIENCE_RU[group.audience]}, ${WEEKDAY_RU[group.weekday] ?? ''} ${group.time}`,
      '',
      `Записался: ${who}`
    ];
    if (input.participantName) {
      const year = input.participantBirthYear
        ? `, ${input.participantBirthYear} г.р.`
        : '';
      lines.push(`Ученик: ${input.participantName}${year}`);
    }
    lines.push(
      `Telegram: ${input.telegramContact || '—'}`,
      `Email: ${input.email}${input.phone ? ` · Телефон: ${input.phone}` : ''}`,
      `Оплата: ${input.plan === 'subscription' ? 'подписка на весь курс −15%' : 'помесячно'}`,
      '',
      `${siteConfig.url}/ru/admin/groups/${group.id}`
    );
    if (trapFilled) {
      lines.push(
        '',
        '🤖 Скрытое поле-ловушка заполнено: возможно, бот, а возможно, автозаполнение браузера. Запись пропущена — проверьте, если выглядит странно.'
      );
    }
    // Capped at 4s: a slow Telegram must not hold up the visitor's way to
    // the payment page.
    await Promise.race([
      alertAdmins(lines.join('\n')),
      new Promise((resolve) => setTimeout(resolve, 4000))
    ]);

    return {
      status: 'success',
      paymentUrl: result.paymentUrl,
      enrollmentId: result.enrollmentId
    };
  } catch (error) {
    console.error(
      `[registration] failed for ${maskEmail(input.email)} on ${input.groupId}`,
      error
    );
    // Database errors arrive as plain objects with a message, not Errors;
    // String() on those gave the admins "[object Object]".
    const message =
      error instanceof Error
        ? error.message
        : typeof error === 'object' && error !== null && 'message' in error
          ? String((error as { message: unknown }).message)
          : String(error);
    await reportRejection(
      `ошибка на сервере (группа ${input.groupId}): ${message.slice(0, 300)}`
    );
    return { status: 'error', code: 'unknown' };
  }
}

const newsletterSchema = z.object({
  email: z.string().trim().max(320).email(),
  locale: z.enum(['ru', 'en'])
});

export async function subscribeNewsletter(
  _prev: { status: 'idle' | 'success' | 'error' | 'rate_limited' },
  formData: FormData
): Promise<{ status: 'idle' | 'success' | 'error' | 'rate_limited' }> {
  if (String(formData.get(HONEYPOT_FIELD) ?? '') !== '') {
    return { status: 'error' };
  }

  const ip = clientIpFrom(headers());
  const limit = rateLimit(`newsletter:${ip}`, 5, 10 * 60_000);
  if (!limit.allowed) return { status: 'rate_limited' };

  const parsed = newsletterSchema.safeParse({
    email: formData.get('email'),
    locale: formData.get('locale')
  });
  if (!parsed.success) return { status: 'error' };

  try {
    await getData().subscribeToNewsletter(
      parsed.data.email,
      parsed.data.locale
    );
    await notifyMake('newsletter.subscribed', parsed.data);
    return { status: 'success' };
  } catch (error) {
    console.error(
      `[newsletter] failed for ${maskEmail(parsed.data.email)}`,
      error
    );
    return { status: 'error' };
  }
}

/**
 * A visitor was shown "something went wrong". Server-action logs are hard
 * to reach on this hosting plan, so the reason also goes to the owner's
 * Telegram — the reason only, never what the visitor typed. Capped like
 * the sign-up alert so it never holds up the answer to the visitor.
 */
async function reportRejection(reason: string) {
  console.warn(`[registration] rejected: ${reason}`);
  await Promise.race([
    alertAdmins(`⚠️ Запись не прошла: ${reason}`),
    new Promise((resolve) => setTimeout(resolve, 4000))
  ]);
}

const AUDIENCE_RU: Record<string, string> = {
  adults: 'взрослые',
  teens: 'подростки',
  children: 'дети'
};
const WEEKDAY_RU = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

/** Fire-and-forget notification into the existing Make.com automation. */
async function notifyMake(event: string, payload: Record<string, unknown>) {
  const url = process.env.MAKE_REGISTRATION_WEBHOOK_URL;
  if (!url) return;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ event, ...payload }),
      signal: AbortSignal.timeout(5000)
    });
  } catch (error) {
    console.error(`[make] webhook failed for ${event}`, error);
  }
}
