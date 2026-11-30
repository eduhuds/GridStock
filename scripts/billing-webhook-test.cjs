// Tests transport + authentication without pretending a real payment happened.
const fs=require('node:fs'),crypto=require('node:crypto');
if(fs.existsSync('.env'))process.loadEnvFile('.env');
async function main(){
  if(process.env.ABACATEPAY_MODE!=='test')throw new Error('Use ABACATEPAY_MODE=test.');
  const secret=process.env.ABACATEPAY_WEBHOOK_SECRET;
  if(!secret || secret.length<32)throw new Error('Configure ABACATEPAY_WEBHOOK_SECRET (32+ caracteres).');
  const url=process.argv[2] || 'http://localhost:3000/api/webhooks/abacatepay';
  const publicKey='t9dXRhHHo3yDEj5pVDYz0frf7q6bMKyMRmxxCPIPp3RCplBfXRxqlC6ZpiWmOqj4L63qEaeUOtrCI8P0VMUgo6iIga2ri9ogaHFs0WIIywSMg0q7RmBfybe1E5XJcfC4IW3alNqym0tXoAKkzvfEjZxV6bE0oG2zJrNNYmUCKZyV0KZ3JS8Votf9EAWWYdiDkMkpbMdPggfh1EqHlVkMiTady6jOR3hyzGEHrIz2Ret0xHKMbiqkr9HS1JhNHDX9';
  const body=JSON.stringify({id:'local-'+crypto.randomUUID(),event:'local.connection_test',apiVersion:2,devMode:true,data:{}});
  const signature=crypto.createHmac('sha256',publicKey).update(body).digest('base64');
  for(const [label,headers,expected] of [['Sem autenticação',{},401],['Assinatura adulterada',{'x-webhook-secret':secret,'x-webhook-signature':'invalid'},401],['Evento de diagnóstico autenticado',{'x-webhook-secret':secret,'x-webhook-signature':signature},200]]){
    const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json',...headers},body,signal:AbortSignal.timeout(30000)});
    if(r.status!==expected)throw new Error(`${label}: esperado HTTP ${expected}, recebido ${r.status}.`);
    console.log(`${label}: OK (${r.status})`);
  }
  console.log('Webhook local acessível e autenticado. Nenhum pagamento ou acesso foi alterado. Para pagamento completo, use o checkout de Modo Teste.');
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
