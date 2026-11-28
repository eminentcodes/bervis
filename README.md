# Bervis

Send a client a Bervis invoice link. They pay you directly through QoreX on Diana testnet, and either of you can verify the receipt.

The [project plan](projectplan.md) covers the Quantum Pass requirements. The [invoice registry](contracts/InvoiceRegistry.sol) records revision fingerprints, not payments.

## Run Locally

Use Node.js 22 or later. Run these commands from the repository root:

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. The Next.js routes are `/` for the landing page, `/app` for invoices, and `/docs` for the operator guide. New browsers start empty. Drafts, file checks and receipt verification work without a wallet. Signing requires QoreX Native on Diana. No seeded accounts, invoices, balances or receipts are included.

## Try With QoreX

The app detects QoreX before asking to connect. If detection fails, open Connect QoreX to see the state and the exact site to allow in your extension settings. `localhost` and `127.0.0.1` are different sites. A different EVM wallet cannot sign the Native transaction. To repeat the real-extension discovery check in an isolated Chromium profile, run `node scripts/check-store-extension.mjs <unpacked-QoreX-runtime-directory>` against the running app. This test only observes the extension and its authorization UI; it does not create a wallet or sign a transaction.

**Direct payment.** Create an invoice with a title, an amount and your payout address. No client address or PDF is required. Optionally reference a deliverable by its local fingerprint. The client opens the link, connects their funded Native account and pays. Use the updated receipt link to verify the transfer from another device. The memo is `qp:v1:open:<invoice digest>`. Older direct links keep their original memo, digest and assigned payer. New links accept the wallet that signs at checkout. Old team links are rejected, never converted to payable invoices. The previous local storage key is left untouched.

A submitted payment immediately shows its transaction ID. The invoice changes to Paid only after Diana returns a matching successful transfer, revision memo, classical signature, ML-DSA-87 extension and verification event. The receipt shows the block and any timestamp Diana supplies. Share the updated receipt link with the sender. If readback fails, retry verification or recover the payment by ID without sending again.

## Checks and Deployment

```powershell
npm.cmd test
npm.cmd run build
```

Run `npm.cmd start` after building. In a second terminal run `npm.cmd run check:browser` to exercise the landing, invoice, documentation and deployment pages, including mobile navigation, invoice creation and the missing-wallet state. Set `SMOKE_URL` if using a different port and `BROWSER_PATH` if Chromium is outside the default Playwright cache. Test fixtures stay in the test suite. These checks never send funds or stand in for signing with a real extension.

The app started from `create-qorechain-dapp@0.14.0` (`fullstack-web`, Diana) and now runs on the Next.js App Router. It uses the host's [QoreX Native signing path](https://github.com/qorechain/build-before-qday/tree/main/workshop-1/03-hybrid-inspector). Same-origin route handlers read `/api/network`, `/api/network?address=<qor1 address>` and `/api/tx/<hash>` from the public Diana LCD. They require outbound HTTPS to `api-testnet.qore.host`, not a secret or a backend wallet. Network failure is shown as unavailable rather than as a zero balance or a successful payment.

To host: use the repository root (`.`), the Next.js preset, Node 22, `npm ci` and `npm run build`. Serve over HTTPS. Static export alone cannot serve the API routes. After publishing, check `/api/network` for `qorechain-diana`, connect the funded client wallet in QoreX and pay a project invoice. Keep the receipt link and transaction ID as submission evidence.

This build isn't deployed publicly and doesn't yet have its own funded Diana transaction receipts. Confirm the organizer's deployment requirement before submitting. The app doesn't hold funds, establish wallet owners' identities, or prevent transfers outside its own checkout. Invoice details are visible to anyone with the link. Local records are not a shared accounting database: pass along the most recent proof link, and confirm whether the client has already paid before sending from a different browser.

## Deploy the invoice registry on Diana

The Next.js site is hosted on a web server. `contracts/InvoiceRegistry.sol` is deployed separately on Diana EVM, chain ID 9800. It records the first block in which a wallet published an invoice revision fingerprint. It does not hold funds, establish who owns a document, or replace the Native hybrid-signed payment.

1. Build and run the app, then open `/deploy` in the browser where QoreX is installed. Use a testnet-funded EVM account with a registered ML-DSA-87 key. If QoreX asks for an EVM authorization window, approve it on Diana. See the [official contract workshop](https://github.com/qorechain/build-before-qday/tree/main/workshop-1/01-qday-counter).
2. Select **Deploy with QoreX** and confirm the contract creation. If the wallet returns an ID before Diana indexes it, keep that ID and select **Verify deployment**. Do not submit another creation just because verification is pending.
3. The verifier queries the public Diana RPC independently and checks that the transaction and successful creation receipt agree on the transaction ID, deployer, block number and block hash, then compares creation and current runtime bytecode. Keep the resulting `/deploy?tx=0x…` link and JSON evidence. Set `NEXT_PUBLIC_DIANA_REGISTRY_DEPLOY_TX` to that public transaction hash when building the hosted app so other browsers see the same deployment. No private key belongs in this app.
4. To exercise the deployed contract, use a real invoice share link on the verified deployment page and select **Record with QoreX**. The contract stores only the fingerprint under the publisher’s address. For the Quantum Pass payment evidence, separately pay the invoice from a funded Native wallet and save the verified receipt.

`npm run registry:compile` rebuilds the pinned artifact. `node scripts/registry-preflight.mjs` runs a read-only `eth_call` with the creation code and compares its result with the compiled runtime. Simulation is not deployment.

## Registry review (November 28, 2026)

`npm test` first recompiles the Solidity source and checks it against the artifact used by the deployment page. The contract tests then execute that bytecode in a local EVM. They check the first recorded block, the event's publisher and fingerprint, distinct revisions and independent publishers. They also check that empty or duplicate records revert without emitting evidence and that ordinary transfers and value-bearing calls revert.

The public Diana EVM returned the expected 428-byte runtime in a read-only simulation at block 10918931. The registry has no administrator, external calls or upgrade path. A record says only that a given wallet published that fingerprint by that block. It cannot prove who did the work, who owns the invoice or whether a payment cleared. Deployment verification trusts Diana's public RPC. These checks are not an independent audit or a wallet-signed deployment receipt.
