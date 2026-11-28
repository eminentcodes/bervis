import { getQorexNative, QOREX_RDNS } from '@qorechain/qorex-types';

export type Discovery = 'checking' | 'ready' | 'update' | 'evm' | 'other' | 'missing';

export const discoveryLabel: Record<Discovery, string> = {
  checking: 'Checking this browser', ready: 'QoreX detected', update: 'Update QoreX',
  evm: 'QoreX Native unavailable', other: 'QoreX Native unavailable', missing: 'QoreX not detected',
};

export function watchWallet(report: (state: Discovery, providers: string[]) => void, duration = 2400) {
  const browser = window;
  let announcedQorex = false;
  let announcedOther = false;
  const names = new Set<string>();
  let until = Date.now() + duration;
  let timer: ReturnType<typeof setTimeout>;
  let last = '';
  function probe() {
    clearTimeout(timer);
    const native = getQorexNative();
    const injected = window as Window & { ethereum?: {request?: unknown}; solana?: {connect?: unknown} };
    const state: Discovery = native ? typeof native.enable === 'function' && typeof native.signAndBroadcast === 'function' ? 'ready' : 'update'
      : Date.now() < until ? 'checking' : window.qorex?.evm || announcedQorex ? 'evm'
      : announcedOther || typeof injected.ethereum?.request === 'function' || typeof injected.solana?.connect === 'function' ? 'other' : 'missing';
    const label = [state,...names].join('|');
    if (label !== last) { last = label; report(state, [...names]); }
    if (state === 'checking') timer = setTimeout(probe, Math.min(120, until - Date.now()));
    else if (state !== 'ready' && duration > 0) timer = setTimeout(probe, 3000);
  }
  function announce(event: Event) {
    const detail = (event as CustomEvent).detail;
    if (!detail?.info?.rdns || typeof detail.provider?.request !== 'function') return;
    if (detail.info.rdns === QOREX_RDNS) announcedQorex = true; else {
      announcedOther = true;
      const name = typeof detail.info.name === 'string' ? detail.info.name.trim().slice(0, 48) : '';
      if (name && names.size < 6) names.add(name);
    }
    probe();
  }
  function restart() {
    until = Date.now() + duration;
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    probe();
  }
  window.addEventListener('eip6963:announceProvider', announce);
  window.addEventListener('focus', restart);
  window.addEventListener('pageshow', restart);
  restart();
  return () => { clearTimeout(timer); browser.removeEventListener('eip6963:announceProvider', announce); browser.removeEventListener('focus', restart); browser.removeEventListener('pageshow', restart); };
}
