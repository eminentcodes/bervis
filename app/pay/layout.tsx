import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '../../src/site';
import './checkout.css';

export const metadata: Metadata = { title: 'Invoice checkout', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return <div className='public-site checkout-site'><SiteHeader />{children}<SiteFooter /></div>;
}
