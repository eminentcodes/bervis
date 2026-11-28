'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Link2, Plus, Wallet } from 'lucide-react';
import { watchWallet, type Discovery } from './wallet-discovery';
import { ConnectPanel } from './connect-panel';
import { RevisionDiff } from './revision-diff';
import { WorkspaceNav, destinations, readView, viewPath, viewRecords, type WorkspaceView } from './workspace-nav';
import { InvoiceList } from './invoice-list';
import { AttachForm, InvoiceForm, Modal } from './forms';
import { InvoiceDetail } from './detail';
import { Brand, LiveNetwork } from './site';
import { fileFingerprint, formatQor, invoiceDigest, payerIssue, paymentTerms, paymentTransfer, readShare, shareUrl, type RecordBundle } from './protocol';
import { fetchReceipt, inspect, type Inspection } from './receipts';
import { activeWallet, broadcast, connectWallet } from './wallet';
import { importRecord, invoiceKey, loadRecords, message, replaceRecord, saveRecords, STORAGE_KEY } from './invoiceState';

type Dialog = 'new' | 'revision' | 'share' | 'attach' | 'import' | 'wallet' | 'pay';

export function App() {
  const [records, setRecords] = useState<RecordBundle[]>([]);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState('');
  const [view, setView] = useState<WorkspaceView>('invoices');
  const [dialog, setDialog] = useState<Dialog>();
  const [wallet, setWallet] = useState('');
  const [discovery, setDiscovery] = useState<Discovery>('checking');
  const [scan, setScan] = useState(0);
  const [providerNames, setProviderNames] = useState<string[]>([]);
  useEffect(() => watchWallet((state, names) => { setDiscovery(state); setProviderNames(names); }), [scan]);
  const [walletError, setWalletError] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkedFile, setCheckedFile] = useState<{ key: string; match: boolean }>();
  const [checked, setChecked] = useState<{ record: RecordBundle; outcome: Inspection }>();
  const [refresh, setRefresh] = useState(0);
  const [paste, setPaste] = useState('');
  const [dialogError, setDialogError] = useState('');
  const action = useRef(false);
  const fileRequest = useRef(0);
  const recordsRef = useRef<RecordBundle[]>([]);
  const record = records.find(item => invoiceKey(item) === selected);
  const invoice = record?.invoice;
  const previous = invoice ? records.map(item => item.invoice).filter(item => item.id === invoice.id && item.revision < invoice.revision).sort((left, right) => right.revision - left.revision)[0] : undefined;
  const queue = viewRecords(view, records);
  const counts = { invoices: records.length, awaiting: viewRecords('awaiting', records).length, receipts: viewRecords('receipts', records).length };
  const nextRevision = invoice ? Math.max(...records.filter(item => item.invoice.id === invoice.id).map(item => item.invoice.revision)) + 1 : 1;
  const outcome = checked?.record === record ? checked?.outcome ?? {} : {};
  const fileMatch = checkedFile?.key === selected ? checkedFile.match : undefined;
  const link = record && dialog === 'share' ? shareUrl(record, location.href) : '';

  useEffect(() => {
    const stored = loadRecords();
    recordsRef.current = stored;
    setRecords(stored);
    function openShared() {
      if (!location.hash.startsWith('#invoice=')) return;
      try {
        loadShared(readShare(location.hash));
        history.replaceState(history.state, '', `${location.pathname}${location.search}`);
      } catch (failure) { setError(message(failure)); }
    }
    function restore() {
      const url = new URL(location.href);
      const key = url.searchParams.get('invoice') ?? '';
      setView(readView(url));
      show(recordsRef.current.some(item => invoiceKey(item) === key) ? key : '');
      setDialog(undefined);
      openShared();
    }
    restore();
    setReady(true);
    function sync(event: StorageEvent) {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      const fresh = loadRecords();
      recordsRef.current = fresh;
      setRecords(fresh);
      setSelected(key => fresh.some(item => invoiceKey(item) === key) ? key : '');
    }
    window.addEventListener('hashchange', openShared);
    window.addEventListener('popstate', restore);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener('hashchange', openShared); window.removeEventListener('popstate', restore); window.removeEventListener('storage', sync); };
  }, []);

  useEffect(() => {
    if (!record?.payment) return;
    const controller = new AbortController();
    void inspect(record, controller.signal).then(result => {
      if (!controller.signal.aborted) setChecked({ record, outcome: result });
    });
    return () => controller.abort();
  }, [record, refresh]);

  const connected = Boolean(wallet);
  useEffect(() => {
    if (!connected) return;
    let alive = true;
    async function updateAccount() {
      if (document.visibilityState !== 'visible' || action.current) return;
      try {
        const current = await activeWallet();
        if (alive && !action.current) setWallet(value => value ? current : '');
      } catch { if (alive && !action.current) setWallet(''); }
    }
    window.addEventListener('focus', updateAccount);
    window.addEventListener('qorex_keystorechange', updateAccount);
    document.addEventListener('visibilitychange', updateAccount);
    return () => {
      alive = false;
      window.removeEventListener('focus', updateAccount);
      window.removeEventListener('qorex_keystorechange', updateAccount);
      document.removeEventListener('visibilitychange', updateAccount);
    };
  }, [connected]);

  function store(next: RecordBundle[]) {
    recordsRef.current = next;
    setRecords(next);
    try { saveRecords(next); }
    catch { setError('This browser could not save your changes. Copy the invoice link before leaving.'); }
  }

  function show(key: string) {
    fileRequest.current++;
    setCheckedFile(undefined);
    setSelected(key);
    setError('');
    setNotice('');
  }

  function navigate(target: WorkspaceView, key = '', replace = false) {
    const path = viewPath(target, key);
    if (path !== location.pathname + location.search || location.hash) {
      if (replace) history.replaceState(history.state, '', path); else history.pushState(null, '', path);
    }
    setView(target);
    show(key);
  }
  function select(key: string) { navigate(readView(new URL(location.href)), key); }

  function save(incoming: RecordBundle) {
    select(invoiceKey(incoming));
    store(replaceRecord(recordsRef.current, incoming));
    setDialog(undefined);
  }

  function loadShared(incoming: RecordBundle) {
    if (action.current) throw new Error('Wait until the wallet action finishes before opening another invoice.');
    const next = importRecord(recordsRef.current, incoming);
    navigate('invoices', invoiceKey(incoming), location.hash.startsWith('#invoice='));
    store(next);
    setDialog(undefined);
  }

  function open(kind: Dialog) {
    setDialogError('');
    setWalletError('');
    if (kind === 'wallet' && discovery !== 'ready') setScan(value => value + 1);
    setDialog(kind);
  }

  async function connect() {
    if (connecting) return;
    setConnecting(true);
    setWalletError('');
    try { setWallet(await connectWallet()); }
    catch (failure) { setWallet(''); setWalletError(message(failure)); }
    finally { setConnecting(false); }
  }

  async function checkFile(file: File) {
    if (!invoice) return;
    const request = ++fileRequest.current;
    setCheckedFile(undefined);
    setError('');
    try {
      const match = await fileFingerprint(file) === invoice.fileHash;
      if (request === fileRequest.current) setCheckedFile({ key: selected, match });
    } catch (failure) { if (request === fileRequest.current) setError(message(failure)); }
  }

  async function sign() {
    if (!record || !invoice || action.current) return;
    action.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (!navigator.locks) throw new Error('Signing requires HTTPS or localhost and a browser that supports Web Locks.');
      await navigator.locks.request(`qp:sign:${invoiceKey(record)}`, { ifAvailable: true }, async lock => {
        if (!lock) throw new Error('This invoice is already open for signing in another tab.');
        const stored = loadRecords().find(item => invoiceKey(item) === invoiceKey(record));
        if (!stored || JSON.stringify(stored.invoice) !== JSON.stringify(invoice)) throw new Error('The saved invoice changed. Reopen it before paying.');
        if (stored.payment || record.payment) throw new Error('This invoice already has a submitted payment. Check its transaction ID instead.');
        const digest = await invoiceDigest(invoice);
        const transfer = paymentTransfer(invoice, digest, wallet);
        const payment = await broadcast(transfer);
        setWallet(transfer.from);
        save({ ...record, payment });
      });
      setNotice('Submitted to Diana. The status updates when the transaction is verified.');
    } catch (failure) { setError(message(failure)); }
    finally { action.current = false; setBusy(false); }
  }

  return <div className='workbench'>
    <WorkspaceNav view={view} counts={counts} busy={busy} navigate={target => navigate(target)} />
    <header className='workbar'><div className='mobile-mark'><Brand /></div><span className='work-crumb'>{destinations[view].title}{record ? ' / Invoice details' : ''}</span><div className='wallet-trigger'><span className='provider-hint' role='status'>{wallet ? 'Connected' : discovery === 'ready' ? 'QoreX detected' : 'Diana testnet'}</span><button className='button wallet' disabled={busy || connecting} onClick={() => { open('wallet'); if (!wallet && discovery === 'ready') void connect(); }}><Wallet size={15} />{wallet ? `${wallet.slice(0, 8)}…${wallet.slice(-4)}` : 'Connect QoreX'}</button></div></header>
    <main className='work-content'>
      {error && <div className='banner error' role='alert'>{error}</div>}
      {notice && <div className='banner notice' role='status'>{notice}</div>}
      {record ? <><button className='back-link' disabled={busy} onClick={() => select('')}><ArrowLeft size={15} /> {view === 'invoices' ? 'All invoices' : destinations[view].title}</button><h1 className='invoice-page-title'>Invoice details</h1><RevisionDiff current={record.invoice} previous={previous} /><InvoiceDetail record={record} outcome={outcome} wallet={wallet} fileMatch={fileMatch} busy={busy} checkFile={checkFile} open={open} refresh={() => { setChecked(undefined); setRefresh(count => count + 1); }} /></> : <><div className='work-heading'><div><h1>{destinations[view].title}</h1><p>{destinations[view].description}</p></div><div className='work-actions'><button className='button secondary' disabled={!ready} onClick={() => open('import')}><Link2 size={16} />Open invoice link</button>{view === 'invoices' && <button className='button primary' disabled={!ready} onClick={() => open('new')}><Plus size={16} />New invoice</button>}</div></div><InvoiceList key={view} view={view} records={queue} ready={ready} select={select} /></>}
      <footer className='work-foot'><LiveNetwork /><Link href='/docs#setup'>Wallet setup <ArrowUpRight size={13} /></Link></footer>
    </main>
    {(dialog === 'new' || dialog === 'revision') && <Modal title={dialog === 'new' ? 'New invoice' : 'New revision'} onClose={() => setDialog(undefined)}><InvoiceForm existing={dialog === 'revision' ? invoice : undefined} revision={dialog === 'revision' ? nextRevision : 1} wallet={wallet} save={next => save({ invoice: next })} /></Modal>}
    {dialog === 'attach' && record && <Modal title='Add transaction ID' onClose={() => setDialog(undefined)}><AttachForm payment={record.payment} save={async payment => {
      const digest = await invoiceDigest(record.invoice);
      await fetchReceipt(payment, paymentTerms(record.invoice, digest));
      const latest = recordsRef.current.find(item => invoiceKey(item) === invoiceKey(record));
      if (!latest || latest.payment !== record.payment) throw new Error('Payment details changed. Reopen this invoice.');
      save({ invoice: record.invoice, payment });
    }} /></Modal>}
    {dialog === 'import' && <Modal title='Open invoice link' onClose={() => setDialog(undefined)}><form className='form' onSubmit={event => { event.preventDefault(); try { loadShared(readShare(paste)); setPaste(''); } catch (failure) { setDialogError(message(failure)); } }}><p className='muted'>Paste a shared invoice or receipt link. Any included transaction IDs are checked against Diana. No wallet is needed to verify a receipt.</p><label>Invoice or receipt link<textarea value={paste} onChange={event => setPaste(event.target.value)} rows={4} required autoFocus /></label>{dialogError && <p className='form-error' role='alert'>{dialogError}</p>}<button className='button primary'>Open invoice <ArrowRight size={16} /></button></form></Modal>}
    {dialog === 'share' && record && <Modal title={outcome.payment ? 'Share this receipt' : 'Share this invoice'} onClose={() => setDialog(undefined)}><div className='form'><p className='muted'>This link contains the invoice details and the proof IDs currently attached. After a payment, copy a fresh link. Share it only with the intended recipients.</p><label>Share link<textarea value={link} readOnly rows={4} onFocus={event => event.currentTarget.select()} /></label>{dialogError && <p className='form-error' role='alert'>{dialogError}</p>}<button className='button primary' onClick={async () => { try { await navigator.clipboard.writeText(link); setNotice('Link copied.'); setDialog(undefined); } catch { setDialogError('Clipboard unavailable. Select and copy the link manually.'); } }}><Link2 size={16} /> Copy link</button></div></Modal>}
    {dialog === 'pay' && record && <Modal title='Confirm payment' onClose={() => setDialog(undefined)}><div className='form'><p>Send <strong>{formatQor(record.invoice.amount)} test QOR</strong> to the contributor for {record.invoice.title} (revision {record.invoice.revision}). Network fees are shown in QoreX.</p><div>From your wallet</div><code className='full-address'>{wallet}</code><div>To the invoice recipient</div><code className='full-address'>{record.invoice.payee}</code><p className='muted'>Confirm this revision has not already been paid from another device. Shared links do not update automatically.</p><button className='button primary' disabled={busy || !!record.payment || !wallet || Boolean(payerIssue(record.invoice, wallet))} onClick={() => { setDialog(undefined); void sign(); }}>Continue to QoreX <ArrowRight size={16} /></button></div></Modal>}
    {dialog === 'wallet' && <Modal variant='connect' title={wallet ? 'Connected wallet' : 'Connect wallet'} onClose={() => setDialog(undefined)}><ConnectPanel discovery={discovery} names={providerNames} wallet={wallet} connecting={connecting} error={walletError} connect={() => void connect()} scan={() => setScan(value => value + 1)} disconnect={() => { setWallet(''); setWalletError(''); setDialog(undefined); }} /></Modal>}
  </div>;
}
