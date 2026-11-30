const {test,after}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'gridstock-billing-'));
process.env.GRIDSTOCK_DB=':memory:';process.env.GRIDSTOCK_STORAGE_MODE='local';process.env.GRIDSTOCK_INITIAL_MODE='empty';
process.env.ABACATEPAY_MODE='test';process.env.ABACATEPAY_WEBHOOK_SECRET='test-secret-with-at-least-thirty-two-characters';
execFileSync(process.execPath,[path.join(root,'node_modules/typescript/bin/tsc'),'--ignoreConfig','src/lib/billingService.ts','src/lib/billingAccess.ts','src/lib/apiSecurity.ts','src/lib/landingAnalytics.ts','--outDir',temp,'--module','commonjs','--target','es2022','--skipLibCheck','--esModuleInterop','--types','node'],{cwd:root});
fs.symlinkSync(path.join(root,'node_modules'),path.join(temp,'node_modules'),'junction');
const p=require(path.join(temp,'billingPlans.js')),service=require(path.join(temp,'billingService.js')),store=require(path.join(temp,'billingStore.js')),provider=require(path.join(temp,'abacatepay.js')),companies=require(path.join(temp,'companies.js')),db=require(path.join(temp,'db.js')),security=require(path.join(temp,'apiSecurity.js'));
const now=Date.now(),company={id:'test-billing',createdAt:now-31*p.DAY_MS};
const checkout={id:'bill_test',externalId:'gridstock-reference',url:'https://app.abacatepay.com/pay/bill_test',status:'PAID',devMode:true,customerId:'cust_test',amount:25000,paidAmount:25000,updatedAt:new Date(now).toISOString()};
const sub={id:'subs_test',checkoutId:'bill_test',customerId:'cust_test',amount:25000,status:'ACTIVE',devMode:true,updatedAt:new Date(now).toISOString()};
const payment={id:'pay_test',amount:25000,paidAmount:25000,status:'PAID',createdAt:new Date(now).toISOString(),updatedAt:new Date(now).toISOString()};
function account(){const a=p.initialBilling(company);a.checkout={externalId:checkout.externalId,id:checkout.id,url:checkout.url,plan:'monthly',startedAt:now};return a;}
after(()=>{for(const conn of global.companyDbs?.values()||[])conn.close();db.getDb().close();fs.unlinkSync(path.join(temp,'node_modules'));fs.rmSync(temp,{recursive:true,force:true});});
test('trial expires exactly after 30 days, not after the next login',()=>{
 const a=p.initialBilling({id:'one',createdAt:now});assert.equal(p.billingSummary(a,now).daysRemaining,30);
 assert.equal(p.billingSummary(a,now+30*p.DAY_MS-1).allowed,true);assert.equal(p.billingSummary(a,now+30*p.DAY_MS).allowed,false);
 assert.equal(p.billingSummary(p.initialBilling(company),now).allowed,false);
});
test('courtesy expires and does not restart trial or count in MRR',()=>{
 const a=account();a.courtesy=true;a.courtesyUntil=now+1000;
 assert.equal(p.billingSummary(a,now).status,'courtesy');assert.equal(p.billingSummary(a,now).mrrCents,0);
 assert.equal(p.billingSummary(a,now+1000).allowed,false);a.courtesy=false;assert.equal(p.billingSummary(a,now).allowed,false);
});
test('signed payment is idempotent; duplicates and old events do not extend a cycle',()=>{
 const a=account();service.applyProviderState(a,checkout,sub,payment);const end=a.paidUntil;
 service.applyProviderState(a,checkout,sub,payment);assert.equal(a.payments.length,1);assert.equal(a.paidUntil,end);assert.equal(p.billingSummary(a,now).mrrCents,25000);
 service.applyProviderState(a,checkout,{...sub,status:'CANCELLED',updatedAt:new Date(now+1000).toISOString()});
 service.applyProviderState(a,checkout,sub,payment);assert.equal(a.providerStatus,'CANCELLED');assert.equal(p.billingSummary(a,now).allowed,true);assert.equal(p.billingSummary(a,now).mrrCents,0);
});
test('annual MRR is normalized and calendar billing clamps end-of-month',()=>{
 const a=account();a.checkout.plan='annual';service.applyProviderState(a,{...checkout,amount:220000},{...sub,amount:220000},{...payment,amount:220000,paidAmount:220000});
 assert.equal(p.billingSummary(a,now).mrrCents,220000/12);
 assert.equal(new Date(service.addMonths(Date.parse('2028-01-31T12:00:00Z'),1)).toISOString(),'2028-02-29T12:00:00.000Z');
 assert.equal(new Date(service.addMonths(Date.parse('2028-02-29T12:00:00Z'),12)).toISOString(),'2029-02-28T12:00:00.000Z');
});
test('cross-company, amount tampering and test/production mismatch are rejected',()=>{
 assert.throws(()=>service.applyProviderState(account(),{...checkout,externalId:'other'},sub,payment));
 assert.throws(()=>service.applyProviderState(account(),checkout,{...sub,checkoutId:'other'},payment));
 assert.throws(()=>service.applyProviderState(account(),checkout,{...sub,amount:1},payment));
 assert.throws(()=>service.applyProviderState(account(),checkout,sub,{...payment,paidAmount:1}));
 assert.throws(()=>service.applyProviderState(account(),{...checkout,devMode:false},sub,payment));
});
test('refund payload without payment suspends access; delayed paid event cannot undo it',()=>{
 const a=account();service.applyProviderState(a,checkout,sub,payment);
 const refunded={...checkout,status:'REFUNDED',updatedAt:new Date(now+1000).toISOString()};
 service.applyProviderState(a,refunded,sub,undefined,'checkout.refunded');assert.equal(p.billingSummary(a,now).allowed,false);assert.equal(a.payments[0].status,'refunded');
 service.applyProviderState(a,refunded,sub,payment);assert.equal(p.billingSummary(a,now).allowed,false);
});
test('payment failure and redirect reconciliation alone do not grant access',()=>{
 const a=account();service.applyProviderState(a,checkout,sub);assert.equal(p.billingSummary(a,now).allowed,false);
 service.applyProviderState(a,checkout,sub,{...payment,status:'FAILED'});assert.equal(p.billingSummary(a,now).allowed,false);assert.equal(a.payments.length,0);
});
test('renewal advances only once and a failed next charge does not extend paid access',()=>{
 const a=account();service.applyProviderState(a,checkout,sub,payment);
 const renewedAt=service.addMonths(now,1),renewedSub={...sub,updatedAt:new Date(renewedAt).toISOString()};
 const renewal={...payment,id:'pay_renewal',createdAt:new Date(renewedAt).toISOString(),updatedAt:new Date(renewedAt).toISOString()};
 service.applyProviderState(a,checkout,renewedSub,renewal,'subscription.renewed');const end=a.paidUntil;
 assert.equal(end,service.addMonths(renewedAt,1));assert.equal(a.payments.length,2);
 service.applyProviderState(a,checkout,renewedSub,renewal,'subscription.renewed');assert.equal(a.payments.length,2);assert.equal(a.paidUntil,end);
 service.applyProviderState(a,checkout,renewedSub,{...renewal,id:'pay_failed',status:'FAILED'},'subscription.payment_failed');
 assert.equal(a.paidUntil,end);assert.equal(p.billingSummary(a,end).allowed,false);
});
test('signup funnel is counted separately from commercial contact and deduplicated',async()=>{
 const analytics=require(path.join(temp,'landingAnalytics.js'));const visitor=crypto.randomUUID();
 await analytics.recordLandingEvent(visitor,'signup');await analytics.recordLandingEvent(visitor,'signup');
 const funnel=await analytics.landingFunnel();assert.equal(funnel.signup,1);assert.equal(funnel.contact,0);
});
test('existing contracts retain their agreed amount and MRR after catalog repricing',()=>{
 const a=account();a.checkout.amountCents=14900;
 const oldCheckout={...checkout,amount:14900,paidAmount:14900},oldSub={...sub,amount:14900},oldPayment={...payment,amount:14900,paidAmount:14900};
 service.applyProviderState(a,oldCheckout,oldSub,oldPayment);assert.equal(p.billingSummary(a,now).mrrCents,14900);
 assert.throws(()=>service.applyProviderState(a,checkout,sub,payment));
 delete a.checkout.amountCents;service.applyProviderState(a,oldCheckout,oldSub,oldPayment);assert.equal(a.checkout.amountCents,14900);
});
test('provider URLs cannot redirect to another host',()=>{
 assert.equal(provider.paymentUrl(checkout.url),checkout.url);assert.throws(()=>provider.paymentUrl('https://app.abacatepay.com.evil.test/'));assert.throws(()=>provider.paymentUrl('javascript:alert(1)'));
});
test('webhook requires both secret and signature over raw body',()=>{
 const key='t9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9';
 const raw='{"event":"subscription.completed"}',sig=crypto.createHmac('sha256',key).update(raw).digest('base64');
 const req=new Request('http://local',{headers:{'x-webhook-secret':process.env.ABACATEPAY_WEBHOOK_SECRET,'x-webhook-signature':sig}});
 assert.equal(provider.verifyWebhook(req,raw),true);assert.equal(provider.verifyWebhook(req,raw+' '),false);
 assert.equal(provider.verifyWebhook(new Request('http://local',{headers:{'x-webhook-signature':sig}}),raw),false);
});
test('billing persists outside snapshot replacement and concurrent changes are retained',async()=>{
 await store.readBilling(company);
 await Promise.all(Array.from({length:5},(_,i)=>store.changeBilling(company,a=>a.audit.push({at:now,actor:'test',action:String(i)}))));
 assert.equal((await store.readBilling(company)).audit.length,5);
 companies.importPlatformRegistry({companies:[]});assert.equal((await store.readBilling(company)).audit.length,5);
});
test('all scoped operational API methods block expired companies while bootstrap redacts data',async()=>{
 const c=companies.saveCompany({name:'Trial expired',slug:'trial-expired',cpf:'52998224725',password:'a-strong-test-password'});
 const auth=companies.authenticateCompanyFallback('52998224725','a-strong-test-password')[0];
 await store.changeBilling(c,a=>{a.trialEndsAt=Date.now()-1;});
 let called=false;
 const handler=security.secureRoute(async()=>{called=true;return Response.json({ok:true});});
 const headers={'x-gridstock-company':c.slug,authorization:`Bearer ${auth.token}`};
 for(const method of ['GET','POST','PATCH','DELETE']){called=false;const r=await handler(new Request('http://local/api/products',{method,headers}),{});assert.equal(r.status,402);assert.equal(called,false);}
 const bootstrap=security.secureRoute(async()=>Response.json({user:auth.user,state:{secret:'stock-data'},users:[{secret:'user-data'}],audit:['audit-data']}));
 const result=await (await bootstrap(new Request('http://local/api/bootstrap',{headers}),{})).json();assert.equal(result.billing.allowed,false);assert.deepEqual(result.users,[]);assert.deepEqual(result.audit,[]);assert.equal(result.state.secret,undefined);
 await store.changeBilling(c,a=>{a.courtesy=true;});called=false;assert.equal((await handler(new Request('http://local/api/products',{headers}),{})).status,200);assert.equal(called,true);
});
test('checkout claims are exclusive and uncertain requests never blindly repeat POST',async()=>{
 const c={id:'checkout-concurrent',createdAt:now};
 process.env.ABACATEPAY_API_KEY='test-key';process.env.ABACATEPAY_PRODUCT_MONTHLY='prod_monthly';process.env.ABACATEPAY_PRODUCT_ANNUAL='prod_annual';process.env.GRIDSTOCK_PUBLIC_URL='http://localhost:3000';
 const original=global.fetch;let posts=0;
 global.fetch=async(url,options)=>{
   if(String(url).includes('/products/get'))return Response.json({data:{id:'prod_monthly',price:25000,cycle:'MONTHLY',currency:'BRL'}});
   if(options.method==='POST'){posts++;throw new Error('network timeout after provider accepted');}
   return Response.json({error:'Checkout not found'},{status:400});
 };
 try {await Promise.allSettled([service.startCheckout(c,'monthly'),service.startCheckout(c,'monthly')]);assert.equal(posts,1);await assert.rejects(service.startCheckout(c,'monthly'));assert.equal(posts,1);}finally{global.fetch=original;}
});

