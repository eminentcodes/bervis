import { discoverQorexEip1193, type Eip1193ProviderLike } from '@qorechain/qorex-types';
import artifact from './generated/bervis-invoices.json';
import { CONTRACT, calldata, inWei, matchesTerms, termsHash, type ContractTerms } from './contract-invoice';

import { InvoiceReadError, verifiedInvoice, type Snapshot } from './invoice-read';

async function readViaWallet(invoice:ContractTerms, tx?:string, connected?:Eip1193ProviderLike):Promise<Snapshot> {
  const provider=connected??await discoverQorexEip1193({timeoutMs:400});
  if(!provider)throw new InvoiceReadError('unavailable');
  let timer:ReturnType<typeof setTimeout>|undefined;
  try {
    return await Promise.race([
      verifiedInvoice((method,params)=>provider.request({method,params}),artifact.runtime,invoice.issuer,invoice.id,tx),
      new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(new InvoiceReadError('unavailable')),10000);}),
    ]);
  }catch(error){throw error instanceof InvoiceReadError?error:new InvoiceReadError('unavailable');}
  finally{clearTimeout(timer);}
}
export async function readContract(invoice:ContractTerms, tx?:string, connected?:Eip1193ProviderLike):Promise<Snapshot> {
  let response:Response;
  try {
    response=await fetch(`/api/contract-invoice?${new URLSearchParams({issuer:invoice.issuer,id:invoice.id,...(tx?{tx}:{})})}`,{cache:'no-store',signal:AbortSignal.timeout(22500)});
  }catch{return readViaWallet(invoice,tx,connected);}
  if(response.status===503||response.status===504)return readViaWallet(invoice,tx,connected);
  let body;
  try{body=await response.json();}catch{throw new InvoiceReadError('state');}
  if(!response.ok)throw Error(body?.error||'Diana could not verify these invoice details. Do not sign.');
  return body;
}
export async function connectContractWallet(){
  const provider=await discoverQorexEip1193({timeoutMs:1800});if(!provider)throw Error('Unlock QoreX and allow its EVM wallet on this site.');
  if(await provider.request({method:'eth_chainId'})!=='0x2648')throw Error('Select Diana EVM (9800) in QoreX.');
  const accounts=await provider.request({method:'eth_requestAccounts'});const address=Array.isArray(accounts)?String(accounts[0]).toLowerCase():'';
  if(!/^0x[0-9a-f]{40}$/.test(address))throw Error('Choose an EVM account in QoreX.');return {provider,address};
}
export type InvoiceAction='issue'|'revise'|'cancel'|'pay';
export async function sendContract(wallet:Awaited<ReturnType<typeof connectContractWallet>>,action:InvoiceAction,invoice:ContractTerms,previous?:ContractTerms){
  const {provider,address}=wallet;const current=await readContract(invoice,undefined,provider);const digest=await termsHash(invoice);let data:string; let value=0n;
  if(action!=='pay'&&address!==invoice.issuer)throw Error('Choose the wallet that issued this invoice.');
  if(action==='issue'){if(current.status!=='missing'||invoice.revision!==1)throw Error('This invoice already exists.');data=calldata('issue',invoice.id,digest,inWei(invoice.amount));}
  else {const expected=action==='revise'?previous:invoice;if(!expected||current.status!=='open'||!await matchesTerms(expected,current))throw Error('These terms are no longer open. Check the latest invoice.');
    if(action==='revise'){if(invoice.revision!==expected.revision+1)throw Error('Invalid revision.');data=calldata('revise',invoice.id,expected.revision,digest,inWei(invoice.amount));}
    else if(action==='cancel')data=calldata('cancel',invoice.id,invoice.revision);
    else {if(address===invoice.issuer)throw Error('Use a different wallet to pay.');value=inWei(invoice.amount);data=calldata('pay',invoice.issuer,invoice.id,invoice.revision,digest);}}
  const runtime=await provider.request({method:'eth_getCode',params:[CONTRACT,'latest']});if(typeof runtime!=='string'||runtime.toLowerCase()!==artifact.runtime)throw Error('QoreX could not verify the contract code.');
  const tx={chainId:'0x2648',from:address,to:CONTRACT,value:'0x'+value.toString(16),data};
  await provider.request({method:'eth_estimateGas',params:[tx]});if(await provider.request({method:'eth_chainId'})!=='0x2648')throw Error('Network changed. No transaction was sent.');
  const hash=await provider.request({method:'eth_sendTransaction',params:[tx]});if(typeof hash!=='string'||!/^0x[0-9a-f]{64}$/i.test(hash))throw Error('Check the transaction ID in QoreX before retrying.');return hash;
}
