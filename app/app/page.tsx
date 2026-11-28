import type { Metadata } from 'next';
import { App } from '../../src/App';

export const metadata: Metadata = { title: 'Invoices' };

export default function WorkspacePage() {
  return <App />;
}
