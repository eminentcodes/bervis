# Bervis Project Plan

**Track:** Quantum Pass | **Project name:** Bervis | **Status:** Local MVP; no public deployment or project-signed Diana receipts yet

Build a Web3 invoicing app for people billing clients. Default: send an invoice link and let the client pay directly. The payer’s one QoreX confirmation produces a hybrid-signed Diana transaction. The paid link is a portable receipt; the payer shares it back, since older links and separate browser stores do not sync automatically.

**Product surfaces.** Create and share an invoice from Invoices, see local unpaid requests in Awaiting payment, and open Receipts to check a transaction against Diana. The invoice, docs and landing page describe the same two-party workflow.

## Event and requirements

- **Event:** [Build Before Q-Day: The QoreChain Developer Fest](https://build.qorechain.io/), run by the QoreChain Association.
- **Published dates:** November 4 to December 2, 2026. Submissions close December 2 at 23:59 UTC, per the [organizer announcement](https://www.einpresswire.com/article/959012871/qorechain-s-20-000-developer-fest-enters-mid-hack-challenge-phase).
- **Quantum Pass brief, as provided:** Build a small original QoreChain app, tool, game or bot. Examples include a mini-game, PQC checker, signed certificate, and Telegram bot.
- **Published checklist, as provided:** Use `create-qorechain-dapp`, connect QoreX, deploy on testnet and complete one hybrid-signed transaction.
- **Judging:** No official scoring weights were verified. A participant's [prize summary](https://github.com/luozhi0129/qorechain-quantum-pass) mentions jury ranking and a draw for other passing entries. Don't treat it as an official rubric. Confirm current submission materials and rules before submitting.
- **Deployment choice:** The brief does not specify whether a custom contract is mandatory. This project includes a Solidity invoice-fingerprint registry for Diana EVM as well as the Native hybrid payment. The web frontend is hosted separately.

### Quantum Pass readiness

Assessment against the brief supplied by the founder. The project page returned HTTP 403 when rechecked; the [organizer’s Hybrid Inspector walkthrough](https://github.com/qorechain/build-before-qday/tree/main/workshop-1/03-hybrid-inspector) independently documents the Native QoreX signing path, not the entry rules.

| Requirement | Evidence or remaining action |
| --- | --- |
| Small, original QoreChain app | The invoice digest in the signed payment memo lets a recipient check which invoice revision a transfer settled. |
| Use the scaffold | The README records `create-qorechain-dapp@0.14.0`, the `fullstack-web` template, and Diana. Retain that provenance for submission. |
| Connect QoreX | The real extension was detected and its authorization prompt opened. The automated checkout used a test wallet; this is not evidence of a project transaction. |
| Deploy on testnet | Contract built; real deployment pending wallet approval. The `/deploy` page uses QoreX EVM (Diana 9800) and verifies the committed creation and runtime code. No address has been claimed. |
| Complete one hybrid-signed transaction | Open. Pay an invoice through the app from a funded Diana wallet, then save the transaction ID, explorer link and invoice receipt. Verify the receipt on a second device. |

**What post-quantum signing does here.** Suppose a designer bills two clients 10 test QOR each. An ordinary transfer for 10 QOR does not distinguish the invoices. Each invoice has its own fingerprint, and QoreX signs the transfer that contains that fingerprint. The payer confirms once; their wallet produces a classical secp256k1 signature and an ML-DSA-87 signature. The second algorithm is designed to resist attacks by future quantum computers; it does not require a quantum computer to run. Diana verifies the authorization. The app reads Diana’s verdict and compares the transfer and memo with the bill before showing Paid. The quantum-resistant signature protects authorization; the fingerprint solves invoice matching. Neither encrypts the invoice, identifies a person, or proves the client accepted the work.

**Registry review, November 28, 2026.** The source reproduced the checked-in artifact. Local EVM tests exercised storage, events, duplicate and empty records, publisher isolation and rejection of value. The deployment verifier now rejects mismatched transaction or block IDs. A second read-only Diana creation simulation matched at block `10918931`. See [checks and limits](README.md#registry-review-november-28-2026).

**Deployment preflight.** On November 28 the live Diana EVM executed the creation bytecode in a read-only `eth_call` at block `10918174` and returned the exact 428-byte runtime. This incurred no transaction, created no persistent contract, and is not submission evidence. The outstanding actions are wallet-approved deployment, public hosting and a real Native invoice payment.

## The problem and the difference

A freelancer who receives a transaction ID needs to know whether it pays this particular invoice, not just whether money moved. The client’s signed transfer commits to the exact revision, amount and addresses. Neither person needs a third party to sign off.

| Reference | What we learned |
| --- | --- |
| [Request Finance](https://app.request.finance/) | Use the familiar create, share, pay, and reconcile sequence. It's a product reference, not an integration dependency. |
| [Chit](https://chit.antarktier.com/) | A Quantum Pass competitor already has merchant-signed payment terms, QoreX payments, installments, and verifiable receipts. Its [Native Diana payment](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/9E91A5AC009C2D06BBD6F2136DCE889FECD58A0F90E41FD7A679F71669167F10) returned a successful hybrid verification event. Those features alone don't distinguish us. |
| [OneScan](https://onescan-qorechain.vercel.app/) and [Mempool Guard](https://mempool-guard.vercel.app/) | Show what a verification step rejects and put signing inside the main user action, not behind a separate demo button. |
| [LlamaPay](https://llamapay.io/) and [Streamflow](https://app.streamflow.finance/) | Streaming solves a different problem: workers accrue pay over time. It adds funding, accrual, claims, and a contract authorization path. Keep it outside this MVP. |

### Track-fit check, November 28

The [official gallery](https://build.qorechain.io/projects) returned 403 through the local web filter. The examples below are public projects, not a verified gallery ranking or an official scoring rubric. [Quantum Dice](https://quantum-dice-three.vercel.app/) describes each roll as a hybrid-signed transaction. QoreChain’s own [Hybrid Inspector](https://github.com/qorechain/build-before-qday/tree/main/workshop-1/03-hybrid-inspector) sends QOR with a memo and reads the chain’s verification event. Bervis uses that pattern for a client payment rather than a separate demonstration.

[Chit](https://chit.antarktier.com/) is the closest comparison: payment requests and receipts on the same chain. Its linked transaction returned `code: 0` and a verified `pqc_hybrid_verify` event at block `10731458`; that is Chit’s evidence, not Bervis’s. A generic invoice checkout would be hard to distinguish. For the Bervis demo, pay revision one, then try its real transaction ID against a second revision for the same amount with different work described. The first should verify and the second should not. This shows what the invoice fingerprint contributes. Diana’s hybrid signature protects authorization; it is not what makes two invoices different. Publish Bervis’s own receipt and deployment proof before claiming completion.

## Implementation and acceptance

1. Create an invoice with a title, exact amount and the issuer’s payout address. Do not ask for the client’s wallet. A local file fingerprint is optional. Share the link with the client.
2. Open the link, check the full recipient address in the confirmation, then sign in QoreX Native on Diana. Every edit to material terms requires a new revision. New open invoices use `qp-open-invoice-v1` and `qp:v1:open:<digest>`. At checkout the current QoreX wallet supplies the sender. Read the actual sender from the committed transfer and match it to the chain’s hybrid verification event. Existing direct commitments retain the `qp-direct-invoice-v1` domain and the reserved `null` field.
3. Show the full transaction ID on submission. Read Diana before marking Paid. Check the sender, recipient, amount, denomination, memo, successful inclusion and hybrid proof. Display block and timestamp when available. Retry reads without re-signing.
4. Share the updated receipt link back to the issuer. Links are snapshots, not a shared database. A browser signing lock is not cross-device duplicate detection. Legacy three-party links are rejected; the original browser storage is retained.
5. Before submission: host the Next.js app publicly, complete a project-owned payment from a funded wallet, and verify the resulting receipt independently. Existing public Diana transactions do not count as evidence for this build.

## Motion direction

Keep the screenshot’s Manrope typography, warm illustration and black primary actions. Use a warm apricot secondary button for the sending and paying guides. The hero types “Get paid for your work.” once without changing its line breaks. Scroll position moves the paper stack, brings the two signature patterns together, and aligns the receipt columns. FAQ rows enter individually; reduced motion keeps everything still. The hero follows one invoice link from sender to paying wallet to a receipt either party can verify. Two short arrows show the handoff; file checks belong on referenced invoices, and signature mechanics have their own section. Headings and sections enter once; changing roles turns a sheet, controls press, and dialogs settle quickly. Motion never stands in for confirmation. Use native scrolling and a static reduced-motion presentation; keep all copy visible without JavaScript.

**Validation, November 28, 2026.** The Next.js production build and unit tests passed. Chromium checked desktop and mobile layouts, landing scroll reveals, reduced motion, invoice creation, revisions, file comparisons, receipt recovery, and a pending-to-verified transition using a test-only receipt. The live Diana API returned a block height and the app rejected an unrelated public transaction. QoreX 0.4.5 opened its authorization window in an isolated profile. That is not a signed project payment; a funded run and public deployment remain outstanding.

**Product labels.** Use Bervis for the product, Invoices for the list, and Open invoices for the landing action. The wordmark pairs Manrope with a two-piece receipt: an ink invoice and a terracotta tear-off stub. The space between the pieces forms a checkmark. The same transparent silhouette appears in the browser tab, where its colors lighten against dark chrome. Document wallet setup, signing, revision commitments, privacy, and recovery in the landing FAQ.

**Header and files.** The public header keeps How it works, Receipts, FAQ and Docs, plus a single Open invoices action. No PDF is needed. Supporting documents are an optional feature in other products ([Zoho Invoice attachment API](https://www.zoho.com/invoice/api/v3/invoices/#add-attachment-to-an-invoice)). Here, a deliverable is never uploaded: only its fingerprint and name are saved. The landing page has no standalone file comparator.

**Open checkout validation.** The production build and unit tests passed. A browser run created and shared an invoice without a payer address, connected an isolated test wallet at checkout, requested one transfer, and verified the resulting test receipt against that wallet. The installed QoreX extension separately opened its authorization prompt. No real funds were sent. Mobile navigation passed its open, Escape, and section-link checks.

## Naming archive

The original brief called for a name that was easy to hear, spell, and remember. Solana and Celo are references for ease of pronunciation, not patterns to copy. Latch is not a candidate. Avoid formal Latin, finance mashups, and invented spellings that need explaining.

| Name | Say it | Naming idea |
| --- | --- | --- |
| Risma | RIZ-mah | A stack of paper, reduced to one invoice link. |
| Timbra | TIM-brah | The stamp on a receipt; the emphasis is on proof. |
| Plica | PLEE-kah | An invoice folded into a note you can pass to someone. |
| Rillo | RILL-oh | A small roll of receipt paper. |
| Vellet | VEL-et | A short, soft name inspired by vellum. |
| Tacca | TAK-ah | A notch on a tally stick: a physical record of a payment. |
| Selvo | SEL-voh | A seal, not a lock. A payment can be checked by either party. |
| Folden | FOHL-den | The bill and its receipt as two folds of the same sheet. |
| Notula | NOH-too-lah | A little note with a specific amount due. |
| Filum | FEE-lum | A thread connecting a payment to the invoice it settles. |

These are naming directions, not claims that domains or trademarks are free. The earlier approval-themed options were retired with that workflow.

### Another ten names

Unranked and not checked for availability. This round draws on things that fit together, the payment handoff, and a receipt coming back to its sender.

| Name | Say it | Naming idea |
| --- | --- | --- |
| Tenon | TEN-un | A joint that fits its matching piece, like a payment fitting its invoice. |
| Gemina | JEM-in-ah | A nod to twins: two signatures on one payment. |
| Heddle | HED-ul | A weaving tool; the invoice and transfer stay connected. |
| Pelta | PEL-tah | A small shield, with the emphasis on protecting the payer’s authorization. |
| Fletch | FLETCH | The part of an arrow that guides it: payment to the intended recipient. |
| Twill | TWILL | Two threads woven into one fabric. |
| Trova | TROH-vah | The idea of finding the exact bill a payment belongs to. |
| Rondo | RON-doh | The link goes out and the receipt comes back. |
| Dupla | DOO-plah | A short name built around a pair, not a second payment. |
| Cordel | kor-DEL | A cord between the request and the proof of payment. |

**Founder selection: Bervis** (BER-vis), November 28, 2026. The name changes the product identity, not invoice links, wallet requests or the deployed contract format.

### New options after the Bervis logo review

Bervis stays in the app unless the founder chooses a replacement. These 20 one-word options are unranked. Pronunciations are approximate; domains and trademarks have not been checked.

| Name | Say it | Product connection |
| --- | --- | --- |
| Lunas | LOO-nahs | Indonesian for paid in full. Names the outcome a freelancer wants. |
| Solvi | SOL-vee | From Latin *solvi*, “I paid.” The name speaks in the client's voice. |
| Resi | REH-see | Indonesian for a receipt. A short name for what the client can send back. |
| Pagata | pah-GAH-tah | Italian for “paid” in *fattura pagata*, a paid invoice. |
| Duepost | DOO-post | An invoice is a note you send about what's due. |
| Dogear | DOG-eer | The folded corner that helps you find a particular page again. |
| Deckle | DEK-ul | A sheet's distinctive rough edge. The edge itself could be the logo. |
| Bonlet | BON-let | A coined name from Dutch *bon*, a receipt, and the idea of a little slip. |
| Recto | REK-toh | The front of a sheet: picture the invoice on the front and proof on the back. |
| Slipfold | SLIP-fohld | A folded payment slip small enough to pass to somebody. |
| Bukti | BOOK-tee | Indonesian for proof or evidence. Fits a receipt both parties can check. |
| Kerf | KURF | A cut in wood; a visual nod to the notches on old tally sticks. |
| Reddo | RED-oh | Latin for “I give back.” The client sends back the receipt. |
| Inkloop | INK-loop | The invoice link goes out; the verified receipt comes back. |
| Serrin | SEH-rin | A coined name inspired by the serrated edge of a tear-off receipt. |
| Nesso | NES-soh | Italian for a connection: the link between an invoice and its payment. |
| Orlo | OR-loh | Italian for a hem. Picture the invoice and payment stitched together. |
| Trama | TRAH-mah | Italian for the weft in weaving. Two signature schemes run through one payment. |
| Lockstitch | LOCK-stitch | Two threads form a single stitch: a metaphor for hybrid signing. |
| Twinpress | TWIN-press | Two signature marks on one payment, not two approvals. |

### Shortlist to try with a client

The previous round needed too much explanation. Try each name in the sentence “I sent you the invoice on ___.” Bervis stays in the app unless the founder chooses a replacement.

- **Dulo** (DOO-loh): a short brand name with a hint of “due.” It needs the word “invoice” beside it on first use.
- **Billdrop**: names the sender’s action, dropping a bill into a client’s chat as a link.
- **Paidmark**: names the result, a receipt either party can check before calling an invoice paid.

The founder kept **Bervis** after this round. These alternatives are archived, not pending choices.

## Project Skills

Use the [creator-skills](https://github.com/neromtoobad/creator-skills) workflow as the project progresses: `hack-brief` for the event, field scan, and technical gates; `ui-inspiration` before styling; `ui-motion-reel` when preparing the showreel. Maintain the brief in this file so there isn't a separate competing plan.

### Visual direction

**Workspace review:** The original screen put two create actions next to an empty register. We replaced the sidebar and banner with one invoice list and one primary action. The [Stripe dashboard guide](https://docs.stripe.com/invoicing/dashboard) distinguishes the invoice list, editor, and details page. We use that distinction without importing Stripe’s payment statuses: a local receipt ID is not proof of payment until Diana verifies it. Nero’s [UI inspiration](https://github.com/neromtoobad/creator-skills/tree/main/skills/ui-inspiration), [structured copywriting](https://github.com/neromtoobad/creator-skills/tree/main/skills/structured-copywriting-skill), and the collection’s [Unslop](https://github.com/neromtoobad/creator-skills/tree/main/skills/unslop) (Damir Sokolovsky) informed the layout and language. Body labels use sentence case, black actions on white, and the same sans-serif as the landing page. The warm spectrum stays in the landing illustration.

**Wallet diagnostics:** Discover the Native provider without prompting. Distinguish an absent provider, another wallet, and QoreX without Native signing. The first Connect click with a compatible provider asks for authorization. Desktop Chromium loaded the public QoreX 0.4.5 runtime in an empty temporary browser profile, showed QoreX detected, and opened a new extension page after Connect. No account was imported and this was not a signed transaction.

Nero’s `ui-inspiration` direction follows the founder-selected reference (`Screenshot 2026-11-27 133742.png`): open typography, warm spectral edges, and a central diagram for the landing page. The hero illustrates sending an invoice link, paying in QoreX, and checking the receipt; it does not display invented activity. The workspace opens on a searchable invoice list. Opening a row shows the deliverable, amount and payment evidence. The guide links to individual tasks. [Request Finance](https://app.request.finance/) informs the handoff and [Stripe Invoicing](https://stripe.com/invoicing) informs the hierarchy of the amount and payment action.
