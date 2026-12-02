> **Judging Bervis?** Open [JUDGE.md](JUDGE.md) first. It lists what to try and the Diana transaction or command behind each claim.

<div align="center">

<img src="app/icon.svg" alt="Bervis" width="104" height="104">

# Bervis

### Crypto invoicing with post-quantum signatures on every payment.

Bervis gives clients one link to check the invoice, pay it in QoreX, and open the receipt. The issuer signs the terms. The client signs a transfer that names those terms, so the receipt shows not just where the QOR went, but which invoice it paid.

[![Quantum Pass entry](https://img.shields.io/badge/Build%20Before%20Q--Day-Quantum%20Pass-EA612E?style=for-the-badge)](https://build.qorechain.io/p/bervis)
![Network](https://img.shields.io/badge/QoreChain-Diana%20testnet-28211F?style=for-the-badge)
![Signatures](https://img.shields.io/badge/Native%20payments-ML--DSA--87-EA612E?style=for-the-badge)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs)
[![License](https://img.shields.io/badge/License-MIT-28211F?style=for-the-badge)](LICENSE)

### Start here

| Open | What you'll find |
| --- | --- |
| **[Open Bervis](https://bervis.vercel.app/)** | Use the live app on QoreChain's Diana testnet. |
| **[Watch the demo](https://youtu.be/TwZ51eNtSDQ)** | Create an invoice, pay it in QoreX, and verify the receipt. |
| **[Hackathon entry](https://build.qorechain.io/p/bervis)** | Bervis's **Quantum Pass** submission for Build Before Q-Day. |
| **[Judge's guide](JUDGE.md)** | What to open, what to try, and the evidence for each requirement. |
| **[On-chain proofs](PROOFS.md)** | The signed Design invoice, its payment and the separate EVM deployment. |
| **[Run the app](#run-locally)** | Open Bervis locally against Diana testnet. |
| **[Verified payment](#receipts-check-them-yourself)** | Trace a 1 test QOR transfer to the bill it paid. |

<img src="docs/readme/landing.png" alt="Bervis landing page showing invoice sharing, QoreX payment and receipt verification" width="860">

</div>

---

## Table of contents

| Product | Proof and code |
| --- | --- |
| [The problem](#the-problem) | [Security model](#security-model) |
| [What it does](#what-it-does) | [Receipts: check them yourself](#receipts-check-them-yourself) |
| [How it meets the category](#how-it-meets-the-category) | [Verify it yourself](#verify-it-yourself) |
| [How it works](#how-it-works) · [Architecture](#architecture) | [Testnet addresses](#testnet-addresses) |
| [States of an invoice](#states-of-an-invoice) | [Tech stack](#tech-stack-what-is-used-where) |
| [QoreChain technology](#qorechain-technology) | [API reference](#api-reference) · [Repository](#repository) |
| [Try it](#try-it) · [What is simulated on testnet](#what-is-simulated-on-testnet) | [Run locally](#run-locally) |
| [What's next](#whats-next) | [Credits](#credits) · [Team](#team) · [License](#license) |

---

## The problem

Say a designer sends a client an invoice for a finished job. The client opens the link, checks the title and total, and pays. If someone replaced the receiving address in transit, the transfer can succeed on chain and the designer still gets nothing. The [FBI's business email compromise advisory](https://www.ic3.gov/PSA/2024/PSA240911) documents the broader fraud pattern: criminals interfere with legitimate payment requests to divert funds. That's a present-day problem, not a recorded quantum attack.

Even when the money reaches the right wallet, an ordinary transfer doesn't tell you **which bill it paid**. Suppose a client owes the same person two invoices for the same amount. The sender, recipient and amount can all match without showing which invoice the client approved. A screenshot marked “paid” doesn't settle it.

On a classical-only chain, there's a separate risk. A quantum computer capable of breaking secp256k1 could recover a signing key from its public key. If the chain accepts that key alone, a forged transaction could pass for the seller's approval of new terms or the client's authorization to pay. Hashing the invoice doesn't solve that: the hash identifies the bill; it doesn't tell you who approved it. NIST's [ML-DSA standard](https://doi.org/10.6028/NIST.FIPS.204) addresses the signature side of that risk.

Bervis checks the bill and its payment together:

1. **Check the bill before paying.** Checkout compares the shared amount and payout address with the issuer's signed commitment.
2. **Tie the transfer to the bill.** The payment memo includes the invoice digest and the issuer's transaction hash. A transfer for one revision won't clear another, even if the amount is identical.
3. **Require hybrid signing.** Bervis checks Diana's verdict for both native transactions. A classical signature on its own isn't enough.
4. **Keep the proof with the invoice.** The same short link opens a receipt that names the paid revision and links to both transactions.

---

## What it does

| Feature | What the user can do |
| --- | --- |
| **Create an invoice** | Enter a title and amount. QoreX opens on creation to sign the terms with the receiving wallet. No client wallet address needed. |
| **Share one short link** | Send `/i/<token>` once the issuer transaction verifies. The client can paste it into Bervis to open checkout in the same tab. |
| **Pay in QoreX** | Review the verified terms and approve a native QOR transfer. Opening or pasting a link never sends funds. |
| **Recover a submitted payment** | Recheck the same transaction ID if Diana hasn't indexed it. After verification, payment history in the browser keeps the explorer and receipt links. |
| **Read a payment receipt** | Open the original link after it updates, or print the receipt. Reviewing the two transactions doesn't require a wallet. |

---

## How it meets the category

| Quantum Pass requirement | In Bervis | Check it |
| --- | --- | --- |
| **Use `create-qorechain-dapp`** | The root manifest pins the CLI at `0.14.0` and records the `fullstack-web` Diana scaffold command. The starter's SDK balance lookup now runs in a Next.js route. | [`package.json`](package.json), [`app/api/network/route.ts`](app/api/network/route.ts) |
| **Connect QoreX** | Connects a native `qor1…` account and requests signing when users create or pay invoices. | [`src/wallet.ts`](src/wallet.ts), [Try it](#try-it) |
| **Deploy on testnet** | `BervisInvoices` is deployed on Diana EVM for older contract invoices. New native invoices don't call it. | [Deployment transaction][contract-deployment], [bytecode check](#verify-it-yourself) |
| **Complete a hybrid-signed transaction** | The Design invoice has a hybrid-signed issuer commitment and a matching hybrid-signed payment. | [Both Diana records](#receipts-check-them-yourself) |

---

## How it works

1. Bervis normalizes the terms and computes a SHA-256 digest covering the chain, invoice ID, revision, title, payout address, amount and optional file fingerprint.
2. The issuer approves a `1 uqor` self-transfer in QoreX. It's `0.000001` test QOR, sent back to the issuer. Only the fee leaves the account; this isn't a client payment.
3. Bervis compares the signed memo with the invoice. The server repeats this check before saving the short link.
4. The payer approves a transfer directly to the issuer. Its memo carries the same digest and the issuer transaction ID.
5. Bervis confirms both transactions and saves the verified payment ID. The original short link now opens the receipt.

### Architecture

```mermaid
flowchart TB
    Issuer([Issuer]) --> UI
    Reader([Payer or receipt reader]) --> UI
    subgraph Browser
        UI["Next.js: invoices, checkout, receipts"]
        Local["Browser storage: drafts and payment history"]
        Wallet["QoreX Native: issuer and payer accounts"]
        UI <--> Local
        UI -->|User approves signing| Wallet
    end

    subgraph Server["Next.js server"]
        NativeAPI["Network, transaction and share routes"]
        Store["Short links: SQLite or Neon Postgres"]
        LegacyAPI["Contract invoice and deployment routes"]
        NativeAPI <--> Store
    end

    UI -->|Read or publish invoice evidence| NativeAPI
    subgraph Chain["QoreChain Diana testnet"]
        Native["Native: transfers, memos and hybrid verification"]
        EVM["EVM: BervisInvoices contract"]
    end
    Wallet -->|Sign and broadcast| Native
    NativeAPI -->|Read blocks, balances and transactions| Native
    UI -.->|Older EVM invoices and deployment proof| LegacyAPI
    LegacyAPI -->|Read contract state and bytecode| EVM
```

QoreX signs and broadcasts. The server handles reads and short links; it can't sign or send a payment on the user's behalf. On the native path, Diana records the commitments and transfers, while the short-link database maps a token to the invoice terms and transaction hashes. If you have the full receipt bundle, you can check it without the database.

### One invoice, step by step

[`src/protocol.ts`](src/protocol.ts) normalizes the invoice terms and hashes them with SHA-256. The digest covers the invoice ID, revision, title, payout address, amount and optional file fingerprint. Bervis doesn't upload the file. [`src/wallet.ts`](src/wallet.ts) sends each native signing and broadcast request to QoreX.

```mermaid
sequenceDiagram
    autonumber
    actor Issuer
    actor Payer
    participant App as Bervis
    participant Wallet as QoreX
    participant Chain as Diana Native

    Issuer->>App: Create invoice
    App->>Wallet: Request self-transfer with invoice digest in memo
    Issuer->>Wallet: Approve
    Wallet->>Chain: Broadcast hybrid-signed issuer transaction
    App->>Chain: Check committed issuer transaction
    App-->>Issuer: Return short link after verified terms are saved
    Issuer-->>Payer: Share the link
    Payer->>App: Open checkout
    App->>Chain: Check the linked terms against the issuer transaction
    Payer->>App: Select Pay in QoreX
    App->>Wallet: Request transfer with digest and issuer hash in memo
    Payer->>Wallet: Approve
    Wallet->>Chain: Broadcast hybrid-signed payment
    App->>Chain: Check payment and hybrid verdict
    App-->>Payer: Show receipt after both transactions verify
    Note over App: The short link opens the receipt once the payment hash is saved
```

| Action | Memo |
| --- | --- |
| Issue invoice | `bervis:issue:v1:<invoice-digest>` |
| Pay invoice | `bervis:pay:v1:<invoice-digest>:<issuer-tx-hash>` |

[`src/receipts.ts`](src/receipts.ts) reads both transactions through the app's Diana endpoint. It checks that the chain committed each transaction successfully, the transfer matches the expected recipient and amount, and the memo matches the invoice. It also checks for the classical signature, the `ML-DSA-87` signature extension and Diana's `pqc_hybrid_verify` event for the signer. Bervis reads the network's verdict; it doesn't run its own consensus or signature verifier.

The server repeats the check before it publishes or updates a short link. The token stays the same when the server adds a verified payment hash. The receipt reads the chain again instead of treating the database row as proof.

## States of an invoice

Draft, signed, ready to pay, submitted, paid. These are app states, not native contract storage. If Diana has not indexed a submitted transfer, check its hash instead of paying again.

---

## QoreChain technology

| Technology | Where Bervis uses it |
| --- | --- |
| Use `create-qorechain-dapp` | The root [`package.json`](package.json) pins `0.14.0` and records the `fullstack-web` Diana scaffold command. Bervis runs on Next.js; the starter's `@qorechain/sdk` balance lookup now runs in [`/api/network`](app/api/network/route.ts). |
| QoreX Native | [`src/wallet.ts`](src/wallet.ts) uses `@qorechain/qorex-types` to connect the account, then sign and broadcast the issuer and payer transfers. |
| Native hybrid verification | [`src/receipts.ts`](src/receipts.ts) requires the classical signature, the ML-DSA-87 extension and Diana's `pqc_hybrid_verify` verdict for the signer. |
| Diana EVM | [`BervisInvoices.sol`](contracts/BervisInvoices.sol) settles older EVM invoices. [Check the deployment](#verify-it-yourself). |

To regenerate the original scaffold, run `npm run scaffold:qorechain -- .cache/starter-reference` after `npm ci`. Choose a new or empty destination. This doesn't replace the Next.js app or install a second set of dependencies.

---

## Security model

### What stops each mismatch

| Case | What Bervis can establish | What it can't establish |
| --- | --- | --- |
| Amount or payout address changes | The changed terms produce a different digest; checkout won't accept them with the original issuer transaction. | A valid signed invoice from a different wallet still needs a human check: is this the vendor you intended to pay? |
| Same amount, different invoice revision | A payment won't verify if its signed memo names different terms or a different issuer transaction. | The native lane doesn't revoke previous revisions or stop a wallet from sending a second transfer. The EVM contract has its own settlement rules. |
| Classical signature alone | The native verifier requires evidence of `ML-DSA-87` and a verified hybrid event from Diana as well as the classical signature. | Bervis trusts Diana's read API. It doesn't independently verify consensus, protect a stolen wallet seed, or guarantee future security. |
| Diana is unavailable | The app can retain the submitted transaction ID and check it again when the node responds. | A timeout doesn't prove the payment failed. Don't send it again just because verification is pending. |
| Someone forwards a receipt | Anyone with the link can compare the invoice and payment against Diana. | Hybrid signatures don't encrypt invoice terms or prove that work was delivered. Don't include confidential details in a shared invoice. |

---

## Receipts: check them yourself

### One paid invoice, from start to finish

The **Design** invoice, `INV-A4EB06` revision 1, settled for **1 test QOR** on November 29, 2026 (UTC). These are real Diana transactions, not browser fixtures.

| Diana transaction | Block | What to look for |
| --- | ---: | --- |
| [Issuer commitment][design-issue] | `10993297` | A `1 uqor` self-transfer and the signed invoice digest in the memo. |
| [Client payment][design-payment] | `10993504` | A `1000000 uqor` transfer to the issuer. Its memo includes the same digest and the issuer transaction hash. |

Open either record and look for `pqc_hybrid_verify` with `status: verified`. To see the full receipt, [run Bervis locally](#run-locally) and open the [paid Design receipt][design-receipt]. This link carries a public testnet record, doesn't need a database row and won't ask you to pay again.

![Bervis receipt for Design, revision 1: 1 test QOR, a Verified stamp, and both Diana transaction hashes](docs/readme/design-receipt.png)

### Checks that should fail

| Check | Expected result | Evidence |
| --- | --- | --- |
| Apply the real Design payment to revision 2, with the same amount. | Memo mismatch. | Read-only verifier below. This does not send a new transaction. |
| Change the signed terms or attach a different payment. | Receipt verification fails. | [Receipt tests](test/certificate.test.mjs) |
| Remove hybrid evidence. | No verified receipt. | [Protocol tests](test/protocol.test.mjs) |
| Pay an older EVM invoice twice, or reject its payout. | Contract reverts. | [Local EVM tests](test/invoice-contract.test.mjs) |

---

## Verify it yourself

**1. Check the signed terms and payment.** Run the same verifier Bervis uses, against the live Diana records. The original revision passes; revision 2 fails the memo check.

```sh
node --experimental-strip-types scripts/verify-evidence.mjs
```

**2. Check the deployed contract.** Compare the EVM creation input and runtime bytecode with the repository artifact. Or open the contract page in Bervis for the same check.

```sh
node --experimental-strip-types scripts/verify-evidence.mjs --deployment
```

**3. Open the real receipt.** Start Bervis locally, then open the [paid Design receipt][design-receipt]. Use the [receipt URL command](PROOFS.md#open-the-receipt) for a different port. No wallet or short-link database is needed.

See [PROOFS.md](PROOFS.md) for the full hashes, block numbers and invoice digest.

---

## Testnet addresses

| Account | Lane | Address |
| --- | --- | --- |
| Design issuer and payout wallet | Diana Native | `qor1ln3dxqf22c0yxwh6qnrsrvt5rvw0vrjztvre8p` |
| Design payer | Diana Native | `qor1k8h0ra2m9p0u83ek3kfwhnt85vfy02qjq3kmhf` |
| BervisInvoices contract | Diana EVM, 9800 | `0xe7dec1977fa8f97883383153925ea15fb5f33255` |

[`BervisInvoices`](contracts/BervisInvoices.sol) runs on Diana EVM (chain ID `9800`) at `0xe7dec1977fa8f97883383153925ea15fb5f33255`. The [deployment transaction][contract-deployment] landed in block `10941208`. Open `/contract` to compare the creation transaction and runtime bytecode against the compiled source without connecting QoreX.

The contract settles older EVM invoices. It requires the open revision, the exact amount and the matching digest. It forwards payment to the issuer and records the payer and block. A failed payout reverts the transaction. This is separate from the native flow above; an EVM authorization window isn't evidence that every EVM transfer carries two signatures.

---

## Try it

Use two funded QoreX Native accounts, one to issue and one to pay. Get test QOR from the [Diana faucet](https://dashboard.qorechain.io/faucet). You don't need ETH or an EVM account.

1. Open the app, connect the issuer's QoreX account and choose **New invoice**. Enter a title and amount, then approve the signing request.
2. After Diana verifies it, choose **Share invoice → Create short link**.
3. Switch to the payer's account. Paste the link into **Overview → Pay an invoice**, check the amount and recipient, and select **Pay in QoreX**.
4. Once it verifies, reopen the original link to see the receipt. The **Payments** screen keeps the explorer and receipt links in the browser that checked the transfer.

The [judge's guide](JUDGE.md) has a shorter wallet-free walkthrough. Don't pay the Design invoice again.

---

## What is simulated on testnet

The Design invoice, payment and contract deployment are real Diana records, not fixtures. They use test tokens, not mainnet money. The automated browser suite uses a simulated wallet and transaction responses so it can check the UI without sending funds. The revision mismatch is a local check on a real response, not another on-chain payment.

---

## Tech stack: what is used where

| Layer | Technology | Code |
| --- | --- | --- |
| Web and API | Next.js 16, React and TypeScript | [app](app) |
| Native wallet and chain reads | QoreX integrations, QoreChain SDK and Diana REST | [src/wallet.ts](src/wallet.ts), [src/diana-server.ts](src/diana-server.ts) |
| Evidence | SHA-256, signed memos and Diana hybrid verification | [src/protocol.ts](src/protocol.ts), [src/receipts.ts](src/receipts.ts) |
| Short links | Node SQLite locally or Neon Postgres | [src/share-store.ts](src/share-store.ts), [db/share-links.sql](db/share-links.sql) |
| Older EVM settlement | Solidity 0.8.28 and Diana EVM | [contracts](contracts) |
| Test suite | Node test runner, EthereumJS EVM and Chromium | [test](test), [scripts/browser-check.mjs](scripts/browser-check.mjs) |

---

## API reference

These are Bervis routes, not wallet endpoints. None of them signs or broadcasts transactions.

| Route | Input and result |
| --- | --- |
| `GET /api/network` | Optionally pass `address=qor1…`. Returns Diana's chain ID, latest height and, when requested, the native balance in `uqor`. |
| `GET /api/tx/:hash` | Pass a 64-character native transaction hash. Returns the Diana transaction record, `404` if the node can't find it, or `502` if the read fails. |
| `POST /api/share` | Send JSON with `invoice`, `issuance` and an optional `payment` hash. Returns a path like `/i/<token>` only after checking the record against Diana. A mismatch returns `422`; a read or storage failure returns `503`. |
| `GET /api/share?token=…` | Returns the stored invoice bundle and proof hashes, or `404` for an unknown token. An unpaid `/i/<token>` link redirects to checkout at `/pay/<token>`; once the payment hash is saved, it opens the receipt instead. |
| `GET /api/deployment/:hash` | Pass an EVM deployment transaction hash with `0x` prefix. Checks the creation input and deployed runtime against the committed artifact; `202` means the proof is pending. |
| `GET /api/contract-invoice` | Pass `issuer`, `id` and optionally `tx` to read a verified snapshot for an older EVM invoice. Native checkout doesn't use this route. |

---

## Repository

| Path | What's in it |
| --- | --- |
| [`app/`](app) | Next.js pages and API routes for checkout, receipts and Diana reads. |
| [`src/`](src) | QoreX integration, invoice format, verification and browser state. |
| [`contracts/`](contracts) | Solidity invoice settlement and the earlier digest registry. |
| [`db/`](db) | Postgres schema for short links. |
| [`test/`](test) and [`scripts/`](scripts) | Transaction checks, compiled-contract tests and browser checks. |

The [project plan](projectplan.md) records the scope and trade-offs. The [in-app documentation](app/docs/page.tsx) covers setup, signing and recovery.

---

## Run locally

Use Node.js **22.x**. From the repository root:

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. `/app` opens Bervis, `/docs` explains the wallet and payment flow, and `/contract` checks the testnet deployment. Local short links use `.bervis/shared.sqlite` unless you set `BERVIS_SHARE_DB` or `DATABASE_URL`. You don't need a database account or an RPC key for local development.

```sh
npm test
npm run build
npm start
```

With the app running, use `npm run check:browser` in another terminal. Set `SMOKE_URL` if you're using another port and `BROWSER_PATH` if Chromium isn't in the script's default Windows Playwright path. The tests cover invoice terms, receipt matching, short links and contract behavior. The browser suite uses test fixtures and never sends funds.

---

## Credits

QoreChain provides Diana, QoreX, the TypeScript SDK and the starter CLI. Bervis uses Next.js, React, Lucide, Manrope and IBM Plex Mono, plus Solidity and EthereumJS for the EVM path. See [package.json](package.json) for versions.

---

## Team

Bervis is a solo Quantum Pass entry by [@eminentcodes](https://github.com/eminentcodes).

## License

[MIT](LICENSE). The QoreChain SDK is a separate Apache-2.0 dependency.

[design-issue]: https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/6701C517F984F3F65A49AD68F7B862500F84E5A33BD546600BFEC17E969EE814
[design-payment]: https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/36EC1C82653812217AA58C6338339E9329166C740315C3C9EACFA7727EF775AD
[design-receipt]: http://localhost:3000/receipt#invoice=%7B%22invoice%22%3A%7B%22id%22%3A%22a4eb062b5a3ff4ef5c7b5e44507fafc8%22%2C%22revision%22%3A1%2C%22amount%22%3A%221000000%22%2C%22payee%22%3A%22qor1ln3dxqf22c0yxwh6qnrsrvt5rvw0vrjztvre8p%22%2C%22mode%22%3A%22signed%22%2C%22title%22%3A%22Design%22%2C%22deliverable%22%3A%22%22%2C%22fileHash%22%3A%22%22%7D%2C%22payment%22%3A%2236EC1C82653812217AA58C6338339E9329166C740315C3C9EACFA7727EF775AD%22%2C%22issuance%22%3A%226701C517F984F3F65A49AD68F7B862500F84E5A33BD546600BFEC17E969EE814%22%7D
[contract-deployment]: https://explore.qore.network/tx/0xffff40228a84b946334581e3d84156090798cef25cb544cbd598113a64b82eb8?network=testnet
