import { toAtomic } from './protocol.ts';

export const CONTRACT = '0xe7dec1977fa8f97883383153925ea15fb5f33255';
export const DEPLOY_TX = '0xffff40228a84b946334581e3d84156090798cef25cb544cbd598113a64b82eb8';
export const SCOPE = 'bervis-invoice-evm-v1:9800';
export const SELECTORS = { issue: 'dadc2205', read: '78a72fee', pay: '037023c3', revise: '8df6b214', cancel: '769797de' };
const addressPattern = /^0x[0-9a-f]{40}$/i;
const idPattern = /^0x[0-9a-f]{64}$/i;
export function validKey(issuer: string, id: string) { return addressPattern.test(issuer) && idPattern.test(id) && BigInt(issuer) !== 0n && BigInt(id) !== 0n; }
export interface ContractTerms { issuer: string; id: string; title: string; amount: string; revision: number }
export interface ContractState { digest: string; amount: string; payer: string; revision: number; status: 'missing' | 'open' | 'paid' | 'cancelled'; paidBlock: string }
export function terms(input: ContractTerms): ContractTerms {
  if (!input || typeof input.title !== 'string' || typeof input.amount !== 'string' || !validKey(input.issuer,input.id) || !Number.isSafeInteger(input.revision) || input.revision<1 || !/^[1-9]\d{0,15}$/.test(input.amount)) throw Error('Invalid contract invoice link.');
  const title=input.title.trim().normalize('NFC'); if (!title || title.length>100) throw Error('Enter an invoice title (up to 100 characters).');
  return {issuer:input.issuer.toLowerCase(),id:input.id.toLowerCase(),title,amount:input.amount,revision:input.revision};
}
export function newTerms(issuer: string, id: string, title: string, amountQor: string, revision=1) { return terms({issuer,id,title,amount:toAtomic(amountQor),revision}); }
export function inWei(amount: string) { return BigInt(amount)*1000000000000n; }
export async function termsHash(input: ContractTerms) {
  const {issuer,id,title,amount,revision}=terms(input);
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([SCOPE,CONTRACT,issuer,id,revision,title,amount])));
  return '0x'+Array.from(new Uint8Array(bytes), byte=>byte.toString(16).padStart(2,'0')).join('');
}
export function calldata(action: keyof typeof SELECTORS, ...values: (string|bigint|number)[]) {
  const widths={read:2,issue:3,revise:4,cancel:2,pay:4}; if(values.length!==widths[action]) throw Error('Invalid invoice action.');
  const words=values.map(value=>{if(typeof value==='string' && !/^0x[\da-f]{1,64}$/i.test(value))throw Error('Invalid contract argument.'); const num=BigInt(value); if(num<0n || num>=2n**256n)throw Error('Invalid contract word.'); return num.toString(16).padStart(64,'0');});
  return '0x'+SELECTORS[action]+words.join('');
}
export function parseState(raw: unknown): ContractState {
  if(typeof raw!=='string' || !/^0x[0-9a-f]{384}$/i.test(raw)) throw Error('Diana did not return invoice data.');
  const words=raw.slice(2).match(/.{64}/g)!;const number=(index:number)=>BigInt('0x'+words[index]);
  const status=(['missing','open','paid','cancelled'] as const)[Number(number(4))]; const revision=Number(number(3));
  if(!status || !Number.isSafeInteger(revision))throw Error('Invalid invoice status.');
  return {digest:'0x'+words[0].toLowerCase(),amount:number(1).toString(),payer:'0x'+words[2].slice(24).toLowerCase(),revision,status,paidBlock:number(5).toString()};
}
export async function matchesTerms(invoice: ContractTerms,state: ContractState) {return state.revision===invoice.revision && state.amount===inWei(invoice.amount).toString() && state.digest===await termsHash(invoice);}
export function invoiceUrl(base:string,invoice:ContractTerms) {const url=new URL('/app/contract',base);url.hash=new URLSearchParams({bill:JSON.stringify(terms(invoice))}).toString();return url.href;}

export function readContractShare(input:string) {
  const value=input.trim();
  if(value.length>8192) throw Error('This invoice link is too long.');
  let fragment:string;
  try {fragment=value.startsWith('#')?value:new URL(value).hash;} catch {return;}
  const bill=new URLSearchParams(fragment.slice(1)).get('bill');
  if(bill===null)return;
  try {return terms(JSON.parse(bill));} catch {throw Error('Invalid invoice link. Ask for the original link.');}
}

export function contractShare(input:string,base:string) {
  const invoice=readContractShare(input);
  if (invoice) return invoiceUrl(base,invoice);
}
