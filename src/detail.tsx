import { useState } from 'react';
import { ReceiptLink } from './app-receipt';
import { invoiceKey } from './invoiceState';
import { ArrowRight, ArrowUpRight, Check, CircleDot, Copy, FileText, GitBranch, Landmark, Link2, RefreshCw, ShieldCheck, Upload } from 'lucide-react';
import { formatQor, invoiceRef, type RecordBundle } from './protocol.ts';
import { readbackLabel, type Inspection, type Receipt } from './receipts.ts';

const EXPLORER = 'https://explore.qore.network/tx/';

function WalletLine({ label, address }: { label: string; address: string }) {
  return <div className='wallet-line'><span>{label}</span><code title={address}>{address.slice(0, 12)}…{address.slice(-5)}</code></div>;
}

function TransactionId({ hash }: { hash: string }) {
  const [feedback, setFeedback] = useState('');
  return <div className='transaction-id'><strong>Transaction ID</strong><code>{hash}</code><div>
    <button className='button secondary compact' onClick={async () => {
      try { await navigator.clipboard.writeText(hash); setFeedback('ID copied.'); }
      catch { setFeedback('Select the transaction ID and copy it manually.'); }
    }}><Copy size={14} />Copy ID</button>
    <a className='button quiet compact' href={`${EXPLORER}${hash}?network=testnet`} target='_blank' rel='noreferrer'>View on explorer <ArrowUpRight size={14} /></a>
  </div><small role='status'>{feedback}</small></div>;
}

function Evidence({ receipt, record }: { receipt: Receipt; record: RecordBundle }) {
  const { invoice } = record;
  const fields = [['Amount', `${formatQor(invoice.amount)} test QOR`], ['Paid by', receipt.signer], ['Paid to', invoice.payee], ['Invoice revision', `${invoiceRef(invoice)} / ${invoice.revision}`], ['Block', BigInt(receipt.height).toLocaleString('en-US')]];
  if (receipt.time) fields.push(['Block time', receipt.time]);
  return <section className='verified-evidence evidence' aria-label='Verified payment evidence'><strong><ShieldCheck size={16} /> Hybrid verified</strong><p>Diana verified secp256k1 and ML-DSA-87 for this payment.</p><dl>{fields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>;
}

interface Props {
  record: RecordBundle;
  outcome: Inspection;
  receiptHref: string;
  openReceipt: (id: string) => void;
  checkoutHref: string;
  openCheckout: () => void;
  fileMatch?: boolean;
  busy: boolean;
  checkFile: (file: File) => Promise<void>;
  open: (dialog: 'revision' | 'share' | 'attach' | 'recoverIssuer') => void;
  refresh: () => void;
}

export function InvoiceDetail({ record, outcome, receiptHref, openReceipt, checkoutHref, openCheckout, fileMatch, busy, checkFile, open, refresh }: Props) {
  const { invoice } = record;
  const payer = outcome.payment?.signer ?? invoice.treasury;
  const signed = invoice.mode === 'signed';
  const canPay = !signed || Boolean(outcome.issuance);
  const paid = Boolean(outcome.payment);
  const status = paid ? 'Paid' : outcome.error ? readbackLabel(outcome.problem) : record.payment ? 'Submitted · checking Diana' : !canPay ? (record.issuance ? 'Checking signed terms' : 'Draft · not signed') : 'Awaiting payment';

  return <section className='detail' aria-label='Invoice details'>
    <article className='surface paper'>
      <div className='paper-head'>
        <div><div className='kicker'>{invoiceRef(invoice)} <span>/</span> REVISION {String(invoice.revision).padStart(2, '0')}</div><h2>{invoice.title}</h2></div>
        <span className={`status ${paid ? 'complete' : ''} ${outcome.problem === 'mismatch' ? 'invalid' : ''}`}><CircleDot size={13} /><span role='status'>{status}</span></span>
      </div>
      <div className='paper-body'>
        <div className='terms'><div className='kicker'>{paid ? 'Amount paid' : 'Invoice amount'}</div><div className='amount'>{formatQor(invoice.amount)} <span>QOR</span></div><div className='muted'>Testnet funds only</div></div>
        {invoice.fileHash && <div className='file-box'><FileText size={21} /><div><span>Deliverable</span><strong>{invoice.deliverable}</strong><code title={invoice.fileHash}>{invoice.fileHash.slice(0, 14)}…{invoice.fileHash.slice(-6)}</code></div></div>}
      </div>
      <div className='wallets'><WalletLine label='Pay to' address={invoice.payee} />{payer && <WalletLine label={paid ? 'Paid by' : 'Pay from'} address={payer} />}</div>
      <div className='paper-actions'><button className='button secondary' disabled={busy || !canPay} onClick={() => open('share')}><Link2 size={16} /> {paid ? 'Share receipt' : 'Share invoice'}</button><button className='button quiet' disabled={busy} onClick={() => open('revision')}><GitBranch size={16} /> New revision</button></div>
    </article>
    {signed && record.issuance && <details className='invoice-history'><summary>Invoice activity</summary><p>{outcome.issuance ? `Created on Diana at block ${outcome.issuance.height}.` : outcome.error || 'Checking the creation transaction on Diana…'}</p><code className='full-address'>{record.issuance}</code>{!outcome.issuance && outcome.error && <div><button className='button quiet' onClick={refresh}>Check again</button>{!record.payment && <button className='button quiet' disabled={busy} onClick={() => open('recoverIssuer')}>Use a transaction ID</button>}</div>}</details>}
    <article className='surface trail'>
      <div className='trail-head'><h2>Payment</h2>{!paid && canPay && <button className='button quiet compact' disabled={busy} onClick={() => open('attach')}>Add transaction ID</button>}</div>
      {invoice.fileHash && <div className='file-check'><label className='button secondary compact'><Upload size={15} />Check deliverable<input type='file' aria-label='Check deliverable' disabled={busy} onChange={event => { const file = event.currentTarget.files?.[0]; if (file) void checkFile(file); event.currentTarget.value = ''; }} /></label>{fileMatch !== undefined && <span role='status'>{fileMatch ? 'File matches' : 'File does not match'}</span>}</div>}
      <div className='step'>
        <div className={`step-symbol ${paid ? 'done' : ''}`}>{paid ? <Check size={19} /> : <Landmark size={19} />}</div>
        <div className='step-copy'><h3>{paid ? 'Payment received' : record.payment ? 'Payment submitted' : 'Pay the invoice'}</h3>
          {!record.payment && canPay && <p>Review the amount and approve the transfer on the checkout page.</p>}
          {record.payment && <TransactionId key={record.payment} hash={record.payment} />}
          {outcome.payment && <Evidence receipt={outcome.payment} record={record} />}
          {outcome.payment && outcome.issuance && <ReceiptLink id={invoiceKey(record)} href={receiptHref} open={openReceipt} />}
        </div>
        {!record.payment && canPay && !busy && <a className='button primary compact step-action' href={checkoutHref} onClick={event => { if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; event.preventDefault(); openCheckout(); }}>Open checkout <ArrowRight size={15} /></a>}
      </div>
      {record.payment && !paid && <div className='trail-note' role={outcome.error ? 'alert' : 'status'}><span>{outcome.error ?? 'Checking this transaction against the invoice on Diana…'}</span>{outcome.error && <button className='button secondary compact' onClick={refresh}><RefreshCw size={14} /> Retry verification</button>}</div>}
      <footer className='trail-footer'><ShieldCheck size={16} />Diana verifies secp256k1 and ML-DSA-87 for each recorded action.</footer>
    </article>
  </section>;
}
