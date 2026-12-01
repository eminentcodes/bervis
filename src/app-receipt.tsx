import { ArrowLeft, ArrowRight, Printer } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { PaymentCertificate } from './certificate';
import type { ContractRow } from './contract-index';
import type { RecordBundle } from './protocol';
import type { Inspection } from './receipts';

export function ReceiptLink({ id, href, open }: { id: string; href: string; open: (id: string) => void }) {
  return <a className='button quiet compact' href={href} onClick={event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    open(id);
  }}>View payment receipt <ArrowRight size={15} /></a>;
}

export function AppReceipt({ back, onBack, record, proof, contract, loading }: { back: string; onBack: () => void; record?: RecordBundle; proof?: Inspection; contract?: ContractRow; loading: boolean }) {
  const backButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { backButton.current?.focus({ preventScroll: true }); }, []);
  return <section className='app-receipt' aria-label='Receipt viewer'>
    <div className='app-receipt-bar'><button className='back-link' ref={backButton} onClick={onBack}><ArrowLeft size={16} /> {back}</button><span>Payment record</span></div>
    {record?.payment && record.issuance ? <PaymentCertificate shared={record} verified={proof} embedded />
      : contract?.filter === 'paid' ? <div className='receipt-view'>
        <article className='certificate-sheet' aria-labelledby='receipt-title'>
          <header className='receipt-heading'><div><div className='receipt-brand'><img src='/icon.svg?mark=counterfoil' width={26} height={26} alt='' /> Bervis</div><h1 id='receipt-title'>Payment receipt</h1><span className='receipt-label'>QoreChain Diana EVM testnet</span></div></header>
          <section className='receipt-summary' aria-label='Payment summary'><div><span className='receipt-label'>Contract invoice</span><h2>{contract.title}</h2></div><div className='receipt-amount'><span className='receipt-label'>Amount paid</span><p className='certificate-total'>{contract.amount} <small>test QOR</small></p></div></section>
          <dl className='receipt-transactions'><div><dt>Paid by</dt><dd><code>{contract.payer}</code><span className='receipt-label'>Block {contract.block}</span></dd></div></dl>
          <footer className='receipt-footnote'>Diana’s invoice contract recorded this payment. It is not a native hybrid-signed receipt.</footer>
        </article>
        <div className='receipt-controls certificate-actions'><button className='button secondary' onClick={() => window.print()}><Printer size={15} /> Print or save PDF</button><a className='button quiet' href={contract.href}>Open public receipt <ArrowRight size={15} /></a></div>
      </div> : <div className='surface app-receipt-state' role='status'><h1>{loading ? 'Opening receipt…' : 'Receipt unavailable'}</h1><p>{loading ? 'Reading the payment record.' : 'This receipt couldn’t be opened from your saved payments.'}</p></div>}
  </section>;
}
