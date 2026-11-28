# Bervis

Bervis lets you invoice a client on QoreChain Diana testnet. Send a link, get paid directly through QoreX, and share a receipt that either party can verify. The app marks an invoice paid only after it checks the transfer and hybrid signature evidence against Diana.

## Run locally

Use Node.js 22 or later.

```sh
cd app
npm ci
npm run dev
```

Open `http://localhost:3000`. Creating an invoice doesn't require a funded wallet. Paying one does. Use test QOR only.

- [App setup, wallet requirements and tests](app/README.md)
- [Invoice fingerprint registry](app/contracts/InvoiceRegistry.sol): records a revision fingerprint, not a payment.
- [Project plan and Quantum Pass requirements](projectplan.md)
