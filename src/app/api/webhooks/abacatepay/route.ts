import { boundedJsonBody, secureRoute } from '@/lib/apiSecurity';
import { verifyWebhook, assertMode } from '@/lib/abacatepay';
import { listCompanies } from '@/lib/companies';
import { readBilling } from '@/lib/billingStore';
import { reconcileBilling, type BillingEvent } from '@/lib/billingService';
import { pullPlatformFromSupabase } from '@/lib/supabaseStore';
export const dynamic='force-dynamic';
export const runtime='nodejs';
export const POST = secureRoute(async (req:Request) => {
  let raw:string;
  try {raw=await boundedJsonBody(req) || ''; } catch {return Response.json({error:'Corpo inválido.'},{status:400});}
  try {if(!verifyWebhook(req,raw)) return Response.json({error:'Assinatura inválida.'},{status:401});}
  catch {return Response.json({error:'Webhook não configurado.'},{status:503});}
  let event:BillingEvent;
  try {
    event=JSON.parse(raw);
    if (!event.id || event.apiVersion!==2 || !event.data) throw new Error();
    assertMode(event.devMode);
  } catch {return Response.json({error:'Evento ou ambiente inválido.'},{status:400});}
  if (!['subscription.completed','subscription.renewed','subscription.cancelled','subscription.payment_failed','subscription.plan_changed','checkout.refunded','checkout.disputed','checkout.lost'].includes(event.event)) return Response.json({received:true,ignored:true});
  try {
    await pullPlatformFromSupabase(true);
    for(const company of listCompanies()) {
      const a=await readBilling(company);
      if ((event.data.checkout?.externalId && a.checkout?.externalId===event.data.checkout.externalId) || (event.data.checkout?.id && a.checkout?.id===event.data.checkout.id) || (event.data.subscription?.id && a.subscriptionId===event.data.subscription.id)) {
        await reconcileBilling(company,event);
        return Response.json({received:true});
      }
    }
    // Another app may share the merchant. Never attach an unknown payment by CPF or customer alone.
    return Response.json({received:true,ignored:true});
  } catch {return Response.json({error:'Falha temporária ao confirmar pagamento.'},{status:503});}
});
