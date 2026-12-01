import { Checkout } from '../../src/checkout';

export default async function PayPage({ searchParams }: { searchParams: Promise<{ invoice?: string }> }) {
  const { invoice } = await searchParams;
  return <Checkout localKey={invoice} />;
}
