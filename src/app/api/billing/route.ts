import { secureRoute } from '@/lib/apiSecurity';
import { billingContext } from '@/lib/billingAccess';
import { billingSummary } from '@/lib/billingPlans';
import { billingConfigured } from '@/lib/abacatepay';
import { claimTrialReminder, startCheckout, customerPortal, reconcileBilling, discardPendingCheckout } from '@/lib/billingService';
import { readBilling } from '@/lib/billingStore';
export const dynamic='force-dynamic';
export const GET=secureRoute(async(req:Request)=>{
  try { const {account}=await billingContext(req,true); return Response.json({billing:billingSummary(account),payments:account.payments,configured:billingConfigured()}); }
  catch {return Response.json({error:'Não foi possível acessar os pagamentos. Entre como administrador da empresa.'},{status:403});}
});
export const POST=secureRoute(async(req:Request)=>{
  let context;
  try {context=await billingContext(req,true);} catch {return Response.json({error:'Acesso exclusivo do administrador da empresa.'},{status:403});}
  try {
    const body=await req.json();
    if (body.action==='trial-reminder') return Response.json(await claimTrialReminder(context.company));
    if (body.action==='discard') {await discardPendingCheckout(context.company);return Response.json({billing:billingSummary(await readBilling(context.company))});}
    if (body.action==='portal') return Response.json({url:await customerPortal(context.company)});
    if (body.action==='refresh') return Response.json({billing:billingSummary(await reconcileBilling(context.company))});
    if (body.action!=='checkout' || !['monthly','annual'].includes(body.plan)) return Response.json({error:'Selecione um plano válido.'},{status:400});
    return Response.json({url:await startCheckout(context.company,body.plan)});
  } catch(error) {return Response.json({error:error instanceof Error?error.message:'Não foi possível iniciar o pagamento.'},{status:400});}
});
