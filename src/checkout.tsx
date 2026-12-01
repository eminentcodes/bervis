'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ShieldCheck, Wallet } from 'lucide-react';
import { viewPath } from './billing';
import { AttachForm } from './forms';
import { importRecord, invoiceKey, loadRecords, message, saveRecords } from './invoiceState';
import { savedPaymentInspection, savePaymentInspection } from './payment-history';
import { fileFingerprint, formatQor, invoiceDigest, invoiceRef, issuerTransfer, payerIssue, paymentTransfer, shareUrl, type RecordBundle } from './protocol';
import { fetchIssuance, inspect, readbackLabel, type Inspection } from './receipts';
import { knownShort, publishShort, readSharedPayment, rememberShort } from './short-share';
import { broadcast, connectWallet, rememberWallet, remembersWallet, restoreWallet } from './wallet';

function saveCheckout(record: RecordBundle) {
  const records = importRecord(loadRecords(), record);
  saveRecords(records);
  return records[0];
}

interface EmbeddedCheckout {
  wallet: string;
  connect: () => void;
  back: string;
  onBack: () => void;
  onBusy: (busy: boolean) => void;
  onSaved: () => void;
  onInspection: (record: RecordBundle, proof: Inspection) => void;
  onReceipt: (key: string) => void;
  onPayments: () => void;
}

