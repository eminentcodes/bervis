import { bech32 } from '@scure/base';

export const CHAIN_ID = 'qorechain-diana';
export const DENOM = 'uqor';
export const MSG_SEND = '/cosmos.bank.v1beta1.MsgSend';
const MILLION = 1_000_000n;
const encoder = new TextEncoder();

export interface Invoice {
  id: string;
  revision: number;
  title: string;
  deliverable: string;
  fileHash: string;
  payee: string;
  mode: 'direct' | 'open' | 'signed';
  treasury?: string;
  amount: string;
}

export interface RecordBundle {
  invoice: Invoice;
  payment?: string;
  issuance?: string;
}

export interface Transfer {
  from: string;
  to: string;
  amount: string;
  memo: string;
}

export function object(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function address(value: unknown): string {
  const clean = typeof value === 'string' ? value.trim().toLowerCase() : '';
  try {
    if (!/^qor1[0-9a-z]{38}$/.test(clean)) throw new Error('Malformed address.');
    const decoded = bech32.decode(clean as `qor1${string}`);
    if (decoded.prefix === 'qor' && bech32.fromWords(decoded.words).length === 20) return clean;
  } catch {
    throw new Error('Enter a valid Diana Native address beginning with qor1.');
  }
  throw new Error('Enter a valid Diana Native address beginning with qor1.');
}

export function toAtomic(value: string): string {
  const clean = value.trim();
  if (!/^\d{1,10}(?:\.\d{1,6})?$/.test(clean)) throw new Error('Enter a QOR amount with at most six decimal places.');
  const [whole, fraction = ''] = clean.split('.');
  const atomic = BigInt(whole) * MILLION + BigInt(fraction.padEnd(6, '0'));
  if (atomic === 0n) throw new Error('The invoice amount must be greater than zero.');
  return atomic.toString();
}

export function formatQor(amount: string): string {
  const atomic = BigInt(amount);
  const fraction = (atomic % MILLION).toString().padStart(6, '0').replace(/0+$/, '');
  return `${(atomic / MILLION).toLocaleString('en-US')}.${fraction.padEnd(2, '0')}`;
}

export function normalizeHash(value: unknown): string {
  const clean = typeof value === 'string' ? value.trim().replace(/^0x/i, '') : '';
  if (!/^[a-f0-9]{64}$/i.test(clean)) throw new Error('A hash must contain 64 hexadecimal characters.');
  return clean.toUpperCase();
}

function requiredText(value: unknown, name: string, limit: number): string {
  const clean = typeof value === 'string' ? value.trim().normalize('NFC') : '';
  if (!clean || clean.length > limit) throw new Error(`${name} must be between 1 and ${limit} characters.`);
  return clean;
}

export function parseInvoice(value: unknown): Invoice {
  const invoice = object(value);
  if (typeof invoice.id !== 'string' || !/^[a-f0-9]{32}$/.test(invoice.id)) throw new Error('Invalid invoice ID.');
  if (typeof invoice.revision !== 'number' || !Number.isInteger(invoice.revision) || invoice.revision < 1 || invoice.revision > 9999) throw new Error('Invalid invoice revision.');
  if (typeof invoice.amount !== 'string' || !/^[1-9]\d{0,15}$/.test(invoice.amount)) throw new Error('Invalid invoice amount.');
  const payee = address(invoice.payee);
  if ((invoice.mode !== 'direct' && invoice.mode !== 'open' && invoice.mode !== 'signed') || invoice.reviewer != null) throw new Error('This invoice format is no longer supported. Ask the sender for a new direct invoice.');
  if (invoice.mode !== 'direct' && invoice.treasury !== undefined) throw new Error('An open invoice cannot assign a paying wallet.');
  const treasury = invoice.mode === 'direct' ? address(invoice.treasury) : undefined;
  if (payee === treasury) throw new Error('Use distinct wallets for the payer and recipient.');
  const noFile = !invoice.deliverable && !invoice.fileHash;
  return {
    id: invoice.id, revision: invoice.revision, amount: invoice.amount, payee, mode: invoice.mode, ...(treasury ? { treasury } : {}),
    title: requiredText(invoice.title, 'Title', 100),
    deliverable: noFile ? '' : requiredText(invoice.deliverable, 'Deliverable name', 120),
    fileHash: noFile ? '' : normalizeHash(invoice.fileHash).toLowerCase(),
  };
}

export function parseBundle(value: unknown): RecordBundle {
  const record = object(value);
  const invoice = parseInvoice(record.invoice);
  if (record.approval != null) throw new Error('This invoice format is no longer supported. Ask for a new direct invoice.');
  const payment = record.payment === undefined ? undefined : normalizeHash(record.payment);
  const issuance = record.issuance === undefined ? undefined : normalizeHash(record.issuance);
  if (issuance && invoice.mode !== 'signed') throw new Error('An older invoice cannot claim signed terms.');
  if (invoice.mode === 'signed' && payment && !issuance) throw new Error('Missing issuer transaction for this receipt.');
  return { invoice, payment, ...(issuance ? { issuance } : {}) };
}

export async function fingerprint(bytes: BufferSource): Promise<string> {
  const result = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(result)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function fileFingerprint(file: File): Promise<string> {
  if (file.size > 25 * 1024 * 1024) throw new Error('Choose a file no larger than 25 MB.');
  return fingerprint(await file.arrayBuffer());
}

export async function invoiceDigest(value: Invoice): Promise<string> {
  const invoice = parseInvoice(value);
  return fingerprint(encoder.encode(JSON.stringify([
    invoice.mode === 'signed' ? 'bervis-signed-invoice-v1' : invoice.mode === 'direct' ? 'qp-direct-invoice-v1' : 'qp-open-invoice-v1', CHAIN_ID, invoice.id, invoice.revision, invoice.title, invoice.deliverable,
    invoice.fileHash, invoice.payee, null, invoice.treasury ?? null, DENOM, invoice.amount,
  ])));
}

export function invoiceRef(invoice: Invoice): string {
  return `INV-${invoice.id.slice(0, 6).toUpperCase()}`;
}

export function makeId(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

export function shareUrl(record: RecordBundle, current: string): string {
  const url = new URL(current);
  url.search = '';
  url.hash = new URLSearchParams({ invoice: JSON.stringify(parseBundle(record)) }).toString();
  return url.href;
}

export function readShare(value: string): RecordBundle {
  const input = value.trim();
  if (input.length > 8192) throw new Error('This invoice link is too long.');
  let decoded: unknown;
  try {
    const hash = input.startsWith('#') ? input : new URL(input).hash;
    const data = new URLSearchParams(hash.slice(1)).get('invoice');
    if (!data) throw new Error('Missing invoice');
    decoded = JSON.parse(data);
  } catch {
    throw new Error('Paste the full invoice or receipt link.');
  }
  return parseBundle(decoded);
}

export type PaymentTerms = Omit<Transfer, 'from'> & { from?: string };

export function issuerTransfer(value: Invoice, digest: string): Transfer {
  const invoice = parseInvoice(value);
  if (invoice.mode !== 'signed') throw new Error('This invoice does not have issuer-signed terms.');
  return { from: invoice.payee, to: invoice.payee, amount: '1', memo: `bervis:issue:v1:${normalizeHash(digest).toLowerCase()}` };
}

export function paymentTerms(value: Invoice, digest: string, issuance?: string): PaymentTerms {
  const invoice = parseInvoice(value);
  if (invoice.mode === 'signed') return { to: invoice.payee, amount: invoice.amount, memo: `bervis:pay:v1:${normalizeHash(digest).toLowerCase()}:${normalizeHash(issuance).toLowerCase()}` };
  return { from: invoice.treasury, to: invoice.payee, amount: invoice.amount, memo: `qp:v1:${invoice.mode}:${normalizeHash(digest).toLowerCase()}` };
}

export function payerIssue(invoice: Invoice, wallet: string): string {
  if (wallet === invoice.payee) return 'Use a different wallet to pay. This is the receiving wallet.';
  if (invoice.mode === 'direct' && wallet !== invoice.treasury) return 'Switch to the paying wallet named on this invoice.';
  return '';
}

export function paymentTransfer(value: Invoice, digest: string, payer?: string, issuance?: string): Transfer {
  const terms = paymentTerms(value, digest, issuance);
  const from = address(payer ?? terms.from);
  if (from === terms.to || (terms.from && from !== terms.from)) throw new Error('This wallet cannot pay this invoice.');
  return { ...terms, from };
}
