# Bervis

Send a client a Bervis invoice link. They pay you directly through QoreX on Diana testnet, and either of you can verify the receipt.

The [project plan](projectplan.md) covers the Quantum Pass requirements. The [invoice contract](contracts/BervisInvoices.sol) supports existing EVM invoice links. New invoices use native QoreX transfers.

## Run Locally

Use Node.js 22 or later. Run these commands from the repository root:

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. The Next.js routes are `/` for the landing page, `/app` for invoices, and `/docs` for the operator guide. New browsers start empty. Drafts, file checks and receipt verification work without a wallet. New invoices use your native QoreX account on Diana (`qor1…`). No Ethereum account or ETH is needed. No seeded accounts, invoices, balances or receipts are included.

## Try With QoreX

Choose **New invoice**, enter a title and amount, then select **Create invoice**. QoreX signs a 1 uqor self-transfer plus the network fee from your native Diana account. Its memo binds the invoice terms to that transaction. Once Bervis verifies it, share the invoice link. The client pays your `qor1…` address directly in test QOR. After payment, the client shares the updated receipt link so you can verify the payment ID and hybrid signatures without a wallet.

Native transfers do not call the Solidity contract or prevent a second payment from a different browser. If a transaction was submitted, verify its ID instead of sending again. Older EVM invoices keep their original contract links, one-time settlement checks and receipt format. Do not create or pay a replacement just to switch account types.

## Invoice links

In **Share invoice**, choose **Create short link**. A URL like `/i/<random-token>` points to one signed revision; anyone with it can view the terms. Bervis checks the issuer transaction on Diana before saving the terms on this server. When a client pays through the short link and the app verifies and saves the payment, reopening the same link shows the receipt. If the client paid from a portable link, use **Share receipt → Get receipt link** to attach the verified payment. A missing receipt never means it is safe to send again.

Short links use Node 22.13+ and SQLite. On a single persistent host they live in `.bervis/shared.sqlite` by default. Set `BERVIS_SHARE_DB` to an absolute path on a persistent volume in production, and back it up. Do not deploy this store on an ephemeral or unshared filesystem; on serverless hosts use portable links until a shared durable database is configured. A localhost URL works only on the computer running Bervis. For other people to open a short link, create it on the public HTTPS deployment. Portable links still carry their terms in the fragment without publishing them to the short-link store.

## Checks and Deployment

```powershell
npm.cmd test
npm.cmd run build
```

Run `npm.cmd start` after building. In a second terminal run `npm.cmd run check:browser` to exercise the landing, invoice, documentation and deployment pages, including mobile navigation, invoice creation and the missing-wallet state. Set `SMOKE_URL` if using a different port and `BROWSER_PATH` if Chromium is outside the default Playwright cache. Test fixtures stay in the test suite. These checks never send funds or stand in for signing with a real extension.

The app started from `create-qorechain-dapp@0.14.0` (`fullstack-web`, Diana) and now runs on the Next.js App Router. The CLI is pinned as a development dependency. To reproduce the starter for comparison, run `npm run scaffold:qorechain -- .cache/qorechain-reference` after `npm ci`. Use a new or empty directory. This generates the Vite template separately without overwriting Bervis or installing the template’s dependencies.

Bervis uses the host's [QoreX Native signing path](https://github.com/qorechain/build-before-qday/tree/main/workshop-1/03-hybrid-inspector). Same-origin route handlers read `/api/network`, `/api/network?address=<qor1 address>` and `/api/tx/<hash>` from the public Diana LCD. They require outbound HTTPS to `api-testnet.qore.host`, not a secret or a backend wallet. Network failure is shown as unavailable rather than as a zero balance or a successful payment.

To host: use the repository root (`.`), the Next.js preset, Node 22, `npm ci` and `npm run build`. Serve over HTTPS. Static export alone cannot serve the API routes. After publishing, check `/api/network` for `qorechain-diana`, connect the funded client wallet in QoreX and pay a project invoice. Keep the receipt link and transaction ID as submission evidence.

The frontend runs locally; the settlement contract and Native payment evidence are live on Diana. Confirm the organizer's deployment requirement before submitting. The app doesn't hold funds, establish wallet owners' identities, or prevent transfers outside its own checkout. Invoice details are visible to anyone with the link. Local records are not a shared accounting database: pass along the most recent proof link, and confirm whether the client has already paid before sending from a different browser.

## Verified Diana deployment

Contract `0xe7dec1977fa8f97883383153925ea15fb5f33255` in block `10941208`; transaction `0xffff40228a84b946334581e3d84156090798cef25cb544cbd598113a64b82eb8`. `/deploy` verifies this public deployment by default. Existing `/app/contract#bill=…` links can read settlement from another browser. **New invoice** opens the native editor at `/app?panel=new`.

## Deploy the invoice contract on Diana

`/deploy` prepares the compiled `BervisInvoices` contract for QoreX on Diana EVM (9800). The deployer registers its PQC key and opens an EVM authorization window if required. After submission, keep the transaction ID and select **Verify deployment** rather than submitting again. The verifier compares both creation and runtime bytecode. `NEXT_PUBLIC_DIANA_INVOICES_DEPLOY_TX` selects a public deployment by transaction hash at build time. `node scripts/registry-preflight.mjs --ledger` simulates creation without sending funds.

The key is the issuer address plus the invoice ID. `issue` opens the first revision. `revise` and `cancel` require the issuer and current open revision. `pay` requires the exact digest, revision, and amount in EVM base units, forwards payment to the issuer, and records the payer and block in one transaction. A failed payout rolls everything back. Native receipts are not migrated. An EVM authorization window is not proof of two signatures on each EVM transaction.

## Registry review (November 28, 2026)

`npm test` first recompiles the Solidity source and checks it against the artifact used by the deployment page. The contract tests then execute that bytecode in a local EVM. They check the first recorded block, the event's publisher and fingerprint, distinct revisions and independent publishers. They also check that empty or duplicate records revert without emitting evidence and that ordinary transfers and value-bearing calls revert.

The public Diana EVM returned the expected 428-byte runtime in a read-only simulation at block 10918931. The registry has no administrator, external calls or upgrade path. A record says only that a given wallet published that fingerprint by that block. It cannot prove who did the work, who owns the invoice or whether a payment cleared. Deployment verification trusts Diana's public RPC. These checks are not an independent audit or a wallet-signed deployment receipt.

### If Diana cannot be reached

Open the same draft or invoice and select **Check Diana**. This only reads; it never signs or pays. If QoreX shows a submitted transaction, keep its hash and do not repeat it. A timeout means the status is unknown, not unpaid. The server reads the chain ID, the deployed bytecode, and the invoice state at a pinned block. On a transport outage Bervis can repeat those same public reads through QoreX without requesting accounts. If both readers fail, checkout stops. For deployments with another trusted Diana EVM HTTPS endpoint, set the server-only `DIANA_EVM_RPC_URL`. Do not put credentials in the client or use a different network.

## License

Bervis is licensed under the [MIT License](LICENSE).
