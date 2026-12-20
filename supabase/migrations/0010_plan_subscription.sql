-- 0010 — a third value for enrollment_plan: 'subscription'.
--
-- From 2026-12 the plans mean:
--   monthly       one payment per month, any method; the bot sends the
--                 link for each next month
--   subscription  an Allpay subscription for the whole course at the
--                 discounted monthly price, card only
--   full          the whole course in one payment; no longer offered,
--                 kept for enrollments that already carry it
--
-- On its own because Postgres cannot use a new enum value in the same
-- transaction that adds it, and 0011 uses it. In the Supabase SQL editor,
-- run this file first, by itself, then 0011.
--
-- Idempotent: safe to run twice.

alter type enrollment_plan add value if not exists 'subscription';
