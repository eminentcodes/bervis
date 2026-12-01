import { dianaGet } from '../../../src/diana-server';
import { address, CHAIN_ID } from '../../../src/protocol';

export const maxDuration = 20;

export async function GET(request: Request) {
  let account = new URL(request.url).searchParams.get('address');
  if (account !== null) {
    try { account = address(account); } catch { return Response.json({ error: 'Invalid Native address.' }, { status: 400 }); }
  }
  try {
    const [blockResponse, balanceResponse] = await Promise.all([
      dianaGet('/cosmos/base/tendermint/v1beta1/blocks/latest'),
      account ? dianaGet(`/cosmos/bank/v1beta1/balances/${account}/by_denom?denom=uqor`) : undefined,
    ]);
    if (!blockResponse.ok || balanceResponse?.ok === false) throw new Error('Diana API is unavailable.');
    const block = await blockResponse.json();
    const header = (block.sdk_block ?? block.block)?.header;
    if (header?.chain_id !== CHAIN_ID || !/^[1-9]\d*$/.test(String(header.height))) throw new Error('Invalid Diana block.');
    const balance = balanceResponse ? (await balanceResponse.json()).balance : undefined;
    if (balanceResponse && (balance?.denom !== 'uqor' || !/^\d+$/.test(balance.amount))) throw new Error('Invalid Diana balance.');
    return Response.json({ chain: CHAIN_ID, height: header.height, balance: balance?.amount }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Diana status is unavailable.' }, { status: 502 });
  }
}
