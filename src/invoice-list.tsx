import { useState } from 'react';
import { ArrowUpRight, Search } from 'lucide-react';
import { formatQor, invoiceRef, type RecordBundle } from './protocol';
import { invoiceKey } from './invoiceState';
import { filters, stage, type BillingFilter } from './billing';
import { LedgerArt } from './ledger-art';

import type { ContractRow } from './contract-index';

interface Props {
  contracts: ContractRow[];
  records: RecordBundle[];
  ready: boolean;
  select: (key: string) => void;
  filter: BillingFilter;
  changeFilter: (value: BillingFilter) => void;
}

export function InvoiceList({ contracts, records, ready, select, filter, changeFilter }: Props) {
  const [query, setQuery] = useState('');
  const filtered = records.filter(item => (filter === 'all' || stage(item) === filter) && [item.invoice.title, invoiceRef(item.invoice), item.invoice.deliverable, item.invoice.payee].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const bills=contracts.filter(item=>(filter==='all'||item.filter===filter)&&[item.title,item.key].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const total=filtered.length+bills.length, any=records.length+contracts.length;
  return <section className='invoice-list' aria-label='Invoice register'>
    <div className='register-mast'><h2>Invoice register</h2><label className='list-search'><Search size={15} /><input value={query} placeholder='Search invoices' aria-label='Search invoices' onChange={event => setQuery(event.target.value)} /></label></div>
    <div className='list-controls'><div role='group' aria-label='Filter invoices' className='list-tabs'>{(Object.keys(filters) as BillingFilter[]).map(tab => <button key={tab} aria-pressed={filter === tab} onClick={() => changeFilter(tab)}>{filters[tab]}</button>)}</div></div>
    <div className='ledger-head' aria-hidden='true'><span>Invoice</span><span>Status</span><span>Invoice amount</span><span /></div>
    {bills.map(item=><a className='ledger-row' key={item.key} href={item.href}><span className='ledger-name'><strong>{item.title}</strong><small>{item.filter==='draft'?'Local draft':'Diana invoice'}</small></span><span className={'ledger-stage tag-'+(item.filter??'unknown')}>{item.status}</span><span className='ledger-amount'>{item.amount} QOR</span><ArrowUpRight size={16}/></a>)}
    {filtered.map(item => <button className='ledger-row' key={invoiceKey(item)} onClick={() => select(invoiceKey(item))}><span className='ledger-name'><strong>{item.invoice.title}</strong><small>{invoiceRef(item.invoice)} · Rev. {item.invoice.revision}</small></span><span className={'ledger-stage tag-' + stage(item)}>{stage(item) === 'draft' ? 'Draft' : filters[stage(item)]}</span><span className='ledger-amount'>{formatQor(item.invoice.amount)} QOR</span><ArrowUpRight size={16} /></button>)}
    {!total && <div className='ledger-empty'><LedgerArt kind='invoice' /><h2>{!ready ? 'Loading invoices…' : any ? 'No matching invoices' : 'No invoices yet'}</h2><p>{any ? 'Try another title or invoice status.' : 'Create your first invoice or open one from a link.'}</p>{any > 0 && <button className='button secondary' onClick={() => { changeFilter('all'); setQuery(''); }}>Clear filters</button>}</div>}
    <div className='ledger-footer'>{total} {total === 1 ? 'invoice' : 'invoices'}<span>Latest revision · This browser</span></div>
  </section>;
}
