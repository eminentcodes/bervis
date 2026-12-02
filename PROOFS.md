# Bervis: testnet proofs

Start with the [judge guide](JUDGE.md) for the shortest walkthrough. This page separates recorded transactions from checks you can reproduce locally.

## Native invoice and payment

The **Design** invoice, `INV-A4EB06` revision 1, settled for **1 test QOR** on November 29, 2026 (UTC). The invoice digest was `7c4da1735ab637b3d20e4be7e66784176753214f99462dc491d0ebdc505859cf`.

| Record | Diana LCD | Block |
| --- | --- | ---: |
| Issuer commitment | [6701C517…EE814][issue] | `10993297` |
| Client payment | [36EC1C82…775AD][payment] | `10993504` |

The issuer and recipient is `qor1ln3dxqf22c0yxwh6qnrsrvt5rvw0vrjztvre8p`. The payer is `qor1k8h0ra2m9p0u83ek3kfwhnt85vfy02qjq3kmhf`.

In the raw responses, compare `tx.body.memo`. The issue memo carries the digest. The payment memo carries that same digest and the issue transaction hash. Check `tx_response.code` is `0`, then look for `pqc_hybrid_verify` with `status: verified` and the corresponding signer. [`src/receipts.ts`](src/receipts.ts) checks these fields, the transfer and the signature data; it relies on Diana's verdict rather than running consensus itself.

### Open the receipt

Start the app with the [local setup](README.md#run-locally), then [open the paid Design receipt][receipt]. Its fragment carries the public invoice record, so it works without a share database row or a wallet. If you run Bervis on another port, start from the printed URL instead:

```sh
node --experimental-strip-types scripts/verify-evidence.mjs --receipt-url http://127.0.0.1:3075
```

## Diana EVM deployment

| Field | Value |
| --- | --- |
| Chain | Diana EVM, `9800` |
| Contract | `0xe7dec1977fa8f97883383153925ea15fb5f33255` |
| Deployment transaction | [`0xffff4022…2eb8`][deployment] |
| Block | `10941208` |

Open `/contract` while Bervis is running, or check from the terminal:

```sh
node --experimental-strip-types scripts/verify-evidence.mjs --deployment
```

Both paths use [`attestDeployment`](src/registry.ts) to compare the creation input and deployed runtime against the [`BervisInvoices` artifact](src/generated/bervis-invoices.json). This establishes which bytecode is deployed. It does not turn the native payment into a contract payment or establish that every EVM transaction uses hybrid signing.

## Checks you can reproduce

| Check | Expected result | Run or inspect |
| --- | --- | --- |
| Read the original terms and transfer | The exact revision verifies using the recorded transactions. | `node --experimental-strip-types scripts/verify-evidence.mjs` |
| Apply the real payment to revision 2 at the same amount | The memo no longer matches. This is a local rejection check using a real chain response, not another transaction. | Same command as above. |
| Change the invoice terms or attach a different payment | The verifier rejects the mismatch. | [`test/certificate.test.mjs`](test/certificate.test.mjs) |
| Remove hybrid evidence, or return an unsuccessful transaction | The verifier refuses to mark it verified. | [`test/protocol.test.mjs`](test/protocol.test.mjs) |
| Pay an open EVM invoice twice, or try a payout that reverts | The second payment fails, and a failed payout leaves the invoice unpaid. | [`test/invoice-contract.test.mjs`](test/invoice-contract.test.mjs), local EVM execution |

`npm test` runs the local cases without sending funds. The terminal proof commands perform read-only Diana calls. A node timeout doesn't prove a transaction failed. None of these checks proves the identity of a wallet owner, the delivery of work or the security of a wallet seed.

[issue]: https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/6701C517F984F3F65A49AD68F7B862500F84E5A33BD546600BFEC17E969EE814
[payment]: https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/36EC1C82653812217AA58C6338339E9329166C740315C3C9EACFA7727EF775AD
[deployment]: https://explore.qore.network/tx/0xffff40228a84b946334581e3d84156090798cef25cb544cbd598113a64b82eb8?network=testnet
[receipt]: http://localhost:3000/receipt#invoice=%7B%22invoice%22%3A%7B%22id%22%3A%22a4eb062b5a3ff4ef5c7b5e44507fafc8%22%2C%22revision%22%3A1%2C%22amount%22%3A%221000000%22%2C%22payee%22%3A%22qor1ln3dxqf22c0yxwh6qnrsrvt5rvw0vrjztvre8p%22%2C%22mode%22%3A%22signed%22%2C%22title%22%3A%22Design%22%2C%22deliverable%22%3A%22%22%2C%22fileHash%22%3A%22%22%7D%2C%22payment%22%3A%2236EC1C82653812217AA58C6338339E9329166C740315C3C9EACFA7727EF775AD%22%2C%22issuance%22%3A%226701C517F984F3F65A49AD68F7B862500F84E5A33BD546600BFEC17E969EE814%22%7D
