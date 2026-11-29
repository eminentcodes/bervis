import { useEffect, useState } from 'react';
import { archive, loadDraft } from './contract-store';
import { invoiceUrl, matchesTerms, type ContractTerms } from './contract-invoice';
import { readContract } from './contract-wallet';
import { formatQor, toAtomic } from './protocol';

export interface ContractRow { key: string; title: string; amount: string; href: string; status: string; filter?: 'draft' | 'awaiting' | 'paid'; payer?: string; block?: string }
export function useContractIndex() {
  const [rows,setRows]=useState<ContractRow[]>([]);
  useEffect(()=>{
    let version=0;
    const refresh=async()=>{
      const request=++version;
      const latest=new Map<string,ContractTerms>();
      for(const invoice of archive()) {
        const key=invoice.issuer+invoice.id;
        if((latest.get(key)?.revision??0)<invoice.revision) latest.set(key,invoice);
      }
      const drafts:ContractRow[]=[]; const draft=loadDraft();
      if(draft&&!latest.has((draft.issuer??'')+draft.id)) {
        try {drafts.push({key:draft.id,title:draft.title,amount:formatQor(toAtomic(draft.amount)),href:'/app/contract',status:'Draft',filter:'draft'});} catch {}
      }
      const entries=[...latest.values()];
      const records:ContractRow[]=entries.map(item=>({key:item.issuer+item.id,title:item.title,amount:formatQor(item.amount),href:invoiceUrl(location.origin,item),status:'Checking Diana…'}));
      setRows([...drafts,...records]);
      let next=0;
      async function check(){while(request===version&&next<entries.length){const index=next++;const item=entries[index];const row=records[index];try {
        const state=await readContract(item);
        if(state.status==='missing')row.status='Not issued';
        else if(!await matchesTerms(item,state))row.status='Revision changed';
        else if(state.status==='paid'){row.status='Paid';row.filter='paid';row.block=state.paidBlock;row.payer=state.payer;}
        else if(state.status==='open'){row.status='Awaiting payment';row.filter='awaiting';}else row.status='Cancelled';
      }catch{row.status='Status unavailable';}
      if(request===version)setRows([...drafts,...records.map(row=>({...row}))]);}}
      await Promise.all(Array.from({length:Math.min(3,entries.length)},check));
    };
    const sync=()=>{if(document.visibilityState==='visible')void refresh();};
    sync();window.addEventListener('pageshow',sync);window.addEventListener('storage',sync);document.addEventListener('visibilitychange',sync);
    return()=>{version++;window.removeEventListener('pageshow',sync);window.removeEventListener('storage',sync);document.removeEventListener('visibilitychange',sync);};
  },[]);return rows;
}
