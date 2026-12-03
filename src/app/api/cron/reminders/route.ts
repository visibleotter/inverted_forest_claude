import { NextRequest, NextResponse } from 'next/server';
import { isDemoMode } from '@/lib/data';
import { sendLessonReminders } from '@/lib/notify/student';
import { secretsMatch } from '@/lib/security';

/**
 * Lesson reminders, an hour before each lesson.
 *
 * Needs to run every few minutes, which a Vercel Hobby cron cannot do
 * (daily only — and a more frequent entry fails the whole deployment). So
 * Supabase calls it: pg_cron + pg_net every fifteen minutes, set up once by
 * `supabase/lesson-reminders-cron.sql`, with the same `CRON_SECRET` the
 * daily sweep uses. Each reminder is sent once however often this runs.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

async function run(request: NextRequest) {
  const header = request.headers.get('authorization') ?? '';
  const provided = header.startsWith('Bearer ') ? header.slice(7) : header;
  if (!secretsMatch(provided, process.env.CRON_SECRET)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  if (isDemoMode()) {
    return NextResponse.json({ ok: true, skipped: 'demo mode' });
  }

  try {
    const sent = await sendLessonReminders();
    return NextResponse.json({ ok: true, sent });
  } catch (error) {
    console.error('[cron] lesson reminders failed', error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
