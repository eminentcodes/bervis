import type { Metadata } from 'next';
import { PaymentCertificate } from '../../src/certificate';
import { SiteFooter, SiteHeader } from '../../src/site';
import './receipt.css';

export const metadata: Metadata = { title: 'Payment receipt', robots: { index: false, follow: false } };

export default function CertificatePage() {
  return <div className='public-site certificate-page'><SiteHeader /><PaymentCertificate /><SiteFooter /></div>;
}
