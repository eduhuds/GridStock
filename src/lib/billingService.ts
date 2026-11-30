import crypto from 'node:crypto';
import { abacate, assertMode, paymentUrl, verifiedProduct, billingConfigured, ProviderError } from './abacatepay';
import { DAY_MS, TRIAL_DAYS, billingPlans, billingSummary, type BillingAccount, type BillingPlan } from './billingPlans';
import { changeBilling, readBilling } from './billingStore';
import { type Company } from './companies';
interface Checkout {id:string;externalId:string;url:string;status:string;devMode:boolean;customerId:string;amount:number;paidAmount:number;updatedAt:string;items:{id:string;quantity:number}[]}
interface Subscription {id:string;checkoutId:string;customerId:string;amount:number;status:string;devMode:boolean;updatedAt:string;currentPeriodEnd?:string;currentPeriodStart?:string}
interface Payment {id:string;amount:number;paidAmount?:number;status:string;updatedAt:string;createdAt:string}
export interface BillingEvent {id:string;event:string;apiVersion:number;devMode:boolean;data:{checkout?:Checkout;subscription?:Subscription;payment?:Payment}}
export function addMonths(timestamp:number, months:number) {
  const d=new Date(timestamp), day=d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth()+months);
  const end=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate(); d.setUTCDate(Math.min(day,end)); return d.getTime();
}
export function applyProviderState(a:BillingAccount, checkout:Checkout, sub:Subscription, payment?:Payment, event?:string) {
  if (!a.checkout || checkout.externalId!==a.checkout.externalId || (a.checkout.id && checkout.id!==a.checkout.id) || sub.checkoutId!==checkout.id || (a.subscriptionId && a.subscriptionId!==sub.id)) throw new Error('Assinatura não corresponde à empresa.');
  assertMode(checkout.devMode); assertMode(sub.devMode);
  const plan=a.checkout.plan, expected=a.checkout.amountCents ?? a.payments.at(-1)?.amountCents ?? billingPlans[plan].amountCents;
  if (checkout.amount!==expected || sub.amount!==expected) throw new Error('Valor da assinatura divergente.');
  const timestamp=Date.parse(sub.updatedAt);
  if (!Number.isFinite(timestamp)) throw new Error('Data de assinatura inválida.');
  const paid=payment && ['PAID','APPROVED'].includes(payment.status);
  if (paid) {
    const paidAt=Date.parse(payment.updatedAt || payment.createdAt);
    if (!Number.isFinite(paidAt) || payment.amount!==expected || (payment.paidAmount ?? payment.amount)!==expected) throw new Error('Pagamento inválido.');
    // A payment ID is unique across retries and event types. Refunds cannot be undone by a late paid event.
    if (!a.payments.some(p=>p.id===payment.id)) a.payments.push({id:payment.id,amountCents:expected,paidAt,status:'paid'});
  }
  if (payment && (event==='checkout.refunded' || event==='checkout.disputed')) {
    const existing=a.payments.find(p=>p.id===payment.id);
    const paidAt=Date.parse(payment.createdAt);
    if (existing) existing.status=event==='checkout.refunded'?'refunded':'disputed';
    else if (Number.isFinite(paidAt)) a.payments.push({id:payment.id,amountCents:expected,paidAt,status:event==='checkout.refunded'?'refunded':'disputed'});
  }
  a.plan=plan; a.subscriptionId=sub.id; a.customerId=sub.customerId; a.checkout.id=checkout.id;a.checkout.amountCents=expected;
  a.checkout.url=paymentUrl(checkout.url);
  if (timestamp>=a.providerUpdatedAt) { a.providerStatus=sub.status; a.providerUpdatedAt=timestamp; }
  const latest=a.payments.filter(p=>p.paidAt>=a.checkout!.startedAt).sort((x,y)=>y.paidAt-x.paidAt)[0];
  if (latest) {
    a.revoked=latest.status!=='paid';
    // Prefer provider cycle boundaries; older API responses omit them. Fallback uses payment time, never webhook arrival.
    const end=Date.parse(sub.currentPeriodEnd || '');
    a.paidUntil=Math.max(a.paidUntil, Number.isFinite(end) ? end : addMonths(latest.paidAt,billingPlans[plan].months));
  }
  // Checkout refund/dispute events have no data.payment in API v2. Use the freshly fetched status,
  // not the delivered event status, so a delayed dispute event cannot undo a won dispute.
  if (['REFUNDED','DISPUTED','CHARGEBACK','LOST'].includes(checkout.status)) {
    a.revoked=true;
    if (latest && Date.parse(checkout.updatedAt)>=latest.paidAt) latest.status=checkout.status==='REFUNDED'?'refunded':'disputed';
  } else if (checkout.status==='PAID' && latest?.status==='disputed') {
    latest.status='paid';a.revoked=false;
  }
}
export async function startCheckout(company:Company, plan:BillingPlan) {
  if (!billingConfigured()) throw new Error('Pagamentos ainda não configurados. Fale com o suporte.');
  const productId=await verifiedProduct(plan);
  const existing=await readBilling(company);
  if (existing.subscriptionId && existing.providerStatus==='CANCELLED' && existing.paidUntil<=Date.now()) {
    await changeBilling(company,a=>{if(a.providerStatus==='CANCELLED' && a.paidUntil<=Date.now()){a.audit.push({at:Date.now(),actor:'system',action:`Nova contratação após encerramento: ${a.subscriptionId}`});a.subscriptionId=null;a.customerId=null;a.checkout=null;a.providerStatus=null;a.providerUpdatedAt=0;}});
    return startCheckout(company,plan);
  }
  if (existing.subscriptionId) throw new Error('Sua empresa já possui uma assinatura. Gerencie-a pelo portal de pagamentos ou fale com o suporte para trocar o ciclo.');
  if (billingSummary(existing).status==='courtesy') throw new Error('Sua empresa está em cortesia e não precisa pagar.');
  if (existing.checkout?.url) {
    if (existing.checkout.plan!==plan) throw new Error('Já existe um checkout de outro ciclo. Fale com o suporte para substituí-lo sem duplicar a cobrança.');
    return paymentUrl(existing.checkout.url);
  }
  const externalId=`gridstock-${company.id}-${crypto.randomUUID()}`;
  const claimed=await changeBilling(company,a=>{
    if (a.subscriptionId || a.checkout) return;
    a.checkout={externalId,id:null,url:null,plan,startedAt:Date.now(),amountCents:billingPlans[plan].amountCents};
  });
  if (claimed.checkout?.externalId!==externalId) {
    // Never repeat an uncertain POST. Recover an already-created checkout through its durable reference.
    if (!claimed.checkout) throw new Error('Tente novamente.');
    let recovered:Checkout;
    try { recovered=await abacate<Checkout>(`/subscriptions/checkouts/get?externalId=${encodeURIComponent(claimed.checkout.externalId)}`); }
    catch { throw new Error('Checkout em processamento. Aguarde e tente novamente. Se persistir, fale com o suporte.'); }
    assertMode(recovered.devMode);
    const url=paymentUrl(recovered.url);
    await changeBilling(company,a=>{if(a.checkout?.externalId===recovered.externalId) {a.checkout.id=recovered.id;a.checkout.url=url;}});
    if (claimed.checkout.plan!==plan) throw new Error('Checkout recuperado de outro ciclo. Selecione o ciclo original.');
    return url;
  }
  const origin=new URL(process.env.GRIDSTOCK_PUBLIC_URL!);
  if (origin.protocol!=='https:' && !['localhost','127.0.0.1'].includes(origin.hostname)) throw new Error('Configure o endereço público HTTPS.');
  const back=new URL(`/empresa/${company.slug}?billing=1`,origin).href;
  let checkout:Checkout;
  try {
    checkout=await abacate<Checkout>('/subscriptions/create',{items:[{id:productId,quantity:1}],methods:process.env.ABACATEPAY_PIX_AUTOMATIC==='true'?['CARD','PIX']:['CARD'],externalId,returnUrl:back,completionUrl:back,metadata:{companyId:company.id},card:{maxInstallments:1,passFeesToCustomer:false}});
  } catch(error) {
    if (error instanceof ProviderError && [400,401,403,422].includes(error.status)) await changeBilling(company,a=>{if(a.checkout?.externalId===externalId)a.checkout=null;});
    throw error;
  }
  assertMode(checkout.devMode);
  if (checkout.externalId!==externalId || checkout.amount!==billingPlans[plan].amountCents) throw new Error('Checkout divergente. Contate o suporte.');
  const url=paymentUrl(checkout.url);
  await changeBilling(company,a=>{if(a.checkout?.externalId===externalId){a.checkout.id=checkout.id;a.checkout.url=url;}});
  return url;
}
export async function reconcileBilling(company:Company, event?:BillingEvent) {
  const account=await readBilling(company);
  if (!account.checkout) return account;
  const checkout=await abacate<Checkout>(`/subscriptions/checkouts/get?externalId=${encodeURIComponent(account.checkout.externalId)}`);
  assertMode(checkout.devMode);
  if (checkout.status!=='PAID' && !account.subscriptionId && !event?.data.subscription) return account;
  const sub=await abacate<Subscription>(`/subscriptions/get?${account.subscriptionId?`id=${encodeURIComponent(account.subscriptionId)}`:`externalId=${encodeURIComponent(account.checkout.externalId)}`}`);
  if (event?.data.subscription && event.data.subscription.id!==sub.id) throw new Error('Evento de outra assinatura.');
  if (event?.data.checkout && event.data.checkout.id!==checkout.id) throw new Error('Evento de outro checkout.');
  // Only signed webhook payments enter the ledger. A redirect or a query parameter never grants access.
  return changeBilling(company,a=>applyProviderState(a,checkout,sub,event?.data.payment,event?.event));
}
export async function customerPortal(company:Company) {
  const a=await readBilling(company);
  if (!a.customerId || !a.checkout?.id || !a.subscriptionId) throw new Error('O portal fica disponível após a confirmação da assinatura.');
  const portal=await abacate<{url:string;devMode:boolean}>('/customer-portal/create',{customerId:a.customerId,checkoutId:a.checkout.id});
  assertMode(portal.devMode); return paymentUrl(portal.url);
}
export async function discardPendingCheckout(company:Company) {
  const a=await readBilling(company);
  if(a.subscriptionId)throw new Error('Gerencie a assinatura existente pelo portal.');
  if(!a.checkout)return;
  let checkout:Checkout;
  try{checkout=await abacate<Checkout>(`/subscriptions/checkouts/get?externalId=${encodeURIComponent(a.checkout.externalId)}`);}
  catch(error){
    // An ambiguous creation can still be in flight. Only clear a definitively absent checkout after 5 minutes.
    if(!(error instanceof ProviderError) || !/not found/i.test(error.detail) || Date.now()-a.checkout.startedAt<300000)throw error;
    await changeBilling(company,current=>{if(!current.subscriptionId && current.checkout?.externalId===a.checkout!.externalId)current.checkout=null;});return;
  }
  assertMode(checkout.devMode);
  if(checkout.status!=='PENDING')throw new Error('Este checkout já foi processado. Verifique o pagamento antes de continuar.');
  await abacate(`/subscriptions/checkouts/delete?id=${encodeURIComponent(checkout.id)}`,{});
  await changeBilling(company,current=>{if(current.subscriptionId)throw new Error('Pagamento confirmado durante a alteração. Atualize a página.');if(current.checkout?.externalId===a.checkout!.externalId)current.checkout=null;});
}

// A durable claim keeps the 48-hour interval across browsers, admins and instances.
export async function claimTrialReminder(company: Company, now = Date.now()) {
  const claimId = crypto.randomUUID();
  const nextDue = (a: BillingAccount) => Math.max(
    a.trialEndsAt - TRIAL_DAYS * DAY_MS + 2 * DAY_MS,
    a.trialReminder ? a.trialReminder.shownAt + 2 * DAY_MS : 0,
  );
  const account = await changeBilling(company, a => {
    if (billingSummary(a, now).status !== 'trial' || a.subscriptionId || now < nextDue(a)) return;
    a.trialReminder = { shownAt: now, claimId };
  });
  return { show: account.trialReminder?.claimId === claimId, nextAt: nextDue(account) };
}
