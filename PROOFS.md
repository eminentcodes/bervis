# Bervis: testnet proofs

Start with the [judge guide](JUDGE.md) for the shortest walkthrough. This page separates recorded transactions from checks you can reproduce locally.

## Live checkout tests

On December 2, 2026 (UTC), two unpaid invoices on the deployed app were paid from a disposable Diana wallet. Bervis checked the issuer commitment and matching hybrid-signed transfer, saved the payment to Neon, and served the paid record at the same short link. These were real testnet transfers, not browser fixtures. The payer signed through the QoreChain SDK rather than the QoreX browser popup.

| Invoice | Amount | Bervis receipt | Issuer transaction | Payment transaction | Payment block |
| --- | ---: | --- | --- | --- | ---: |
| ADDA | 1 test QOR | [Open receipt][adda-receipt] | [Diana record][adda-issue] | [Diana record][adda-payment] | `11168795` |
| Facebook ads | 3 test QOR | [Open receipt][facebook-receipt] | [Diana record][facebook-issue] | [Diana record][facebook-payment] | `11168803` |

Open either receipt without a wallet. It shows the amount and **Both signatures verified on Diana**. For the raw proof, check that `tx_response.code` is `0` and that `pqc_hybrid_verify` reports `status: verified`. The payment memo names the issuer transaction and repeats its invoice digest. These checks show which bill the transfer paid, not whether the work was delivered.

## Native invoice and payment

The **Design** invoice, `INV-A4EB06` revision 1, settled for **1 test QOR** on November 29, 2026 (UTC). The invoice digest was `7c4da1735ab637b3d20e4be7e66784176753214f99462dc491d0ebdc505859cf`.

| Record | Diana LCD | Block |
| --- | --- | ---: |
| Issuer commitment | [6701C517…EE814][issue] | `10993297` |
| Client payment | [36EC1C82…775AD][payment] | `10993504` |

The issuer and recipient is `qor1ln3dxqf22c0yxwh6qnrsrvt5rvw0vrjztvre8p`. The payer is `qor1k8h0ra2m9p0u83ek3kfwhnt85vfy02qjq3kmhf`.

In the raw responses, compare `tx.body.memo`. The issue memo carries the digest. The payment memo carries that same digest and the issue transaction hash. Check `tx_response.code` is `0`, then look for `pqc_hybrid_verify` with `status: verified` and the corresponding signer. [`src/receipts.ts`](src/receipts.ts) checks these fields, the transfer and the signature data; it relies on Diana's verdict rather than running consensus itself.

### Open the receipt

