const {test,after}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const root=path.resolve(__dirname,'..'),temp=fs.mkdtempSync(path.join(require('os').tmpdir(),'gridstock-signup-'));
process.env.GRIDSTOCK_DB=':memory:';process.env.GRIDSTOCK_STORAGE_MODE='local';process.env.GRIDSTOCK_INITIAL_MODE='empty';
execFileSync(process.execPath,[path.join(root,'node_modules/typescript/bin/tsc'),'--ignoreConfig','src/lib/companies.ts','src/lib/apiSecurity.ts','src/lib/billingStore.ts','--outDir',temp,'--module','commonjs','--target','es2022','--skipLibCheck','--esModuleInterop','--types','node'],{cwd:root});
fs.symlinkSync(path.join(root,'node_modules'),path.join(temp,'node_modules'),'junction');
const c=require(path.join(temp,'companies.js')),d=require(path.join(temp,'db.js')),id=require(path.join(temp,'taxId.js')),b=require(path.join(temp,'billingStore.js')),p=require(path.join(temp,'billingPlans.js')),security=require(path.join(temp,'apiSecurity.js'));
const base={documentType:'cpf',document:'52998224725',email:'admin@example.test',companyName:'Empresa Teste',adminName:'Responsável Teste',slug:'signup-cpf',password:'safe-password-2026',confirmPassword:'safe-password-2026',acceptTerms:true};
after(()=>{for(const conn of global.companyDbs?.values()||[])conn.close();d.getDb().close();fs.unlinkSync(path.join(temp,'node_modules'));fs.rmSync(temp,{recursive:true,force:true});});
let first,second;
test('tax IDs validate CPF and numeric/alphanumeric CNPJ',()=>{
 assert.equal(id.requireTaxId('529.982.247-25'),'52998224725');assert.equal(id.isValidCnpj('11.222.333/0001-81'),true);assert.equal(id.isValidCnpj('12.ABC.345/01DE-35'),true);assert.equal(id.isValidCnpj('00.000.000/0000-00'),false);assert.equal(id.isValidCnpj('11.222.333/0001-80'),false);assert.throws(()=>id.requireTaxId('<script>'));
});
test('CPF registration immediately creates tenant admin with full 30 day trial',async()=>{
 first=c.registerCompany({...base,role:'platform',companyAdmin:false,config:{maxUsers:10000,fieldService:false},createdAt:1,trialEndsAt:Infinity,courtesy:true});
 assert.equal(first.user.companyAdmin,true);assert.equal(first.user.role,'ops');assert.equal(first.company.config.maxUsers,100);assert.equal(first.company.config.fieldService,true);
 const account=await b.readBilling(first.company);assert.equal(account.trialEndsAt,first.company.createdAt+30*p.DAY_MS);assert.equal(account.courtesy,false);assert.equal(p.billingSummary(account).daysRemaining,30);
 assert.throws(()=>c.requireMaster(new Request('http://local',{headers:{authorization:'Bearer '+first.token}})));
});
test('duplicates and invalid input cannot create new trials or partial companies',()=>{
 const count=c.listCompanies().length;
 for(const patch of [{},{document:'11144477735'},{document:'11144477735',email:'new@example.test',acceptTerms:false},{documentType:'cnpj'},{document:'11144477735',email:'bad'},{document:'11144477735',email:'valid@example.test',confirmPassword:'different'},{document:'11144477735',email:'valid@example.test',slug:'signup-cpf'}])assert.throws(()=>c.registerCompany({...base,...patch}));
 assert.equal(c.listCompanies().length,count);
});
test('CNPJ registration authenticates with same document, with no synthetic CPF',()=>{
 second=c.registerCompany({...base,documentType:'cnpj',document:'12.ABC.345/01DE-35',email:'pj@example.test',slug:'signup-cnpj'});
 assert.equal(second.user.username,'12ABC34501DE35');assert.equal(c.authenticateCompanyFallback('12.abc.345/01de-35',base.password)[0].company.id,second.company.id);
 const other=c.databaseForRequest(new Request('http://local',{headers:{'x-gridstock-company':second.company.slug}}));assert.equal(d.getUserFromRequest(new Request('http://local',{headers:{authorization:'Bearer '+first.token}}),other),null);
});
test('contact email and acceptance persist in registry snapshots without passwords',()=>{
 const snapshot=c.exportPlatformRegistry();const registration=snapshot.registrations.find(r=>r.company_id===first.company.id);
 assert.equal(registration.email,base.email);assert.equal(registration.document_type,'cpf');assert.equal(registration.terms_version,'2026-11-28');assert.equal(JSON.stringify(registration).includes(base.password),false);
 c.importPlatformRegistry(snapshot);assert.throws(()=>c.registerCompany({...base,slug:'signup-again'}));
});
test('registration sets HttpOnly cookie and does not return the session secret',async()=>{
 const handler=security.secureRoute(async()=>Response.json({token:first.token,companySlug:first.company.slug,user:first.user},{status:201}));
 const response=await handler(new Request('http://local/api/auth/register',{method:'POST',body:JSON.stringify(base)}),{});
 assert.equal(response.status,201);assert.equal((await response.json()).token,'cookie');assert.match(response.headers.get('set-cookie'),/HttpOnly/);
 const cross=await handler(new Request('http://local/api/auth/register',{method:'POST',headers:{origin:'https://attacker.test'},body:JSON.stringify(base)}),{});assert.equal(cross.status,403);
});
