'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ArrowRight, ArrowUpRight, Check, FolderOpen, GitCompareArrows, Landmark, ScanLine } from 'lucide-react';

const roles = [
  { name: 'You', title: 'Send your client an invoice.', copy: 'Enter a title and amount. Approve the invoice in QoreX, then send the link. You don’t need your client’s wallet address.', label: 'Payment request', marks: ['Amount in QOR', 'Your payout address', 'Invoice link'], icon: FolderOpen, guide: 'How to send an invoice', href: '/docs#invoice' },
  { name: 'Client', title: 'Pay the invoice directly.', copy: 'Your client opens the link, checks the amount and recipient, then confirms the payment in QoreX. You can both verify the receipt.', label: 'Client payment', marks: ['Invoice revision', 'Transfer amount', 'Payment receipt'], icon: Landmark, guide: 'How to pay an invoice', href: '/docs#settle' },
];

export function HandoffSection() {
  const [step, setStep] = useState(0);
  const role = roles[step];
  const Icon = role.icon;
  return <section data-scroll-scene className='product-section handoff-section' id='workflow'><header data-reveal className='product-heading'><span className='topic'>Workflow</span><h2>Who does what?</h2><p>You set the amount. Your client opens the link and chooses their wallet. Both of you can check the receipt.</p></header><div data-reveal className='handoff-grid'><div className='handoff-copy'><div className='role-picker' role='group' aria-label='Explore a role'>{roles.map((item, index) => <button key={item.name} aria-pressed={step === index} onClick={() => setStep(index)}>{item.name}</button>)}</div><div aria-live='polite'><div key={role.name} className='role-description'><h3>{role.title}</h3><p>{role.copy}</p><Link className='button guide-button' href={role.href}>{role.guide} <ArrowUpRight size={16} /></Link></div></div></div><div className={`role-art role-art-${step}`} aria-hidden='true'><div className='paper-stack'><div className='role-sheet' key={role.name}><div className='sheet-top'><Icon size={28} strokeWidth={1.4} /><span>{`0${step + 1} / 02`}</span></div><strong>{role.label}</strong>{role.marks.map(mark => <div className='sheet-line' key={mark}><span />{mark}</div>)}</div></div></div></div></section>;
}

const signingSteps = [
  ['Check the transfer', 'QoreX shows the payment before you sign. Check the amount and the address receiving it.'],
  ['Sign in QoreX', 'Your wallet signs the native transfer with two keys: one classical and one post-quantum. Both signatures cover the same transaction.'],
  ['Check the receipt', 'Open the receipt link to check who paid, which invoice they paid, and the signatures recorded on Diana.'],
];

function SignatureArt() {
  return <svg className='signature-art' viewBox='0 0 440 190' aria-hidden='true'>
    <path d='M12 95H428' stroke='#70645d' strokeDasharray='2 7' />
    {[false, true].map(warm => <g key={String(warm)} transform={`translate(${warm ? 238 : 202} 95)`}><g className={warm ? 'signature-warm' : 'signature-cool'}>{Array.from({ length: 18 }, (_, index) => <ellipse key={index} rx={76-index*1.6} ry={34+index*1.2} transform={`rotate(${index*8})`} fill='none' stroke={warm ? '#ffab69' : '#f1ede5'} strokeWidth='1' />)}</g></g>)}
  </svg>;
}

export function SigningSection() {
  return <section className='protocol-band' id='signing'><div className='product-section signing-story'>
    <header data-reveal><span className='topic'>Hybrid signing</span><h2>What authorizes<br />your wallet?</h2></header>
    <div className='signing-layout' data-scroll-scene='signing'>
      <figure className='signing-plate'><figcaption>Two signatures on one transfer</figcaption><SignatureArt /><div className='signature-key'><span>secp256k1</span><span>ML-DSA-87</span></div><div className='signature-track' aria-hidden='true'><i /></div></figure>
      <ol className='signing-steps'>{signingSteps.map(([title, copy], index) => <li key={title} data-reveal><span aria-hidden='true'>0{index + 1}</span><div><h3>{title}</h3><p>{copy}</p></div></li>)}</ol>
    </div><Link className='under-link' href='/docs#receipts'>How to verify a receipt <ArrowUpRight size={16} /></Link>
  </div></section>;
}

export function ReceiptSection() {
  return <section data-scroll-scene className='product-section receipt-explainer' id='receipts'><header data-reveal className='product-heading'><span className='topic'>Receipts</span><h2>What does your receipt prove?</h2><p>Anyone with the payment receipt link can check which wallet paid, how much it sent, and which invoice revision the payment was for.</p></header><div className='proof-pair'><article data-reveal><ScanLine size={24}/><h3>On Diana</h3><ul>{['Which wallet signed the payment','The amount and recipient match the invoice','The payment references this invoice revision'].map(item => <li key={item}><Check size={15}/>{item}</li>)}</ul></article><article data-reveal><GitCompareArrows size={24}/><h3>On your device</h3><ul>{['Check the title against the terms you received','Keep the link for the current revision','Send your client or supplier a copy of the receipt'].map(item => <li key={item}><ArrowRight size={15}/>{item}</li>)}</ul></article></div><Link className='under-link' href='/app?view=receipts'>Open receipts <ArrowUpRight size={16}/></Link></section>;
}
