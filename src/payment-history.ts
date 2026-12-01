import { address, object, parseBundle, type RecordBundle } from './protocol.ts';
import type { Inspection, Receipt } from './receipts.ts';

export function inspectionKey(record: RecordBundle): string {
  return JSON.stringify(parseBundle(record));
}

function storageKey(record: RecordBundle): string {
  return `bervis:verified-payment:v1:${record.invoice.id}:${record.invoice.revision}:${record.payment}`;
}

function readReceipt(value: unknown, hash: string): Receipt | undefined {
  const { hash: savedHash, height, time, signer } = object(value);
  if (savedHash !== hash || typeof height !== 'string' || !/^[1-9]\d*$/.test(height) || typeof time !== 'string') return;
  return { hash, height, time, signer: address(signer) };
}

export function savedPaymentInspection(record: RecordBundle, storage?: Pick<Storage, 'getItem'>): Inspection | undefined {
  if (!record.payment) return;
  try {
    const saved = object(JSON.parse((storage ?? localStorage).getItem(storageKey(record)) ?? 'null'));
    if (saved.record !== inspectionKey(record)) return;
    const payment = readReceipt(saved.payment, record.payment);
    if (!payment || payment.signer === record.invoice.payee || (record.invoice.treasury && payment.signer !== record.invoice.treasury)) return;
    if (record.invoice.mode !== 'signed') return { payment };
    const issuance = record.issuance && readReceipt(saved.issuance, record.issuance);
    if (issuance && issuance.signer === record.invoice.payee && BigInt(payment.height) >= BigInt(issuance.height)) return { payment, issuance };
  } catch {}
}

export function savePaymentInspection(record: RecordBundle, result: Inspection, storage?: Pick<Storage, 'setItem' | 'removeItem'>): void {
  if (!record.payment) return;
  try {
    const key = storageKey(record);
    if (result.problem === 'mismatch') (storage ?? localStorage).removeItem(key);
    if (!result.error && result.payment?.hash === record.payment && (record.invoice.mode !== 'signed' || (record.issuance && result.issuance?.hash === record.issuance))) {
      (storage ?? localStorage).setItem(key, JSON.stringify({ record: inspectionKey(record), payment: result.payment, issuance: result.issuance }));
    }
  } catch {}
}
