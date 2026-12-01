import { dianaClient, dianaGet } from '../../../src/diana-server';
import { address, CHAIN_ID, DENOM } from '../../../src/protocol';

export const maxDuration = 20;

export async function GET(request: Request) {
  let account = new URL(request.url).searchParams.get('address');
  if (account !== null) {
    try { account = address(account); } catch { return Response.json({ error: 'Invalid Native address.' }, { status: 400 }); }
  }
  try {
    const [blockResponse, bankResponse] = await Promise.all([
      dianaGet('/cosmos/base/tendermint/v1beta1/blocks/latest'),
      account ? dianaClient.rest.getBalance(account, DENOM) : undefined,
    ]);
    if (!blockResponse.ok) throw new Error('Diana API is unavailable.');
    const block = await blockResponse.json();
    const header = (block.sdk_block ?? block.block)?.header;
    if (header?.chain_id !== CHAIN_ID || !/^[1-9]\d*$/.test(String(header.height))) throw new Error('Invalid Diana block.');
    const balance = bankResponse?.balance;
    if (account && (balance?.denom !== DENOM || typeof balance.amount !== 'string' || !/^\d+$/.test(balance.amount))) throw new Error('Invalid Diana balance.');
    return Response.json({ chain: CHAIN_ID, height: header.height, balance: balance?.amount }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return Response.json({ error: 'Diana status is unavailable.' }, { status: 502 });
  }
}
