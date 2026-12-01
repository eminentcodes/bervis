'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowUpRight, Check, FileText } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { formatQor, toAtomic } from './protocol';
import { invoiceUrl, matchesTerms, newTerms, terms, type ContractState, type ContractTerms } from './contract-invoice';
import { connectContractWallet, readContract, sendContract, type InvoiceAction } from './contract-wallet';

import { draftKey, loadDraft, archive, remember, type Draft } from './contract-store';
function declined(err: unknown) { return typeof err === 'object' && err !== null && 'code' in err && Number(err.code) === 4001; }
const attemptKey=(item:ContractTerms)=>`bervis-contract-pending:${item.issuer}:${item.id}`;
const reason=(err:unknown)=>typeof err==='string'?err:err&&typeof err==='object'&&'message' in err&&typeof err.message==='string'?err.message:'QoreX could not finish this action.';
const newId=()=>'0x'+Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('');
export function ContractCheckout({ back, backLabel, onBusy }: { back?: () => void; backLabel?: string; onBusy?: (busy: boolean) => void } = {}){
  const [invoice,setInvoice]=useState<ContractTerms>();const [state,setState]=useState<ContractState>();const [match,setMatch]=useState(false);const [list,setList]=useState<ContractTerms[]>([]);
  const [account,setAccount]=useState('');const [editing,setEditing]=useState(false);const [invalid,setInvalid]=useState(false);const [busy,setBusy]=useState(false);const lock=useRef(false);const [draft,setDraft]=useState<Draft>();
  const [ready,setReady]=useState(false);
  const [copyFrom,setCopyFrom]=useState<Draft>();
  const [error,setError]=useState('');const [networkError,setNetworkError]=useState('');const [notice,setNotice]=useState('');const [tick,setTick]=useState(0);const [pending,setPending]=useState('');
  useEffect(()=>{function restore(){setCopyFrom(undefined);setList(archive());setState(undefined);setMatch(false);setInvoice(undefined);setInvalid(false);setError('');setNetworkError('');setNotice('');setPending('');setEditing(false);
    setDraft(location.hash ? undefined : loadDraft());setReady(true);
    if(!location.hash && !back)return;try{const raw=new URLSearchParams(location.hash.slice(1)).get('bill');if(!raw||raw.length>4096)throw Error();const item=terms(JSON.parse(raw));setInvoice(item);try{setPending(localStorage.getItem(attemptKey(item))??'');}catch{}}catch{setInvalid(true);setError('Invalid invoice link. Ask the issuer for the original link.');}}
    restore();window.addEventListener('hashchange',restore);return()=>window.removeEventListener('hashchange',restore);},[Boolean(back)]);
  useEffect(() => { onBusy?.(busy); return () => onBusy?.(false); }, [onBusy, busy]);
  function contractLocation(item: ContractTerms) {
    const url = invoiceUrl(location.href, item);
    return back ? location.pathname + location.search + new URL(url).hash : url;
  }
  useEffect(()=>{if(!invoice)return;let active=true,checking=false;async function check(item:ContractTerms){if(checking)return;checking=true;try{const result=await readContract(item,pending||undefined);const valid=await matchesTerms(item,result);if(active){if(valid){try{remember(item);}catch{}}setState(result);setMatch(valid);setNetworkError('');if(pending && (result.submission==='confirmed'||result.submission==='failed')){try{localStorage.removeItem(attemptKey(item));}catch{}setPending('');setNotice(result.submission==='failed'?'The transaction failed. No invoice change was recorded.':`Confirmed on Diana: ${pending}`);}}}catch(err){if(active){setState(undefined);setMatch(false);setNetworkError(reason(err));}}finally{checking=false;}}
    void check(invoice);const timer=setInterval(()=>{if(document.visibilityState==='visible')void check(invoice);},pending?5000:15000);return()=>{active=false;clearInterval(timer);};},[invoice,tick,pending]);
  useEffect(() => {
    if (lock.current || invoice || !draft?.issuer) return;
    let active = true;
    let saved: ContractTerms;
    try { saved = newTerms(draft.issuer, draft.id, draft.title, draft.amount); } catch { return; }
    readContract(saved).then(async current => {
      if (!active || current.status === 'missing' || !await matchesTerms(saved, current) || !active) return;
      remember(saved);
      if (loadDraft()?.id === saved.id) localStorage.removeItem(draftKey);
      history.replaceState(history.state, '', contractLocation(saved));
      setDraft(undefined); setInvoice(saved);
    }).catch(() => {});
    return () => { active = false; };
  }, [draft, invoice]);
  async function act(kind:InvoiceAction|'connect',values?:FormData){if(lock.current)return;lock.current=true;setBusy(true);setError('');setNotice('');
    let saved = draft;
    let requestedIssue=false;setCopyFrom(undefined);
    try {
      if (kind === 'cancel' && !window.confirm('Cancel this invoice? It cannot be reopened or paid.')) return;
      if (kind === 'issue') {
        const id = draft?.id ?? newId();
        const title = String(values?.get('title') ?? '').trim();
        const amount = String(values?.get('amount') ?? '').trim();
        if (!title || title.length > 100) throw Error('Enter an invoice title (up to 100 characters).');
        toAtomic(amount);
        saved = {id, title, amount, issuer: draft?.issuer};
        localStorage.setItem(draftKey, JSON.stringify(saved)); setDraft(saved);
      }
      const wallet = await connectContractWallet(); setAccount(wallet.address);
      if (kind === 'connect') return;
      let next = invoice;
      if (kind === 'issue' && saved) {
        if (saved.issuer && wallet.address !== saved.issuer) {
          setCopyFrom(saved);throw Error('This draft belongs to a different account. If QoreX refused the earlier request and shows no submitted transaction, you can copy the draft for this wallet.');
        }
        saved = {...saved, issuer: wallet.address};
        localStorage.setItem(draftKey, JSON.stringify(saved)); setDraft(saved);
        next = newTerms(wallet.address, saved.id, saved.title, saved.amount);
      } else if (kind === 'revise' && invoice) {
        next = newTerms(invoice.issuer, invoice.id, String(values?.get('title') ?? ''), String(values?.get('amount') ?? ''), invoice.revision + 1);
      }
      if (!next) throw Error('Open an invoice first.');
      const known=localStorage.getItem(attemptKey(next));
      if(known){
        history.replaceState(history.state,'',contractLocation(next));setEditing(false);setMatch(false);setState(undefined);setInvoice(next);setPending(known);
        setNotice('A transaction was already submitted. Checking its status without sending another.');return;
      }
      requestedIssue=kind==='issue';
      const hash = await sendContract(wallet,kind,next,invoice);
      history.replaceState(history.state, '', contractLocation(next));
      setEditing(false); setState(undefined); setMatch(false); setInvoice(next); setPending(hash);
      try {
        localStorage.setItem(attemptKey(next),hash); remember(next); setList(archive());
        if (kind === 'issue' && loadDraft()?.id === next.id) localStorage.removeItem(draftKey);
      } catch {}
      setDraft(undefined); setTick(value=>value+1); setNotice(kind === 'pay' ? 'Payment submitted. Waiting for Diana to confirm it.' : 'Submitted. Waiting for Diana to confirm the invoice change.');
    } catch(err) {
      if (/coin\s*118/i.test(reason(err)) && /cannot send|cannot sign/i.test(reason(err))) {
        if(requestedIssue && saved && JSON.stringify(loadDraft())===JSON.stringify(saved)) {
          const unbound={id:saved.id,title:saved.title,amount:saved.amount};
          localStorage.setItem(draftKey,JSON.stringify(unbound));setDraft(unbound);
        }
        setError('QoreX needs an Ethereum account for this action. In Your accounts, select Add an Ethereum account (coin 60), switch to it, and fund it with Diana test QOR for fees.');
      } else if (kind === 'issue' && saved && declined(err)) setNotice('Draft saved in this browser. Nothing was sent.');
      else setError(reason(err));
    } finally { lock.current=false; setBusy(false); }
  }
  async function copyDraft() {
    if(!copyFrom?.issuer||lock.current||invoice)return;
    lock.current=true;setBusy(true);setError('');
    try {
      const old=newTerms(copyFrom.issuer,copyFrom.id,copyFrom.title,copyFrom.amount);
      const state=await readContract(old);
      if(state.status!=='missing'||localStorage.getItem(attemptKey(old)))throw Error('The original invoice has activity. Check the original account before creating another invoice.');
      if(JSON.stringify(loadDraft())!==JSON.stringify(copyFrom))throw Error('The draft changed. Reopen it before continuing.');
      remember(old);
      const next={...copyFrom,id:newId(),issuer:account};localStorage.setItem(draftKey,JSON.stringify(next));
      setDraft(next);setCopyFrom(undefined);setNotice('Draft copied. Check the details before creating the invoice. Nothing has been sent.');
    }catch(err){setError(reason(err));}finally{lock.current=false;setBusy(false);}
  }
  async function checkDraft() {
    if(!draft?.issuer||invoice||lock.current)return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    try {
      const saved=newTerms(draft.issuer,draft.id,draft.title,draft.amount);
      const knownHash=localStorage.getItem(attemptKey(saved))||undefined;
      const current=await readContract(saved,knownHash);
      if(current.submission==='pending'){setNotice('The submitted transaction is still pending. Do not sign again.');return;}
      if(current.status==='missing'){setNotice('Diana has no confirmed invoice for this draft yet. If QoreX shows a submitted transaction, wait and check again.');return;}
      if(!await matchesTerms(saved,current))throw Error('This ID exists on Diana but the saved terms differ. Check the original invoice link before signing.');
      if(JSON.stringify(loadDraft())!==JSON.stringify(draft))throw Error('The draft changed. Open it again to check the latest details.');
      remember(saved);history.replaceState(history.state,'',contractLocation(saved));
      setInvoice(saved);setState(current);setMatch(true);setDraft(undefined);localStorage.removeItem(draftKey);
      if(knownHash)setPending(knownHash);
      setNotice('Found this invoice on Diana. No new transaction was sent.');
    }catch(err){setError(reason(err));}finally{lock.current=false;setBusy(false);}
  }
  function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();void act(editing?'revise':'issue',new FormData(event.currentTarget));}
  const owner=invoice?.issuer===account;const open=state?.status==='open'&&match&&!pending;
  function reopenDraft() {
    if (!invoice || invoice.revision !== 1 || state?.status !== 'missing' || pending || !list.some(item => item.id === invoice.id && item.issuer === invoice.issuer)) return;
    const saved = {id: invoice.id, issuer: invoice.issuer, title: invoice.title, amount: formatQor(invoice.amount).replaceAll(',', '')};
    try { localStorage.setItem(draftKey, JSON.stringify(saved)); } catch {setError('Your browser could not save this draft.'); return;}
    history.replaceState(history.state, '', location.pathname + location.search); setDraft(saved); setInvoice(undefined); setState(undefined); setNotice('Draft reopened. No wallet request was sent.');
  }
  const share=async()=>{if(!invoice)return;try{await navigator.clipboard.writeText(invoiceUrl(location.href,invoice));setNotice('Link copied.');}catch{setNotice('Copy the link from the address bar.');}};
  const paid=match&&state?.status==='paid';
  const status=networkError?'Status unavailable':!state?'Checking Diana…':state.status==='missing'?'Not issued on Diana':!match?'Revision changed':paid?'Paid':state.status==='cancelled'?'Cancelled':'Awaiting payment';
  const title=invalid?'Invalid invoice link':editing?'Edit invoice':invoice?(paid?'Payment receipt':'Invoice'):draft?'Edit draft':'New invoice';
  const Container = back ? 'section' : 'main';
  return <Container className='contract-checkout'>
    {back ? <button className='back-link' onClick={back} disabled={busy}><ArrowLeft size={15} aria-hidden='true' />{backLabel}</button> : <Link className='bill-back' href='/app'><ArrowLeft size={15} aria-hidden='true'/>Back to invoices</Link>}
    <header className='bill-heading'><h1>{title}</h1><span className='bill-network'>Diana · EVM contract</span></header>
    {error&&<p className='bill-message bill-error' role='alert'>{error}</p>}
    {ready && !invalid && !invoice && <p className='bill-foot'>This editor uses a separate QoreX contract account. To use your qor1 address, <Link href='/app?panel=new'>start a native invoice</Link>. Saved contract drafts stay here.</p>}
    {copyFrom&&!invoice&&<button className='button secondary' disabled={busy} onClick={()=>void copyDraft()}>Copy draft for this account</button>}
    {networkError&&<p className='bill-message bill-error' role='alert'>{networkError}</p>}
    {notice&&<p className='bill-message' role='status'>{notice}</p>}
    {ready&&!invalid&&(!invoice||editing)&&<form key={editing?'revision':draft?.id??'new'} className='bill-sheet bill-editor' onSubmit={submit}>
      <fieldset disabled={busy}><legend>Invoice details</legend>
        <div className='bill-fields'><label>Invoice title<input required maxLength={100} name='title' placeholder='e.g. Logo design' defaultValue={editing?invoice?.title:draft?.title??''}/></label>
        <label>Amount <span className='bill-input'><input required inputMode='decimal' aria-label='Amount in test QOR' name='amount' placeholder='0.00' defaultValue={editing&&invoice?formatQor(invoice.amount).replaceAll(',',''):draft?.amount??''}/><small>QOR</small></span></label></div>
      </fieldset>
      <p className='bill-hint'>Payment goes to the Ethereum account (coin 60) you select in QoreX. Use Diana test QOR for fees.</p>
      <div className='bill-actions'><button className='button primary' disabled={busy}>{busy?'Please wait…':editing?'Save revision':'Create invoice'}<ArrowUpRight size={15} aria-hidden='true'/></button>{!editing&&draft?.issuer&&<button className='button secondary' type='button' disabled={busy} onClick={()=>void checkDraft()}>Check Diana</button>}{editing&&<button className='button quiet' type='button' disabled={busy} onClick={()=>setEditing(false)}>Back</button>}</div>
    </form>}
    {invoice&&!editing&&<section className='bill-sheet bill-invoice' aria-label='Invoice details'>
      <header className='bill-sheet-top'><span><FileText size={16} aria-hidden='true'/>Revision {invoice.revision}</span><span className='bill-status' data-paid={paid||undefined} role='status'>{paid&&<Check size={14} aria-hidden='true'/>}{status}</span></header>
      <div className='bill-summary'><div><p>Invoice title</p><h2>{invoice.title}</h2></div><div><p>{paid?'Amount paid':'Invoice amount'}</p><strong>{formatQor(invoice.amount)} <small>test QOR</small></strong></div></div>
      <dl className='bill-record'><div><dt>Pay to</dt><dd><code>{invoice.issuer}</code></dd></div>{paid&&state&&<><div><dt>Paid by</dt><dd><code>{state.payer}</code></dd></div><div><dt>Confirmed in block</dt><dd>{state.paidBlock}</dd></div></>}</dl>
      {state&&state.status!=='missing'&&!match&&<p className='bill-hint'>This link does not match the current revision. Ask the issuer for the latest link.</p>}
      <div className='bill-actions'>
      {state?.status==='missing'&&!pending&&invoice.revision===1&&list.some(item=>item.id===invoice.id&&item.issuer===invoice.issuer)&&<button className='button primary' disabled={busy} onClick={reopenDraft}>Edit draft</button>}
      {open&&!owner&&<button className='button primary' disabled={busy} onClick={()=>void act('pay')}>Pay {formatQor(invoice.amount)} test QOR in QoreX</button>}
      {open&&<button className='button quiet' disabled={busy} onClick={()=>void act('connect')}>{owner?'Switch account':'Manage as issuer'}</button>}
      {open&&owner&&<><button className='button secondary' disabled={busy} onClick={()=>setEditing(true)}>Edit invoice</button><button className='button quiet' disabled={busy} onClick={()=>void act('cancel')}>Cancel invoice</button></>}
      {match&&state?.status!=='cancelled'&&<button className={paid?'button primary':'button secondary'} onClick={()=>void share()}>{paid?'Copy receipt link':'Copy invoice link'}</button>}
      <button className='button quiet' disabled={busy} onClick={()=>setTick(value=>value+1)}>Check Diana</button></div>
      {pending&&<details className='bill-submission'><summary>Last submitted transaction</summary><code>{pending}</code></details>}
    </section>}
    <footer className='bill-foot'>{paid?'This receipt confirms EVM settlement, not a separate Native hybrid signature on this payment.':'Issued and settled by the Bervis invoice contract.'} <Link href='/contract'>Verify the contract <ArrowUpRight size={13} aria-hidden='true'/></Link></footer>
  </Container>;
}
