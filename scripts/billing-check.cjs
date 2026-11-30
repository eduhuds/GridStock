// Read-only configuration checks plus an authenticated, ignored webhook diagnostic.
const fs = require('node:fs');
const crypto = require('node:crypto');
if (fs.existsSync('.env')) process.loadEnvFile('.env');
const required = ['ABACATEPAY_API_KEY','ABACATEPAY_WEBHOOK_SECRET','ABACATEPAY_PRODUCT_MONTHLY','ABACATEPAY_PRODUCT_ANNUAL','GRIDSTOCK_PUBLIC_URL','ABACATEPAY_WEBHOOK_URL','ABACATEPAY_WEBHOOK_ID','NEXT_PUBLIC_SUPABASE_URL','SUPABASE_SERVICE_ROLE_KEY'];
async function main() {
  for (const key of required) if (!process.env[key]) throw new Error(`Preencha ${key}.`);
  if (process.env.ABACATEPAY_MODE !== 'production' || process.env.GRIDSTOCK_STORAGE_MODE !== 'postgres') throw new Error('Use production e postgres.');
  if (process.env.ABACATEPAY_WEBHOOK_SECRET.length < 32) throw new Error('Secret deve ter pelo menos 32 caracteres.');
  const origin = new URL(process.env.GRIDSTOCK_PUBLIC_URL);
  if (origin.protocol !== 'https:' || origin.pathname !== '/' || origin.search || origin.hash) throw new Error('A URL pública deve ser uma origem HTTPS.');
  if (process.env.ABACATEPAY_WEBHOOK_URL !== new URL('/api/webhooks/abacatepay',origin).href) throw new Error('URL do webhook divergente.');
  async function api(endpoint) {
    const r = await fetch('https://api.abacatepay.com/v2'+endpoint,{headers:{Authorization:`Bearer ${process.env.ABACATEPAY_API_KEY}`},signal:AbortSignal.timeout(15000)});
    const body = await r.json();
    if (!r.ok || !body.data) throw new Error(`AbacatePay HTTP ${r.status}: ${endpoint.split('?')[0]}`);
    return body.data;
  }
  for (const [key,price,cycle] of [['MONTHLY',25000,'MONTHLY'],['ANNUAL',220000,'ANNUALLY']]) {
    const p = await api('/products/get?id='+encodeURIComponent(process.env['ABACATEPAY_PRODUCT_'+key]));
    if (p.devMode !== false || p.status !== 'ACTIVE' || p.price !== price || p.currency !== 'BRL' || p.cycle !== cycle || p.trialDays) throw new Error(`Produto ${key} divergente.`);
  }
  const events=['subscription.completed','subscription.renewed','subscription.cancelled','subscription.payment_failed','subscription.plan_changed','checkout.refunded','checkout.disputed','checkout.lost'];
  const hooks=await api('/webhooks/list');
  const hook=hooks.find(h=>h.id===process.env.ABACATEPAY_WEBHOOK_ID);
  if (!hook || hook.endpoint!==process.env.ABACATEPAY_WEBHOOK_URL || hook.devMode!==false || !hook.v2 || events.some(e=>!hook.events.includes(e))) throw new Error('Webhook de produção divergente.');
  const {createClient}=require('@supabase/supabase-js');
  const sb=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY);
  for (const table of ['gridstock_state','billing_accounts','landing_events']) {
    const {error}=await sb.from(table).select('*',{head:true,count:'exact'});
    if(error) throw new Error(`Verifique a migração/permissão de ${table}.`);
  }
  console.log('ENV OK: chave, produtos, webhook e armazenamento de produção verificados.');
  const raw=JSON.stringify({id:crypto.randomUUID(),event:'gridstock.diagnostic',apiVersion:2,devMode:false,data:{}});
  const publicKey='t9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9';
  const result=await fetch(process.env.ABACATEPAY_WEBHOOK_URL,{method:'POST',headers:{'Content-Type':'application/json','x-webhook-secret':process.env.ABACATEPAY_WEBHOOK_SECRET,'x-webhook-signature':crypto.createHmac('sha256',publicKey).update(raw).digest('base64')},body:raw,signal:AbortSignal.timeout(20000)});
  if(result.status!==200)throw new Error(`Deploy ainda não validado: webhook HTTP ${result.status}. Importe o .env em Production e faça Redeploy.`);
  console.log('Webhook publicado: diagnóstico autenticado HTTP 200. Nenhuma cobrança realizada.');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
