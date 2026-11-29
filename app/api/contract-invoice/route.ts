import artifact from '../../../src/generated/bervis-invoices.json';
import { InvoiceReadError, verifiedInvoice, type ReadRpc } from '../../../src/invoice-read';

const publicRpc='https://evm-testnet.qore.host';
function reader(endpoint:string,signal:AbortSignal):ReadRpc {
  return async (method,params)=>{
    let response:Response;
    try {
      response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params}),cache:'no-store',signal});
    } catch {throw new InvoiceReadError('unavailable');}
    if(!response.ok)throw new InvoiceReadError(response.status===429||response.status===408||response.status>=500?'unavailable':'state');
    let reply;
    try {reply=await response.json();}catch{throw new InvoiceReadError(signal.aborted?'unavailable':'state');}
    if(reply?.jsonrpc!=='2.0'||reply.id!==1||reply.error||!Object.hasOwn(reply,'result'))throw new InvoiceReadError('state');
    return reply.result;
  };
}
export async function GET(request:Request) {
  const params=new URL(request.url).searchParams;
  const issuer=params.get('issuer')??'',id=params.get('id')??'',tx=params.get('tx')??undefined;
  const headers={'Cache-Control':'no-store'};
  try {
    const primary=process.env.DIANA_EVM_RPC_URL?.trim()||publicRpc;
    if(new URL(primary).protocol!=='https:')throw new InvoiceReadError('unavailable');
    const endpoints=[...new Set([primary,publicRpc])];
    for(const [index,endpoint] of endpoints.entries()) {
      try {
        const snapshot=await verifiedInvoice(reader(endpoint,AbortSignal.timeout(10000)),artifact.runtime,issuer,id,tx);
        return Response.json(snapshot,{headers});
      }catch(error){if(!(error instanceof InvoiceReadError)||error.code!=='unavailable'||index===endpoints.length-1)throw error;}
    }
    throw new InvoiceReadError('unavailable');
  }catch(error){
    const failure=error instanceof InvoiceReadError?error:new InvoiceReadError('state');
    return Response.json({code:failure.code,error:failure.message},{status:failure.code==='unavailable'?503:failure.code==='reference'?400:502,headers});
  }
}
