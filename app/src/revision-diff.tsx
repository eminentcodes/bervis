import { GitCompareArrows } from 'lucide-react';
import { formatQor, type Invoice } from './protocol';

export function RevisionDiff({ current, previous }: { current: Invoice; previous?: Invoice }) {
  if (current.revision === 1) return null;
  if (!previous) return <aside className='revision-note'>Revision {current.revision}. No earlier revision is saved in this browser to compare.</aside>;
  const fields = [['title','Title'],['amount','Invoice amount'],['deliverable','File name'],['fileHash','File fingerprint'],['payee','Payout address'],['treasury','Paying wallet']] as const;
  const changes = fields.filter(([key]) => current[key] !== previous[key]);
  return <details className='revision-diff'><summary><GitCompareArrows size={17} /><strong>Compare revisions</strong><span>{previous.revision} → {current.revision} · {changes.length} {changes.length === 1 ? 'change' : 'changes'}</span></summary>{changes.length ? <div className='diff-list'>{changes.map(([key, label]) => <div key={key}><strong>{label}</strong><dl><dt>Before</dt><dd>{key === 'amount' ? `${formatQor(previous.amount)} QOR` : previous[key]}</dd><dt>Now</dt><dd>{key === 'amount' ? `${formatQor(current.amount)} QOR` : current[key]}</dd></dl></div>)}</div> : <p>The terms and file are unchanged. Payments for another revision do not settle this one.</p>}</details>;
}
