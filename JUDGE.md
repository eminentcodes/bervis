# Bervis: judge guide

**Category:** Quantum Pass · **Network:** `qorechain-diana` · [Hackathon entry](https://build.qorechain.io/p/bervis)

Bervis checks the amount and recipient against the issuer's signed invoice before checkout. The client's payment then signs a reference to the same invoice revision. Diana verifies both the classical and post-quantum signatures on each native transaction.

## Start with the proof

No wallet, faucet or app install needed for this part. Both records are already on Diana.

| Open | What to check |
| --- | --- |
| [Signed invoice terms](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/6701C517F984F3F65A49AD68F7B862500F84E5A33BD546600BFEC17E969EE814) | At block `10993297`, the issuer sent `1 uqor` to itself. The memo starts with `bervis:issue:v1:` and contains the invoice digest. |
| [Client payment](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/36EC1C82653812217AA58C6338339E9329166C740315C3C9EACFA7727EF775AD) | At block `10993504`, a different wallet sent `1 test QOR` to the issuer. The memo carries the same digest and the issuer transaction hash. Both records include a verified `pqc_hybrid_verify` event. |
| [Testnet contract deployment](PROOFS.md#diana-evm-deployment) | `BervisInvoices` is deployed. It settles earlier EVM invoices, not the native payment above. |

## Try the app

1. Follow [Run locally](README.md#run-locally), then open the [paid Design receipt](PROOFS.md#open-the-receipt). You should see **Both signatures verified**, the amount, and links to both transactions. No QoreX connection needed to view it.
2. To try checkout, connect a funded Diana `qor1` account and create a **new** invoice. Choose **Share invoice → Create short link**. Paste it into **Overview → Pay an invoice** using a different funded `qor1` account. The checkout stays inside Bervis. Only **Pay in QoreX** starts the payment request.
3. Reopen the same link after confirmation. It should show a receipt once the link updates. Don't pay the Design invoice again.

## Try a case that should fail

```sh
node --experimental-strip-types scripts/verify-evidence.mjs
```

This reads both original transactions from Diana and runs the same verification code as Bervis. It then checks the real payment against revision 2 with the amount left unchanged. Revision 1 passes; revision 2 fails the memo check. No funds move during the check.

## What to count for Quantum Pass

| Item | Evidence |
| --- | --- |
| Starter CLI | [`package.json`](package.json) pins `create-qorechain-dapp` with the Diana scaffold command. The starter's live balance lookup runs in [`/api/network`](app/api/network/route.ts). |
| QoreX | [`src/wallet.ts`](src/wallet.ts) requests native signing and broadcast through `@qorechain/qorex-types`. Opening a receipt doesn't require an extension. |
| Testnet deployment | [Diana EVM deployment](PROOFS.md#diana-evm-deployment), with a bytecode check against the repository artifact. |
| Hybrid-signed transaction | [Diana payment evidence](PROOFS.md#native-invoice-and-payment), including the issued terms and the matching transfer. |

The signatures tie an action to a wallet, not a person. They don't encrypt invoices. Native transfers don't enforce a one-payment rule on chain; recover a previously submitted hash rather than sending again. See [proofs and limits](PROOFS.md) or return to the [README](README.md).
