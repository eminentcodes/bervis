import Link from 'next/link';
import { BookOpen, Clock3, Files, PanelTop, ReceiptText } from 'lucide-react';
import { Brand } from './site';
import type { RecordBundle } from './protocol';

export const destinations = {
  invoices: { title: 'Invoices', description: 'Send a payment request or pay an invoice from someone you hired.', icon: Files },
  awaiting: { title: 'Awaiting payment', description: 'Invoices saved here without a payment transaction ID.', icon: Clock3 },
  receipts: { title: 'Receipts', description: 'Open an invoice to verify its attached transactions against Diana.', icon: ReceiptText },
};
export type WorkspaceView = keyof typeof destinations;
export function readView(url: URL): WorkspaceView {
  const value = url.searchParams.get('view');
  return value === 'awaiting' || value === 'receipts' ? value : 'invoices';
}
export function viewRecords(view: WorkspaceView, records: RecordBundle[]) {
  return records.filter(item => view === 'awaiting' ? !item.payment : view === 'receipts' ? Boolean(item.payment) : true);
}
export function viewPath(view: WorkspaceView, key = '') {
  const params = new URLSearchParams();
  if (view !== 'invoices') params.set('view', view);
  if (key) params.set('invoice', key);
  return `/app${params.size ? `?${params}` : ''}`;
}

export function WorkspaceNav({ view, counts, busy, navigate }: { view: WorkspaceView; counts: Record<WorkspaceView, number>; busy: boolean; navigate: (view: WorkspaceView) => void }) {
  return <aside className='workspace-rail'><div className='rail-brand'><Brand /></div><nav aria-label='Billing navigation'><span className='rail-caption'>Billing</span><div className='rail-items'>{(Object.keys(destinations) as WorkspaceView[]).map(key => {
    const { title, icon: Icon } = destinations[key];
    return <a className='rail-item' key={key} href={viewPath(key)} aria-current={view === key ? 'page' : undefined} aria-disabled={busy} onClick={event => { if (busy) { event.preventDefault(); return; } if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigate(key); } }}><Icon size={18} /><span>{title}</span>{counts[key] > 0 && <small>{counts[key]}</small>}</a>;
  })}</div></nav><div className='rail-resources'><span className='rail-caption'>Resources</span><Link className='rail-item' href='/docs'><BookOpen size={17} /> Documentation</Link><Link className='rail-item' href='/'><PanelTop size={17} /> Product home</Link></div></aside>;
}
