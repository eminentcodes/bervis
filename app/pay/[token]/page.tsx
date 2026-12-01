import { notFound, redirect } from 'next/navigation';
import { Checkout } from '../../../src/checkout';
import { findShare } from '../../../src/share-store';

export const dynamic = 'force-dynamic';

export default async function SharedCheckoutPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const record = await findShare(token);
  if (!record) notFound();
  if (record.payment) redirect(`/i/${token}`);
  return <Checkout shared={record} sharedPath={`/i/${token}`} />;
}
