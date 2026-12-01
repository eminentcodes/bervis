'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ArrowRight, Menu, X } from 'lucide-react';
import { formatQor } from './protocol';

export function Brand() {
  return <Link className='wordmark' href='/' aria-label='Bervis home'><img src='/icon.svg?mark=counterfoil' width={32} height={32} alt='' /><span>Bervis</span></Link>;
}

const pages = [['How it works', '/#workflow'], ['Receipts', '/#receipts'], ['FAQ', '/#faq'], ['Docs', '/docs']];

export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  useEffect(() => {
    if (location.pathname === '/' && location.hash.startsWith('#invoice=')) location.replace(`/app${location.hash}`);
  }, []);
  useEffect(() => {
    if (!open) return;
    const desktop = window.matchMedia('(min-width: 761px)');
    function close() { setOpen(false); }
    function outside(event: Event) { if (!header.current?.contains(event.target as Node)) close(); }
    function escape(event: KeyboardEvent) { if (event.key === 'Escape') { close(); toggle.current?.focus(); } }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    desktop.addEventListener('change', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
      desktop.removeEventListener('change', close);
    };
  }, [open]);
  return <header ref={header} className='site-header'><div className='header-inner'>
    <Brand />
    <button ref={toggle} type='button' className='menu-toggle' aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls='site-nav' onClick={() => setOpen(!open)}>{open ? <X size={20} /> : <Menu size={20} />}</button>
    <nav className={`site-nav ${open ? 'is-open' : ''}`} id='site-nav' aria-label='Main navigation'>{pages.map(([label, href]) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined} onClick={() => setOpen(false)}>{label}<ArrowRight className='nav-arrow' aria-hidden='true' size={15} /></Link>)}</nav>
    <Link className='solid-link header-invoices' href='/app' onClick={() => setOpen(false)}>Open invoices <ArrowRight aria-hidden='true' size={15} /></Link>
  </div></header>;
}

export function SiteFooter() {
  return <footer className='site-footer'><Brand /><span>Built for QoreChain Diana testnet</span><nav aria-label='Footer'><Link href='/contract'>Invoice contract</Link><Link href='/docs'>Documentation</Link></nav></footer>;
}

export function LiveNetwork({ address }: { address?: string }) {
  const [reading, setReading] = useState<{ address?: string; height?: string; balance?: string; error?: boolean }>();
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    async function read() {
      try {
        const response = await fetch(`/api/network${address ? `?address=${encodeURIComponent(address)}` : ''}`, { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error('Unavailable');
        const data = await response.json();
        if (alive) setReading({ address, height: data.height, balance: data.balance });
      } catch { if (alive) setReading({ address, error: true }); }
    }
    void read();
    const timer = window.setInterval(read, 30000);
    return () => { alive = false; controller.abort(); window.clearInterval(timer); };
  }, [address]);
  const data = reading?.address === address ? reading : undefined;
  return <span className='network-read'><i className={data?.height ? 'on' : ''} />{address ? (data?.balance !== undefined ? `${formatQor(data.balance)} test QOR` : data?.error ? 'Balance unavailable' : 'Reading balance…') : (data?.height ? `Diana · Block ${BigInt(data.height).toLocaleString('en-US')}` : data?.error ? 'Diana · Status unavailable' : 'Connecting to Diana…')}</span>;
}
