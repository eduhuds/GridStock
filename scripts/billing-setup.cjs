const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const envPath=path.resolve('.env');
if(fs.existsSync(envPath))process.loadEnvFile(envPath);
function setEnv(name,value){
  if(/[\r\n]/.test(value))throw new Error('Valor inválido.');
  let text=fs.existsSync(envPath)?fs.readFileSync(envPath,'utf8'):'';
  const line=`${name}=${value}`;
  text=new RegExp(`^${name}=.*$`,'m').test(text)?text.replace(new RegExp(`^${name}=.*$`,'m'),()=>line):text+`\n${line}\n`;
  fs.writeFileSync(envPath,text);process.env[name]=value;
}
async function api(endpoint,body){
  const r=await fetch('https://api.abacatepay.com/v2'+endpoint,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${process.env.ABACATEPAY_API_KEY}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
  const d=await r.json();
  if(!r.ok||d.error||!d.data){const error=new Error(`AbacatePay ${r.status}: confira permissões e configuração (${endpoint.split('?')[0]}).`);error.notFound=/not found/i.test(String(d.error));throw error;}
  return d.data;
}
async function main(){
  if(!process.env.ABACATEPAY_API_KEY)throw new Error('Preencha ABACATEPAY_API_KEY no .env com sua chave v2 de Modo Teste.');
  if(process.env.ABACATEPAY_MODE!=='test')throw new Error('Este assistente é exclusivo do Modo Teste. Configure produtos e webhook de produção conforme docs/billing.md.');
  if(!process.env.ABACATEPAY_WEBHOOK_SECRET)setEnv('ABACATEPAY_WEBHOOK_SECRET',crypto.randomBytes(32).toString('hex'));
  const {billingPlans}=await import('../src/lib/billingPlans.ts');
  for(const [key,plan] of Object.entries(billingPlans)){
    const variable=key==='monthly'?'ABACATEPAY_PRODUCT_MONTHLY':'ABACATEPAY_PRODUCT_ANNUAL';
    const externalId=`gridstock-completo-${key}-${plan.amountCents}-v2`;
    let product;
    try{product=await api(`/products/get?${process.env[variable]?'id='+encodeURIComponent(process.env[variable]):'externalId='+externalId}`);}
    catch(e){if(!e.notFound)throw e;product=await api('/products/create',{externalId,name:`GridStock ${plan.name}`,price:plan.amountCents,currency:'BRL',cycle:plan.cycle});}
    if(product.price!==plan.amountCents||product.cycle!==plan.cycle||product.trialDays){
      try{product=await api('/products/get?externalId='+externalId);}catch(e){if(!e.notFound)throw e;product=await api('/products/create',{externalId,name:`GridStock ${plan.name}`,price:plan.amountCents,currency:'BRL',cycle:plan.cycle});}
      if(product.price!==plan.amountCents||product.cycle!==plan.cycle||product.trialDays)throw new Error('Produto versionado diverge da oferta.');
    }
    setEnv(variable,product.id);console.log(`${plan.name}: configurado no .env.`);
  }
  const endpoint=process.env.ABACATEPAY_WEBHOOK_URL;
  if(!endpoint){console.log('Produtos prontos. Execute npm run billing:tunnel, preencha ABACATEPAY_WEBHOOK_URL e execute billing:setup novamente.');return;}
  if(!endpoint.startsWith('https://') || new URL(endpoint).pathname!=='/api/webhooks/abacatepay')throw new Error('Use a URL HTTPS do túnel com /api/webhooks/abacatepay.');
  const list=await api('/webhooks/list');
  const rows=Array.isArray(list)?list:(list.webhooks || list.items || []);
  if(rows.some(w=>w.endpoint===endpoint)){console.log('Webhook já cadastrado para esta URL. Confira no dashboard se o secret corresponde ao .env.');return;}
  await api('/webhooks/create',{name:'GridStock local (teste)',endpoint,secret:process.env.ABACATEPAY_WEBHOOK_SECRET,events:['subscription.completed','subscription.renewed','subscription.cancelled','subscription.payment_failed','subscription.plan_changed','checkout.refunded','checkout.disputed','checkout.lost']});
  console.log('Webhook de teste cadastrado. Reinicie o servidor local para carregar as variáveis.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
