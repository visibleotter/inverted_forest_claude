import { getLocale, getTranslations, setRequestLocale } from 'next-intl/server';
import { AdminTable } from '@/components/admin/admin-table';
import { PaymentActions } from '@/components/admin/payment-actions';
import { PaymentReceipt } from '@/components/admin/payment-receipt';
import { StatusBadge } from '@/components/admin/status-badge';
import { Link } from '@/i18n/navigation';
import { getData } from '@/lib/data';
import type { Locale, PaymentRow } from '@/lib/types';
import { cn, formatPrice, lt } from '@/lib/utils';

/** Money actually came in — these are the payments that need a receipt. */
function received(payment: PaymentRow): boolean {
  return payment.status === 'succeeded' || payment.status === 'refunded';
}

export default async function AdminPaymentsPage({
  params: { locale },
  searchParams
}: {
  params: { locale: string };
  searchParams: { missing?: string };
}) {
  setRequestLocale(locale);
  const l = (await getLocale()) as Locale;
  const t = await getTranslations('admin');
  const all = await getData().getPayments();

  const missingCount = all.filter((p) => received(p) && !p.receiptDocUrl).length;
  const onlyMissing = searchParams.missing === '1';
  const payments = onlyMissing
    ? all.filter((p) => received(p) && !p.receiptDocUrl)
    : all;

  const filter =
    'rounded-btn border px-3 py-1 text-sm transition-colors hover:border-accent hover:text-accent';

  return (
    <div>
      <h1 className="mb-4 text-2xl font-semibold">{t('nav.payments')}</h1>

      <div className="mb-6 flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">
          {missingCount === 0 ? t('receipt.allDone') : t('receipt.count', { count: missingCount })}
        </p>
        <div className="flex gap-2">
          <Link
            href="/admin/payments"
            className={cn(filter, !onlyMissing ? 'border-accent text-accent' : 'border-border')}
          >
            {t('receipt.filterAll')}
          </Link>
          <Link
            href="/admin/payments?missing=1"
            className={cn(filter, onlyMissing ? 'border-accent text-accent' : 'border-border')}
          >
            {t('receipt.filterMissing')}
          </Link>
        </div>
      </div>

      <AdminTable
        headers={[
          t('table.date'),
          t('table.student'),
          t('table.course'),
          t('table.amount'),
          t('table.provider'),
          t('table.status'),
          t('table.receipt'),
          t('actions.title')
        ]}
        rows={payments.map((payment) => [
          new Date(payment.createdAt).toLocaleDateString(
            l === 'ru' ? 'ru-RU' : 'en-US'
          ),
          <span key="n" className="font-medium">{payment.studentName}</span>,
          lt(payment.courseTitle, l),
          formatPrice(payment.amount, payment.currency, l),
          <span key="p" className="capitalize">{payment.provider}</span>,
          <StatusBadge key="s" status={payment.status} />,
          received(payment) ? (
            <PaymentReceipt
              key={`r-${payment.id}-${payment.receiptDocUrl ?? ''}`}
              paymentId={payment.id}
              url={payment.receiptDocUrl}
              allpayUrl={payment.receiptUrl}
            />
          ) : (
            <span key="r" className="text-muted-foreground">—</span>
          ),
          <PaymentActions
            key="act"
            enrollmentId={payment.enrollmentId}
            refundable={payment.status === 'succeeded'}
          />
        ])}
      />
    </div>
  );
}
