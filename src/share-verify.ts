import { invoiceDigest, issuerTransfer, parseBundle, paymentTerms } from './protocol.ts';
import { verifyIssuance, verifyReceipt } from './receipts.ts';

export async function verifyShare(value: unknown, read: (hash: string) => Promise<unknown>) {
  const record = parseBundle(value);
  if (record.invoice.mode !== 'signed' || !record.issuance) throw Error('Sign this invoice before creating a short link.');
  const digest = await invoiceDigest(record.invoice);
  const issuer = verifyIssuance(await read(record.issuance), record.issuance, issuerTransfer(record.invoice, digest));
  if (record.payment) {
    const payment = verifyReceipt(await read(record.payment), record.payment, paymentTerms(record.invoice, digest, record.issuance));
    if (BigInt(payment.height) < BigInt(issuer.height)) throw Error('Payment predates this invoice.');
  }
  return record;
}
