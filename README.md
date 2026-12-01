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

In **Share invoice**, choose **Create short link**. A URL like `/i/<random-token>` points to one signed revision; anyone with it can view the terms. Bervis checks the issuer transaction on Diana before saving the terms. When a client pays through the short link and the app verifies and saves the payment, the same link shows a printable receipt. To attach a payment from an older link, use **Share receipt → Create short link**. A missing receipt never means it is safe to send again.

Short links use SQLite on a local or single persistent host and Neon Postgres on Vercel. Local short links live in `.bervis/shared.sqlite` by default; `BERVIS_SHARE_DB` can point to another persistent file. Portable links carry their terms in the fragment and need no database. Create links from the public deployment to share them with other people; localhost links and SQLite rows do not migrate automatically.

## Checks and Deployment

```powershell
npm.cmd test
npm.cmd run build
```

Run `npm.cmd start` after building. In a second terminal run `npm.cmd run check:browser` to exercise the landing, invoice, documentation and deployment pages, including mobile navigation, invoice creation and the missing-wallet state. Set `SMOKE_URL` if using a different port and `BROWSER_PATH` if Chromium is outside the default Playwright cache. Test fixtures stay in the test suite. These checks never send funds or stand in for signing with a real extension.

### QoreChain starter

Bervis uses the Diana `fullstack-web` template from `create-qorechain-dapp@0.14.0` as its starting point and runs on the Next.js App Router. The starter’s SDK client and balance lookup now run in Bervis: the wallet panel calls [`/api/network`](app/api/network/route.ts), which reads the connected `qor1` account’s test QOR balance through `@qorechain/sdk@0.14.0`. Next.js handles that request on the server instead of using a Vite proxy. The starter’s tokenomics demo and Vite files are not part of the invoicing app.

To reproduce the original scaffold, run `npm run scaffold:qorechain -- .cache/starter-reference` after `npm ci`. Use a new or empty destination. This generates the Diana template without modifying Bervis or installing the template’s dependencies.

Bervis uses the host's [QoreX Native signing path](https://github.com/qorechain/build-before-qday/tree/main/workshop-1/03-hybrid-inspector). Same-origin route handlers read `/api/network`, `/api/network?address=<qor1 address>` and `/api/tx/<hash>` from the public Diana LCD. They require outbound HTTPS to `api-testnet.qore.host`, not a secret or a backend wallet. Network failure is shown as unavailable rather than as a zero balance or a successful payment.

## Deploy to Vercel

1. In Vercel, import `eminentcodes/bervis` from GitHub. Choose the **Next.js** preset, use the repository root (`.`), and select **Node.js 22.x**. Set the install command to `npm ci` and the build command to `npm run build`. Leave the output directory at its default; don't use a static export. You do not need `vercel.json` for this setup.
2. Create a Neon Postgres database through the Vercel Marketplace or in Neon. In Neon's SQL Editor, select the database and branch you will use for production, then run [`db/share-links.sql`](db/share-links.sql) once. This creates the table for short invoice links and their settled receipts.
3. In Vercel, set the server-side `DATABASE_URL` to that Neon's connection string for **Production**. If the integration already added the variable, check that it points to the branch and database in step 2. Do not use a `NEXT_PUBLIC_` prefix or set `BERVIS_SHARE_DB` on Vercel. Deploy or redeploy after saving the variable. Short links require this database on Vercel.
4. On the public HTTPS deployment, open `/api/network` and check that it reports `qorechain-diana`. Then use a funded QoreX testnet wallet to create an invoice, generate a short link, and open it from a second browser. After payment with a separate testnet wallet, verify that the original short link opens the receipt. Check the link from a signed-out browser before adding the domain to the submission.

The app uses public Diana endpoints. It does not need a private key, an RPC API key, a new contract deployment, or an Ethereum account for native invoices. Old localhost short links are not available on Vercel. Recreate the link from a portable invoice or receipt on the deployed domain; don't pay an existing invoice again just to move its receipt.

The settlement contract and Native payment evidence are already live on Diana. Confirm the organizer's deployment requirement before submitting. The app doesn't hold funds, establish wallet owners' identities, or prevent transfers outside its own checkout. Invoice details are visible to anyone with the link. Local records are not a shared accounting database: pass along the most recent proof link, and confirm whether the client has already paid before sending from a different browser.

## Verified Diana deployment

Contract `0xe7dec1977fa8f97883383153925ea15fb5f33255` in block `10941208`; transaction `0xffff40228a84b946334581e3d84156090798cef25cb544cbd598113a64b82eb8`. `/contract` verifies this public deployment by default. Existing `/app/contract#bill=…` links can read settlement from another browser. **New invoice** opens the native editor at `/app?panel=new`.

## Check the invoice contract on Diana

`/contract` checks the `BervisInvoices` deployment on Diana EVM (9800) as soon as the page opens. It compares the creation transaction and deployed bytecode without connecting a wallet. `NEXT_PUBLIC_DIANA_INVOICES_DEPLOY_TX` selects the transaction at build time. `node scripts/registry-preflight.mjs --ledger` simulates creation without sending funds.

The key is the issuer address plus the invoice ID. `issue` opens the first revision. `revise` and `cancel` require the issuer and current open revision. `pay` requires the exact digest, revision, and amount in EVM base units, forwards payment to the issuer, and records the payer and block in one transaction. A failed payout rolls everything back. Native receipts are not migrated. An EVM authorization window is not proof of two signatures on each EVM transaction.

## Registry review (November 28, 2026)

`npm test` first recompiles the Solidity source and checks it against the artifact used by the deployment page. The contract tests then execute that bytecode in a local EVM. They check the first recorded block, the event's publisher and fingerprint, distinct revisions and independent publishers. They also check that empty or duplicate records revert without emitting evidence and that ordinary transfers and value-bearing calls revert.

The public Diana EVM returned the expected 428-byte runtime in a read-only simulation at block 10918931. The registry has no administrator, external calls or upgrade path. A record says only that a given wallet published that fingerprint by that block. It cannot prove who did the work, who owns the invoice or whether a payment cleared. Deployment verification trusts Diana's public RPC. These checks are not an independent audit or a wallet-signed deployment receipt.

### If Diana cannot be reached

Open the same draft or invoice and select **Check Diana**. This only reads; it never signs or pays. If QoreX shows a submitted transaction, keep its hash and do not repeat it. A timeout means the status is unknown, not unpaid. The server reads the chain ID, the deployed bytecode, and the invoice state at a pinned block. On a transport outage Bervis can repeat those same public reads through QoreX without requesting accounts. If both readers fail, checkout stops. For deployments with another trusted Diana EVM HTTPS endpoint, set the server-only `DIANA_EVM_RPC_URL`. Do not put credentials in the client or use a different network.

## License

Bervis is licensed under the [MIT License](LICENSE). The QoreChain SDK is a separate Apache-2.0 dependency.
