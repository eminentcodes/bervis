import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowRight, FileCheck2, X } from 'lucide-react';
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

export function InvoiceForm({ existing, revision, wallet, save }: { existing?: Invoice; revision: number; wallet: string; save: (invoice: Invoice) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const selected = values.get('file');
    const file = selected instanceof File && selected.name ? selected : undefined;
    setBusy(true);
    setError('');
    try {
      save(parseInvoice({
        id: existing?.id ?? makeId(), revision,
        title: values.get('title'), amount: toAtomic(String(values.get('amount'))),
        payee: values.get('payee'), mode: existing?.mode ?? 'open', treasury: existing?.treasury,
        deliverable: file?.name ?? existing?.deliverable,
        fileHash: file ? await fileFingerprint(file) : existing?.fileHash,
      }));
    } catch (failure) { setError(message(failure)); }
    finally { setBusy(false); }
  }
  return <form className='form' onSubmit={submit}>
    <p className='muted'>Send your client a link. They pay you directly in QoreX.</p>
    <div className='form-pair'>
      <label>Invoice title<input name='title' maxLength={100} placeholder='e.g. Design system delivery' defaultValue={existing?.title} required autoFocus /></label>
      <label>Amount (test QOR)<input name='amount' inputMode='decimal' placeholder='1.00' defaultValue={existing ? formatQor(existing.amount).replaceAll(',', '') : ''} required /></label>
    </div>
    <label>Your payout address<input name='payee' defaultValue={existing?.payee ?? wallet} placeholder='qor1…' required spellCheck={false} /></label>
    {existing?.treasury && <p className='muted'>This older invoice keeps its original paying wallet: <code>{existing.treasury}</code>.</p>}
    <details className='file-digests' open={existing?.fileHash ? true : undefined}><summary>Reference a file (optional)</summary><label>File to fingerprint<input type='file' name='file' /><small>{existing?.deliverable ? `Leave blank to keep ${existing.deliverable}.` : 'The file is not uploaded or sent to the client. Only its fingerprint is saved.'}</small></label></details>
    {error && <p className='form-error' role='alert'>{error}</p>}
    <button className='button primary' disabled={busy}>{busy ? 'Preparing…' : existing ? 'Create revision' : 'Create invoice'} <ArrowRight size={17} /></button>
  </form>;
}

export function AttachForm({ payment, save }: { payment?: string; save: (payment: string) => Promise<void> }) {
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
      if (!paymentValue) throw new Error('Enter a payment transaction ID.');
      await save(normalizeHash(paymentValue));
    } catch (failure) { setError(message(failure)); }
    finally { setChecking(false); }
  }
  return <form className='form' onSubmit={submit}>
    <p className='muted'>Recover a known transaction without sending again. Only proofs that Diana verifies for this invoice revision will be saved.</p>
    <label>Payment transaction<input name='payment' defaultValue={payment} spellCheck={false} autoFocus /></label>
    {error && <p className='form-error' role='alert'>{error}</p>}
    <button className='button primary' disabled={checking}>{checking ? 'Checking Diana…' : 'Check Diana'} <FileCheck2 size={17} /></button>
  </form>;
}
