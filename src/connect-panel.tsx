import Link from 'next/link';
import { ArrowRight, ArrowUpRight, Check, Globe2, KeyRound, RefreshCw, ShieldCheck } from 'lucide-react';
import { QOREX_ICON_DATA_URI } from '@qorechain/qorex-types/icon';
import { discoveryLabel, type Discovery } from './wallet-discovery';
import { LiveNetwork } from './site';

interface Props { discovery: Discovery; names: string[]; wallet: string; connecting: boolean; error: string; connect: () => void; scan: () => void; disconnect: () => void }

export function ConnectPanel({ discovery, names, wallet, connecting, error, connect, scan, disconnect }: Props) {
  const supported = discovery === 'ready';
  const troubleshooting = !wallet && !supported && discovery !== 'checking';
  return <div className='connect-body'><div className='wallet-choice provider-card'><img src={QOREX_ICON_DATA_URI} alt='' width='46' height='46' /><div><strong>QoreX Wallet</strong><small role='status'>{wallet ? 'Connected' : discoveryLabel[discovery]}</small></div><span className='network-tag'>Diana testnet</span></div>
    {wallet ? <><div className='account-line'><span>Native account</span><code>{wallet}</code></div><LiveNetwork address={wallet} /></> : troubleshooting ? <div className='connect-help'><h3>{discovery === 'update' || discovery === 'evm' ? 'Native signing is unavailable' : 'Allow QoreX on this site'}</h3><p>{discovery === 'other' ? `${names.length ? `Other wallets visible: ${names.join(', ')}.` : 'This tab exposes another wallet provider.'} This does not tell us whether QoreX is installed.` : discovery === 'missing' ? 'This tab has not exposed a compatible QoreX wallet.' : 'Update the extension to a version that supports Native transactions.'}</p><ol><li>Open QoreX in this browser profile.</li><li>Allow access to <code>{window.location.host}</code>, then reload this tab.</li></ol></div> : <p className='connect-description'>{supported ? 'Connect your Native account to pay an invoice. You’ll confirm each payment separately in QoreX.' : 'Looking for QoreX in this tab…'}</p>}
    <div className='connect-meta'><Globe2 size={15} /><span>Requesting site</span><strong>{window.location.host}</strong></div>
    {error && <p className='form-error' role='alert'>{error}</p>}
    <div className='connect-buttons'>{supported || wallet ? <button className='button primary' disabled={connecting} onClick={connect}>{connecting ? 'Waiting for QoreX…' : wallet ? 'Refresh connection' : 'Connect QoreX'} {wallet ? <RefreshCw size={15} /> : <ArrowRight size={15} />}</button> : <button className='button secondary' disabled={discovery === 'checking' || connecting} onClick={scan}><RefreshCw size={15} />Check again</button>}{wallet ? <button className='button secondary' onClick={disconnect} disabled={connecting}>Disconnect</button> : troubleshooting && <Link href='/docs#setup' className='text-link'>Setup guide <ArrowUpRight size={14} /></Link>}</div>
    <div className='connect-safety'>{wallet ? <Check size={15} /> : <ShieldCheck size={15} />}<span>{wallet ? 'Connected to this session' : 'Connecting doesn’t send funds'}</span><KeyRound size={14} /></div>
  </div>;
}
