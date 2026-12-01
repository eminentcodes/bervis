import type { Metadata } from 'next';
import { ContractProof } from '../../src/contract-proof';
import { SiteFooter, SiteHeader } from '../../src/site';

export const metadata: Metadata = { title: 'Invoice contract' };

export default function ContractPage() {
  return <div className='public-site'><SiteHeader /><main className='doc-wrap'><header className='doc-intro contract-intro'><span className='kicker'>DIANA EVM · CHAIN 9800</span><h1>Invoice contract</h1><p><code>BervisInvoices</code> settles earlier contract invoices. It accepts payment only for the open revision, with the exact amount and matching invoice fingerprint. It forwards the funds to the issuer and records who paid.</p><p>New invoices use QoreX Native transfers and don’t call this contract.</p></header><ContractProof /></main><SiteFooter /></div>;
}
