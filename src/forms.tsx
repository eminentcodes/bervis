import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, FileCheck2, X } from 'lucide-react';
import { fileFingerprint, formatQor, makeId, normalizeHash, parseInvoice, toAtomic, type Invoice } from './protocol.ts';
import { message } from './invoiceState.ts';

export function Modal({ title, onClose, children, variant }: { title: string; onClose: () => void; children: ReactNode; variant?: 'connect' }) {
  const element = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = element.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return <dialog ref={element} className={`dialog${variant ? ` dialog-${variant}` : ''}`} aria-label={title} onCancel={onClose}>
    <div className='dialog-head'><h2>{title}</h2><button className='icon-button' aria-label='Close dialog' onClick={onClose}><X size={20} /></button></div>
    {children}
  </dialog>;
}

export function ToolPage({ title, onClose, busy, children }: { title: string; onClose: () => void; busy: boolean; children: ReactNode }) {
  return <section className='tool-page' aria-label={title}><button className='back-link' disabled={busy} onClick={onClose}><ArrowLeft size={15}/> Back</button><h1>{title}</h1>{children}</section>;
}

export function InvoiceForm({ existing, revision, wallet, getPayout, save, resuming = false }: { resuming?: boolean; existing?: Invoice; revision: number; wallet: string; getPayout?: () => Promise<string>; save: (invoice: Invoice) => Promise<void> }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [preview, setPreview] = useState({ title: existing?.title ?? '', amount: existing ? formatQor(existing.amount) : '', payee: existing?.payee ?? wallet });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (submitting.current) return;
    submitting.current = true;
    const selected = values.get('file');
    const file = selected instanceof File && selected.name ? selected : undefined;
    setBusy(true);
    setError('');
    try {
      const next = parseInvoice({
        id: existing?.id ?? makeId(), revision,
        title: values.get('title'), amount: toAtomic(String(values.get('amount'))),
        payee: getPayout ? await getPayout() : values.get('payee'), mode: 'signed',
        deliverable: file?.name ?? existing?.deliverable,
        fileHash: file ? await fileFingerprint(file) : existing?.fileHash,
      });
      if (mounted.current) await save(next);
    } catch (failure) { if (mounted.current) setError(message(failure)); }
    finally { submitting.current = false; if (mounted.current) setBusy(false); }
  }
  return <div className='composer'><form className='form composer-form' aria-label='Invoice terms' onSubmit={submit} onInput={event => { const values = new FormData(event.currentTarget); setPreview({ title: String(values.get('title') ?? ''), amount: String(values.get('amount') ?? ''), payee: String(values.get('payee') ?? '') }); }}><fieldset disabled={busy}><legend>Invoice details</legend>
    <div className='form-pair'>
      <label>Invoice title<input name='title' maxLength={100} placeholder='e.g. Design system delivery' defaultValue={existing?.title} required autoFocus /></label>
      <label>Amount (test QOR)<input name='amount' inputMode='decimal' placeholder='1.00' defaultValue={existing ? formatQor(existing.amount).replaceAll(',', '') : ''} required /></label>
    </div>
    <label>Your payout address{getPayout ? <input name='payee' value={wallet} readOnly placeholder='From your QoreX account' /> : <input name='payee' defaultValue={existing?.payee ?? wallet} placeholder='qor1…' required spellCheck={false} />}</label>
    {existing?.treasury && <p className='muted'>This new revision is payable by any client wallet. The original revision still names its original payer.</p>}
    <details className='file-digests' open={existing?.fileHash ? true : undefined}><summary>Reference a file (optional)</summary><label>File to fingerprint<input type='file' name='file' /><small>{existing?.deliverable ? `Leave blank to keep ${existing.deliverable}.` : 'The file is not uploaded or sent to the client. Only its fingerprint is saved.'}</small></label></details>
    {error && <p className='form-error' role='alert'>{error}</p>}
    <p className='signing-note'>Creating this {existing && !resuming ? 'revision' : 'invoice'} opens QoreX. You sign the terms by sending 0.000001 test QOR to your own payout address, plus the network fee. Your client pays separately.</p>
    <button className='button primary' disabled={busy}>{busy ? 'Waiting for QoreX…' : existing && !resuming ? 'Create revision' : 'Create invoice'} <ArrowRight size={17} /></button></fieldset>
  </form><aside className='invoice-preview' aria-label='Invoice preview'><small>Invoice preview</small><h2>{preview.title.trim() || 'Untitled invoice'}</h2><div><small>Amount due</small><strong>{preview.amount.trim() || '—'} <em>QOR</em></strong></div><footer><small>Pay to</small><span>{(getPayout ? wallet : preview.payee.trim()) || 'Your payout wallet'}</span></footer></aside></div>;
}

export function AttachForm({ payment, save, kind = 'payment', focus = true }: { kind?: 'payment' | 'issuer'; payment?: string; save: (payment: string) => Promise<void>; focus?: boolean }) {
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (checking) return;
    const values = new FormData(event.currentTarget);
    setError('');
    setChecking(true);
    try {
      const paymentValue = String(values.get('payment') ?? '').trim();
      if (!paymentValue) throw new Error(`Enter ${kind === 'issuer' ? 'an issuer' : 'a payment'} transaction ID.`);
      await save(normalizeHash(paymentValue));
    } catch (failure) { setError(message(failure)); }
    finally { setChecking(false); }
  }
  return <form className='form' onSubmit={submit}>
    <p className='muted'>Recover a known transaction without sending again. Only proofs that Diana verifies for this invoice revision will be saved.</p>
    <label>{kind === 'issuer' ? 'Issuer transaction' : 'Payment transaction'}<input name='payment' defaultValue={payment} spellCheck={false} autoFocus={focus} /></label>
    {error && <p className='form-error' role='alert'>{error}</p>}
    <button className='button primary' disabled={checking}>{checking ? 'Checking Diana…' : 'Check Diana'} <FileCheck2 size={17} /></button>
  </form>;
}
