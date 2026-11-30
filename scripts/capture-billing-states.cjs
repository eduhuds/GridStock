const fs=require('fs'),path=require('path'),{DatabaseSync}=require('node:sqlite');
const {chromium}=require(process.env.GRIDSTOCK_PLAYWRIGHT_PATH);
(async()=>{
const dir=path.resolve('docs/presentation/assets'),browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
const ctx=await browser.newContext({viewport:{width:1440,height:1000}});await ctx.addInitScript(()=>{localStorage.setItem('gridstock-cookie-consent-v1','accepted');localStorage.setItem('gridstock-analytics-choice','no');localStorage.setItem('gridstock-master-token','cookie');localStorage.setItem('gridstock-auth-token:tutorial-vencido','cookie');});
await ctx.request.post('http://localhost:3000/api/admin/login',{data:JSON.parse(fs.readFileSync('.tools/billing-admin.json'))});
let all=await(await ctx.request.get('http://localhost:3000/api/admin/companies')).json(),c=all.companies.find(c=>c.slug==='tutorial-vencido');
if(!c){const res=await ctx.request.post('http://localhost:3000/api/admin/companies',{data:{name:'Exemplo · Teste vencido',slug:'tutorial-vencido',cpf:'12345678909',password:'Tutorial-local-2026',adminName:'Responsável Exemplo'}});const d=await res.json();if(!res.ok())throw Error(d.error);c=d.company;}
await ctx.request.post('http://localhost:3000/api/auth/login',{headers:{'x-gridstock-company':c.slug},data:{cpf:'12345678909',password:'Tutorial-local-2026'}});
const db=new DatabaseSync(path.resolve('data/billing-sandbox/gridstock.db'));const row=db.prepare('SELECT state FROM billing_accounts WHERE company_id=?').get(c.id),state=JSON.parse(row.state);state.trialEndsAt=Date.now()-86400000;state.courtesy=false;db.prepare('UPDATE billing_accounts SET state=?,revision=revision+1 WHERE company_id=?').run(JSON.stringify(state),c.id);db.close();
const page=await ctx.newPage();page.setDefaultTimeout(20000);await page.goto('http://localhost:3000/empresa/'+c.slug);await page.getByText('Acesso vencido',{exact:true}).waitFor();await page.screenshot({path:path.join(dir,'12-bloqueio.png')});
await page.goto('http://localhost:3000/administracao');await page.locator('.billing-admin').getByRole('button',{name:'Gerenciar cortesia'}).last().waitFor();
const rowUi=page.getByRole('row').filter({hasText:'Exemplo · Teste vencido'});await rowUi.getByRole('button',{name:'Gerenciar cortesia'}).click();await page.locator('input[name="reason"]').fill('Ambiente de demonstração autorizado pelos sócios');await page.locator('.billing-admin .company-editor').screenshot({path:path.join(dir,'13-cortesia.png')});
await page.getByRole('button',{name:'Salvar alteração',exact:true}).click();await page.getByRole('heading',{name:/Conceder cortesia/}).waitFor({state:'hidden'});await page.goto('http://localhost:3000/empresa/'+c.slug);await page.getByText('Cortesia',{exact:true}).waitFor();await page.screenshot({path:path.join(dir,'14-cortesia-ativa.png')});
await browser.close();console.log('Bloqueio e cortesia capturados em empresa de demonstração isolada.');
})().catch(e=>{console.error(e);process.exit(1);});
