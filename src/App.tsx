'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Link2, Plus, Wallet } from 'lucide-react';
import { watchWallet, type Discovery } from './wallet-discovery';
import { ConnectPanel } from './connect-panel';
import { RevisionDiff } from './revision-diff';
import { WorkspaceNav, destinations } from './workspace-nav';
import { billingRoute, checkoutPath, currentInvoices, stage, viewPath, type BillingFilter, type BillingView } from './billing';
import { Overview, Payments } from './billing-pages';
import { InvoiceList } from './invoice-list';
import { AttachForm, InvoiceForm, Modal, ToolPage } from './forms';
import { InvoiceDetail } from './detail';
import { AppReceipt } from './app-receipt';
import { LinkLookup, type CheckedLink } from './link-lookup';
import { Checkout } from './checkout';
import { ContractCheckout } from './contract-checkout';
import { invoiceUrl } from './contract-invoice';
import { inspectionKey, savedPaymentInspection, savePaymentInspection } from './payment-history';
import { SharePanel } from './share-panel';
import { knownShort, publishShort, rememberShort } from './short-share';
import { Brand, LiveNetwork } from './site';
import { fileFingerprint, invoiceDigest, issuerTransfer, readShare, type RecordBundle } from './protocol';
import { fetchIssuance, inspect, mergeInspection, type Inspection } from './receipts';
import { broadcast, connectWallet, rememberWallet, remembersWallet, restoreWallet } from './wallet';
import { importRecord, invoiceKey, loadRecords, message, replaceRecord, saveRecords, STORAGE_KEY } from './invoiceState';

import { useContractIndex } from './contract-index';

type Dialog = 'new' | 'revision' | 'share' | 'attach' | 'import' | 'wallet' | 'recoverIssuer';

const pages = { new: 'New invoice', revision: 'New revision', import: 'Check a link', share: 'Share link', attach: 'Add transaction ID', recoverIssuer: 'Find your transaction' } as const;
function isTool(value: unknown): value is keyof typeof pages { return typeof value === 'string' && Object.hasOwn(pages, value); }

