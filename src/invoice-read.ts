import { CONTRACT, calldata, parseState, validKey, type ContractState } from './contract-invoice.ts';

export type ReadRpc = (method: string, params: unknown[]) => Promise<unknown>;
export type Snapshot = ContractState & {submission?: 'pending' | 'confirmed' | 'failed'};
const messages = {
  reference: 'Invalid invoice reference.',
  unavailable: 'Diana could not be reached. The invoice status is unknown. Check again before signing.',
  network: 'The reader is not on Diana EVM (9800). Check the network before signing.',
  contract: 'The contract code on Diana did not match Bervis. Do not sign.',
  state: 'Diana returned incomplete or invalid invoice data. The status is unknown.',
  receipt: 'Diana could not match the submitted transaction to this invoice. Check its transaction ID in QoreX.',
};
export class InvoiceReadError extends Error {
  readonly code: keyof typeof messages;
  constructor(code: keyof typeof messages) {super(messages[code]);this.code=code;}
}
const quantity=(value:unknown):value is string=>typeof value==='string' && /^0x(?:0|[1-9a-f][0-9a-f]*)$/i.test(value);
const object=(value:unknown):value is Record<string,unknown>=>typeof value==='object' && value!==null && !Array.isArray(value);
const lower=(value:unknown)=>typeof value==='string'?value.toLowerCase():'';
export async function verifiedInvoice(rpc:ReadRpc, runtime:string, issuer:string, id:string, tx?:string):Promise<Snapshot> {
  if(!validKey(issuer,id)||(tx!==undefined&&!/^0x[0-9a-f]{64}$/i.test(tx)))throw new InvoiceReadError('reference');
  const [chain,block]=await Promise.all([rpc('eth_chainId',[]),rpc('eth_blockNumber',[])]);
  if(chain!=='0x2648')throw new InvoiceReadError('network');
  if(!quantity(block))throw new InvoiceReadError('state');
  const [code,raw,receipt]=await Promise.all([
    rpc('eth_getCode',[CONTRACT,block]),rpc('eth_call',[{to:CONTRACT,data:calldata('read',issuer,id)},block]),
    tx?rpc('eth_getTransactionReceipt',[tx]):undefined,
  ]);
  if(lower(code)!==runtime)throw new InvoiceReadError('contract');
  let state:ContractState;
  try{state=parseState(raw);}catch{throw new InvoiceReadError('state');}
  if(!tx)return state;
  if(receipt===null)return {...state,submission:'pending'};
  if(!object(receipt)||lower(receipt.to)!==CONTRACT||lower(receipt.transactionHash)!==tx.toLowerCase()||!quantity(receipt.blockNumber))throw new InvoiceReadError('receipt');
  if(BigInt(receipt.blockNumber)>BigInt(block))return {...state,submission:'pending'};
  if(receipt.status==='0x0')return {...state,submission:'failed'};
  const issuerTopic='0x'+issuer.slice(2).toLowerCase().padStart(64,'0');
  if(receipt.status!=='0x1'||!Array.isArray(receipt.logs)||!receipt.logs.some(log=>object(log)&&!log.removed&&lower(log.address)===CONTRACT&&Array.isArray(log.topics)&&lower(log.topics[1])===issuerTopic&&lower(log.topics[2])===id.toLowerCase()))throw new InvoiceReadError('receipt');
  return {...state,submission:'confirmed'};
}