Open the [live Design receipt](https://bervis.vercel.app/i/KTdFmrLGyeijnla94xqF0g), or start the app with the [local setup](README.md#run-locally) and open the [local Design receipt][receipt]. The local link carries the public invoice record in its fragment, so it doesn't need a share database row. For a different local port, use:

```sh
node --experimental-strip-types scripts/verify-evidence.mjs --receipt-url http://127.0.0.1:3075
```

## Earlier testnet transactions

Each record below has a successful transaction result and a verified `pqc_hybrid_verify` event on Diana. The Logo payment matches the signed terms for the 2 test QOR invoice. The two December 1 records show issuer signing only; the EVM authorization opened a window for the separate contract deployment.

| Date (UTC) | Action | Diana record | Block |
| --- | --- | --- | ---: |
| Nov 28, 2026 | Logo: signed invoice terms | [BDDE4D60](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/BDDE4D605B0B1B23ABCCBF630FBCC5CA04AD9CE87B5B33D32D46D83AB3CF9B49) | `10934567` |
| Nov 28, 2026 | Logo: 2 test QOR payment | [8590037F](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/8590037F22A0A30E6924AD9D89804FAF6A119963D0FBA28CC79934C55DCE8664) | `10935240` |
| Nov 29, 2026 | Native authorization to open an EVM window | [AD456FBC](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/AD456FBC97EA34EBF7780D95E7A4FAAD9DFA8E64EF0F37727DBD14C2DB454912) | `10941201` |
| Dec 1, 2026 | Checkout test 1: signed invoice terms | [B944356A](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/B944356A90C5353C6351D34A2852808584E6FB4E11323411A15E0CD306F4FBDB) | `11088143` |
| Dec 1, 2026 | Checkout test 2: signed invoice terms | [003F68FB](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/003F68FB99686DD9D3CC859A209192EDCCF3E8C5772432CF72989DE7F8A36E72) | `11094897` |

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
| Open either paid short link on the live app | The link shows a verified receipt, not another payment prompt. | [ADDA][adda-receipt] or [Facebook ads][facebook-receipt] |
| Read the original terms and transfer | The exact revision verifies using the recorded transactions. | `node --experimental-strip-types scripts/verify-evidence.mjs` |
| Apply the real payment to revision 2 at the same amount | The memo no longer matches. This is a local rejection check using a real chain response, not another transaction. | Same command as above. |
| Change the invoice terms or attach a different payment | The verifier rejects the mismatch. | [`test/certificate.test.mjs`](test/certificate.test.mjs) |
| Remove hybrid evidence, or return an unsuccessful transaction | The verifier refuses to mark it verified. | [`test/protocol.test.mjs`](test/protocol.test.mjs) |
| Pay an open EVM invoice twice, or try a payout that reverts | The second payment fails, and a failed payout leaves the invoice unpaid. | [`test/invoice-contract.test.mjs`](test/invoice-contract.test.mjs), local EVM execution |

`npm test` runs the local cases without sending funds. The terminal proof commands perform read-only Diana calls. A node timeout doesn't prove a transaction failed. None of these checks proves the identity of a wallet owner, the delivery of work or the security of a wallet seed.

[issue]: https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/6701C517F984F3F65A49AD68F7B862500F84E5A33BD546600BFEC17E969EE814
[adda-receipt]: https://bervis.vercel.app/i/4miGkncB62LHn4hJDWStfw
[adda-issue]: https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/02693CCBD222B9893110D09D966F0600B7FE4C58F2D6572682111717DA27B9A5
[adda-payment]: https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/FC940721E715C6317AD1F30FAAB06EDA65FE4FDC4B027B19AEE90FF2B25D85DB
[facebook-receipt]: https://bervis.vercel.app/i/_OoqCofoK_9ptsMAPZebGA
[facebook-issue]: https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/A5E32679D0FB9DC4553C9F34F78DC34AA8A4E7C7615692390C863B50D950F96B
[facebook-payment]: https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/5583304272311CFA1BEF6FF9241159BECCFF76F23AEC248598238AFDF806DCE8
[payment]: https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/36EC1C82653812217AA58C6338339E9329166C740315C3C9EACFA7727EF775AD
[deployment]: https://explore.qore.network/tx/0xffff40228a84b946334581e3d84156090798cef25cb544cbd598113a64b82eb8?network=testnet
[receipt]: http://localhost:3000/receipt#invoice=%7B%22invoice%22%3A%7B%22id%22%3A%22a4eb062b5a3ff4ef5c7b5e44507fafc8%22%2C%22revision%22%3A1%2C%22amount%22%3A%221000000%22%2C%22payee%22%3A%22qor1ln3dxqf22c0yxwh6qnrsrvt5rvw0vrjztvre8p%22%2C%22mode%22%3A%22signed%22%2C%22title%22%3A%22Design%22%2C%22deliverable%22%3A%22%22%2C%22fileHash%22%3A%22%22%7D%2C%22payment%22%3A%2236EC1C82653812217AA58C6338339E9329166C740315C3C9EACFA7727EF775AD%22%2C%22issuance%22%3A%226701C517F984F3F65A49AD68F7B862500F84E5A33BD546600BFEC17E969EE814%22%7D
