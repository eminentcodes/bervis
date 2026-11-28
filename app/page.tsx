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
    ['Who needs QoreX?', 'Only the person paying. You can create an invoice or check a receipt without a wallet connection. To pay, select the Native account in QoreX on Diana testnet. Your client connects their own wallet at checkout. You don’t need their address to send the invoice.'],
    ['Why two signatures if I only confirm once?', 'QoreX signs the same payment with two methods: secp256k1, the classical signature, and ML-DSA-87, the post-quantum signature. Diana checks both. You confirm once; there is no second signer or second payment.'],
    ['Does this move real money?', 'It moves test QOR between two Diana testnet addresses, not mainnet funds. The paying wallet needs enough test QOR for the invoice and the network fee. The app never takes custody of the funds.'],
  ] },
  { title: 'Invoice details & privacy', questions: [
    ['How does a payment identify my invoice?', 'The transfer memo includes a SHA-256 digest: a fingerprint of the invoice ID, revision, amount, payout address and other terms. Change the amount or payout address and the digest changes. An old payment won’t settle the new revision.'],
    ['Does my file go on the blockchain?', 'No. Your browser fingerprints the file without uploading it. Anyone with the invoice link can read the title, file name, fingerprint, amount and addresses. Diana records the transfer and its memo publicly, not the file.'],
  ] },
  { title: 'Payments & receipts', questions: [
    ['What does “Paid” actually prove?', 'The app looks up the transaction ID on Diana. It requires a successful transfer with the correct recipient, amount, denomination and invoice memo. The paying address comes from that transfer and must match the wallet Diana verified. A matching receipt proves payment, not that the client accepted the work.'],
    ['I have a transaction ID. Should I pay again?', 'No. A submitted payment can take time to appear in Diana’s records. Use Retry verification to check the same ID. If you closed the page, open the invoice and choose Add transaction ID. Neither action sends another payment.'],
    ['Why does my original invoice link still look unpaid?', 'The link is a snapshot. After payment, the client selects Share receipt and sends the new link back to you. Open it on any device to check the transaction without connecting a wallet.'],
  ] },
];

export default function HomePage() {
  return <div className='public-site'><SiteHeader /><LandingMotion>
    <section className='hero' data-scroll-scene='hero'><div className='hero-glow' aria-hidden='true' /><div className='hero-copy'><HeroTitle /><p>Your client confirms once in QoreX.<br className='wide-break' /> Diana testnet verifies two signatures on that payment.</p><Link className='solid-link' href='/app'>View invoices <ArrowRight size={17} /></Link></div><PaymentDiagram /></section>
    <HandoffSection /><SigningSection />
    <ReceiptSection />
    <section id='faq' className='site-section faq-section'>
      <header data-reveal className='faq-heading'><span className='section-index'>FAQ</span><h2>Questions about getting paid?</h2><p>From connecting a wallet to checking the final receipt.</p><Link className='under-link' href='/docs'>Read the docs <ArrowRight size={16} /></Link></header>
      <div className='faq-groups'>{topics.map(topic => <div className='faq-group' key={topic.title}><h3 data-reveal>{topic.title}</h3><div className='faq-list'>{topic.questions.map(([question, answer]) => <details data-reveal key={question}><summary>{question}<ChevronDown size={18} /></summary><p>{answer}</p></details>)}</div></div>)}</div>
    </section>
  </LandingMotion><SiteFooter /></div>;
}
