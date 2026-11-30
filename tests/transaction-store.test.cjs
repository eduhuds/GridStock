const {test,after}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const temp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'gridstock-transaction-'));
process.env.GRIDSTOCK_DB=path.join(temp,'root.db');process.env.GRIDSTOCK_STORAGE_MODE='local';
process.env.GRIDSTOCK_INITIAL_MODE='empty';process.env.NEXT_PUBLIC_SUPABASE_URL='https://storage.example.test';process.env.SUPABASE_SERVICE_ROLE_KEY='unit-test';
execFileSync(process.execPath,['node_modules/typescript/bin/tsc','--ignoreConfig','src/lib/transactionStore.ts','src/lib/apiSecurity.ts','--outDir',temp,'--module','commonjs','--target','es2022','--skipLibCheck','--esModuleInterop','--types','node']);
fs.symlinkSync(path.resolve('node_modules'),path.join(temp,'node_modules'),'junction');
const store=require(path.join(temp,'transactionStore.js')), db=require(path.join(temp,'db.js')), companies=require(path.join(temp,'companies.js')),security=require(path.join(temp,'apiSecurity.js'));
let remote=store.captureSnapshot(),revision=0,failRead=false,failCommit=false,conflict=false;
const originalFetch=global.fetch;
global.fetch=async(url,options)=>{
 if(String(url).endsWith('/rpc/gridstock_read_state'))return failRead?Response.json({message:'offline'},{status:503}):Response.json({state:structuredClone(remote),revision});
 if(String(url).endsWith('/rpc/gridstock_commit_state')){
  if(failCommit)return Response.json({message:'offline'},{status:503});
  const body=JSON.parse(options.body);if(conflict||body.expected_revision!==revision)return Response.json(false);
  remote=structuredClone(body.next_state);revision++;return Response.json(true);
 }
 throw Error('Unexpected remote request: '+url);
};
process.env.GRIDSTOCK_STORAGE_MODE='postgres';
function request(handler){return security.secureRoute(handler)(new Request('https://local/api/admin/test',{method:'POST',body:'{}'}),{});}
function write(value){db.getDb().prepare("INSERT OR REPLACE INTO app_meta VALUES ('test',?)").run(value);}
function read(){return db.getDb().prepare("SELECT value FROM app_meta WHERE key='test'").get()?.value;}
after(()=>{global.fetch=originalFetch;for(const conn of global.companyDbs?.values()||[])conn.close();db.getDb().close();fs.unlinkSync(path.join(temp,'node_modules'));fs.rmSync(temp,{recursive:true,force:true});});
test('Postgres acknowledges writes only after atomic commit; a new instance restores them',async()=>{
 assert.equal((await request(async()=>{write('committed');return Response.json({ok:true});})).status,200);
 write('stale-local-cache');
 assert.equal((await request(async()=>{assert.equal(read(),'committed');return Response.json({ok:true});})).status,200);
});
test('concurrent writer rejects stale commit and never returns its cookie or success',async()=>{
 conflict=true;
 const r=await request(async()=>{write('lost-update');return Response.json({ok:true},{headers:{'set-cookie':'must-not-escape'}});});
 assert.equal(r.status,409);assert.equal(r.headers.get('set-cookie'),null);conflict=false;
 await request(async()=>{assert.equal(read(),'committed');return Response.json({ok:true});});
});
test('failed storage reads never execute operations and failed commits never succeed',async()=>{
 failRead=true;let called=false;assert.equal((await request(async()=>{called=true;return Response.json({ok:true});})).status,503);assert.equal(called,false);failRead=false;
 failCommit=true;assert.equal((await request(async()=>{write('uncommitted');return Response.json({ok:true});})).status,503);failCommit=false;
 await request(async()=>{assert.equal(read(),'committed');return Response.json({ok:true});});
});
test('aborted provisioning does not leave a company or audit in a later request',async()=>{
 const count=companies.listCompanies().length;
 const r=await request(async()=>{companies.saveCompany({name:'Aborted',slug:'aborted',cpf:'52998224725',password:'strong-test-password'});return Response.json({error:'failure'},{status:400});});assert.equal(r.status,400);
 await request(async()=>{assert.equal(companies.listCompanies().length,count);assert.equal(companies.exportPlatformRegistry().platformAudit.some(a=>a.company_name==='Aborted'),false);return Response.json({ok:true});});
});
test('legacy persistence cannot bypass the transaction',async()=>{
 const legacy=require(path.join(temp,'supabaseStore.js'));
 await assert.rejects(legacy.pushPlatformToSupabase());
 await request(async()=>{assert.equal(await legacy.pushPlatformToSupabase(),true);return Response.json({ok:true});});
});

test('legacy policy defaults are restored from remote users, not stale local grants',async()=>{
 let company;
 await request(async()=>{company=companies.saveCompany({name:'Legacy',slug:'legacy-policy',cpf:'11144477735',password:'strong-test-password'});return Response.json({ok:true});});
 delete remote.companies[company.id].accessPolicies;
 const tenant=companies.databaseForRequest(new Request('http://local',{headers:{'x-gridstock-company':company.slug}}));
 const access=require(path.join(temp,'accessPolicy.js'));
 access.writePolicies(tenant,{});
 await request(async()=>{assert.equal(Object.values(access.policies(tenant)).some(p=>p.companyAdmin),true);return Response.json({ok:true});});
});
