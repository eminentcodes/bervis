import type { Metadata } from 'next';
import { DeployPanel } from '../../src/deploy-panel';
import { SiteFooter, SiteHeader } from '../../src/site';

export const metadata: Metadata = { title: 'Diana deployment' };

export default function DeployPage() {
  return <div className='public-site'><SiteHeader /><main className='doc-wrap'><header className='doc-intro'><h1>Invoice contract</h1><p>Deploy or verify the Diana EVM contract for issuing, revising, cancelling, and paying invoices. New invoices use native QoreX transfers and do not call this contract.</p></header><DeployPanel /></main><SiteFooter /></div>;
}
