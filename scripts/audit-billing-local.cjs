// Read-only verification of the isolated sandbox, provider and admin rendering.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {chromium}=require(process.env.GRIDSTOCK_PLAYWRIGHT_PATH);
process.loadEnvFile('.env');
(async()=>{
 assert.equal(process.env.ABACATEPAY_MODE,'test','This audit is sandbox-only');
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 try {
 const ctx=await browser.newContext({viewport:{width:1440,height:1000}});
 await ctx.addInitScript(()=>{localStorage.setItem('gridstock-master-token','cookie');localStorage.setItem('gridstock-cookie-consent-v1','accepted');localStorage.setItem('gridstock-analytics-choice','no');});
 const login=await ctx.request.post('http://localhost:3000/api/admin/login',{data:JSON.parse(fs.readFileSync('.tools/billing-admin.json'))});assert.equal(login.status(),200);
 const overview=await ctx.request.get('http://localhost:3000/api/admin/billing');assert.equal(overview.status(),200);const admin=await overview.json();
 const finance=await(await ctx.request.get('http://localhost:3000/api/admin/finance')).json();
 const db=new DatabaseSync(path.resolve('data/billing-sandbox/gridstock.db'),{readOnly:true});
 const results=[],products=[];
 for(const [key,amount,cycle] of [['MONTHLY',25000,'MONTHLY'],['ANNUAL',220000,'ANNUALLY']]){
   const r=await fetch('https://api.abacatepay.com/v2/products/get?id='+encodeURIComponent(process.env['ABACATEPAY_PRODUCT_'+key]),{headers:{Authorization:'Bearer '+process.env.ABACATEPAY_API_KEY},signal:AbortSignal.timeout(15000)});
   assert.equal(r.status,200);const {data:p}=await r.json();assert.equal(p.price,amount);assert.equal(p.cycle,cycle);assert.equal(p.currency,'BRL');assert.ok(!p.trialDays);products.push({cycle,amountCents:amount});
 }
 for(const slug of ['teste-abacatepay','tutorial-gridstock']){
   const company=admin.companies.find(c=>c.slug===slug);assert.ok(company);
   const a=JSON.parse(db.prepare('SELECT state FROM billing_accounts WHERE company_id=?').get(company.id).state);
   const response=await fetch('https://api.abacatepay.com/v2/subscriptions/get?id='+encodeURIComponent(a.subscriptionId),{headers:{Authorization:'Bearer '+process.env.ABACATEPAY_API_KEY},signal:AbortSignal.timeout(15000)});
   assert.equal(response.status,200);const {data:sub}=await response.json();assert.equal(sub.devMode,true);assert.equal(sub.status,'ACTIVE');assert.equal(company.billing.status,'active');
   const amount=slug==='teste-abacatepay'?14900:120000;assert.equal(sub.amount,amount);
   const paid=a.payments.filter(p=>p.status==='paid');assert.equal(paid.length,1);assert.equal(paid[0].amountCents,amount);
   const entries=finance.entries.filter(e=>e.id==='abacate:'+company.id+':'+paid[0].id);assert.equal(entries.length,1);assert.equal(entries[0].status,'paid');assert.equal(entries[0].amountCents,amount);
   results.push({slug,status:company.billing.status,providerStatus:sub.status,devMode:sub.devMode,amountCents:amount,ledgerPayments:paid.length,financeEntries:entries.length});
 }
 db.close();assert.equal(admin.mrrCents,24900);
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://localhost:3000/administracao');
 await page.getByText('Do teste à receita recorrente.',{exact:true}).waitFor();await page.locator('.billing-admin').getByText('Clique em abrir conta',{exact:true}).waitFor();
 await page.locator('.billing-admin').getByText('R$ 249,00',{exact:true}).waitFor();
 fs.mkdirSync('docs/verification',{recursive:true});await page.locator('.billing-admin').screenshot({path:'docs/verification/admin-billing.png'});assert.deepEqual(errors,[]);
 await page.goto('http://localhost:3000');await page.locator('#planos').getByText('R$ 250,00',{exact:false}).waitFor();await page.locator('#planos').getByText('R$ 2.200,00',{exact:false}).waitFor();
 await page.locator('#planos').screenshot({path:'docs/verification/current-prices.png'});
 const report={checkedAt:new Date().toISOString(),environment:'isolated local sandbox; no real settlement verified',mrrCents:admin.mrrCents,results,products,browserErrors:errors};
 fs.writeFileSync('docs/verification/billing-audit.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
