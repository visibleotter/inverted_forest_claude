-- Read-only check before the payment-plan migrations (0010, 0011).
-- Changes nothing. Paste into the Supabase SQL editor and run.

-- 1. What each course costs now (the new plans use this price).
select slug, monthly_price, currency, duration_months, status
from courses
order by slug;

-- 2. Enrollments by plan and status, with how many succeeded payments
--    they have. Every payment so far should be from Allpay's Test mode.
select e.plan, e.status, count(distinct e.id) as enrollments,
       count(p.id) filter (where p.status = 'succeeded') as payments
from enrollments e
left join payments p on p.enrollment_id = e.id
group by e.plan, e.status
order by e.plan, e.status;

-- 3. Every succeeded payment, newest first, to compare with Allpay.
--    (Allpay on 2026-12-19 showed three payments, all in Test mode.)
select p.created_at, p.amount, p.currency, p.external_id, e.plan, e.status
from payments p
join enrollments e on e.id = p.enrollment_id
where p.status = 'succeeded'
order by p.created_at desc
limit 20;
