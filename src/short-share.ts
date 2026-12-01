import { normalizeHash, type RecordBundle } from './protocol.ts';

export function shortPath(value: string, origin: string) {
  try {
    const url = new URL(value, origin);
    if (url.origin === origin && /^\/i\/[A-Za-z0-9_-]{22}$/.test(url.pathname) && !url.search && !url.hash) return url.pathname;
  } catch {}
}

export function rememberShort(record: RecordBundle, path: string) {
  if (!record.issuance) return;
  try { localStorage.setItem(`bervis:shared:${record.issuance}`, path); } catch {}
}

export function knownShort(record: RecordBundle) {
  try { return shortPath(localStorage.getItem(`bervis:shared:${record.issuance}`) || '', location.origin); } catch { return undefined; }
}

export async function publishShort(record: RecordBundle) {
  const response = await fetch('/api/share', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(record), signal: AbortSignal.timeout(40000) });
  const result = await response.json();
  const path = response.ok && typeof result.path === 'string' && shortPath(result.path, location.origin);
  if (!path) throw Error(result.error || 'Short link unavailable. Try again in a moment.');
  rememberShort(record, path);
  return new URL(path, location.origin).href;
}

export async function readSharedPayment(record: RecordBundle, path = knownShort(record), signal?: AbortSignal) {
  if (!path) return;
  const timeout = AbortSignal.timeout(8000);
  const response = await fetch(`/api/share?token=${path.slice(3)}`, { cache: 'no-store', signal: signal ? AbortSignal.any([timeout, signal]) : timeout });
  if (!response.ok) throw Error('Could not check the shared invoice. Reopen its short link before paying.');
  const state = await response.json();
  if (state.issuance !== record.issuance) throw Error('The short link does not match these invoice terms.');
  return state.payment == null ? undefined : normalizeHash(state.payment);
}
