import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONTRACT, DEPLOY_TX } from '../src/contract-invoice.ts';
import { formatQor, invoiceDigest, invoiceRef, issuerTransfer, parseBundle, paymentTerms, shareUrl } from '../src/protocol.ts';
import { verifyIssuance, verifyReceipt } from '../src/receipts.ts';
import { attestDeployment } from '../src/registry.ts';

const design = parseBundle({
  invoice: { id: 'a4eb062b5a3ff4ef5c7b5e44507fafc8', revision: 1, title: 'Design', amount: '1000000', mode: 'signed', payee: 'qor1ln3dxqf22c0yxwh6qnrsrvt5rvw0vrjztvre8p' },
  issuance: '6701C517F984F3F65A49AD68F7B862500F84E5A33BD546600BFEC17E969EE814',
  payment: '36EC1C82653812217AA58C6338339E9329166C740315C3C9EACFA7727EF775AD',
});
const lcd = 'https://api-testnet.qore.host';
const evm = 'https://evm-testnet.qore.host';

async function readJson(url, options) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`${new URL(url).host} returned HTTP ${response.status}`);
  return response.json();
}

async function paymentProof() {
  const { invoice, issuance, payment } = design;
  const [issuerTx, payerTx, digest] = await Promise.all([
    readJson(`${lcd}/cosmos/tx/v1beta1/txs/${issuance}`),
    readJson(`${lcd}/cosmos/tx/v1beta1/txs/${payment}`),
    invoiceDigest(invoice),
  ]);
  const issued = verifyIssuance(issuerTx, issuance, issuerTransfer(invoice, digest));
  const paid = verifyReceipt(payerTx, payment, paymentTerms(invoice, digest, issuance));
  assert.ok(BigInt(paid.height) >= BigInt(issued.height), 'The payment predates the invoice.');
  const revised = { ...invoice, revision: invoice.revision + 1 };
  const revisedDigest = await invoiceDigest(revised);
  assert.throws(() => verifyReceipt(payerTx, payment, paymentTerms(revised, revisedDigest, issuance)), /not signed for this invoice revision/);
  console.log(`${invoiceRef(invoice)} revision ${invoice.revision}: ${formatQor(invoice.amount)} test QOR`);
  console.log(`Issuer: ${issued.hash} (block ${issued.height})`);
  console.log(`Payment: ${paid.hash} (block ${paid.height})`);
  console.log('Both hybrid verdicts verified. The same payment does not verify for revision 2.');
}

async function deploymentProof() {
  const artifact = JSON.parse(readFileSync(new URL('../src/generated/bervis-invoices.json', import.meta.url), 'utf8'));
  const proof = await attestDeployment(async (method, params) => {
    const response = await readJson(evm, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    if (response.error || !Object.hasOwn(response, 'result')) throw new Error(`Diana rejected ${method}.`);
    return response.result;
  }, DEPLOY_TX, artifact);
  assert.equal(proof?.address.toLowerCase(), CONTRACT);
  console.log(`Diana EVM ${proof.chainId}: ${proof.address} (block ${proof.block})`);
  console.log(`Creation input and deployed runtime match the artifact: ${proof.transaction}`);
}

try {
  const [mode, origin, ...extra] = process.argv.slice(2);
  if (!mode) await paymentProof();
  else if (mode === '--deployment' && !origin) await deploymentProof();
  else if (mode === '--receipt-url' && !extra.length) {
    const receipt = new URL('/receipt', origin ?? 'http://localhost:3000');
    if (!['http:', 'https:'].includes(receipt.protocol) || receipt.username || receipt.password) throw new Error('Use an HTTP(S) app origin without credentials.');
    console.log(shareUrl(design, receipt.href));
  } else throw new Error('Use no arguments, --deployment, or --receipt-url [app origin].');
} catch (error) {
  console.error(`Evidence check failed: ${error.message}`);
  process.exitCode = 1;
}
