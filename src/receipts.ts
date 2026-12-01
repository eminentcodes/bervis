import { address, DENOM, invoiceDigest, issuerTransfer, MSG_SEND, normalizeHash, object, paymentTerms, type RecordBundle, type PaymentTerms } from './protocol.ts';

export interface Receipt {
  hash: string;
  height: string;
  time: string;
  signer: string;
}

export interface Inspection {
  payment?: Receipt;
  issuance?: Receipt;
  error?: string;
  problem?: 'pending' | 'unavailable' | 'mismatch';
}

class ReadbackError extends Error {
  readonly problem: 'pending' | 'unavailable';
  constructor(problem: 'pending' | 'unavailable', message: string) { super(message); this.problem = problem; }
}

export function mergeInspection(previous: Inspection | undefined, next: Inspection, hasPayment: boolean): Inspection {
  if ((next.problem !== 'unavailable' && next.problem !== 'pending') || !previous) return next;
  if (previous.payment || (previous.issuance && !hasPayment)) return previous;
  return { ...next, issuance: next.issuance ?? previous.issuance };
}

export function readbackLabel(problem: Inspection['problem']): string {
  return problem === 'unavailable' ? 'Diana unavailable' : problem === 'pending' ? 'Waiting for Diana' : 'Not verified';
}

export async function inspect(record: RecordBundle, signal?: AbortSignal, wait = true): Promise<Inspection> {
  if (!record.payment && !record.issuance) return {};
  let issuance: Receipt | undefined;
  try {
    const digest = await invoiceDigest(record.invoice);
    if (record.invoice.mode === 'signed') {
      if (!record.issuance) throw new Error('The issuer has not signed this revision.');
      issuance = await fetchIssuance(record.issuance, issuerTransfer(record.invoice, digest), signal, wait);
    }
    if (!record.payment) return { issuance };
    const transfer = paymentTerms(record.invoice, digest, record.issuance);
    const payment = await fetchReceipt(record.payment, transfer, signal, wait);
    if (issuance && BigInt(payment.height) < BigInt(issuance.height)) throw new Error('The payment predates the signed invoice terms.');
    return { issuance, payment };
  } catch (failure) { return { issuance, problem: failure instanceof ReadbackError ? failure.problem : 'mismatch', error: failure instanceof Error ? failure.message : String(failure) }; }
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function isAlgorithm(value: unknown): boolean {
  return ['1', 'dilithium5', 'algorithm_dilithium5', 'ml-dsa-87'].includes(String(value).toLowerCase());
}

function byteLength(value: unknown): number {
  try {
    return typeof value === 'string' ? atob(value).length : 0;
  } catch {
    return 0;
  }
}

export function verifyReceipt(input: unknown, hash: string, expected: PaymentTerms): Receipt {
  return verifyTransfer(input, hash, expected, false);
}

export function verifyIssuance(input: unknown, hash: string, expected: PaymentTerms): Receipt {
  if (expected.from !== expected.to || expected.amount !== '1' || !/^bervis:issue:v1:[0-9a-f]{64}$/.test(expected.memo)) throw new Error('Invalid issuer commitment.');
  return verifyTransfer(input, hash, expected, true);
}

function verifyTransfer(input: unknown, hash: string, expected: PaymentTerms, self: boolean): Receipt {
  const clean = normalizeHash(hash);
  const result = object(input);
  const response = object(result.tx_response);
  const body = object(object(result.tx).body);
  if (response.txhash !== clean || String(response.code) !== '0' || !/^[1-9]\d*$/.test(String(response.height))) {
    throw new Error('Diana did not return a successful, committed transaction for that ID.');
  }
  const messages = list(body.messages);
  const message = object(messages[0]);
  const coins = list(message.amount);
  const coin = object(coins[0]);
  const signer = address(message.from_address);
  if (messages.length !== 1 || message['@type'] !== MSG_SEND || (expected.from !== undefined && signer !== expected.from) || (signer === expected.to) !== self || message.to_address !== expected.to || coins.length !== 1 || coin.denom !== DENOM || coin.amount !== expected.amount) {
    throw new Error('The signer, recipient, or amount does not match this invoice action.');
  }
  if (body.memo !== expected.memo) throw new Error('This transaction was not signed for this invoice revision and action.');
  const classical = list(object(result.tx).signatures);
  if (classical.length !== 1 || byteLength(classical[0]) !== 64) throw new Error('This transaction does not carry the expected classical signature.');
  const signature = [...list(body.extension_options), ...list(body.non_critical_extension_options)].map(object).some(option =>
    option['@type'] === '/qorechain.pqc.v1.PQCHybridSignature' && isAlgorithm(option.algorithm_id) && byteLength(option.pqc_signature) === 4627);
  const verdict = list(response.events).map(object).some(event => {
    if (event.type !== 'pqc_hybrid_verify') return false;
    const values = Object.fromEntries(list(event.attributes).map(attribute => {
      const entry = object(attribute);
      return [String(entry.key), entry.value];
    }));
    return values.address === signer && values.status === 'verified' && isAlgorithm(values.algorithm_id);
  });
  if (!signature || !verdict) throw new Error('Diana did not verify an ML-DSA-87 hybrid signature from the expected wallet.');
  return { hash: clean, height: String(response.height), time: String(response.timestamp ?? ''), signer };
}

export async function fetchReceipt(hash: string, transfer: PaymentTerms, signal?: AbortSignal, wait = false): Promise<Receipt> {
  return fetchVerified(hash, transfer, verifyReceipt, signal, wait);
}

export function fetchIssuance(hash: string, transfer: PaymentTerms, signal?: AbortSignal, wait = false): Promise<Receipt> {
  return fetchVerified(hash, transfer, verifyIssuance, signal, wait);
}

async function fetchVerified(hash: string, transfer: PaymentTerms, verify: typeof verifyReceipt, signal?: AbortSignal, wait = false): Promise<Receipt> {
  const clean = normalizeHash(hash);
  const unavailable = () => new ReadbackError('unavailable', 'Diana readback is unavailable. Check the same transaction again before resending.');
  for (let attempt = 0; attempt < (wait ? 10 : 1); attempt++) {
    const timeout = AbortSignal.timeout(17000);
    const response = await fetch(`/api/tx/${clean}`, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, cache: 'no-store' }).catch(() => { throw unavailable(); });
    if (response.ok) return verify(await response.json().catch(() => { throw unavailable(); }), clean, transfer);
    if (response.status !== 404) throw unavailable();
    if (attempt < 9 && wait) await new Promise(resolve => setTimeout(resolve, 1800));
  }
  throw new ReadbackError('pending', 'Diana has not indexed this transaction. Check the same proof again before resending.');
}
