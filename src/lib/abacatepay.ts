import crypto from 'node:crypto';
import { billingPlans, type BillingPlan } from './billingPlans';
export class ProviderError extends Error { constructor(public status: number, public detail: string) { super('Não foi possível consultar a AbacatePay. Tente novamente ou fale com o suporte.'); } }
export async function abacate<T>(endpoint: string, body?: unknown): Promise<T> {
  const key = process.env.ABACATEPAY_API_KEY;
  if (!key) throw new Error('Pagamentos ainda não configurados. Fale com o suporte para ativar sua assinatura.');
  const response = await fetch(`https://api.abacatepay.com/v2${endpoint}`, {
    method: body === undefined ? 'GET' : 'POST', cache: 'no-store', redirect: 'error',
    headers: {Authorization:`Bearer ${key}`, 'Content-Type':'application/json'},
    body: body === undefined ? undefined : JSON.stringify(body), signal:AbortSignal.timeout(15000),
  });
  const result = await response.json();
  if (!response.ok || result.error || result.success === false || !result.data) throw new ProviderError(response.status, String(result.error || 'Invalid response'));
  return result.data as T;
}
export function paymentUrl(value: unknown) {
  const url = new URL(String(value));
  if (url.protocol !== 'https:' || !['app.abacatepay.com','portal.abacatepay.com'].includes(url.hostname)) throw new Error('Endereço de pagamento inválido.');
  return url.href;
}
export function billingConfigured() { return !!(process.env.ABACATEPAY_API_KEY && process.env.ABACATEPAY_PRODUCT_MONTHLY && process.env.ABACATEPAY_PRODUCT_ANNUAL && process.env.GRIDSTOCK_PUBLIC_URL && process.env.ABACATEPAY_WEBHOOK_SECRET); }
export function expectedDevMode() {
  if (!['test','production'].includes(process.env.ABACATEPAY_MODE || '')) throw new Error('Configure ABACATEPAY_MODE como test ou production.');
  return process.env.ABACATEPAY_MODE === 'test';
}
export function assertMode(devMode: unknown) { if (devMode !== expectedDevMode()) throw new Error('Ambiente de pagamento incompatível.'); }
export async function verifiedProduct(plan: BillingPlan) {
  const id = process.env[plan === 'monthly' ? 'ABACATEPAY_PRODUCT_MONTHLY' : 'ABACATEPAY_PRODUCT_ANNUAL'];
  if (!id) throw new Error('Plano ainda não configurado na AbacatePay.');
  const p = await abacate<{id:string;price:number;cycle:string;currency:string;trialDays?:number|null}>(`/products/get?id=${encodeURIComponent(id)}`);
  if (p.id !== id || p.price !== billingPlans[plan].amountCents || p.cycle !== billingPlans[plan].cycle || p.currency !== 'BRL' || p.trialDays) throw new Error('O produto da AbacatePay não corresponde ao plano anunciado.');
  return id;
}
const PUBLIC_KEY = 't9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9';
function equal(a: string, b: string) { const x=Buffer.from(a),y=Buffer.from(b); return x.length===y.length && crypto.timingSafeEqual(x,y); }
export function verifyWebhook(req: Request, raw: string) {
  const secret = process.env.ABACATEPAY_WEBHOOK_SECRET;
  if (!secret || secret.length < 32) throw new Error('Webhook não configurado.');
  const received=req.headers.get('x-webhook-secret') || new URL(req.url).searchParams.get('webhookSecret') || '';
  const signature=crypto.createHmac('sha256', PUBLIC_KEY).update(raw).digest('base64');
  return equal(received,secret) && equal(req.headers.get('x-webhook-signature') || '', signature);
}
