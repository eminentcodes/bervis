import type { Metadata } from 'next';
import '@fontsource-variable/manrope';
import '../src/style.css';
import '../src/site.css';
import '../src/workspace.css';
import '../src/product.css';
import '../src/motion.css';
import '../src/billing.css';

export const metadata: Metadata = {
  applicationName: 'Bervis',
  title: { default: 'Bervis — Get paid for your work', template: '%s | Bervis' },
  description: 'Invoice a client and verify their payment receipt on QoreChain Diana.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang='en'><body>{children}</body></html>;
}
