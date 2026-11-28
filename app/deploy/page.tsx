import type { Metadata } from 'next';
import { DeployPanel } from '../../src/deploy-panel';
import { SiteFooter, SiteHeader } from '../../src/site';

export const metadata: Metadata = { title: 'Diana deployment' };

export default function DeployPage() {
  return <div className='public-site'><SiteHeader /><main className='doc-wrap'><header className='doc-intro'><h1>Invoice registry</h1><p>Deploy the fingerprint registry on Diana or verify an existing deployment. Invoice payments still use QoreX Native.</p></header><DeployPanel /></main><SiteFooter /></div>;
}
