import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Clipboard, FileSearch, FileX2, Link2, ShieldAlert, WifiOff } from 'lucide-react';
import { matchesTerms, readContractShare, type ContractTerms } from './contract-invoice';
import { readContract } from './contract-wallet';
import { message } from './invoiceState';
import { parseBundle, readShare, type RecordBundle } from './protocol';
import { inspect, type Inspection } from './receipts';
import { shortPath } from './short-share';

const failures = {
  missing: { title: 'Link not found', copy: 'Check that you copied the full link, or ask the sender for a new one.', icon: FileX2 },
  unavailable: { title: 'Couldn’t check this link', copy: 'Bervis couldn’t reach the service. Try the same link again in a moment.', icon: WifiOff },
  unverified: { title: 'Link not verified', copy: 'The details don’t match the signed record. Ask the sender for the original link.', icon: ShieldAlert },
  pending: { title: 'Waiting for Diana', copy: 'Diana hasn’t confirmed the transaction yet. Try again shortly. Don’t send another payment.', icon: FileSearch },
  conflict: { title: 'Couldn’t open this link', copy: '', icon: ShieldAlert },
};

type Failure = keyof typeof failures;
export type CheckedLink = { contract: ContractTerms } | { record: RecordBundle; proof?: Inspection; sharedPath?: string };
type Lookup = CheckedLink | { failure: Failure };

async function resolveLink(value: string, signal: AbortSignal): Promise<Lookup> {
  const origin = location.origin;
  const url = URL.parse(value, origin);
  const path = shortPath(value, origin) ?? (url?.origin === origin && !url.search && !url.hash && /^\/pay\/[\w-]{22}$/.test(url.pathname) ? `/i/${url.pathname.slice(5)}` : undefined);
  let record: RecordBundle | undefined;
  if (path) {
    const response = await fetch(`/api/share?token=${path.slice(3)}`, { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) });
    if (!response.ok) return { failure: response.status === 404 ? 'missing' : 'unavailable' };
    record = parseBundle((await response.json()).record);
  }
  let contract;
  try {
    if (!record) {
      contract = readContractShare(value);
      if (!contract) record = readShare(value);
    }
  } catch { return { failure: 'missing' }; }
  if (contract) {
    const state = await readContract(contract);
    if (state.status === 'missing') return { failure: 'missing' };
    return await matchesTerms(contract, state) ? { contract } : { failure: 'unverified' };
  }
  if (!record) return { failure: 'missing' };
  if (!record.issuance && !record.payment) return record.invoice.mode === 'signed' ? { failure: 'unverified' } : { record };
  const proof = await inspect(record, signal, false);
  if (proof.problem === 'mismatch') return { failure: 'unverified' };
  if (proof.problem) return { failure: proof.problem };
  return { record, proof, sharedPath: path };
}

export function LinkLookup({ onOpen, compact = false }: { onOpen: (link: CheckedLink) => void; compact?: boolean }) {
  const [value, setValue] = useState('');
  const [state, setState] = useState<'idle' | 'checking' | Failure>('idle');
  const [detail, setDetail] = useState('');
  const [pasteHint, setPasteHint] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function check(input: string) {
    const link = input.trim();
    if (!link || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setValue(link);
    setState('checking');
    setDetail('');
    setPasteHint(false);
    try {
      const [result] = await Promise.all([
        resolveLink(link, controller.signal).catch((): Lookup => ({ failure: 'unavailable' })),
        new Promise(resolve => setTimeout(resolve, 320)),
      ]);
      if (controller.signal.aborted) return;
      if ('failure' in result) { setState(result.failure); return; }
      onOpen(result);
    } catch (failure) {
      if (!controller.signal.aborted) { setDetail(message(failure)); setState('conflict'); }
    } finally { request.current = null; }
  }

  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim() && field.current) { await check(text); return; }
    } catch {}
    if (field.current && !request.current) { field.current.focus(); setPasteHint(true); }
  }

  const checking = state === 'checking';
  const failure = state === 'idle' || checking ? undefined : failures[state];
  const Icon = failure?.icon ?? FileSearch;
  return <section className='link-lookup' data-state={state} data-compact={compact || undefined} aria-label={compact ? 'Pay an invoice' : 'Invoice and receipt lookup'}>
    <div className='lookup-desk'>
      <div className='lookup-illustration' aria-hidden='true'><div className='lookup-document'><Icon size={31} strokeWidth={1.55} /></div><span /></div>
      <div className='lookup-copy' role={failure ? 'alert' : 'status'}>
        <h2>{failure?.title ?? (checking ? 'Checking your link…' : compact ? 'Pay an invoice' : 'Find an invoice or receipt')}</h2>
        <p>{failure ? detail || failure.copy : checking ? 'Looking up the record before opening it.' : compact ? 'Paste an invoice link to review it before you pay. Paid links open the receipt.' : 'Paste the link you received. You don’t need to connect a wallet to check it.'}</p>
      </div>
    </div>
    <form className='lookup-controls' onSubmit={event => { event.preventDefault(); void check(value); }}>
      <div className='lookup-address'>
        <Link2 size={18} aria-hidden='true' />
        <input ref={field} autoFocus={!compact} aria-label='Invoice or receipt link' autoCapitalize='none' autoComplete='off' spellCheck={false} inputMode='url' placeholder='Paste a Bervis link' value={value} readOnly={checking} onChange={event => { setValue(event.target.value); setState('idle'); setPasteHint(false); }} onPaste={event => {
          const text = event.clipboardData.getData('text/plain');
          if (text.trim()) { event.preventDefault(); void check(text); }
        }} />
        <button className='lookup-paste' type='button' disabled={checking} onClick={paste} aria-label='Paste link' title='Paste link'><Clipboard size={17} aria-hidden='true' /></button>
      </div>
      <button className='button primary' disabled={checking || !value.trim()}>{checking ? 'Checking…' : state === 'unavailable' || state === 'pending' ? 'Try again' : 'Check link'} <ArrowRight size={16} aria-hidden='true' /></button>
    </form>
    {pasteHint && <p className='lookup-paste-hint' role='status'>Paste directly into the link bar.</p>}
  </section>;
}
