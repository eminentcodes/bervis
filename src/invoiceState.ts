import { parseBundle, type RecordBundle } from './protocol.ts';

export function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export const STORAGE_KEY = 'qp-invoice-workspace-v2';

export function loadRecords(): RecordBundle[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem('qp-invoice-workspace-v1') ?? '[]');
    if (!Array.isArray(value)) return [];
    return value.flatMap(item => {
      try { return [parseBundle(item)]; } catch { return []; }
    });
  } catch { return []; }
}

export function saveRecords(records: RecordBundle[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
}

export function invoiceKey(bundle: RecordBundle): string {
  return [bundle.invoice.id, bundle.invoice.revision].join(':');
}

export function replaceRecord(records: RecordBundle[], incoming: RecordBundle): RecordBundle[] {
  const key = invoiceKey(incoming);
  return [incoming, ...records.filter(record => invoiceKey(record) !== key)];
}

export function importRecord(records: RecordBundle[], value: RecordBundle): RecordBundle[] {
  const incoming = parseBundle(value);
  const stored = records.find(record => invoiceKey(record) === invoiceKey(incoming));
  if (!stored) return replaceRecord(records, incoming);
  if (JSON.stringify(stored.invoice) !== JSON.stringify(incoming.invoice)) throw new Error('This link changes an existing revision. Ask for a new revision.');
  if (stored.payment && incoming.payment && stored.payment !== incoming.payment) throw new Error('This link conflicts with the saved payment.');
  if (stored.issuance && incoming.issuance && stored.issuance !== incoming.issuance) throw new Error('This link conflicts with the saved issuer transaction.');
  return replaceRecord(records, { ...incoming, invoice: stored.invoice, payment: stored.payment ?? incoming.payment, ...(stored.issuance ? { issuance: stored.issuance } : {}) });
}
