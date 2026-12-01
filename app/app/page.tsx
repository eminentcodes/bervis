import type { Metadata } from 'next';
import { App } from '../../src/App';
import '../certificate/receipt.css';
import '../pay/checkout.css';

export const metadata: Metadata = { title: 'Invoices' };

export default function WorkspacePage() {
  return <App />;
}
