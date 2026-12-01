import { getQorexNative, qorexSignAndBroadcast } from '@qorechain/qorex-types';
import { address, CHAIN_ID, DENOM, MSG_SEND, normalizeHash, type Transfer } from './protocol.ts';
import { watchWallet, type Discovery } from './wallet-discovery.ts';

const sessionKey = 'bervis:qorex:reconnect';

export function remembersWallet(): boolean {
  try { return window.localStorage.getItem(sessionKey) === '1'; } catch { return false; }
}

export function rememberWallet(connected: boolean) {
  try {
    if (connected) window.localStorage.setItem(sessionKey, '1');
    else window.localStorage.removeItem(sessionKey);
  } catch {}
}

export async function restoreWallet(): Promise<string> {
  const provider = getQorexNative();
  if (!provider || typeof provider.signAndBroadcast !== 'function') throw new Error('QoreX Native signing is unavailable.');
  if (typeof provider.listAccounts !== 'function') return activeWallet();
  const { accounts, activeIndex } = await provider.listAccounts();
  const account = accounts.find(candidate => candidate.index === activeIndex);
  if (!account) throw new Error('No active QoreX account.');
  return address(account.address);
}

export async function activeWallet(): Promise<string> {
  const provider = getQorexNative();
  if (!provider) throw new Error('QoreX Native is not available in this browser.');
  return address((await provider.getKey(CHAIN_ID)).bech32Address);
}

export async function connectWallet(): Promise<string> {
  let wallet = getQorexNative();
  if (!wallet) {
    const state = await new Promise<Discovery>(resolve => {
      const stop = watchWallet(result => {
        if (result === 'checking') return;
        queueMicrotask(() => { stop(); resolve(result); });
      });
    });
    if (state === 'other') throw new Error('This wallet does not provide QoreX Native signing. Enable QoreX for this site.');
    if (state === 'evm' || state === 'update') throw new Error('QoreX is present, but Native signing is unavailable. Check the extension version and site permissions.');
    wallet = getQorexNative();
  }
  if (!wallet) throw new Error('This tab cannot access QoreX. Allow the extension on this site, reload the tab, and check again.');
  if (typeof wallet.enable !== 'function' || typeof wallet.signAndBroadcast !== 'function') throw new Error('Update QoreX to a version with Native hybrid signing.');
  await wallet.enable(CHAIN_ID);
  return address((await wallet.getKey(CHAIN_ID)).bech32Address);
}

function field(number: number, bytes: number[]): number[] {
  const length: number[] = [];
  let remaining = bytes.length;
  while (remaining > 127) {
    length.push((remaining & 127) | 128);
    remaining >>>= 7;
  }
  return [(number << 3) | 2, ...length, remaining, ...bytes];
}

function textField(number: number, value: string): number[] {
  return field(number, [...new TextEncoder().encode(value)]);
}

function encodeTransfer(transfer: Transfer): number[] {
  return [
    ...textField(1, transfer.from), ...textField(2, transfer.to),
    ...field(3, [...textField(1, DENOM), ...textField(2, transfer.amount)]),
  ];
}

export async function broadcast(transfer: Transfer): Promise<string> {
  if (await connectWallet() !== transfer.from) throw new Error('Switch to the wallet assigned to this action.');
  const result = await qorexSignAndBroadcast({
    chainId: CHAIN_ID,
    messages: [{ typeUrl: MSG_SEND, value: encodeTransfer(transfer) }],
    memo: transfer.memo,
  });
  if (result.code !== 0) throw new Error(`QoreX did not submit this transaction (code ${result.code}).`);
  return normalizeHash(result.txHash);
}
