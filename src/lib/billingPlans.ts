export const TRIAL_DAYS = 30;
export const DAY_MS = 86_400_000;
export const billingPlans = {
  monthly: { name: 'Completo mensal', amountCents: 25000, cycle: 'MONTHLY', months: 1 },
  annual: { name: 'Completo anual', amountCents: 220000, cycle: 'ANNUALLY', months: 12 },
} as const;
export type BillingPlan = keyof typeof billingPlans;
export type BillingStatus = 'trial' | 'active' | 'expired' | 'cancelled' | 'courtesy' | 'revoked';
export interface BillingPayment { id: string; amountCents: number; paidAt: number; status: 'paid' | 'refunded' | 'disputed' }
export interface BillingAccount {
  trialReminder?: { shownAt: number; claimId: string };
  companyId: string; trialEndsAt: number; plan: BillingPlan | null;
  courtesy: boolean; courtesyReason: string; courtesyUntil: number | null;
  subscriptionId: string | null; customerId: string | null;
  providerStatus: string | null; providerUpdatedAt: number; paidUntil: number;
  revoked: boolean; checkout: { externalId: string; id: string | null; url: string | null; plan: BillingPlan; startedAt: number; amountCents?: number } | null;
  payments: BillingPayment[]; audit: { at: number; action: string; actor: string }[];
}
export function initialBilling(company: { id: string; createdAt: number }): BillingAccount {
  return { companyId: company.id, trialEndsAt: company.createdAt + TRIAL_DAYS * DAY_MS, plan: null,
    courtesy: false, courtesyReason: '', courtesyUntil: null, subscriptionId: null, customerId: null,
    providerStatus: null, providerUpdatedAt: 0, paidUntil: 0, revoked: false, checkout: null, payments: [], audit: [] };
}
export function billingSummary(account: BillingAccount, now = Date.now()) {
  const courtesy = account.courtesy && (account.courtesyUntil === null || account.courtesyUntil > now);
  const paid = !account.revoked && account.paidUntil > now;
  const trial = !account.revoked && account.trialEndsAt > now;
  const status: BillingStatus = courtesy ? 'courtesy' : account.revoked ? 'revoked' : paid ? (account.providerStatus === 'CANCELLED' ? 'cancelled' : 'active') : trial ? 'trial' : 'expired';
  return { status, allowed: courtesy || paid || trial, trialEndsAt: account.trialEndsAt,
    daysRemaining: Math.max(0, Math.ceil((account.trialEndsAt - now) / DAY_MS)),
    paidUntil: account.paidUntil, plan: account.plan, courtesyUntil: account.courtesyUntil,
    hasSubscription: !!account.subscriptionId, pendingPlan: account.checkout?.plan || null,
    mrrCents: paid && !courtesy && account.providerStatus === 'ACTIVE' && account.plan ? (account.checkout?.amountCents ?? account.payments.at(-1)?.amountCents ?? billingPlans[account.plan].amountCents) / billingPlans[account.plan].months : 0 };
}
export type BillingSummary = ReturnType<typeof billingSummary>;
export const billingStatusLabels: Record<BillingStatus, string> = { trial: 'Teste grátis', active: 'Assinatura ativa', expired: 'Acesso vencido', cancelled: 'Cancelada · período pago', courtesy: 'Cortesia', revoked: 'Pagamento estornado ou contestado' };
