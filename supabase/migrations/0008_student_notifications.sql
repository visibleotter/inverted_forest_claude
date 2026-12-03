-- 0008 — the bot writes to students: lesson reminders, payment trouble,
-- the end of a cancelled subscription, a confirmed start date.
--
-- enrollments.telegram_chat_id: the private chat in which the student
-- pressed "Start" on the bot. Telegram lets a bot write only to people who
-- started it, so this — not the account that joined the channel, which may
-- be another one — is where messages go.
--
-- student_notifications: one row per message sent, unique per enrollment,
-- kind and key (the lesson date, the paid-through date…). The row is
-- written *before* sending, so two runs that overlap cannot both send.
--
-- Idempotent: safe to run twice.

begin;

alter table enrollments
  add column if not exists telegram_chat_id bigint;

create table if not exists student_notifications (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references enrollments(id) on delete cascade,
  kind text not null,
  key text not null,
  created_at timestamptz not null default now(),
  unique (enrollment_id, kind, key)
);

alter table student_notifications enable row level security;

commit;
