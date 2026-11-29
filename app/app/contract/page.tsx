import type { Metadata } from 'next';
import { ContractCheckout } from '../../../src/contract-checkout';
import { SiteHeader, SiteFooter } from '../../../src/site';
export const metadata: Metadata = { title:'Contract checkout', robots:{index:false,follow:false} };
export default function ContractPage(){return <div className='public-site'><SiteHeader/><ContractCheckout/><SiteFooter/></div>;}
