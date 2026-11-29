import Link from 'next/link';
import { BookOpen, Files, LayoutDashboard, PanelTop, ReceiptText } from 'lucide-react';
import { Brand } from './site';
import { viewPath, type BillingView } from './billing';

export const destinations = {
  overview: { title: 'Overview', description: 'See which invoices still need a signature or payment.', icon: LayoutDashboard },
  invoices: { title: 'Invoices', description: 'Create an invoice, find a draft, or open a bill someone sent you.', icon: Files },
  payments: { title: 'Payments', description: 'Look up a transfer and check what it paid for.', icon: ReceiptText },
};

export function WorkspaceNav({ view, busy, navigate }: { view: BillingView; busy: boolean; navigate: (view: BillingView) => void }) {
  return <aside className='workspace-rail'><div className='rail-brand'><Brand /></div><nav aria-label='Billing navigation'><span className='rail-caption'>Billing</span><div className='rail-items'>{(Object.keys(destinations) as BillingView[]).map(key => {
    const { title, icon: Icon } = destinations[key];
    return <a className='rail-item' key={key} href={viewPath(key)} aria-current={view === key ? 'page' : undefined} aria-disabled={busy} onClick={event => { if (busy) { event.preventDefault(); return; } if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigate(key); } }}><Icon size={18} /><span>{title}</span></a>;
  })}</div></nav><div className='rail-resources'><span className='rail-caption'>Resources</span><Link className='rail-item' href='/docs'><BookOpen size={17} /> Documentation</Link><Link className='rail-item' href='/'><PanelTop size={17} /> Product home</Link></div></aside>;
}
