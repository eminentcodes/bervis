'use client';

import { useEffect, useRef, useState } from 'react';
import { discoverQorexEip1193 } from '@qorechain/qorex-types';
import artifact from './generated/invoice-registry.json';
import { invoiceDigest, readShare } from './protocol';
import { DIANA_EVM, evmHash, sendOnDiana, type RegistryProof, type Rpc } from './registry';

const savedKey = 'qp-diana-registry-deployment-v1';

async function walletRpc(): Promise<Rpc> {
  const wallet = await discoverQorexEip1193({ timeoutMs: 1500 });
  if (!wallet) throw new Error('QoreX EVM was not detected. Unlock QoreX and allow it on this site.');
  return (method, params) => wallet.request({ method, params });
}

async function lookup(hash: string): Promise<RegistryProof | null> {
  const response = await fetch(`/api/deployment/${hash}`, { cache: 'no-store' });
  const data = await response.json();
  if (response.status === 202) return null;
  if (!response.ok) throw new Error(data.error ?? 'Diana could not verify this deployment.');
  return data;
}

export function DeployPanel() {
  const [hash, setHash] = useState('');
  const [proof, setProof] = useState<RegistryProof>();
  const [invoice, setInvoice] = useState('');
  const [recordTx, setRecordTx] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    let active = true;
    let saved = new URL(location.href).searchParams.get('tx') || process.env.NEXT_PUBLIC_DIANA_REGISTRY_DEPLOY_TX;
    if (!saved) { try { saved = localStorage.getItem(savedKey) ?? undefined; } catch {} }
    if (saved && evmHash.test(saved)) {
      setHash(saved);
      lookup(saved).then(result => { if (active) { setProof(result ?? undefined); setReady(true); if (!result) setMessage('No committed deployment yet. Check the same ID again.'); } }).catch(error => { if (active) { setMessage(String(error.message ?? error)); setReady(true); } });
    } else setReady(true);
    return () => { active = false; };
  }, []);
  async function act(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMessage('');
    try { await task(); } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
    finally { lock.current = false; setBusy(false); }
  }
  function remember(id: string) {
    setHash(id);
    const url = new URL(location.href); url.searchParams.set('tx', id); history.replaceState(history.state, '', url);
    try { localStorage.setItem(savedKey, id); } catch {}
  }
  async function check(id: string) {
    if (!evmHash.test(id)) throw new Error('Enter a deployment transaction ID starting with 0x and followed by 64 hex digits.');
    const result = await lookup(id);
    if (result) { remember(id); setProof(result); setMessage('Runtime bytecode verified on Diana.'); }
    else setMessage('Not indexed on Diana yet. Check this ID again; do not deploy a second copy.');
  }
  return <div className='registry-panel'>
    <section className='surface form'><h2>{proof ? 'Verified deployment' : 'Deploy the registry'}</h2>
      {!proof && <><p>Use a funded QoreX EVM account on Diana (9800). Register its ML-DSA-87 key first and approve the EVM authorization window in QoreX if prompted. Deployment costs test QOR for gas; the contract receives no funds.</p>
      <a className='under-link' href='https://dashboard.qorechain.io/faucet'>Get test QOR</a>
      <button className='button primary' disabled={!ready || busy || Boolean(hash)} onClick={() => void act(async () => { const rpc = await walletRpc(); const id = await sendOnDiana(rpc, artifact.creation); remember(id); setMessage('Submitted to Diana. Keep the transaction ID.'); await check(id); })}>Deploy with QoreX</button>
      <label>Deployment transaction ID<input value={hash} disabled={!ready || busy} placeholder='0x…' onChange={event => setHash(event.target.value.trim())} /></label>
      <button className='button secondary' disabled={!ready || busy || !hash} onClick={() => void act(() => check(hash))}>Verify deployment</button></>}
      {proof && <><dl>{[['Network','Diana EVM · 9800'],['Contract',proof.address],['Deployer',proof.deployer],['Block',proof.block],['Transaction',proof.transaction]].map(([label,value]) => <div key={label}><dt>{label}</dt><dd><code>{value}</code></dd></div>)}</dl>
      <p>Share this page’s URL as proof. Anyone can recheck it without connecting a wallet.</p><a className='under-link' href={`/api/deployment/${proof.transaction}`} target='_blank' rel='noreferrer'>Open deployment evidence (JSON)</a></>}
    </section>
    {proof && <section className='surface form'><h2>Record an invoice fingerprint</h2><p>Paste a share link from Invoices. Only its revision fingerprint goes on-chain, under the connected EVM address. This public record is optional and does not settle the invoice.</p>
      <label>Invoice link<textarea value={invoice} disabled={busy} onChange={event => { setInvoice(event.target.value); setRecordTx(''); }} /></label>
      <button className='button secondary' disabled={busy || !invoice || Boolean(recordTx)} onClick={() => void act(async () => {
        const digest = await invoiceDigest(readShare(invoice).invoice);
        const rpc = await walletRpc();
        if (await rpc('eth_chainId', []) !== DIANA_EVM || await rpc('eth_getCode', [proof.address, 'latest']) !== artifact.runtime) throw new Error('Select Diana and verify this registry before recording.');
        const id = await sendOnDiana(rpc, `0x${artifact.selectors['record(bytes32)']}${digest}`, proof.address); setRecordTx(id);
      })}>Record with QoreX</button>{recordTx && <p>Recording submitted, not yet verified: <code>{recordTx}</code></p>}</section>}
    <p role='status'>{busy ? 'Waiting for QoreX or Diana…' : message}</p>
  </div>;
}
