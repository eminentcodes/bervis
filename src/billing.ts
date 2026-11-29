import type { RecordBundle } from './protocol.ts';

export type BillingView = 'overview' | 'invoices' | 'payments';
export const filters = { all: 'All invoices', draft: 'Drafts', awaiting: 'Awaiting payment', submitted: 'Payment attached', paid: 'Paid' } as const;
export type BillingFilter = keyof typeof filters;

export function billingRoute(url: URL) {
  const requested = url.searchParams.get('view');
  const view: BillingView = requested === 'overview' ? 'overview' : requested === 'payments' || requested === 'receipts' ? 'payments' : 'invoices';
  const status = url.searchParams.get('status');
  const filter: BillingFilter = view !== 'invoices' ? 'all' : requested === 'awaiting' ? 'awaiting' : status === 'draft' || status === 'awaiting' || status === 'submitted' || status === 'paid' ? status : 'all';
  return { view, filter, key: url.searchParams.get('invoice') ?? '' };
}

export function viewPath(view: BillingView, key = '', filter: BillingFilter = 'all') {
  const params = new URLSearchParams();
  if (view !== 'invoices') params.set('view', view);
  if (view === 'invoices' && filter !== 'all') params.set('status', filter);
  if (key) params.set('invoice', key);
  return `/app${params.size ? `?${params}` : ''}`;
}

export function stage(record: RecordBundle): Exclude<BillingFilter, 'all'> {
  if (record.payment) return 'submitted';
  return record.invoice.mode === 'signed' && !record.issuance ? 'draft' : 'awaiting';
}

export function currentInvoices(records: RecordBundle[]) {
  const invoices = new Map<string, RecordBundle>();
  for (const record of records) {
    const previous = invoices.get(record.invoice.id);
    if (!previous || record.invoice.revision > previous.invoice.revision) invoices.set(record.invoice.id, record);
  }
  return [...invoices.values()];
}
