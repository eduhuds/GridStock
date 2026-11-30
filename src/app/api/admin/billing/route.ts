import { secureRoute } from '@/lib/apiSecurity';
import { listCompanies, requireMaster } from '@/lib/companies';
import { pullPlatformFromSupabase } from '@/lib/supabaseStore';
import { readBilling, changeBilling } from '@/lib/billingStore';
import { billingSummary } from '@/lib/billingPlans';
import { billingConfigured } from '@/lib/abacatepay';
import { landingFunnel } from '@/lib/landingAnalytics';
export const dynamic='force-dynamic';
export const GET=secureRoute(async(req:Request)=>{
  await pullPlatformFromSupabase();
  try {requireMaster(req);} catch {return Response.json({error:'Acesso restrito.'},{status:403});}
  const companies=await Promise.all(listCompanies().map(async company=>{
    const account=await readBilling(company);
    return {id:company.id,name:company.name,slug:company.slug,active:company.active,createdAt:company.createdAt,billing:billingSummary(account),payments:account.payments,courtesyReason:account.courtesyReason,audit:account.audit};
  }));
  return Response.json({companies,configured:billingConfigured(),mrrCents:companies.filter(c=>c.active).reduce((n,c)=>n+c.billing.mrrCents,0),funnel:await landingFunnel()});
});
export const PATCH=secureRoute(async(req:Request)=>{
  await pullPlatformFromSupabase();
  let actor:string;
  try {actor=requireMaster(req) || 'master';} catch {return Response.json({error:'Acesso restrito.'},{status:403});}
  try {
    const body=await req.json();
    const company=listCompanies().find(c=>c.id===body.companyId);
    if(!company || body.action!=='courtesy' || typeof body.enabled!=='boolean') throw new Error('Solicitação inválida.');
    const reason=String(body.reason || '').trim();
    if(reason.length<5 || reason.length>300) throw new Error('Informe um motivo de 5 a 300 caracteres.');
    const until=body.until?Date.parse(String(body.until)):null;
    if(until!==null && (!Number.isFinite(until) || until<=Date.now())) throw new Error('Informe uma data futura.');
    const account=await changeBilling(company,a=>{
      if(body.enabled && a.subscriptionId && a.providerStatus!=='CANCELLED') throw new Error('Cancele a recorrência na AbacatePay antes de conceder cortesia, para evitar novas cobranças.');
      if(body.enabled && a.checkout && !a.subscriptionId) throw new Error('Existe um checkout pendente. Resolva-o antes de conceder cortesia.');
      a.courtesy=body.enabled;a.courtesyReason=reason;a.courtesyUntil=body.enabled?until:null;
      a.audit.push({at:Date.now(),actor,action:`${body.enabled?'Cortesia concedida':'Cortesia revogada'}: ${reason}`});
    });
    return Response.json({billing:billingSummary(account)});
  } catch(error) {return Response.json({error:error instanceof Error?error.message:'Falha ao alterar cortesia.'},{status:400});}
});
