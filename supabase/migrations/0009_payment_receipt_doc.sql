-- 0009 — the owner's own receipt for each payment.
--
-- payments.receipt_doc_url: a link (usually a Google Doc) the owner attaches
-- by hand in the admin once the payment has been put through the books.
-- An empty field is the to-do list: every payment that came in and has not
-- been processed yet.
--
-- Kept apart from payments.receipt_url, which the Allpay webhook fills with
-- Allpay's own receipt when it sends one — the two must not overwrite each
-- other, and a link from Allpay must not make a payment look processed.
--
-- Idempotent: safe to run twice.

alter table payments
  add column if not exists receipt_doc_url text;
