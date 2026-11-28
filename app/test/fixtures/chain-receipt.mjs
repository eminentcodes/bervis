import { MSG_SEND } from '../../src/protocol.ts';

export function chainReceipt(hash, transfer, height = '120') {
  return {
    tx_response: { txhash: hash, code: 0, height, events: [{ type: 'pqc_hybrid_verify', attributes: [
      { key: 'address', value: transfer.from }, { key: 'algorithm_id', value: 'dilithium5' }, { key: 'status', value: 'verified' },
    ] }] },
    tx: { signatures: [Buffer.alloc(64).toString('base64')], body: { memo: transfer.memo, messages: [{ '@type': MSG_SEND, from_address: transfer.from, to_address: transfer.to, amount: [{ denom: 'uqor', amount: transfer.amount }] }], extension_options: [
      { '@type': '/qorechain.pqc.v1.PQCHybridSignature', algorithm_id: 1, pqc_signature: Buffer.alloc(4627).toString('base64') },
    ] } },
  };
}
