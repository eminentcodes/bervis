export function LedgerArt({ kind }: { kind: 'invoice' | 'payment' }) {
  return <svg className='ledger-art' width='120' height='82' viewBox='0 0 120 82' fill='none' aria-hidden='true'>
    <ellipse cx='61' cy='73' rx='41' ry='4' fill='#e5e0d5' />
    <g transform='rotate(-12 46 43)' stroke='#a9a193' strokeWidth='1.3'><path d='M29 12h39v56H29z' fill='#e8e3d8'/><path d='M35 23h24m-24 7h17' /></g>
    <g transform='rotate(6 65 43)' strokeWidth='1.5' strokeLinecap='round' strokeLinejoin='round'><path d='M44 6h32l9 10v51l-4-2-4 3-5-3-5 3-5-3-5 3-5-3-4 2-4-2z' fill='#fffdf7' stroke='#514c42'/><path d='M76 6v11h9M51 23h14m-14 7h25m-25 6h18' stroke='#8e887c'/>{kind === 'invoice' ? <path d='M52 48h5m9 0h11M52 54h5m9 0h11' stroke='#ad5c39'/> : <g stroke='#a34e2e'><circle cx='69' cy='51' r='10' fill='#f8ece1'/><path d='m64 51 3 3 6-7'/></g>}</g>
  </svg>;
}
