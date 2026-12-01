'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Check, Link2, Printer } from 'lucide-react';
import { formatQor, invoiceRef, readShare, type RecordBundle } from './protocol';
import { inspect, readbackLabel, type Inspection, type Receipt } from './receipts';
import { publishShort, shortPath } from './short-share';

type Result = { record: RecordBundle; issuer: Receipt; payer: Receipt };

export function PaymentCertificate({ shared, embedded = false, verified }: { shared?: RecordBundle; embedded?: boolean; verified?: Inspection } = {}) {
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(true);
  const [problem, setProblem] = useState<Inspection['problem']>();
  const [attempt, setAttempt] = useState(0);
  const [copied, setCopied] = useState('');
  const [shareLink, setShareLink] = useState('');
  const [sharing, setSharing] = useState(false);
  useEffect(() => {
    let controller = new AbortController();
    async function read() {
      controller.abort(); controller = new AbortController();
      const { signal } = controller;
      setResult(undefined); setError(''); setProblem(undefined); setCopied(''); setShareLink(''); setChecking(true);
      try {
        if (!shared && !location.hash) throw new Error('Open the receipt link from a paid, issuer-signed invoice.');
        const record = shared ?? readShare(location.hash);
        if (record.invoice.mode !== 'signed' || !record.issuance || !record.payment) throw new Error('This receipt needs both the signed invoice and its payment. Older receipts are still available in Invoices.');
        const proof = verified && verified.issuance?.hash === record.issuance && verified.payment?.hash === record.payment ? verified : await inspect(record, signal);
        if (!proof.issuance || !proof.payment) {
          if (!signal.aborted) { setProblem(proof.problem); setError(proof.error || 'Both transactions must verify.'); }
          return;
        }
        if (!signal.aborted) setResult({ record, issuer: proof.issuance, payer: proof.payment });
      } catch (failure) { if (!signal.aborted) setError(failure instanceof Error ? failure.message : 'Diana could not verify this link.'); }
      finally { if (!signal.aborted) setChecking(false); }
    }
    void read(); window.addEventListener('hashchange', read);
    return () => { controller.abort(); window.removeEventListener('hashchange', read); };
  }, [attempt, shared, verified]);
  const invoice = result?.record.invoice;
  async function copyReceipt() {
    if (!result || sharing) return;
    setSharing(true); setCopied('');
    try {
      const path = shortPath(location.href, location.origin);
      const url = shareLink || (path ? new URL(path, location.origin).href : await publishShort(result.record));
      try { await navigator.clipboard.writeText(url); setCopied('Link copied.'); }
      catch { setShareLink(url); setCopied('Select and copy the link.'); }
    } catch (failure) { setCopied(failure instanceof Error ? failure.message : 'Could not create the short link.'); }
    finally { setSharing(false); }
  }
  const Container = embedded ? 'div' : 'main';
  return <Container className='receipt-view'>
    <article className='certificate-sheet' aria-labelledby='receipt-title'>
      <header className='receipt-heading'>
        <div><div className='receipt-brand'><img src='/icon.svg?mark=counterfoil' width={26} height={26} alt='' /> Bervis</div><h1 id='receipt-title'>Payment receipt</h1><span className='receipt-label'>QoreChain Diana testnet</span></div>
        {result && <div className='receipt-stamp' aria-label='Bervis: verified payment'><span>BERVIS</span><Check size={22} aria-hidden='true' /><strong>VERIFIED</strong></div>}
      </header>
      {!result || !invoice ? <section className='receipt-state' aria-live='polite'><h2>{checking ? 'Checking both signatures…' : readbackLabel(problem)}</h2><p>{error || 'Reading the issuer and payment transactions from Diana.'}</p>{!checking && <button className='button secondary' onClick={() => setAttempt(value => value + 1)}>Check again</button>}</section> : <>
        <section className='receipt-summary' aria-label='Payment summary'>
          <div><span className='receipt-label'>{invoiceRef(invoice)} · Revision {invoice.revision}</span><h2>{invoice.title}</h2></div>
          <div className='receipt-amount'><span className='receipt-label'>Amount paid</span><p className='certificate-total'>{formatQor(invoice.amount)} <small>test QOR</small></p></div>
        </section>
        <dl className='receipt-transactions'>{([{ label: 'Paid to', proof: 'Signed invoice terms', receipt: result.issuer }, { label: 'Paid by', proof: 'Payment transfer', receipt: result.payer }]).map(({ label, proof, receipt }) => <div key={label}>
          <dt>{label}</dt><dd><code>{receipt.signer}</code><span className='receipt-label'>{proof} · Block {receipt.height}</span>{receipt.time && <time dateTime={receipt.time}>{receipt.time.replace('T', ' ').replace(/Z$/, ' UTC')}</time>}
          <a className='receipt-tx' href={`https://explore.qore.network/tx/${receipt.hash}?network=testnet`} target='_blank' rel='noreferrer' aria-label={`Open ${proof.toLowerCase()} transaction ${receipt.hash} on QoreScan`}><code>{receipt.hash}</code><ArrowUpRight size={14} aria-hidden='true' /></a></dd>
        </div>)}</dl>
        {invoice.fileHash && <p className='receipt-file'>Referenced file: {invoice.deliverable}<br /><code>{invoice.fileHash}</code></p>}
        <footer className='receipt-footnote'><p className='certificate-status'><Check size={16} aria-hidden='true' /> Both signatures verified on Diana</p><p>Diana verified secp256k1 and ML-DSA-87 on both the signed invoice and the payment. This receipt confirms a testnet transfer, not delivery or identity.</p></footer>
      </>}
    </article>
    {result && <div className='receipt-controls'><div className='certificate-actions'><button className='button primary' disabled={sharing} onClick={() => void copyReceipt()}><Link2 size={16} />{sharing ? 'Getting link…' : 'Copy receipt link'}</button><button className='button secondary' onClick={() => window.print()}><Printer size={15} />Print or save PDF</button></div>{shareLink && <label>Short link<input readOnly value={shareLink} onFocus={event => event.currentTarget.select()} /></label>}<small role='status'>{copied}</small></div>}
  </Container>;
}
