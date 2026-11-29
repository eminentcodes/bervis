import Link from 'next/link';
import type { CSSProperties } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { HandoffSection, SigningSection, ReceiptSection } from '../src/product-sections';
import { PaymentDiagram } from '../src/payment-diagram';
import { LandingMotion } from '../src/landing-motion';
import { SiteFooter, SiteHeader } from '../src/site';

const headline = 'Get paid for your work.';

function HeroTitle() {
  const words = headline.split(' ');
  let position = 0;
  return <h1 className='type-title' aria-label={headline}>{words.map((word, index) => {
    const start = position;
    position += word.length + 1;
    return <span key={word} aria-hidden='true'><span className='type-word'>{Array.from(word, (letter, offset) => <span className='type-letter' key={offset} style={{ '--letter': start + offset } as CSSProperties}>{letter}</span>)}</span>{index < words.length - 1 ? ' ' : ''}</span>;
  })}</h1>;
}

const topics = [
  { title: 'Wallets & signing', questions: [
    ['Who needs QoreX?', 'Use your native QoreX account on Diana testnet to issue or pay an invoice. Your address starts with qor1. Anyone with the link can read the receipt without a wallet.'],
    ['Where does post-quantum signing come in?', 'QoreX signs both the invoice transaction and the payment with a classical signature and a post-quantum signature. Bervis checks the evidence on Diana before showing a verified receipt.'],
    ['Does this move real money?', 'Bervis runs on Diana testnet. The client sends test QOR, plus the network fee shown in QoreX.'],
  ] },
  { title: 'Invoice details & privacy', questions: [
    ['What keeps two bills for the same amount apart?', 'Each invoice has its own ID. The payment memo ties the transfer to one signed revision. A transfer for the logo invoice cannot verify as payment for the flyer invoice.'],
    ['Who can see my invoice?', 'The link includes the title and amount, so send it only to the intended recipient. Diana publicly records the transfer amount, wallet addresses and memo. The memo identifies the terms by fingerprint rather than publishing the invoice title.'],
  ] },
  { title: 'Payments & receipts', questions: [
    ['What does Paid prove?', 'Bervis matched a confirmed transfer to this invoice revision, including its amount and recipient. It does not prove that the client accepted the work.'],
    ['I already signed. Should I pay again?', 'No. Keep the transaction ID and use Check Diana. A network delay is not evidence that the payment failed.'],
    ['Do I need a different link for the receipt?', 'Not with a short link. Reopen it once Bervis has attached the verified payment. If you use a portable link, share the updated receipt instead.'],
  ] },
];

export default function HomePage() {
  return <div className='public-site'><SiteHeader /><LandingMotion>
    <section className='hero' data-scroll-scene='hero'><div className='hero-glow' aria-hidden='true' /><div className='hero-copy'><HeroTitle /><p>Send one invoice link.<br className='wide-break' /> Your client pays in QoreX and shares a receipt you can verify.</p><Link className='solid-link' href='/app'>View invoices <ArrowRight size={17} /></Link></div><PaymentDiagram /></section>
    <HandoffSection /><SigningSection />
    <ReceiptSection />
    <section id='faq' className='site-section faq-section'>
      <header data-reveal className='faq-heading'><span className='section-index'>FAQ</span><h2>Questions about getting paid?</h2><p>From connecting a wallet to checking the final receipt.</p><Link className='under-link' href='/docs'>Read the docs <ArrowRight size={16} /></Link></header>
      <div className='faq-groups'>{topics.map(topic => <div className='faq-group' key={topic.title}><h3 data-reveal>{topic.title}</h3><div className='faq-list'>{topic.questions.map(([question, answer]) => <details data-reveal key={question}><summary>{question}<ChevronDown size={18} /></summary><p>{answer}</p></details>)}</div></div>)}</div>
    </section>
  </LandingMotion><SiteFooter /></div>;
}