export function App() {
  const contracts=useContractIndex();
  const [records, setRecords] = useState<RecordBundle[]>([]);
  const [ready, setReady] = useState(false);
  const [selected, setSelected] = useState('');
  const [receiptKey, setReceiptKey] = useState('');
  const [checkoutKey, setCheckoutKey] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [view, setView] = useState<BillingView>('invoices');
  const [filter, setFilter] = useState<BillingFilter>('all');
  const [dialog, setDialog] = useState<Dialog>();
  const [wallet, setWallet] = useState('');
  const [autoConnect, setAutoConnect] = useState(false);
  const [discovery, setDiscovery] = useState<Discovery>('checking');
  const [scan, setScan] = useState(0);
  const [providerNames, setProviderNames] = useState<string[]>([]);
  useEffect(() => watchWallet((state, names) => { setDiscovery(state); setProviderNames(names); }), [scan]);
  useEffect(() => { setAutoConnect(remembersWallet()); }, []);
  const [walletError, setWalletError] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checkedFile, setCheckedFile] = useState<{ key: string; match: boolean }>();
  const [inspections, setInspections] = useState(() => new Map<string, Inspection>());
  const [refresh, setRefresh] = useState(0);
  const action = useRef(false);
  const fileRequest = useRef(0);
  const recordsRef = useRef<RecordBundle[]>([]);
  const record = records.find(item => invoiceKey(item) === selected);
  const receiptRecord = records.find(item => invoiceKey(item) === receiptKey);
  const receiptContract = contracts.find(item => item.key === receiptKey);
  const invoice = record?.invoice;
  const draft = record && stage(record) === 'draft' ? record : undefined;
  const previous = invoice ? records.map(item => item.invoice).filter(item => item.id === invoice.id && item.revision < invoice.revision).sort((left, right) => right.revision - left.revision)[0] : undefined;
  const invoices = currentInvoices(records);
  const payments = records.filter(item => item.payment);
  const revisions = invoice ? records.filter(item => item.invoice.id === invoice.id).sort((left, right) => right.invoice.revision - left.invoice.revision) : [];
  const nextRevision = invoice ? Math.max(...records.filter(item => item.invoice.id === invoice.id).map(item => item.invoice.revision)) + 1 : 1;
  const outcome = (record && inspections.get(inspectionKey(record))) ?? {};
  const recordInspection = useCallback((invoice: RecordBundle, result: Inspection) => {
    const key = inspectionKey(invoice);
    savePaymentInspection(invoice, result);
    setInspections(previous => new Map(previous).set(key, mergeInspection(previous.get(key), result, Boolean(invoice.payment))));
  }, []);
  const fileMatch = checkedFile?.key === selected ? checkedFile.match : undefined;


  useEffect(() => {
    const stored = loadRecords();
    recordsRef.current = stored;
    setRecords(stored);
    setInspections(new Map(stored.flatMap(item => {
      const proof = savedPaymentInspection(item);
      return proof ? [[inspectionKey(item), proof] as const] : [];
    })));
    function openShared() {
      if (!location.hash.startsWith('#invoice=')) return;
      try {
        loadShared(readShare(location.hash));
        history.replaceState(history.state, '', `${location.pathname}${location.search}`);
      } catch (failure) { setError(message(failure)); }
    }
    function restore() {
      const url = new URL(location.href);
      const route = billingRoute(url);
      const key = route.key;
      setFilter(route.filter);
      setView(route.view);
      show(recordsRef.current.some(item => invoiceKey(item) === key) ? key : '');
      const receipt = url.searchParams.get('receipt') ?? '';
      setReceiptKey(receipt);
      const checkout = url.searchParams.get('checkout') ?? '';
      setCheckoutKey(checkout);
      const panel = url.searchParams.get('panel');
      const found = recordsRef.current.find(item => invoiceKey(item) === key);
      setDialog(!receipt && !checkout && isTool(panel) && (panel === 'new' || panel === 'import' || (found && panel !== 'share')) ? panel : undefined);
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
    if (checkoutKey || (!record?.payment && !record?.issuance)) return;
    const controller = new AbortController();
    void inspect(record, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      recordInspection(record, result);
      if (result.payment && knownShort(record)) {
        void publishShort(record).catch(() => { if (!controller.signal.aborted) setNotice('Payment verified. Open Share receipt and choose Create short link to update it. Do not pay again.'); });
      }
    });
    return () => controller.abort();
  }, [record, refresh, recordInspection, checkoutKey]);

  useEffect(() => {
    if (!ready) return;
    const title = receiptKey ? 'Payment receipt' : checkoutKey ? 'Invoice checkout' : isTool(dialog) ? pages[dialog] : draft ? 'Edit draft' : record ? 'Invoice details' : destinations[view].title;
    document.title = `${title} | Bervis`;
  }, [ready, receiptKey, checkoutKey, view, record, dialog, draft]);

  useEffect(() => {
    if (!autoConnect || discovery !== 'ready' || connecting) return;
    let alive = true;
    let reading = false;
    async function updateAccount() {
      if (reading || document.visibilityState !== 'visible' || action.current) return;
      reading = true;
      try {
        const current = await restoreWallet();
        if (alive && !action.current) { setWallet(current); setWalletError(''); }
      } catch { if (alive && !action.current) setWallet(''); }
      finally { reading = false; }
    }
    void updateAccount();
    window.addEventListener('focus', updateAccount);
    window.addEventListener('pageshow', updateAccount);
    window.addEventListener('qorex_keystorechange', updateAccount);
    document.addEventListener('visibilitychange', updateAccount);
    return () => {
      alive = false;
      window.removeEventListener('focus', updateAccount);
      window.removeEventListener('pageshow', updateAccount);
      window.removeEventListener('qorex_keystorechange', updateAccount);
      document.removeEventListener('visibilitychange', updateAccount);
    };
  }, [autoConnect, discovery, connecting]);

  function connectedWallet(account: string) {
    rememberWallet(true);
    setAutoConnect(true);
    setWallet(account);
    return account;
  }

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

  function navigate(target: BillingView, key = '', replace = false, status: BillingFilter = 'all') {
    const path = viewPath(target, key, status);
    if (path !== location.pathname + location.search || location.hash) {
      if (replace) history.replaceState(history.state, '', path); else history.pushState(null, '', path);
    }
    setDialog(undefined);
    setReceiptKey('');
    setCheckoutKey('');
    setFilter(status);
    setView(target);
    show(key);
  }
  function select(key: string) { navigate(view, key, false, filter); }

  function receiptHref(id: string) {
    const path = viewPath(view, selected, filter, id);
    return checkoutKey ? checkoutPath(path, checkoutKey) : path;
  }

  function openReceipt(id: string) {
    if (busy || checkoutBusy) return;
    const base = viewPath(view, selected, filter);
    const origin = checkoutKey ? checkoutPath(base, checkoutKey) : base;
    if (dialog === 'import') history.replaceState({ bervisReceiptFrom: origin }, '', receiptHref(id));
    else history.pushState({ bervisReceiptFrom: origin }, '', receiptHref(id));
    setDialog(undefined);
    setReceiptKey(id);
    window.scrollTo(0, 0);
  }

  function closeReceipt() {
    const base = viewPath(view, selected, filter);
    const origin = checkoutKey ? checkoutPath(base, checkoutKey) : base;
    if (history.state?.bervisReceiptFrom === origin) { history.back(); return; }
    history.replaceState(history.state, '', origin);
    setReceiptKey('');
  }

  function openCheckout(key: string, fragment = '') {
    const base = viewPath(view, selected, filter);
    const path = checkoutPath(base, key, fragment);
    if (dialog === 'import') history.replaceState({ bervisCheckoutFrom: base }, '', path);
    else history.pushState({ bervisCheckoutFrom: base }, '', path);
    setDialog(undefined);
    setCheckoutKey(key);
    window.scrollTo(0, 0);
  }

  function closeCheckout() {
    if (checkoutBusy) return;
    const base = viewPath(view, selected, filter);
    if (history.state?.bervisCheckoutFrom === base) { history.back(); return; }
    history.replaceState(history.state, '', base);
    setCheckoutKey('');
  }

  function openCheckedLink(link: CheckedLink) {
    if (action.current) throw new Error('Wait until the wallet action finishes before opening another invoice.');
    if ('contract' in link) {
      openCheckout('contract', new URL(invoiceUrl(location.origin, link.contract)).hash);
      return;
    }
    const next = importRecord(recordsRef.current, link.record);
    const [saved] = next;
    saveRecords(next);
    recordsRef.current = next;
    setRecords(next);
    if (link.sharedPath) rememberShort(saved, link.sharedPath);
    if (link.proof) recordInspection(link.record, link.proof);
    if (saved.payment && saved.issuance) openReceipt(invoiceKey(saved));
    else openCheckout(invoiceKey(saved));
  }

  function syncCheckout() {
    const saved = loadRecords();
    recordsRef.current = saved;
    setRecords(saved);
  }

  function save(incoming: RecordBundle, verified?: Inspection) {
    if (verified) recordInspection(incoming, verified);
    navigate(view === 'overview' ? 'invoices' : view, invoiceKey(incoming), isTool(dialog), filter);
    store(replaceRecord(recordsRef.current, incoming));
    setDialog(undefined);
  }

  function loadShared(incoming: RecordBundle) {
    if (action.current) throw new Error('Wait until the wallet action finishes before opening another invoice.');
    const next = importRecord(recordsRef.current, incoming);
    navigate('invoices', invoiceKey(incoming), location.hash.startsWith('#invoice=') || dialog === 'import');
    store(next);
    setDialog(undefined);
  }

  function open(kind: Dialog) {
    setWalletError('');
    if (kind === 'wallet' && discovery !== 'ready') setScan(value => value + 1);
    if (kind === 'share' && (!record || (record.invoice.mode === 'signed' && !outcome.issuance))) return;
    if (isTool(kind)) {
      const url = new URL(location.href); url.searchParams.set('panel', kind);
      history.pushState(null, '', url); window.scrollTo(0, 0);
    }
    setDialog(kind);
  }

  function closeTool() {
    if (action.current) return;
    const url = new URL(location.href); url.searchParams.delete('panel');
    history.replaceState(history.state, '', url); setDialog(undefined);
  }

  async function connect() {
    if (connecting) return;
    setConnecting(true);
    setWalletError('');
    try { connectedWallet(await connectWallet()); }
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

  async function issueInvoice(creating: RecordBundle, resuming?: RecordBundle) {
    if (action.current) return;
    const invoice = creating.invoice;
    let savedDraft = false;
    action.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (!navigator.locks) throw new Error('Signing requires HTTPS or localhost and a browser that supports Web Locks.');
      await navigator.locks.request(`qp:sign:${invoice.id}`, { ifAvailable: true }, async lock => {
        if (!lock) throw new Error('This invoice is already open for signing in another tab.');
        const fresh = loadRecords();
        const original = resuming && fresh.find(item => invoiceKey(item) === invoiceKey(resuming));
        if (resuming && (!original || stage(original) !== 'draft' || JSON.stringify(original.invoice) !== JSON.stringify(resuming.invoice) || fresh.some(item => item.invoice.id === invoice.id && item.invoice.revision > resuming.invoice.revision))) throw new Error('This draft changed in another tab. Reopen it from Invoices.');
        if (fresh.some(item => item !== original && item.invoice.id === invoice.id && item.invoice.revision >= invoice.revision)) throw new Error('This revision already exists. Reopen the invoice before creating another.');
        const next = replaceRecord(fresh, creating);
        saveRecords(next); recordsRef.current = next; setRecords(next); savedDraft = true;
        const transfer = issuerTransfer(invoice, await invoiceDigest(invoice));
        const issuance = await broadcast(transfer);
        connectedWallet(transfer.from);
        save({ ...creating, issuance });
      });
      setNotice('Submitted to Diana. The status updates when the transaction is verified.');
    } catch (failure) {
      if (!savedDraft) throw failure;
      navigate('invoices', invoiceKey(creating), true);
      const reason = message(failure);
      if (/reject|declin|denied|cancel/i.test(reason)) setNotice('Draft saved. No invoice link was shared.');
      else setError(`${reason} Your draft is saved. If you approved in QoreX, check the existing transaction before trying again.`);
    }
    finally { action.current = false; setBusy(false); }
  }

  return <div className='workbench' data-billing-view={view} data-receipt-view={receiptKey ? true : undefined}>
    <WorkspaceNav view={view} busy={busy || checkoutBusy} navigate={target => navigate(target)} />
    <header className='workbar'><div className='mobile-mark'><Brand /></div><span className='work-crumb'>{destinations[view].title}{receiptKey ? ' / Receipt' : checkoutKey ? ' / Checkout' : draft ? ' / Draft' : record ? ' / Invoice details' : ''}</span><div className='wallet-trigger'><span className='provider-hint' role='status'>{wallet ? 'Connected' : discovery === 'ready' ? 'QoreX detected' : 'Diana testnet'}</span><button className='button wallet' disabled={busy || checkoutBusy || connecting || isTool(dialog)} onClick={() => { open('wallet'); if (!wallet && discovery === 'ready') void connect(); }}><Wallet size={15} />{wallet ? `${wallet.slice(0, 8)}…${wallet.slice(-4)}` : 'Connect QoreX'}</button></div></header>
    <main className='work-content'>
      <div hidden={Boolean(receiptKey || checkoutKey)}>
      {error && <div className='banner error' role='alert'>{error}</div>}
      {notice && <div className='banner notice' role='status'>{notice}</div>}
      {!isTool(dialog) && !draft && (record ? <><button className='back-link' disabled={busy} onClick={() => select('')}><ArrowLeft size={15} /> {view === 'invoices' ? 'All invoices' : destinations[view].title}</button><h1 className='invoice-page-title'>Invoice details</h1>{revisions.length > 1 && <label className='revision-picker'>Saved revisions<select aria-label='Saved revisions' disabled={busy} value={selected} onChange={event => select(event.target.value)}>{revisions.map(item => <option key={invoiceKey(item)} value={invoiceKey(item)}>Revision {item.invoice.revision}{item === revisions[0] ? ' · Latest' : ''}</option>)}</select></label>}<RevisionDiff current={record.invoice} previous={previous} /><InvoiceDetail record={record} outcome={outcome} receiptHref={receiptHref(invoiceKey(record))} openReceipt={openReceipt} checkoutHref={checkoutPath(viewPath(view, selected, filter), invoiceKey(record))} openCheckout={() => openCheckout(invoiceKey(record))} fileMatch={fileMatch} busy={busy} checkFile={checkFile} open={open} refresh={() => setRefresh(count => count + 1)} /></> : <>
        <div className='work-heading'><div><h1>{destinations[view].title}</h1><p>{destinations[view].description}</p></div><div className='work-actions'>{view !== 'overview' && <button className='button secondary' disabled={!ready} onClick={() => open('import')}><Link2 size={16} />Check a link</button>}{view !== 'payments' && <button className='button primary' disabled={!ready} onClick={() => open('new')}><Plus size={16} />New invoice</button>}</div></div>
        {view === 'overview' ? <>{ready && !receiptKey && !checkoutKey && <LinkLookup compact onOpen={openCheckedLink} />}<Overview contracts={contracts} invoices={invoices} payments={payments} ready={ready} invoicesWith={status => navigate('invoices', '', false, status)} openPayments={() => navigate('payments')} /></> : view === 'payments' ? <Payments contracts={contracts} payments={payments} ready={ready} select={select} inspections={inspections} onInspect={recordInspection} receiptHref={receiptHref} openReceipt={openReceipt} /> : <InvoiceList contracts={contracts} records={invoices} ready={ready} select={select} filter={filter} changeFilter={status => navigate('invoices', '', false, status)} />}
      </>)}
    {!isTool(dialog) && draft && <ToolPage busy={busy} title='Edit draft' onClose={() => select('')}>
      {revisions[0] !== draft ? <button className='button secondary' onClick={() => select(invoiceKey(revisions[0]))}>Open latest revision</button> : <InvoiceForm key={invoiceKey(draft)} resuming existing={draft.invoice} revision={draft.invoice.revision} wallet={wallet} save={next => {
        const changed = JSON.stringify(draft.invoice) !== JSON.stringify(next);
        return issueInvoice({ invoice: changed ? { ...next, revision: nextRevision } : next }, draft);
      }} />}
      <details className='draft-help'><summary>Already approved in QoreX?</summary><p>If QoreX shows a completed transaction, use its ID instead of signing again.</p><button className='button quiet' disabled={busy} onClick={() => open('recoverIssuer')}>Use a transaction ID</button></details>
    </ToolPage>}
    {dialog === 'new' && <ToolPage busy={busy} title='New invoice' onClose={closeTool}><InvoiceForm revision={1} wallet={wallet} getPayout={async () => wallet || connectedWallet(await connectWallet())} save={next => issueInvoice({ invoice: next })} /></ToolPage>}
    {dialog === 'revision' && invoice && <ToolPage busy={busy} title='New revision' onClose={closeTool}><InvoiceForm existing={invoice} revision={nextRevision} wallet={wallet} save={next => issueInvoice({ invoice: next })} /></ToolPage>}
    {dialog === 'attach' && record && <ToolPage busy={busy} title='Add transaction ID' onClose={closeTool}><AttachForm payment={record.payment} save={async payment => {
      const incoming = { ...record, payment };
      const proof = await inspect(incoming, undefined, false);
      if (!proof.payment) throw new Error(proof.error || 'Diana did not verify the payment.');
      const latest = recordsRef.current.find(item => invoiceKey(item) === invoiceKey(record));
      if (!latest || latest.payment !== record.payment) throw new Error('Payment details changed. Reopen this invoice.');
      save(incoming, proof);
    }} /></ToolPage>}
    {dialog === 'import' && <ToolPage busy={busy} title={pages.import} onClose={closeTool}><LinkLookup onOpen={openCheckedLink} /></ToolPage>}
    {dialog === 'share' && record && <ToolPage busy={busy} title={outcome.payment ? 'Share this receipt' : 'Share this invoice'} onClose={closeTool}><SharePanel key={invoiceKey(record)} record={record}/></ToolPage>}
    {dialog === 'recoverIssuer' && record && <ToolPage busy={busy} title='Find your transaction' onClose={closeTool}><AttachForm kind='issuer' payment={record.issuance} save={async issuance => {
      const digest = await invoiceDigest(record.invoice);
      const proof = await fetchIssuance(issuance, issuerTransfer(record.invoice, digest));
      if (!navigator.locks) throw new Error('Open Bervis on HTTPS or localhost to save this transaction.');
      await navigator.locks.request(`qp:sign:${record.invoice.id}`, { ifAvailable: true }, lock => {
        if (!lock) throw new Error('An invoice action is still in progress. Wait before checking this ID again.');
        const fresh = loadRecords();
        const latest = fresh.find(item => invoiceKey(item) === invoiceKey(record));
        if (!latest || latest.payment || latest.issuance !== record.issuance || JSON.stringify(latest.invoice) !== JSON.stringify(record.invoice)) throw new Error('This invoice changed. Open it again.');
        recordsRef.current = fresh;
        save({ ...latest, issuance }, { issuance: proof });
      });
    }} /></ToolPage>}
      </div>
      {checkoutKey && !receiptKey && (checkoutKey === 'contract' ? <ContractCheckout back={closeCheckout} backLabel={record ? 'Back to invoice' : `Back to ${view}`} onBusy={setCheckoutBusy} /> : <Checkout key={checkoutKey} localKey={checkoutKey} embedded={{ wallet, back: record ? 'Back to invoice' : `Back to ${view}`, onBack: closeCheckout, connect: () => { open('wallet'); if (!wallet && discovery === 'ready') void connect(); }, onBusy: setCheckoutBusy, onSaved: syncCheckout, onInspection: recordInspection, onReceipt: openReceipt, onPayments: () => navigate('payments') }} />)}
      {receiptKey && <AppReceipt key={receiptKey} back={checkoutKey ? 'Back to checkout' : record ? 'Back to invoice' : `Back to ${view}`} onBack={closeReceipt} record={receiptRecord} proof={receiptRecord && inspections.get(inspectionKey(receiptRecord))} contract={receiptContract} loading={!ready || receiptContract?.status === 'Checking Diana…'} />}
      <footer className='work-foot'><LiveNetwork /><Link href='/docs#setup'>Wallet setup <ArrowUpRight size={13} /></Link></footer>
    </main>
    {dialog === 'wallet' && <Modal variant='connect' title={wallet ? 'Connected wallet' : 'Connect wallet'} onClose={() => setDialog(undefined)}><ConnectPanel discovery={discovery} names={providerNames} wallet={wallet} connecting={connecting} error={walletError} connect={() => void connect()} scan={() => setScan(value => value + 1)} disconnect={() => { rememberWallet(false); setAutoConnect(false); setWallet(''); setWalletError(''); setDialog(undefined); }} /></Modal>}
  </div>;
}
