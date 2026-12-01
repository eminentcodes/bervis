import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, Clock3, FilePenLine, Fingerprint, Search } from 'lucide-react';
import { formatQor, invoiceRef, shareUrl, type RecordBundle } from './protocol';
import { invoiceKey } from './invoiceState';
import { stage, type BillingFilter } from './billing';
import { inspect, readbackLabel, type Inspection } from './receipts';
import { LedgerArt } from './ledger-art';

import type { ContractRow } from './contract-index';

interface OverviewProps {
  contracts:ContractRow[];
  invoices: RecordBundle[];
  payments: RecordBundle[];
  ready: boolean;
  invoicesWith: (filter: BillingFilter) => void;
  openPayments: () => void;
}

export function Overview({ contracts, invoices, payments, ready, invoicesWith, openPayments }: OverviewProps) {
  const count = (filter: BillingFilter) => invoices.filter(record => stage(record) === filter).length+contracts.filter(row=>row.filter===filter).length;
  const queues = [
    { title: 'Drafts', copy: 'Pick up an invoice where you left off.', count: count('draft'), icon: FilePenLine, go: () => invoicesWith('draft') },
    { title: 'Awaiting payment', copy: 'Current invoices without a payment ID.', count: count('awaiting'), icon: Clock3, go: () => invoicesWith('awaiting') },
    { title: 'Payment records', copy: 'Look up a transfer or verify a receipt.', count: payments.length+contracts.filter(row=>row.filter==='paid').length, icon: Fingerprint, go: openPayments },
  ];
  return <section className='billing-overview' aria-label='Billing summary'><div className='folio-card'><div className='folio-caption'>Invoice file <span aria-hidden='true'>/</span> Diana testnet</div><span className='folio-count'>{ready ? invoices.length+contracts.length : '—'}</span><h2>{invoices.length+contracts.length === 1 ? 'Saved invoice' : 'Saved invoices'}</h2><p>One entry per invoice, even after a revision.</p><button className='folio-link' onClick={() => invoicesWith('all')}>Open register <ArrowRight size={16}/></button></div>
    <div className='queue-card'><div className='register-mast'><h2>Billing tasks</h2></div>{queues.map(({title, copy, count: total, icon: Icon, go}) => <button key={title} onClick={go} className='task-row'><Icon size={19}/><span><strong>{title}</strong><small>{copy}</small></span><b>{ready ? total : '—'}</b><ArrowRight size={15}/></button>)}</div><p className='local-note'>This overview counts invoices created or opened in this browser. It is not a wallet balance.</p></section>;
}

function PaymentEntry({ record, select, outcome, onInspect }: { record: RecordBundle; select: (key: string) => void; outcome?: Inspection; onInspect: (record: RecordBundle, result: Inspection) => void }) {
  const [checking, setChecking] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  async function verify() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setChecking(true);
    try {
      const result = await inspect(record, controller.signal);
      if (!controller.signal.aborted) onInspect(record, result);
    } finally {
      if (!controller.signal.aborted) setChecking(false);
      request.current = null;
    }
  }
  return <article className='payment-entry'><header><div><small>{invoiceRef(record.invoice)} · Rev. {record.invoice.revision}</small><h3><button onClick={() => select(invoiceKey(record))}>{record.invoice.title}<ArrowUpRight size={14}/></button></h3></div><div className='transfer-amount'><small>Invoice amount</small><strong>{formatQor(record.invoice.amount)} QOR</strong></div></header>
    <div className='transfer-id'><span>Payment transaction ID</span><code>{record.payment}</code></div><div className='transfer-actions'><span className='proof-status' role='status'>{checking ? 'Checking Diana…' : outcome?.payment ? `Verified · Block ${outcome.payment.height}` : outcome?.error ? readbackLabel(outcome.problem) : 'Not checked'}</span><button className='button secondary compact' disabled={checking} onClick={verify}><Fingerprint size={15}/>{outcome ? 'Check again' : 'Verify on Diana'}</button>{outcome?.payment && outcome.issuance && <a className='button quiet compact' href={shareUrl(record, new URL('/receipt', location.origin).href)}>View payment receipt <ArrowUpRight size={14}/></a>}</div>{outcome?.error && <p className='proof-error' role='alert'>{outcome.error}</p>}
  </article>;
}

export function Payments({ contracts, payments, ready, select, inspections, onInspect }: { contracts:ContractRow[]; payments: RecordBundle[]; ready: boolean; select: (key: string) => void; inspections: ReadonlyMap<string, Inspection>; onInspect: (record: RecordBundle, result: Inspection) => void }) {
  const [query, setQuery] = useState('');
  const matches = payments.filter(record => [record.payment, invoiceRef(record.invoice), record.invoice.title].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const settled=contracts.filter(row=>row.filter==='paid');
  const bills=settled.filter(row=>[row.payer,row.title,row.key].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const total=matches.length+bills.length, any=payments.length+settled.length;
  return <section className='payments-book' aria-label='Payment transactions'><div className='register-mast'><h2>Transaction log</h2><label className='list-search'><Search size={15}/><input placeholder='Find an ID or invoice' aria-label='Search payment transactions' value={query} onChange={event => setQuery(event.target.value)}/></label></div><p className='payment-note'>A transaction ID alone isn’t proof of payment. Check it against the invoice on Diana. No wallet needed.</p>
    {bills.map(row=><article className='payment-entry' key={row.key}><header><div><small>Diana EVM · Block {row.block}</small><h3>{row.title}</h3></div><strong>{row.amount} QOR</strong></header><div className='transfer-id'><span>Paid by</span><code>{row.payer}</code></div><a href={row.href} className='button secondary compact'>View payment receipt <ArrowUpRight size={14}/></a></article>)}
    {matches.map(record => <PaymentEntry key={JSON.stringify(record)} record={record} select={select} outcome={inspections.get(JSON.stringify(record))} onInspect={onInspect}/>)}{!total && <div className='ledger-empty'><LedgerArt kind='payment'/><h2>{!ready ? 'Loading payments…' : any ? 'No matching transactions' : 'No payments recorded'}</h2><p>{any ? 'Try the invoice title, reference or transaction ID.' : 'Pay an invoice or open a receipt link to add its transfer here.'}</p>{any > 0 && <button className='button secondary' onClick={() => setQuery('')}>Clear search</button>}</div>}<div className='ledger-footer'>{total} {total === 1 ? 'record' : 'records'}<span>Saved in this browser</span></div></section>;
}
