import { useState } from 'react';
import { Link2 } from 'lucide-react';
import { type RecordBundle, shareUrl } from './protocol';
import { knownShort, publishShort } from './short-share';

export function SharePanel({ record }: { record: RecordBundle }) {
  const portable = shareUrl(record, new URL(record.payment && record.issuance ? '/receipt' : '/app', location.origin).href);
  const [url, setUrl] = useState(() => { const path = knownShort(record); return path && !record.payment ? new URL(path, location.origin).href : ''; });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  async function copy(value: string) {
    try { await navigator.clipboard.writeText(value); setNote('Link copied.'); } catch { setNote('Select and copy the link manually.'); }
  }
  return <div className='form'>
    {record.issuance && <><p>One short link for this invoice and its verified receipt. Bervis stores the signed invoice details when you create the link. Anyone who has it can read them.</p>
    {url ? <><label>Short link<input readOnly value={url} onFocus={event => event.currentTarget.select()} /></label><button className='button primary' onClick={() => void copy(url)}><Link2 size={16}/>Copy short link</button></> : <button className='button primary' disabled={busy} onClick={async () => { setBusy(true); setNote(''); try { setUrl(await publishShort(record)); } catch (error) { setNote(error instanceof Error ? error.message : 'Short link unavailable.'); } finally { setBusy(false); } }}>{busy ? 'Checking Diana…' : record.payment ? 'Get receipt link' : 'Create short link'}</button>}</>}
    {['localhost','127.0.0.1','[::1]'].includes(location.hostname) && <small>This is a local preview. Links on this address open only on this computer.</small>}
    <details open={!record.issuance || undefined}><summary>Portable link</summary><p>This longer link carries its own copy of the terms. After payment, share the updated receipt.</p><label>Portable link<textarea value={portable} readOnly rows={3} onFocus={event => event.currentTarget.select()}/></label><button className='button secondary' onClick={() => void copy(portable)}>Copy portable link</button></details>
    <small role='status'>{note}</small></div>;
}
