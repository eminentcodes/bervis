function InvoicePaper() {
  return <svg viewBox='0 0 120 104' aria-hidden='true'>
    <g transform='rotate(-8 60 52)' strokeLinejoin='round'>
      <path d='M32 11h44l10 12v70H32z' fill='#dcd3c6' stroke='#887769' />
      <path d='M27 7h45l10 12v70H27z' fill='#fffaf1' stroke='#544943' strokeWidth='1.7' />
      <path d='M72 7v12h10' fill='#efdfcd' stroke='#544943' />
      <path d='M36 27h18m-18 5h11' stroke='#3a312a' strokeWidth='3' />
      <path d='M36 46h36m-36 8h26m-26 17h36' stroke='#ae9e8d' strokeWidth='1.6' />
    </g>
  </svg>;
}

function PayingWallet() {
  return <svg viewBox='0 0 120 104' aria-hidden='true'>
    <g transform='rotate(-4 60 54)' strokeLinejoin='round'>
      <path d='M19 38q0-5 7-7l63-12q5-1 5 5v18H19z' fill='#463b34' stroke='#2a2421' strokeWidth='2' />
      <path d='m27 36 61-11v11' fill='#f5ddbd' />
      <rect x='18' y='35' width='85' height='48' rx='8' fill='#302a27' stroke='#211c19' strokeWidth='2' />
      <path d='M96 41H28m0 36h66' fill='none' stroke='#64564b' strokeWidth='1' />
      <path d='M105 50H88a8 8 0 0 0 0 16h17z' fill='#584b40' stroke='#211c19' strokeWidth='1.7' />
      <circle cx='89' cy='58' r='2.4' fill='#f4c18d' />
    </g>
  </svg>;
}

function ReceiptPaper() {
  return <svg viewBox='0 0 120 104' aria-hidden='true'>
    <g transform='rotate(7 60 52)' strokeLinejoin='round'>
      <path d='M34 10h51v80l-5-4-5 4-5-4-5 4-5-4-5 4-5-4-5 4-5-4-6 4z' fill='#fffaf1' stroke='#544943' strokeWidth='1.7' />
      <path d='M43 23h30m-30 7h18' stroke='#a69788' strokeWidth='1.8' />
      <path d='M35 41h49' stroke='#a89785' strokeDasharray='3 3' />
      <circle cx='60' cy='63' r='13' fill='#f4dfc8' stroke='#a56d49' />
      <path d='m54 63 4 4 8-9' fill='none' stroke='#653d26' strokeWidth='2' strokeLinecap='round' />
    </g>
  </svg>;
}

const steps = [
  { label: 'Send an invoice link', Art: InvoicePaper },
  { label: 'Client pays in QoreX', Art: PayingWallet },
  { label: 'Verify the receipt', Art: ReceiptPaper },
];

export function PaymentDiagram() {
  return <ol className='payment-diagram' role='list' aria-label='How an invoice gets paid'>
    {steps.map(({ label, Art }) => <li key={label}><Art /><span>{label}</span></li>)}
  </ol>;
}
