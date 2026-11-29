import assert from 'node:assert/strict';
import test from 'node:test';
import { verifiedInvoice } from '../src/invoice-read.ts';
import { CONTRACT, calldata } from '../src/contract-invoice.ts';

const issuer='0x'+'11'.repeat(20),id='0x'+'22'.repeat(32),hash='0x'+'33'.repeat(32);
const runtime='0x6060',block='0x123',empty='0x'+'00'.repeat(192);
const receipt={to:CONTRACT,transactionHash:hash,blockNumber:block,status:'0x1',logs:[{address:CONTRACT,topics:['0x00','0x'+issuer.slice(2).padStart(64,'0'),id]}]};
function fixture(overrides={}) {
  const calls=[];
  const replies={eth_chainId:'0x2648',eth_blockNumber:block,eth_getCode:runtime,eth_call:empty,eth_getTransactionReceipt:receipt,...overrides};
  const rpc=async(method,params)=>{calls.push([method,params]);assert(Object.hasOwn(replies,method));return replies[method];};
  return {calls,read:tx=>verifiedInvoice(rpc,runtime,issuer,id,tx)};
}
test('reads code and invoice at a single Diana block without any wallet approval', async()=>{
  const {read,calls}=fixture();assert.equal((await read()).status,'missing');
  assert.deepEqual(calls,[['eth_chainId',[]],['eth_blockNumber',[]],['eth_getCode',[CONTRACT,block]],['eth_call',[{to:CONTRACT,data:calldata('read',issuer,id)},block]]]);
});
test('wrong chain, malformed height, missing code or malformed state never become missing invoices',async()=>{
  for(const [overrides,code] of [[{eth_chainId:'0x1'},'network'],[{eth_blockNumber:'latest'},'state'],[{eth_getCode:'0x'},'contract'],[{eth_call:null},'state']])await assert.rejects(fixture(overrides).read(),{code});
  await assert.rejects(fixture().read(''),{code:'reference'});
});
test('receipt verification separates pending, failed, confirmed and unrelated transactions',async()=>{
  assert.equal((await fixture().read(hash)).submission,'confirmed');
  for(const [value,status] of [[null,'pending'],[{...receipt,blockNumber:'0x124'},'pending'],[{...receipt,status:'0x0',logs:[]},'failed']])assert.equal((await fixture({eth_getTransactionReceipt:value}).read(hash)).submission,status);
  for(const value of [undefined,false,{...receipt,logs:[]},{...receipt,to:issuer},{...receipt,transactionHash:id},{...receipt,blockNumber:''},{...receipt,logs:[{...receipt.logs[0],removed:true}]}])await assert.rejects(fixture({eth_getTransactionReceipt:value}).read(hash),{code:'receipt'});
});
