'use client';

import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { DEPLOY_TX } from './contract-invoice';
import type { RegistryProof } from './registry';

type State = { status: 'checking' | 'pending' | 'unavailable' | 'mismatch' } | { status: 'verified'; proof: RegistryProof };

export function ContractProof() {
  const [state, setState] = useState<State>({ status: 'checking' });
  const [attempt, setAttempt] = useState(0);
  const hash = process.env.NEXT_PUBLIC_DIANA_INVOICES_DEPLOY_TX || DEPLOY_TX;

  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      try {
        const response = await fetch(`/api/deployment/${hash}`, { cache: 'no-store', signal: controller.signal });
        const next: State = response.status === 202 ? { status: 'pending' }
          : response.status === 422 ? { status: 'mismatch' }
          : response.ok ? { status: 'verified', proof: await response.json() }
          : { status: 'unavailable' };
        if (!controller.signal.aborted) setState(next);
      } catch { if (!controller.signal.aborted) setState({ status: 'unavailable' }); }
    }
    void check();
    return () => controller.abort();
  }, [attempt, hash]);

  return <div className='registry-panel'>
    {state.status === 'verified' ? <section className='surface form'><h2>Verified deployment</h2>
      <dl>{[['Network', 'Diana EVM · 9800'], ['Contract', state.proof.address], ['Deployer', state.proof.deployer], ['Block', state.proof.block], ['Transaction', state.proof.transaction]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd><code>{value}</code></dd></div>)}</dl>
      <a className='under-link' href={`/api/deployment/${state.proof.transaction}`} target='_blank' rel='noreferrer'>Open deployment evidence (JSON)</a>
    </section> : <section className='surface form contract-proof-status' aria-busy={state.status === 'checking'}>
      <p role='status'>{state.status === 'checking' ? <><LoaderCircle className='contract-spinner' size={18} aria-hidden='true' /> Checking the contract on Diana…</> : state.status === 'pending' ? 'Diana has not returned the deployment transaction yet.' : state.status === 'mismatch' ? 'This transaction does not match the expected Bervis deployment.' : 'Diana is not responding to the deployment check. Try again in a moment.'}</p>
      {state.status !== 'checking' && <button className='button secondary' onClick={() => { setState({ status: 'checking' }); setAttempt(value => value + 1); }}>Check again</button>}
    </section>}
  </div>;
}
