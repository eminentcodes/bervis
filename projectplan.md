# Bervis Project Plan

**Tagline:** Crypto invoicing with post-quantum signatures on every payment.

**Track:** Quantum Pass | **Project name:** Bervis | **Status:** Diana EVM contract deployed and verified; Native payment receipt confirmed; frontend runs locally

**The problem.** A client about to pay a supplier gets new payment instructions. A transfer receipt can tell them where their money went, but only after they send it. The [FBI’s business email compromise advisory](https://www.ic3.gov/PSA/2024/PSA240911) recommends checking account changes through a separate channel. Crypto payments have the same before-and-after distinction: [Bitcoin’s BIP 70](https://github.com/bitcoin/bips/blob/master/bip-0070.mediawiki#motivation) calls for both a secure payment destination and proof of payment. Bervis checks the amount and receiving address against the supplier wallet’s signed invoice before checkout, then matches the confirmed transfer to that revision. Clients must still establish whose wallet they trust. This is not a claim that Bervis prevents impersonation or that invoice fraud requires a quantum attack.

**Product decision, November 29, 2026 (current).** New invoices and payments use QoreX Native on Diana. Show the connected `qor1…` wallet and use it as the payout address. Create invoice requests a hybrid-signed 1 uqor self-transfer with the terms fingerprint; the client pays the issuer directly, then shares an updated payment receipt link. No Ethereum account or ETH is needed. Native transfers do not execute the Solidity contract, disable older revisions, or prevent another browser from paying twice. Keep existing contract drafts and issued links in their EVM checkout, with its original settlement checks. Never recreate or repay an invoice to change lanes.

**Invoice links.** A signed revision can have a host-backed `/i/` link. Only create it when the sender chooses to store the terms. Verify both transactions on Diana before attaching a payment; never replace a recorded payment or mark the invoice paid on a wallet callback alone. The same short link then opens the receipt. Keep portable fragment links for old invoices and for hosts without persistent storage. Cross-device sharing needs a public deployment and a durable database.

**What the quantum layer proves.** Wallet authorization is a different question from invoice settlement. Show a verifiable Native hybrid transaction and say which action it authorized. Do not present a contract settlement receipt as an individually hybrid-signed EVM payment. Neither proof establishes the wallet owner’s legal identity or the quality of the work.

**Quantum threat example.** Imagine the client’s wallet is the only authority that can approve spending. In a classical-only system, a future attacker able to forge that wallet signature could pay an invoice without the client’s consent. The receipt could correctly record the transfer yet say nothing about the person’s intent. An attacker impersonating an issuer could instead revise or cancel an unpaid bill. This does not automatically change confirmed history or redirect an existing invoice’s fixed payout. [NIST’s PQC project](https://csrc.nist.gov/projects/post-quantum-cryptography) describes the future threat. [Diana’s EVM window](https://docs.qorechain.io/developer-guide/evm-window-reference/) limits how long and how much an ordinary EVM key can authorize, not whether every invoice payment carries its own PQ signature.

**Track comparisons, checked November 29, 2026.** The [hybrid counter submission](https://build.qorechain.io/p/qorechain-quantum-pass-one-hybrid-signed-transac) describes a contract and a verifiable hybrid transaction. [Quantum-Safe Certificate](https://build.qorechain.io/p/quantum-safe-certificate) describes a Solidity certificate contract and a hybrid attestation. These are builders’ descriptions, not new rules from the jury. The category text supplied by the founder asks for the scaffold, QoreX, a testnet deployment and a hybrid-signed transaction. For Bervis the reason to use the contract is that it enforces the invoice, not just that other entries deploy contracts.

**Product surfaces.** `/app` opens Invoices, as promised by the public “Open invoices” link. Overview answers “what needs attention?”, Invoices answers “what did I bill?”, and Payments answers “what transfer can I prove?” Status is a filter, not a destination. The register counts only the latest saved revision; the detail screen can open any saved revision. Payments retains IDs from older revisions and never calls an unchecked ID a verified payment. All three screens use this browser’s records, not a global wallet feed.

**Navigation research and design.** [Stripe’s invoice lifecycle](https://docs.stripe.com/invoicing/overview) distinguishes drafts from invoices ready for payment. [Zoho Invoice’s payments guide](https://www.zoho.com/invoice/help/invoice/payments-received.html) and its [dashboard guide](https://www.zoho.com/invoice/help/dashboard/) separate recording money from overview reporting. [Request Finance’s dispute guide](https://help.request.finance/en/articles/12671254-what-should-i-do-if-an-invoice-was-marked-as-unpaid-by-my-client) advises a vendor to check what arrived and ask their client for transaction proof. Bervis uses these distinctions without adding contacts, scheduled reminders or revenue charts for data it does not collect. The visual direction is a paper invoice register: Manrope, warm paper, ink, single terracotta register marks, and a perforated receipt illustration. Overview uses a count card; the register uses rows; payment records expose the transaction ID and a read-only Diana check. Wallet-free certificates belong to verified payments rather than a duplicate navigation page.

## Event and requirements

- **Event:** [Build Before Q-Day: The QoreChain Developer Fest](https://build.qorechain.io/), run by the QoreChain Association.
- **Published dates:** November 4 to December 2, 2026. Submissions close December 2 at 23:59 UTC, per the [organizer announcement](https://www.einpresswire.com/article/959012871/qorechain-s-20-000-developer-fest-enters-mid-hack-challenge-phase).
- **Quantum Pass brief, as provided:** Build a small original QoreChain app, tool, game or bot. Examples include a mini-game, PQC checker, signed certificate, and Telegram bot.
- **Published checklist, as provided:** Use `create-qorechain-dapp`, connect QoreX, deploy on testnet and complete one hybrid-signed transaction.
- **Prizes, from the category-bounty text supplied by the founder:** Only projects that pass the checks enter judging. The jury’s top ten receive $150 each. From the remaining passing projects, twenty receive $50 by draw, one entry per project. The organizers publish the entry list and draw time beforehand; anyone can rerun the public draw script. Ten reserves are drawn in order. The text does not give jury scoring categories or weights.
- **Deployment choice:** The brief does not specify whether a custom contract is mandatory. Bervis has a deployed Solidity settlement contract for issuance, revisions, cancellation and payment; the initial fingerprint-only registry is historical. The web frontend is hosted separately.

### Quantum Pass readiness

Assessment against the brief supplied by the founder. The project page returned HTTP 403 when rechecked; the [organizer’s Hybrid Inspector walkthrough](https://github.com/qorechain/build-before-qday/tree/main/workshop-1/03-hybrid-inspector) independently documents the Native QoreX signing path, not the entry rules.

| Requirement | Evidence or remaining action |
| --- | --- |
| Small, original QoreChain app | The invoice digest in the signed payment memo lets a recipient check which invoice revision a transfer settled. |
| Use the scaffold | The README records `create-qorechain-dapp@0.14.0`, the `fullstack-web` template, and Diana. Retain that provenance for submission. |
| Connect QoreX | The real extension was detected and its authorization prompt opened. The automated checkout used a test wallet; this is not evidence of a project transaction. |
| Deploy on testnet | Verified contract `0xe7dec1977fa8f97883383153925ea15fb5f33255`, block `10941208`, deployment `0xffff40228a84b946334581e3d84156090798cef25cb544cbd598113a64b82eb8`. `/deploy` rechecks the creation receipt and deployed code. |
| Complete one hybrid-signed transaction | Native payment `8590037F22A0A30E6924AD9D89804FAF6A119963D0FBA28CC79934C55DCE8664` is verified. The EVM deployment’s hybrid-signed one-transaction window is `AD456FBC97EA34EBF7780D95E7A4FAAD9DFA8E64EF0F37727DBD14C2DB454912`. EVM invoice settlements are not labeled as individual Native hybrid signatures. |

**What post-quantum signing does here.** Suppose a designer bills two clients 10 test QOR each. An ordinary transfer for 10 QOR does not distinguish the invoices. Each invoice has its own fingerprint, and QoreX signs the transfer that contains that fingerprint. The payer confirms once; their wallet produces a classical secp256k1 signature and an ML-DSA-87 signature. The second algorithm is designed to resist attacks by future quantum computers; it does not require a quantum computer to run. Diana verifies the authorization. The app reads Diana’s verdict and compares the transfer and memo with the bill before showing Paid. The quantum-resistant signature protects authorization; the fingerprint solves invoice matching. Neither encrypts the invoice, identifies a person, or proves the client accepted the work.

**Registry review, November 28, 2026.** The source reproduced the checked-in artifact. Local EVM tests exercised storage, events, duplicate and empty records, publisher isolation and rejection of value. The deployment verifier now rejects mismatched transaction or block IDs. A second read-only Diana creation simulation matched at block `10918931`. See [checks and limits](README.md#registry-review-november-28-2026).

**Pre-deployment recheck, November 28.** All 23 test-suite entries passed. An added local EVM test used four wallets and four fingerprints: 16 first records succeeded and 32 repeat submissions reverted without changing the original blocks. The checked-in Solidity and deployment artifact stayed unchanged. The compiler reported only a missing SPDX license identifier. A fresh, read-only creation simulation on Diana at block `10924021` matched the 428-byte runtime. No wallet signed anything. This review does not establish authorship, prove a payment, or replace an independent security audit.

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

### Quantum threat and evidence

Bervis addresses **forged authorization**, not invoice secrecy. With a sufficiently capable fault-tolerant quantum computer, an attacker could in principle derive an elliptic-curve signing key from its exposed public key and impersonate its owner. [Google Quantum AI, March 31, 2026](https://research.google/blog/safeguarding-cryptocurrency-by-disclosing-quantum-vulnerabilities-responsibly/) estimates the resources needed for the 256-bit elliptic-curve problem. It is an estimate, not an observed wallet theft. [NIST FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) specifies ML-DSA for authentication and integrity even against a future large-scale quantum adversary. Bervis checks Diana’s hybrid verdict on the issuer’s invoice commitment and on the payer’s matching transfer. One classical signature is insufficient. The verifier trusts Diana’s consensus and public API; this does not stop seed theft, invoice-link substitution by another real merchant, or a user authorizing the wrong terms.

What has actually been demonstrated? [IBM’s peer-reviewed experiment](https://research.ibm.com/publications/experimental-realization-of-shors-quantum-factoring-algorithm-using-nuclear-magnetic-resonance) ran a small instance of Shor’s factoring algorithm on 15, not on a production RSA or elliptic-curve key. [Giancarlo Lelli’s Q-Day challenge report](https://github.com/GiancarloLelli/quantum) reports small elliptic-curve experiments on IBM hardware. The larger configurations use classical group enumeration and the report describes noise-dominated measurements. These are not evidence of a scalable wallet break. We found no substantiated case in the reviewed sources of someone losing an invoice payment because a quantum computer forged a production wallet signature. Do not market one.

Two historical incidents illustrate different parts of the problem; **neither was quantum**. In *United States for Use of Crane Co. v. Johnson, Smathers & Rollins*, 67 F.2d 121 (4th Cir., October 3, 1933), a $4,000 payment went against an older account instead of the Asheville job. The subcontractor gave no allocation instructions. Crane sought $6,440.45; the jury awarded $2,440.45, and the appeals court affirmed. These figures are the disputed allocation and award, not a proved fraud loss. [Court opinion](https://static.case.law/f2d/67/cases/0121-01.json). A signed, revision-specific instruction would provide evidence of what the parties designated, not resolve surety law. In 2012 [Microsoft documented certificate spoofing](https://learn.microsoft.com/en-us/security-updates/securityadvisories/2012/2718704) and a [classical collision attack used for Flame](https://www.microsoft.com/en-us/msrc/blog/2012/06/flame-malware-collision-attack-explained). Microsoft had to invalidate trust in affected certificates. This was code signing, not invoicing; we do not attribute a dollar loss to it.

### Payment certificate for the person who paid

Create invoice opens QoreX directly from the invoice editor; an unsigned local copy is kept for recovery if signing is interrupted. The seller signs the exact terms with the payout wallet using a Native testnet self-transfer of 1 uqor plus a network fee. Only verified signed terms unlock sharing and checkout. The client signs one transfer; its memo binds the invoice digest and issuer transaction ID. Once both transactions verify, the payer can open, print or share the payment certificate. Opening its link rechecks both records without a wallet. This is not a claim that the freelancer signed a PDF after settlement. Anyone with the link can read the included invoice details. Legacy open and assigned-payer receipts retain their original semantics; they do not acquire an issuer signature. A funded two-wallet run is still required for submission evidence. The 25-entry automated suite passed, and the browser check exercised signing, payment, wallet-free verification and rejection of an altered same-price invoice using isolated test wallets. Nothing in that run is a live project transaction.

## Implementation and acceptance

1. Create an invoice with a title, exact amount and the issuer’s payout address. Do not ask for the client’s wallet. A local file fingerprint is optional. Verify the issuer transaction before sharing the link with the client.
2. Open the link, check the full recipient address in the confirmation, then sign in QoreX Native on Diana. Every edit to material terms requires a new revision. Legacy open invoices use `qp-open-invoice-v1` and `qp:v1:open:<digest>`. At checkout the current QoreX wallet supplies the sender. Read the actual sender from the committed transfer and match it to the chain’s hybrid verification event. Existing direct commitments retain the `qp-direct-invoice-v1` domain and the reserved `null` field.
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

**Invoice editor and receipts.** New invoices and revisions use a full-page editor with a live preview. Opening a link, sharing, and recovering transaction IDs happen in the page; QoreX still requires explicit approval. The verified document is called a payment receipt. New links use `/receipt`; existing `/certificate` links remain valid with their original fragments.

**Draft handoff.** A declined wallet request keeps the invoice in the editor under Drafts. Reopening it never requests a signature. Create invoice is the only primary action, including on a saved draft. An unchanged draft keeps its invoice ID and revision; edited terms get a new revision so a previous transaction can still be recovered against its original terms. The transaction-ID fallback stays collapsed in the editor; issued invoices keep their creation proof under Invoice activity.

**Contract checkout (separate from existing Native receipts).** `contracts/BervisInvoices.sol` implements issue, revise, cancel, and exact-value pay with atomic forwarding. `/deploy` now targets this contract rather than the old fingerprint registry. On November 29 the Diana ABCI response for `/cosmwasm.wasm.v1.Query/Params` decoded to `ACCESS_TYPE_NOBODY` for direct code upload and `ACCESS_TYPE_EVERYBODY` for default instantiation. This rules out assuming a new public Native Wasm upload from the project account. A deployed and verified EVM contract, live two-wallet checkout, and transaction-specific signature evidence are separate milestones. No old bank transfer is converted into a contract receipt.

**Verified deployment and contract checkout.** The compiled 2,026-byte settlement contract is live at `0xe7dec1977fa8f97883383153925ea15fb5f33255` (Diana EVM 9800, block 10,941,208). The app at `/app/contract` can issue, revise, cancel, or pay new contract invoices. Original links query the pinned code and on-chain state without connecting a wallet. Existing Native invoices keep their original receipt format. No second payment of the logo invoice was made.

**Billing screens.** Keep the landing and Overview designs intact. Use the landing page’s Manrope, ink, warm paper and copper accent, not its display-size headings, on the invoice editor, register, payments and receipts. Draft and receipt titles use a 24–30px scale; invoice amounts, status and selectable addresses have separate roles. The editor explains the coin 60 requirement before approval. A definite coin 118 wallet refusal preserves the draft; a draft already bound to another account can be copied without signing after checking its original on-chain state and pending record.

**Diana read recovery.** A read-only check reproduced an HTTP 502 and an upstream connection timeout before the node supplied a block number. Bervis now labels transport outages separately from network, code, state and receipt validation failures. Saved drafts have a read-only Check Diana action; an existing submitted hash is checked rather than sent again. Both server and wallet readers check the same deployed runtime and pinned contract state. A network error is never a payment outcome.
