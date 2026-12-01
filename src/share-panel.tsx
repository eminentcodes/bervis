import { useState } from 'react';
import { Link2 } from 'lucide-react';
import type { RecordBundle } from './protocol';
import { knownShort, publishShort } from './short-share';

export function SharePanel({ record }: { record: RecordBundle }) {
  const [url, setUrl] = useState(() => { const path = knownShort(record); return path && !record.payment ? new URL(path, location.origin).href : ''; });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setNote('Link copied.'); } catch { setNote('Select and copy the link manually.'); }
  }
  return <div className='form'>
    {record.issuance ? <><p>The same link opens the invoice before payment and the receipt after Bervis verifies and saves the payment. Anyone with the link can see the invoice details.</p>
    {url ? <><label>Short link<input readOnly value={url} onFocus={event => event.currentTarget.select()} /></label><button className='button primary' onClick={() => void copy(url)}><Link2 size={16}/>Copy short link</button></> : <button className='button primary' disabled={busy} onClick={async () => { setBusy(true); setNote(''); try { setUrl(await publishShort(record)); } catch (error) { setNote(error instanceof Error ? error.message : 'Short link unavailable.'); } finally { setBusy(false); } }}>{busy ? 'Checking Diana…' : 'Create short link'}</button>}</> : <p>Only issuer-signed invoices can have a short link.</p>}
    {['localhost','127.0.0.1','[::1]'].includes(location.hostname) && <small>This is a local preview. Links on this address open only on this computer.</small>}
    <small role='status'>{note}</small></div>;
}
