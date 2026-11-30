'use client';
import { useEffect, useRef, useState } from 'react';
import TrialSubscriptionPrompt from './TrialSubscriptionPrompt';
import { billingPlans, billingStatusLabels, type BillingSummary, type BillingPayment } from '@/lib/billingPlans';
import { WHATSAPP_URL } from './landing/config';
export const money=(cents:number)=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);
export const billingDate=(timestamp:number)=>timestamp?new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}).format(timestamp):'—';
type Api=(method:string,url:string,body?:unknown)=>Promise<any>;
export default function BillingPanel({billing,admin,api,onChange,blocked=false}:{billing:BillingSummary;admin:boolean;api:Api;onChange:(b:BillingSummary)=>void;blocked?:boolean}) {
  const [open,setOpen]=useState(blocked),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const panel = useRef<HTMLElement>(null);
  const [payments,setPayments]=useState<BillingPayment[]>([]);
  useEffect(()=>{if(blocked)setOpen(true);},[blocked]);
  useEffect(()=>{if(open && admin)api('GET','/api/billing').then(data=>setPayments(data.payments || [])).catch(e=>setError(e.message));},[open,admin,api]);
  async function action(action:string,plan?:string) {
    setBusy(true);setError('');
    try {const result=await api('POST','/api/billing',{action,plan});if(result.url)window.location.assign(result.url);if(result.billing)onChange(result.billing);}
    catch(e){setError(e instanceof Error?e.message:'Não foi possível concluir.');}finally{setBusy(false);}
  }
  return <section ref={panel} className="billing-panel" aria-label="Assinatura da empresa">
    <TrialSubscriptionPrompt billing={billing} enabled={admin && !blocked && !open} api={api} onSubscribe={() => {
      setOpen(true);
      panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }} />
    <div className="billing-heading"><div><strong>{billingStatusLabels[billing.status]}</strong><p>{billing.status==='trial'?`${billing.daysRemaining} dias restantes · teste até ${billingDate(billing.trialEndsAt)}`:billing.status==='courtesy'?`Acesso cortesia${billing.courtesyUntil?` até ${billingDate(billing.courtesyUntil)}`:''}`:billing.paidUntil>Date.now()?`Período pago até ${billingDate(billing.paidUntil)}`:'A operação está bloqueada. Regularize a assinatura para continuar.'}</p></div>{admin && !blocked && <button className="button secondary" onClick={()=>setOpen(!open)}>{open?'Fechar pagamentos':'Plano e pagamentos'}</button>}</div>
    {!admin && blocked && <p>Peça ao administrador da sua empresa para acessar esta tela e realizar o pagamento.</p>}
    {admin && open && <><p>Todos os recursos de estoque e equipe em campo. O teste dura 30 dias, sem cartão. A assinatura começa a ser cobrada quando você contrata, inclusive se contratar antes do fim do teste.</p>
      {(!billing.hasSubscription || billing.status==='expired') && billing.status!=='courtesy' && <div className="billing-plans">{Object.entries(billingPlans).map(([id,plan])=><article key={id}><h3>{plan.name}</h3><strong>{money(plan.amountCents)}<small>/{id==='annual'?'ano':'mês'}</small></strong><p>{id==='annual'?`${money(plan.amountCents/12)}/mês equivalente. Cobrança anual única; economize R$ 800 por ano.`:'Cobrança mensal recorrente.'}</p><p>Até 100 usuários e 100 estoques. Os dois ciclos incluem os mesmos recursos.</p><button className="button" disabled={busy || (!billing.hasSubscription && !!billing.pendingPlan && billing.pendingPlan!==id)} onClick={()=>action('checkout',id)}>{busy?'Aguarde…':billing.pendingPlan===id?'Continuar pagamento':`Assinar ${id==='annual'?'anual':'mensal'}`}</button></article>)}</div>}
      {!billing.hasSubscription && billing.pendingPlan && <button className="button secondary" disabled={busy} onClick={()=>action('discard')}>Descartar checkout pendente para escolher outro ciclo</button>}
      <p>CPF ou CNPJ e dados de pagamento são informados no checkout seguro da AbacatePay.</p>
      <div className="billing-actions">{billing.hasSubscription && <button className="button" disabled={busy} onClick={()=>action('portal')}>Gerenciar pagamentos e cancelamento</button>}<button className="button secondary" disabled={busy} onClick={()=>action('refresh')}>Já paguei · verificar</button><a className="text-link" href={WHATSAPP_URL} target="_blank" rel="noreferrer">Falar com o suporte</a></div>
      <small>A confirmação pode levar alguns instantes. Cancelamentos mantêm o acesso até o fim do período pago; estornos e contestações suspendem o acesso.</small>
      {error && <p className="error" role="alert">{error}</p>}
      {payments.length>0 && <div className="billing-history"><h3>Pagamentos confirmados</h3>{[...payments].reverse().map(p=><p key={p.id}>{billingDate(p.paidAt)} · {money(p.amountCents)} · {p.status==='paid'?'Pago':p.status==='refunded'?'Estornado':'Contestado'}</p>)}</div>}
    </>}
  </section>;
}
