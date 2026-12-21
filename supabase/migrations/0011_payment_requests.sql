-- 0011 — one payment link per student per month, and the old monthly
-- subscriptions renamed.
--
-- payment_requests: a row for every link we create for a month paid on
-- its own (plan 'monthly'). The site sends students to /pay/<token>, never
-- straight to Allpay, and that page reads this table first: a month that
-- is already paid shows "already paid" instead of a second checkout. The
-- partial unique index is the hard stop — there can never be two live
-- (open or paid) links for the same enrollment and month.
--
-- Month 1 is paid at registration under the enrollment's own order id and
-- has no row here; rows start at month 2. Order ids look like
-- <enrollment order id>-p<month>-a<attempt>, because Allpay never accepts
-- a cancelled or paid order id twice and an expired link is replaced by a
-- new attempt.
--
-- Until 2026-12-20, plan 'monthly' meant the Allpay subscription. All
-- payments so far were made in Allpay's Test mode, so every enrollment
-- made before the new code went live becomes 'subscription'.
--
-- Run 0010 first. Idempotent: safe to run twice.

begin;

create table if not exists payment_requests (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references enrollments(id) on delete cascade,
  period_index int not null check (period_index >= 1),
  attempt int not null default 1 check (attempt >= 1),
  order_id text not null unique,
  amount numeric(10,2) not null,
  currency text not null default 'ILS',
  payment_url text,
  status text not null default 'open'
    check (status in ('open', 'paid', 'cancelled', 'refunded')),
  expires_at timestamptz,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists payment_requests_one_live
  on payment_requests (enrollment_id, period_index)
  where status in ('open', 'paid');

create index if not exists payment_requests_enrollment_idx
  on payment_requests (enrollment_id);

-- Server-only, like the rest of the ledger: no policies, so only the
-- service role reads or writes it.
alter table payment_requests enable row level security;

-- Only enrollments made before the new code went live (first production
-- deploy of the payment-plans branch: 2026-12-20 12:00 UTC). Those were
-- Allpay subscriptions under the old meaning of 'monthly'. Anything made
-- after that is a real month-by-month enrollment and must stay 'monthly'.
update enrollments
   set plan = 'subscription'
 where plan = 'monthly'
   and created_at < '2026-12-20 12:00:00+00';

commit;
