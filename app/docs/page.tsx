import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { QOREX_DOWNLOAD_URLS } from '@qorechain/qorex-types';
import { SiteFooter, SiteHeader } from '../../src/site';

export const metadata: Metadata = {
  title: 'Documentation',
  description: 'Set up QoreX, send or pay a Bervis invoice, and check its receipt on QoreChain Diana.',
};

const contents = [
  ['setup', 'Set up QoreX'],
  ['invoice', 'Create an invoice'],
  ['share', 'Share or revise an invoice'],
  ['settle', 'Pay an invoice'],
  ['receipts', 'Read a payment receipt'],
  ['recovery', 'Fix a stuck transaction'],
  ['contract', 'What hybrid signing does'],
  ['deployment', 'Older contract invoices'],
];

export default function DocsPage() {
  return (
    <div className='public-site'>
      <SiteHeader />
      <main className='doc-wrap'>
        <header className='doc-intro'>
          <h1>Documentation</h1>
          <p>Send an invoice with QoreX, pay from the link, and check what the receipt proves. Bervis runs on QoreChain’s Diana testnet and uses test QOR, not real money.</p>
          <div className='doc-links'>
            <a href='#invoice'>I’m sending an invoice <ArrowRight size={14} aria-hidden='true' /></a>
            <a href='#settle'>I’m paying an invoice <ArrowRight size={14} aria-hidden='true' /></a>
            <a href='#receipts'>I’m checking a receipt <ArrowRight size={14} aria-hidden='true' /></a>
          </div>
        </header>
        <div className='doc-grid'>
          <nav className='doc-index' aria-label='On this page'>
            <strong>On this page</strong>
            {contents.map(([id, title], index) => (
              <a key={id} href={`#${id}`}><span aria-hidden='true'>0{index + 1}</span> {title}</a>
            ))}
          </nav>
          <article className='doc-body' aria-label='Bervis user guide'>
            <section id='setup'>
              <h2>Set up QoreX</h2>
              <p>You need QoreX to send or pay an invoice. You don’t need it to read a receipt.</p>
              <ol>
                <li><strong>Use a native QoreChain account.</strong> Open QoreX in the same browser profile as Bervis. Select Diana testnet and an account whose address starts with <code>qor1</code>. A <code>0x</code> account is for EVM; you don’t need one for a new invoice.</li>
                <li><strong>Get test QOR.</strong> Copy your <code>qor1</code> address to the Diana faucet. The issuer needs enough for the signing transaction and its fee. The payer needs the invoice amount plus a fee. Neither needs ETH.</li>
                <li><strong>Connect in Bervis.</strong> Open the app, choose <strong>Connect QoreX</strong>, and approve the connection in the extension. Check that Bervis shows the account you meant to use. Connecting doesn’t send funds.</li>
              </ol>
              <div className='doc-links'>
                <a href={QOREX_DOWNLOAD_URLS.chrome}>QoreX for Chrome <ArrowUpRight size={14} aria-hidden='true' /></a>
                <a href={QOREX_DOWNLOAD_URLS.firefox}>QoreX for Firefox <ArrowUpRight size={14} aria-hidden='true' /></a>
                <a href='https://dashboard.qorechain.io/faucet'>Diana faucet <ArrowUpRight size={14} aria-hidden='true' /></a>
              </div>
              <h3>QoreX is installed, but Bervis can’t see it</h3>
              <p>Unlock QoreX and check its site access in your browser’s extension settings. Allow the site shown in the connect panel and reload that tab. If Bervis still says <strong>QoreX Native unavailable</strong>, update the extension and make sure the native account is selected. Detecting a different wallet doesn’t mean it can sign a Diana transfer.</p>
              <p>Bervis never asks for your recovery phrase or private key. Approve connections and transactions in the QoreX extension.</p>
            </section>

            <section id='invoice'>
              <h2>Create an invoice</h2>
              <ol>
                <li>In the app, choose <strong>New invoice</strong>. Enter a title your client will recognize and the amount in test QOR. Your connected native account supplies the payout address. Leave the client’s wallet out of it; they choose which wallet pays at checkout.</li>
                <li>Select <strong>Create invoice</strong>. QoreX opens to sign the invoice right away. Approve only if it’s your account and the request matches the signing step described below.</li>
                <li>Wait for Bervis to confirm the signing transaction on Diana. If you close or decline the QoreX request, the invoice stays a draft. You can come back to it in <strong>Invoices</strong>.</li>
              </ol>
              <div className='doc-note'>
                <h3>Why am I sending QOR to myself?</h3>
                <p>QoreX sends <strong>1 uqor</strong> (<strong>0.000001 test QOR</strong>) back to your own account. The memo carries a fingerprint of the invoice, including the amount you asked for and where it should go. Only the network fee leaves your account. If you invoice for 10 test QOR, the client still owes 10; this is your signature, not their payment.</p>
              </div>
              <p><strong>Reference a file</strong> is optional. It lets you include the file’s name and fingerprint so a client who already has a copy can check it. Bervis doesn’t upload the file or deliver it to the client.</p>
            </section>

            <section id='share'>
              <h2>Share or revise an invoice</h2>
              <p>Once the signing transaction verifies, open the invoice, choose <strong>Share invoice</strong>, then <strong>Create short link</strong>. Send that link to your client. It opens checkout before payment and the receipt once Bervis verifies and saves the transfer.</p>
              <p>Need to change the amount or title? Open <strong>New revision</strong>, sign the changed terms and send the new link. Tell your client which link to use. Signing a new revision doesn’t disable a native link they already have.</p>
              <p>Anyone with the link can read its terms. Keep sensitive client details out of the title, and keep a copy of every link you send. Drafts and payment history stay in the browser that recorded them.</p>
            </section>

            <section id='settle'>
              <h2>Pay an invoice</h2>
              <ol>
                <li><strong>Open the link.</strong> If you’re already in Bervis, paste it into <strong>Pay an invoice</strong> on Overview. Checkout opens in the same tab. If the link already has a verified payment, it opens the receipt instead.</li>
                <li><strong>Check who you’re paying.</strong> Bervis checks the amount and address against the issuer’s signed terms. Confirm that the invoice came from the person you expected. A signed invoice can still come from the wrong person.</li>
                <li><strong>Approve in QoreX.</strong> Connect a funded native account other than the issuer’s, then select <strong>Pay in QoreX</strong>. Compare the recipient and amount with checkout and review the fee before approving. Opening or checking a link doesn’t send anything.</li>
                <li><strong>Wait for Diana.</strong> Bervis checks the transfer and its link to these exact terms before showing <strong>Payment verified</strong>. If you’ve already approved it but the check is stuck, <a href='#recovery'>recover the existing transaction</a> instead of paying again.</li>
              </ol>
            </section>

            <section id='receipts'>
              <h2>Read a payment receipt</h2>
              <p>After Bervis verifies and saves the payment, reopen the original short link or choose <strong>View payment receipt</strong> from checkout. You can copy the receipt link, print it, or save it as a PDF. You don’t need a connected wallet to check it.</p>
              <dl>
                <dt>Amount and revision</dt>
                <dd>The amount paid and the version of the invoice it paid. A payment for revision 1 doesn’t count toward revision 2, even if both ask for the same amount.</dd>
                <dt>Paid to · Signed invoice terms</dt>
                <dd>The issuer’s address and the Diana transaction that recorded their terms. It’s the small self-transfer, not the client’s payment.</dd>
                <dt>Paid by · Payment transfer</dt>
                <dd>The client’s address and the transaction that sent the invoice amount. The receipt links to both records.</dd>
                <dt>Both signatures verified on Diana</dt>
                <dd>Bervis found Diana’s hybrid verification result for both transactions. The receipt proves what the wallets signed and what moved on testnet. It doesn’t prove who owns a wallet or that the work was delivered.</dd>
              </dl>
              <p>In <strong>Payments</strong>, choose <strong>Verify on Diana</strong> for a transaction you haven’t checked. Once it verifies, the entry shows the explorer and receipt links for that browser.</p>
            </section>

            <section id='recovery'>
              <h2>Fix a stuck transaction</h2>
              <div className='doc-note'>
                <h3>Check QoreX before you try again</h3>
                <p>If QoreX shows a submission, copy its transaction ID. A slow or unavailable Diana read doesn’t mean the transfer failed. Don’t send another payment while you’re checking the first one.</p>
              </div>
              <dl>
                <dt>The invoice is still a draft, but I approved it</dt>
                <dd>Open the draft and expand <strong>Already approved in QoreX?</strong> Choose <strong>Use a transaction ID</strong>, paste the issuer transaction ID, and select <strong>Check Diana</strong>.</dd>
                <dt>I paid, but checkout still shows an amount due</dt>
                <dd>Open <strong>Already approved a payment?</strong> in checkout and paste the payment ID. If you’re in the invoice details, choose <strong>Add transaction ID</strong> instead. Bervis only saves a transfer that matches this invoice revision.</dd>
                <dt>Waiting for Diana or Diana unavailable</dt>
                <dd>Give the network time to return the transaction, then check the same ID again. If the explorer can’t find the ID yet, try the in-app check too. An unavailable read isn’t a payment verdict.</dd>
                <dt>Not verified</dt>
                <dd>Read the reason Bervis shows. Check that you copied the payment ID, not the issuer’s ID, and opened the revision the client paid. A transfer with the wrong amount, recipient or memo can’t become a verified receipt for this invoice.</dd>
                <dt>Invoice link not found or couldn’t be saved</dt>
                <dd>Check that you copied the full link and opened it on the same site that created it. If saving the link failed, reopen the signed invoice and try <strong>Create short link</strong> again. You don’t need to sign a second time just to retry the link.</dd>
              </dl>
            </section>

            <section id='contract'>
              <h2>What hybrid signing does</h2>
              <p><strong>The fingerprint identifies the bill.</strong> Bervis hashes the invoice terms with SHA-256. If the amount, address or revision changes, so does that fingerprint. The issuer signs a memo that contains it. The payer signs a memo that contains both the fingerprint and the issuer’s transaction ID. That’s how Bervis tells two invoices for the same amount apart.</p>
              <p><strong>The signatures authorize the action.</strong> On Bervis’s native flow, QoreX uses a classical signature (<code>secp256k1</code>) and a post-quantum signature (<code>ML-DSA-87</code>). Bervis reads Diana’s <code>pqc_hybrid_verify</code> result for the signer of each transaction. The network checks the signatures; Bervis checks that the network’s verdict and the signed transfer match the invoice.</p>
              <p>If a future quantum computer could forge the classical signature, that signature alone wouldn’t satisfy the hybrid check. This is a future threat, not a reported attack on Bervis. Hybrid signing doesn’t encrypt the invoice or stop you approving the wrong recipient.</p>
              <div className='doc-links'><a href='https://csrc.nist.gov/projects/post-quantum-cryptography'>NIST on post-quantum cryptography <ArrowUpRight size={14} aria-hidden='true' /></a></div>
            </section>

            <section id='deployment'>
              <h2>Older contract invoices</h2>
              <p>Earlier Bervis invoices settle through <code>BervisInvoices</code> on Diana EVM (chain ID <code>9800</code>). The contract checks the active revision and exact amount, forwards the payment to the issuer, and records who paid. Keep the original link for an older invoice; don’t pay it again to get a native receipt.</p>
              <p>New invoices use native QoreX transfers instead. They don’t call the contract, and the contract’s one-payment rule doesn’t apply to them. The contract page shows the deployment transaction and checks the deployed bytecode.</p>
              <Link className='under-link' href='/contract'>View the invoice contract <ArrowUpRight size={15} aria-hidden='true' /></Link>
            </section>

            <Link className='solid-link' href='/app'>Launch app <ArrowRight size={16} aria-hidden='true' /></Link>
          </article>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
