'use client';

import { useEffect, useState } from 'react';
import { Check, Printer } from 'lucide-react';
import { formatQor, invoiceRef, readShare, type RecordBundle } from './protocol';
import { inspect, type Receipt } from './receipts';

type Result = { record: RecordBundle; issuer: Receipt; payer: Receipt };

export function PaymentCertificate({ shared }: { shared?: RecordBundle } = {}) {
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState('');
  useEffect(() => {
    let controller = new AbortController();
    async function read() {
      controller.abort(); controller = new AbortController();
      const { signal } = controller;
      setResult(undefined); setError(''); setCopied(''); setChecking(true);
      try {
        if (!shared && !location.hash) throw new Error('Open the receipt link from a paid, issuer-signed invoice.');
        const record = shared ?? readShare(location.hash);
        if (record.invoice.mode !== 'signed' || !record.issuance || !record.payment) throw new Error('This receipt needs both the signed invoice and its payment. Older receipts are still available in Invoices.');
        const proof = await inspect(record, signal);
        if (!proof.issuance || !proof.payment) throw new Error(proof.error || 'Both transactions must verify.');
        if (!signal.aborted) setResult({ record, issuer: proof.issuance, payer: proof.payment });
      } catch (failure) { if (!signal.aborted) setError(failure instanceof Error ? failure.message : 'Diana could not verify this link.'); }
      finally { if (!signal.aborted) setChecking(false); }
    }
    void read(); window.addEventListener('hashchange', read);
    return () => { controller.abort(); window.removeEventListener('hashchange', read); };
  }, [attempt, shared]);
  const invoice = result?.record.invoice;
  return <main className='certificate-sheet'><header><span className='kicker'>BERVIS / DIANA TESTNET</span><h1>Payment receipt</h1></header>
    {!result || !invoice ? <section aria-live='polite'><h2>{checking ? 'Checking both signatures…' : 'Not verified'}</h2><p>{error || 'Reading the issuer and payment transactions from Diana.'}</p>{!checking && <button className='button secondary' onClick={() => setAttempt(value => value + 1)}>Check again</button>}</section> : <>
      <p className='certificate-status'><Check size={17} /> Both signatures verified on Diana</p><h2>{invoice.title}</h2><p className='certificate-total'>{formatQor(invoice.amount)} <small>test QOR</small></p><p>{invoiceRef(invoice)} · Revision {invoice.revision}</p>
      {invoice.fileHash && <p>Referenced file: {invoice.deliverable}<br /><code>{invoice.fileHash}</code></p>}
      <dl>{([{ label: 'Invoice issuer', receipt: result.issuer }, { label: 'Paid by', receipt: result.payer }]).map(({ label, receipt }) => { return <div key={label}><dt>{label}</dt><dd><code>{receipt.signer}</code><br />Block {receipt.height}{receipt.time && ` · ${receipt.time}`}<br /><a href={`https://explore.qore.network/tx/${receipt.hash}?network=testnet`} target='_blank' rel='noreferrer'><code>{receipt.hash}</code></a></dd></div>; })}</dl>
      <p>Diana verified a classical signature (secp256k1) and a post-quantum signature (ML-DSA-87) on each transaction: the seller’s invoice terms and the payer’s transfer. This receipt is not proof of delivery or legal identity.</p>
      <div className='certificate-actions'><button className='button primary' onClick={async () => { try { await navigator.clipboard.writeText(location.href); setCopied('Link copied.'); } catch { setCopied('Copy the address from your browser.'); } }}>Copy receipt link</button><button className='button secondary' onClick={() => window.print()}><Printer size={15} />Print or save PDF</button></div><small role='status'>{copied || 'Anyone with the link can read the invoice and check both transactions without a wallet.'}</small>
    </>}
  </main>;
}
