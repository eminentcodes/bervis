# Bervis: judge guide

**Quantum Pass** | [Live app](https://bervis.vercel.app/app) | [Demo video](https://youtu.be/TwZ51eNtSDQ) | [Hackathon entry](https://build.qorechain.io/p/bervis)

Bervis checks who should get paid and how much before the payer opens QoreX. The transfer then refers to the exact signed invoice, so a payment for one bill can't verify as payment for another.

## Hybrid-signed transactions

Diana verified `secp256k1` and `ML-DSA-87` signatures on the signed terms and matching payment for each invoice below.

| Invoice | Amount | Signed terms | Payment |
| --- | ---: | --- | --- |
| [ADDA receipt](https://bervis.vercel.app/i/4miGkncB62LHn4hJDWStfw) | 1 test QOR | [Diana record](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/02693CCBD222B9893110D09D966F0600B7FE4C58F2D6572682111717DA27B9A5) | [Diana record](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/FC940721E715C6317AD1F30FAAB06EDA65FE4FDC4B027B19AEE90FF2B25D85DB) |
| [Facebook ads receipt](https://bervis.vercel.app/i/_OoqCofoK_9ptsMAPZebGA) | 3 test QOR | [Diana record](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/A5E32679D0FB9DC4553C9F34F78DC34AA8A4E7C7615692390C863B50D950F96B) | [Diana record](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/5583304272311CFA1BEF6FF9241159BECCFF76F23AEC248598238AFDF806DCE8) |
| [Design receipt](https://bervis.vercel.app/i/KTdFmrLGyeijnla94xqF0g) | 1 test QOR | [Diana record](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/6701C517F984F3F65A49AD68F7B862500F84E5A33BD546600BFEC17E969EE814) | [Diana record](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/36EC1C82653812217AA58C6338339E9329166C740315C3C9EACFA7727EF775AD) |
| Logo | 2 test QOR | [Diana record](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/BDDE4D605B0B1B23ABCCBF630FBCC5CA04AD9CE87B5B33D32D46D83AB3CF9B49) | [Diana record](https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/8590037F22A0A30E6924AD9D89804FAF6A119963D0FBA28CC79934C55DCE8664) |

In a Diana record, look for `pqc_hybrid_verify` with `status: verified`. The payment memo identifies the signed invoice it settles. The [earlier testnet records](PROOFS.md#earlier-testnet-transactions) also include two issuer-signing tests and a separate hybrid-signed EVM authorization. Those three records are not payments.

## Make and pay a test invoice

For this part, use QoreX on **Diana testnet** with two different native `qor1` accounts. Get [test QOR from the faucet](https://dashboard.qorechain.io/faucet). The issuer needs enough for the signing transaction and its fee. The payer needs the invoice amount plus a fee. No ETH or Ethereum account is needed.

1. **Create.** Open the [live app](https://bervis.vercel.app/app) and connect the issuer account. Click **New invoice**, enter a title and amount, then click **Create invoice**. Approve the signing request in QoreX. Your connected account sets the payout address; you don't need the payer's address.
2. **Share.** After Diana verifies the issuer transaction, open the invoice and click **Share invoice**, then **Create short link**. Copy the link.
3. **Pay.** Switch QoreX to the second account. Open the short link or paste it into **Pay an invoice** on **Overview**. Check the amount and recipient, click **Pay in QoreX**, and approve the transfer.
4. **Check the receipt.** After confirmation, reopen the same link. It should show a paid receipt with both transactions. If the payment is still being checked, don't send it again.

## Quantum Pass requirements and evidence

| Requirement | Where to verify |
| --- | --- |
| Starter CLI | [`package.json`](package.json) pins `create-qorechain-dapp` with the Diana scaffold command. The starter's live balance lookup runs in [`/api/network`](app/api/network/route.ts). |
| QoreX | The live app opens QoreX for invoice signing and checkout. [`src/wallet.ts`](src/wallet.ts) handles native signing and broadcast. |
| Testnet deployment | The [contract page](https://bervis.vercel.app/contract) checks the [Diana EVM deployment](PROOFS.md#diana-evm-deployment). New native invoices don't call this contract. |
| Hybrid-signed transaction | The [signed terms and payments](#hybrid-signed-transactions) above show Diana's verdict for the issuer and the payer. |

For a read-only check that rejects a payment applied to the wrong revision, see [reproducible checks](PROOFS.md#checks-you-can-reproduce). For setup and architecture, see the [README](README.md).
