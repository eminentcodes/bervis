import { useState } from 'react';
import { ArrowUpRight, FileText, Search } from 'lucide-react';
import { formatQor, invoiceRef, type RecordBundle } from './protocol';
import { invoiceKey } from './invoiceState';
import type { WorkspaceView } from './workspace-nav';

export function InvoiceList({ records, ready, select, view }: { records: RecordBundle[]; ready: boolean; select: (key: string) => void; view: WorkspaceView }) {
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('All invoices');
  const tabs = ['All invoices', 'Awaiting payment', 'With receipts'];
  const emptyTitle = view === 'awaiting' ? 'Nothing awaiting payment' : view === 'receipts' ? 'No receipts yet' : 'No invoices yet';
  const emptyCopy = view === 'awaiting' ? 'Unpaid invoices appear here when you create or open one.' : view === 'receipts' ? 'Open a paid invoice link to check its receipt.' : 'Create an invoice or open a shared link to see it here.';
  const filtered = records.filter(item => {
    if (role === 'Awaiting payment' && item.payment || role === 'With receipts' && !item.payment) return false;
    return [item.invoice.title, invoiceRef(item.invoice), item.invoice.deliverable, item.invoice.payee].join(' ').toLowerCase().includes(query.trim().toLowerCase());
  });
  return <section className='invoice-list' aria-label='Invoice list'><div className='list-controls'>{view === 'invoices' ? <div role='group' aria-label='Filter invoices' className='list-tabs'>{tabs.map(tab => <button key={tab} aria-pressed={role === tab} onClick={() => setRole(tab)}>{tab}{tab === 'All invoices' && <span>{records.length}</span>}</button>)}</div> : <strong className='queue-label'>{records.length} {records.length === 1 ? 'invoice' : 'invoices'}</strong>}<label className='list-search'><Search size={15} /><input value={query} placeholder='Search invoices' aria-label='Search invoices' onChange={event => setQuery(event.target.value)} /></label></div>
    <div className='ledger-head' aria-hidden='true'><span>Invoice</span><span>Status</span><span>Amount</span><span /></div>
    {filtered.map(item => <button className='ledger-row' key={invoiceKey(item)} onClick={() => select(invoiceKey(item))}><span className='ledger-name'><strong>{item.invoice.title}</strong><small>{invoiceRef(item.invoice)} · Revision {item.invoice.revision}</small></span><span className='ledger-stage'>{item.payment ? 'Payment ID attached' : 'Awaiting payment'}</span><span className='ledger-amount'>{formatQor(item.invoice.amount)} QOR</span><ArrowUpRight size={16} /></button>)}
    {!filtered.length && <div className='ledger-empty'><span className='empty-sheet'><FileText size={32} strokeWidth={1.3} /></span><h2>{!ready ? 'Loading invoices…' : records.length ? 'No matching invoices' : emptyTitle}</h2><p>{records.length ? 'Try a different search or filter.' : emptyCopy}</p>{records.length > 0 && <button className='button secondary' onClick={() => { setRole(tabs[0]); setQuery(''); }}>Clear filters</button>}</div>}
    <div className='ledger-footer'>{filtered.length} {filtered.length === 1 ? 'invoice' : 'invoices'}<span>Saved in this browser</span></div>
  </section>;
}
