// Local-only screenshots for the tutorial requested by the owner.
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.GRIDSTOCK_PLAYWRIGHT_PATH);
const root=path.resolve('docs/presentation'),assets=path.join(root,'assets');fs.mkdirSync(assets,{recursive:true});
async function main(){
 const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1});
 const page=await context.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>console.log('Page error:',e.message));
 await context.addInitScript(()=>{localStorage.setItem('gridstock-cookie-consent-v1','accepted');localStorage.setItem('gridstock-analytics-choice','no');localStorage.setItem('gridstock-master-token','cookie');localStorage.setItem('gridstock-auth-token:tutorial-gridstock','cookie');});
 await page.goto('http://localhost:3000');await page.screenshot({path:path.join(assets,'01-landing.png')});
 await page.locator('#planos').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(assets,'02-planos.png')});
 const admin=JSON.parse(fs.readFileSync('.tools/billing-admin.json','utf8'));
 const login=await context.request.post('http://localhost:3000/api/admin/login',{data:admin});if(!login.ok())throw new Error('Falha login sandbox');
 const all=await(await context.request.get('http://localhost:3000/api/admin/companies')).json();
 let company=all.companies.find(c=>c.slug==='tutorial-gridstock');
 if(!company){const res=await context.request.post('http://localhost:3000/api/admin/companies',{data:{name:'Operação Exemplo · Tutorial',slug:'tutorial-gridstock',cpf:'11144477735',password:'Tutorial-local-2026',adminName:'Responsável Exemplo'}});const data=await res.json();if(!res.ok())throw new Error(data.error);company=data.company;}
 await page.goto('http://localhost:3000/administracao');await page.evaluate(()=>localStorage.setItem('gridstock-master-token','cookie'));await page.reload();await page.screenshot({path:path.join(assets,'debug-admin.png')});console.log((await page.locator('body').innerText()).slice(0,700));await page.getByText('Do teste à receita recorrente.').waitFor();
 await page.locator('.billing-admin').screenshot({path:path.join(assets,'03-admin.png')});
 const headers={'x-gridstock-company':company.slug};
 const auth=await context.request.post('http://localhost:3000/api/auth/login',{headers,data:{cpf:'11144477735',password:'Tutorial-local-2026'}});if(!auth.ok())throw new Error('Falha login empresa');
 await page.goto('http://localhost:3000/empresa/'+company.slug);
 await page.evaluate(slug=>localStorage.setItem('gridstock-auth-token:'+slug,'cookie'),company.slug);await page.reload();
 await page.getByRole('button',{name:'Plano e pagamentos',exact:true}).waitFor();await page.screenshot({path:path.join(assets,'04-trial.png')});
 await page.getByRole('button',{name:'Plano e pagamentos',exact:true}).click();await page.locator('.billing-panel').screenshot({path:path.join(assets,'05-pagamentos.png')});
 const checkout=await context.request.post('http://localhost:3000/api/billing',{headers,data:{action:'checkout',plan:'annual'}});const result=await checkout.json();if(!checkout.ok())throw new Error(result.error);
 const pay=await context.newPage();await pay.goto(result.url);await pay.getByRole('button',{name:'Preencher com dados fictícios'}).waitFor();
 await pay.screenshot({path:path.join(assets,'06-checkout-dados.png')});
 await pay.getByRole('button',{name:'Preencher com dados fictícios'}).click();await pay.getByRole('button',{name:'Continuar',exact:true}).click();await pay.getByRole('heading',{name:'Endereço',exact:true}).waitFor();
 await pay.getByRole('button',{name:'Preencher com dados fictícios'}).click();await pay.getByRole('button',{name:'Continuar',exact:true}).click();await pay.getByRole('button',{name:'Simular Pagamento',exact:true}).waitFor();
 await pay.getByRole('button',{name:'Preencher com dados fictícios'}).click();await pay.screenshot({path:path.join(assets,'07-checkout-simular.png')});
 // Payment simulation is a sandbox-only action with generated fake data.
 await pay.getByRole('button',{name:'Simular Pagamento',exact:true}).click();
 await pay.waitForTimeout(3500);await pay.screenshot({path:path.join(assets,'08-confirmacao.png')});
 await page.reload();await page.getByText('Assinatura ativa',{exact:true}).waitFor({timeout:30000});await page.getByRole('button',{name:'Plano e pagamentos',exact:true}).click();await page.locator('.billing-panel').screenshot({path:path.join(assets,'09-ativa.png')});
 await page.goto('http://localhost:3000/administracao');await page.getByText('Do teste à receita recorrente.').waitFor();await page.locator('.billing-admin').screenshot({path:path.join(assets,'10-mrr.png')});
 await page.getByRole('button',{name:/Financeiro/}).first().click();await page.getByText('Assinatura GridStock · AbacatePay').first().waitFor();await page.screenshot({path:path.join(assets,'11-financeiro.png')});
 fs.writeFileSync(path.join(root,'capture-result.json'),JSON.stringify({companySlug:company.slug,annualAmount:1200,checkoutTested:true,date:'2026-11-28'},null,2));
 await browser.close();console.log('Telas reais capturadas; contratação anual simulada e confirmação validada.');
}
main().catch(e=>{console.error(e.message);process.exit(1);});
