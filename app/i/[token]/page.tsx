import { notFound } from 'next/navigation';
import { findShare } from '../../../src/share-store';
import { OpenShare } from '../../../src/open-share';
import { PaymentCertificate } from '../../../src/certificate';
import { SiteFooter, SiteHeader } from '../../../src/site';
import '../../certificate/receipt.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Shared invoice', robots: { index: false, follow: false }, referrer: 'no-referrer' as const };

export default async function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const record = await findShare(token);
  if (!record) notFound();
  if (!record.payment) return <OpenShare record={record} token={token} />;
  return <div className='public-site certificate-page'><SiteHeader/><PaymentCertificate shared={record}/><SiteFooter/></div>;
}