export function Checkout({ shared, sharedPath, localKey, embedded }: { shared?: RecordBundle; sharedPath?: string; localKey?: string; embedded?: EmbeddedCheckout }) {
  const [record, setRecord] = useState(shared);
  const [loaded, setLoaded] = useState(false);
  const [proof, setProof] = useState<Inspection>();
  const [checking, setChecking] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [publicWallet, setWallet] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [review, setReview] = useState(false);
  const [match, setMatch] = useState<boolean>();
  const [receiptPath, setReceiptPath] = useState('');
  const [linkError, setLinkError] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [syncAttempt, setSyncAttempt] = useState(0);
  const active = useRef(false);
  const wallet = embedded?.wallet ?? publicWallet;
  const onBusy = embedded?.onBusy;
  const onInspection = embedded?.onInspection;
  const inApp = Boolean(embedded);
  const invoice = record?.invoice;
  const intentKey = record ? `bervis:pending-payment:${invoiceKey(record)}` : '';
  const payable = Boolean(invoice && (invoice.mode !== 'signed' || proof?.issuance));
  const payerError = wallet && invoice ? payerIssue(invoice, wallet) : '';

  useEffect(() => {
    let available = true;
    try {
      const initial = shared ?? loadRecords().find(item => invoiceKey(item) === localKey);
      if (initial) {
        if (sharedPath) rememberShort(initial, sharedPath);
        setRecord(shared ? saveCheckout(initial) : initial);
        setReview(localStorage.getItem(`bervis:pending-payment:${invoiceKey(initial)}`) === '1');
      }
    } catch (failure) { setRecord(undefined); setError(message(failure)); }
    setLoaded(true);
    if (inApp) return;
    async function restore() {
      if (active.current || !remembersWallet()) return;
      try { const address = await restoreWallet(); if (available && !active.current) setWallet(address); }
      catch { if (available && !active.current) setWallet(''); }
    }
    const timer = window.setTimeout(restore, 250);
    window.addEventListener('focus', restore);
    return () => { available = false; window.clearTimeout(timer); window.removeEventListener('focus', restore); };
  }, [shared, sharedPath, localKey, inApp]);

  useEffect(() => { onBusy?.(Boolean(busy)); return () => onBusy?.(false); }, [onBusy, busy]);

  useEffect(() => {
    if (!loaded || !record) return;
    const cached = inApp && savedPaymentInspection(record);
    if (cached) { setProof(cached); setChecking(false); return; }
    const controller = new AbortController();
    setChecking(true);
    void inspect(record, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      if (onInspection) onInspection(record, result);
      else savePaymentInspection(record, result);
      setProof(result);
      setChecking(false);
    });
    return () => controller.abort();
  }, [loaded, record, attempt, onInspection, inApp]);

  useEffect(() => {
    if (!record || !proof?.payment || proof.payment.hash !== record.payment || !proof.issuance) return;
    const path = sharedPath ?? knownShort(record);
    if (!path || receiptPath) return;
    let available = true;
    setPublishing(true); setLinkError(false);
    void publishShort(record).then(url => { if (available) { setReceiptPath(url); setPublishing(false); } })
      .catch(() => { if (available) { setLinkError(true); setPublishing(false); } });
    return () => { available = false; };
  }, [record, proof, sharedPath, receiptPath, syncAttempt]);

  async function connect() {
    if (active.current) return;
    if (embedded) { embedded.connect(); return; }
    active.current = true; setBusy('Connecting to QoreX…'); setError('');
    try { const address = await connectWallet(); rememberWallet(true); setWallet(address); }
    catch (failure) { setWallet(''); setError(message(failure)); }
    finally { active.current = false; setBusy(''); }
  }

  async function pay() {
    if (!record || !wallet || record.payment || !payable || checking || payerError || review || match === false || active.current) return;
    active.current = true; setBusy('Checking invoice…'); setError('');
    try {
      if (!navigator.locks) throw new Error('Open checkout on HTTPS or localhost in a browser that supports Web Locks.');
      await navigator.locks.request(`qp:sign:${record.invoice.id}`, { ifAvailable: true }, async lock => {
        if (!lock) throw new Error('This invoice is open for signing in another tab.');
        const current = saveCheckout(record);
        const payment = current.payment ?? await readSharedPayment(current, sharedPath ?? knownShort(current));
        if (payment) { setRecord(saveCheckout({ ...current, payment })); embedded?.onSaved(); return; }
        if (localStorage.getItem(intentKey) === '1') { setReview(true); return; }
        const digest = await invoiceDigest(current.invoice);
        if (current.invoice.mode === 'signed') {
          if (!current.issuance) throw new Error('This invoice has not been signed.');
          await fetchIssuance(current.issuance, issuerTransfer(current.invoice, digest));
        }
        const transfer = paymentTransfer(current.invoice, digest, wallet, current.issuance);
        localStorage.setItem(intentKey, '1');
        setReview(true); setBusy('Approve the payment in QoreX…');
        const hash = await broadcast(transfer);
        const submitted = { ...current, payment: hash };
        setRecord(submitted); setChecking(true); setProof(undefined);
        saveCheckout(submitted);
        embedded?.onSaved();
        localStorage.removeItem(intentKey); setReview(false);
      });
    } catch (failure) { setError(message(failure)); }
    finally { active.current = false; setBusy(''); }
  }

  async function recover(payment: string) {
    if (!record || active.current) return;
    active.current = true; setBusy('Checking transaction…');
    try {
      if (!navigator.locks) throw new Error('Open checkout on HTTPS or localhost in a browser that supports Web Locks.');
      await navigator.locks.request(`qp:sign:${record.invoice.id}`, { ifAvailable: true }, async lock => {
        if (!lock) throw new Error('This invoice is open for signing in another tab.');
        const recovered = { ...record, payment };
        const result = await inspect(recovered, undefined, false);
        if (!result.payment) throw new Error(result.error || 'Diana did not confirm this payment.');
        setRecord(saveCheckout(recovered));
        embedded?.onSaved();
        if (onInspection) onInspection(recovered, result);
        else savePaymentInspection(recovered, result);
        localStorage.removeItem(intentKey); setReview(false); setProof(result); setError('');
      });
    } finally { active.current = false; setBusy(''); }
  }

  const Container = embedded ? 'section' : 'main';
  const back = embedded ? <button className='back-link' disabled={Boolean(busy)} onClick={embedded.onBack}><ArrowLeft size={16} /> {embedded.back}</button> : <Link className='checkout-back' href={record ? viewPath('invoices', invoiceKey(record)) : '/app'}><ArrowLeft size={16} /> {record ? 'Invoice details' : 'Back to invoices'}</Link>;
  if (!record || !invoice) return <Container className='checkout-wrap' data-embedded={inApp || undefined}>{back}<h1>{loaded ? 'No invoice to pay' : 'Opening checkout…'}</h1><p>{error || (loaded ? 'Open a shared invoice link or choose an invoice in Bervis.' : 'Loading the invoice terms.')}</p></Container>;

  const paid = Boolean(record.payment && proof?.payment?.hash === record.payment);
  const pending = Boolean(record.payment && !paid);
  const short = sharedPath ?? knownShort(record);
  const receipt = paid && record.issuance ? receiptPath || ((!short || linkError) ? shareUrl(record, new URL('/receipt', location.origin).href) : '') : '';
  const status = paid ? 'Payment verified' : checking ? 'Checking Diana…' : proof?.error ? readbackLabel(proof.problem) : pending ? 'Payment submitted' : review ? 'Check QoreX activity' : payable ? 'Ready to pay' : 'Invoice not signed';

  return <Container className='checkout-wrap' data-embedded={inApp || undefined}>
    {back}
    <header className='checkout-heading'><span className='kicker'>Diana testnet</span><h1>Invoice checkout</h1><p>Review what you’re paying, then approve the transfer in QoreX.</p></header>
    <div className='checkout-grid'>
      <section className='checkout-invoice' aria-label='Invoice summary'>
        <div className='checkout-reference'>{invoiceRef(invoice)} <span>Revision {invoice.revision}</span></div><h2>{invoice.title}</h2>
        <div className='checkout-total'><span>{paid ? 'Amount paid' : 'Amount due'}</span><strong>{formatQor(invoice.amount)} <small>test QOR</small></strong></div>
        <div className='checkout-field'><strong>Pay to</strong><code>{invoice.payee}</code></div>
        {invoice.deliverable && <div className='checkout-field'><strong>Deliverable</strong><span>{invoice.deliverable}</span>
          {invoice.fileHash && <label className='checkout-file'>Check the file<input type='file' aria-label='Check deliverable' onChange={async event => { const file = event.currentTarget.files?.[0]; if (file) setMatch(await fileFingerprint(file) === invoice.fileHash); }} /></label>}
          {match !== undefined && <span role='status'>{match ? 'File matches' : 'File does not match'}</span>}
        </div>}
        {proof?.issuance && <p className='checkout-proof'><ShieldCheck size={17} /> Invoice signature verified on Diana</p>}
      </section>
      <section className='checkout-payment' aria-label='Payment' aria-busy={Boolean(busy || checking)}>
        <div className='checkout-payment-head'><div className='checkout-icon'>{paid ? <Check size={21} /> : <Wallet size={21} />}</div><div><h2>Payment</h2><p role='status'>{status}</p></div></div>
        {record.payment ? <div className='checkout-field'><strong>Payment transaction ID</strong><code>{record.payment}</code><a className='under-link' href={`https://explore.qore.network/tx/${record.payment}?network=testnet`} target='_blank' rel='noreferrer'>View on explorer <ArrowUpRight size={14} /></a></div> : <>
          <div className='checkout-field'><strong>Pay from</strong>{wallet ? <code>{wallet}</code> : <span>Connect a funded QoreX Native wallet.</span>}</div>
          <p className='checkout-note'>QoreX shows the network fee before you approve. This checkout uses testnet funds.</p>
        </>}
        {payerError && !record.payment && <p className='checkout-alert' role='alert'>{payerError}</p>}
        {proof?.error && !paid && <p className='checkout-alert' role='alert'>{proof.error}</p>}
        {error && <p className='checkout-alert' role='alert'>{error}</p>}
        {busy && <p role='status'>{busy}</p>}
        {paid ? <div className='checkout-actions'>{embedded ? <>{record.issuance && <button className='button primary' onClick={() => embedded.onReceipt(invoiceKey(record))}>View payment receipt <ArrowRight size={16} /></button>}<button className='button secondary' onClick={embedded.onPayments}>Payment history</button></> : <>{receipt && <a className='button primary' href={receipt}>View payment receipt <ArrowRight size={16} /></a>}<Link className='button secondary' href='/app?view=payments'>Payment history</Link></>}</div>
          : pending || (proof?.error && !payable) ? <button className='button secondary' disabled={checking || Boolean(busy)} onClick={() => setAttempt(value => value + 1)}>Check Diana again</button>
          : wallet ? <div className='checkout-actions'><button className='button primary' disabled={!payable || checking || Boolean(busy || payerError) || review || match === false} onClick={() => void pay()}>Pay in QoreX <ArrowRight size={16} /></button><button className='button quiet' disabled={Boolean(busy)} onClick={() => void connect()}>{embedded ? 'Manage wallet' : 'Refresh wallet'}</button></div>
          : <button className='button primary' disabled={Boolean(busy)} onClick={() => void connect()}><Wallet size={16} /> Connect QoreX</button>}
        {pending && <p className='checkout-note'>Don’t pay again while this transaction is being checked.</p>}
        {publishing && <p role='status'>Updating the original invoice link…</p>}
        {linkError && <div className='checkout-alert'>Payment is verified, but the original link hasn’t updated. <button className='button quiet' onClick={() => setSyncAttempt(value => value + 1)}>Try again</button></div>}
        {!record.payment && <details className='checkout-recover' open={review || undefined}><summary>Already approved a payment?</summary><p>Check your QoreX activity. If you see a payment for this invoice, paste its transaction ID instead of paying again.</p><AttachForm save={recover} focus={false} />
          {review && <button className='button quiet' disabled={Boolean(busy)} onClick={() => { localStorage.removeItem(intentKey); setReview(false); setError(''); }}>QoreX shows no payment</button>}
        </details>}
      </section>
    </div>
  </Container>;
}
