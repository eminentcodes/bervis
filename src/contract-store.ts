import { terms, type ContractTerms } from './contract-invoice';

export const draftKey = 'bervis-contract-editor-9800-v1';
export interface Draft { id: string; title: string; amount: string; issuer?: string }
export function loadDraft(): Draft | undefined {
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey) ?? 'null');
    if (draft && /^0x[0-9a-f]{64}$/.test(draft.id) && typeof draft.title === 'string' && typeof draft.amount === 'string' && (!draft.issuer || /^0x[0-9a-f]{40}$/.test(draft.issuer))) return draft;
  } catch {}
}
const archiveKey='bervis-contract-links-9800-v1';
export function archive(){try {const list:unknown[]=JSON.parse(localStorage.getItem(archiveKey)??'[]');return list.flatMap(item=>{try{return [terms(item as ContractTerms)];}catch{return [];}});}catch{return [];}}
export function remember(invoice:ContractTerms){const existing=archive();if(existing.some(item=>JSON.stringify(item)===JSON.stringify(invoice)))return;const next=[invoice,...existing.filter(item=>item.id!==invoice.id||item.issuer!==invoice.issuer||item.revision!==invoice.revision)];localStorage.setItem(archiveKey,JSON.stringify(next));}