test('trial invitation starts on day two and is claimed once across simultaneous sessions',async()=>{
 const c={id:'trial-reminder',createdAt:now};
 assert.equal((await service.claimTrialReminder(c,now)).show,false);
 assert.equal((await service.claimTrialReminder(c,now+2*p.DAY_MS-1)).show,false);
 const results=await Promise.all(Array.from({length:3},()=>service.claimTrialReminder(c,now+2*p.DAY_MS)));
 assert.equal(results.filter(r=>r.show).length,1);
 assert.equal((await service.claimTrialReminder(c,now+4*p.DAY_MS-1)).show,false);
 assert.equal((await service.claimTrialReminder(c,now+4*p.DAY_MS)).show,true);
 assert.equal((await service.claimTrialReminder(c,now+30*p.DAY_MS)).show,false);
});
test('trial invitations exclude paid, subscribed, courtesy and revoked accounts',async()=>{
 for(const [id,patch] of [['paid',{paidUntil:now+40*p.DAY_MS}],['subscribed',{subscriptionId:'subs_existing'}],['courtesy',{courtesy:true}],['revoked',{revoked:true}]]){
  const c={id:'reminder-'+id,createdAt:now};await store.changeBilling(c,a=>Object.assign(a,patch));
  assert.equal((await service.claimTrialReminder(c,now+2*p.DAY_MS)).show,false);
 }
});
