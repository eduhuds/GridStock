// Exposes ONLY the webhook, never the local admin, login or stock UI.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {spawn}=require('node:child_process');
async function main(){
  const executable=path.resolve('.tools/cloudflared.exe');
  if(process.platform!=='win32')throw new Error('Este instalador é para Windows. Em outros sistemas, instale cloudflared e use o proxy equivalente descrito em docs/billing.md.');
  if(!fs.existsSync(executable)){
    console.log('Instalando cloudflared portátil do repositório oficial…');
    const release=await (await fetch('https://api.github.com/repos/cloudflare/cloudflared/releases/latest',{headers:{Accept:'application/vnd.github+json'},signal:AbortSignal.timeout(20000)})).json();
    const asset=release.assets?.find(a=>a.name==='cloudflared-windows-amd64.exe');
    if(!asset?.browser_download_url)throw new Error('Não foi possível localizar a versão oficial do cloudflared.');
    const response=await fetch(asset.browser_download_url,{signal:AbortSignal.timeout(120000)});
    if(!response.ok)throw new Error('Download do cloudflared falhou.');
    const binary=Buffer.from(await response.arrayBuffer());
    if(asset.digest && asset.digest!==`sha256:${crypto.createHash('sha256').update(binary).digest('hex')}`)throw new Error('Checksum do cloudflared divergente.');
    fs.mkdirSync(path.dirname(executable),{recursive:true});fs.writeFileSync(executable,binary);
    console.log('cloudflared portátil instalado.');
  }
  if(process.argv.includes('--install-only'))return;
  const target=process.env.BILLING_LOCAL_PORT || '3000';
  const proxy=http.createServer((req,res)=>{
    if(req.method!=='POST'||new URL(req.url,'http://local').pathname!=='/api/webhooks/abacatepay'){res.writeHead(404);res.end();return;}
    const upstream=http.request({hostname:'127.0.0.1',port:target,path:req.url,method:'POST',headers:{...req.headers,host:`localhost:${target}`}},r=>{res.writeHead(r.statusCode,r.headers);r.pipe(res);});
    upstream.on('error',()=>{res.writeHead(502);res.end('Inicie npm run dev:billing.');});req.pipe(upstream);
  });
  proxy.listen(8788,'127.0.0.1',()=>{
    console.log('Copie a URL https://...trycloudflare.com exibida abaixo e acrescente /api/webhooks/abacatepay em ABACATEPAY_WEBHOOK_URL no .env.');
    const child=spawn(executable,['tunnel','--url','http://127.0.0.1:8788','--protocol','http2','--no-autoupdate'],{stdio:'inherit',windowsHide:true});
    child.on('exit',()=>proxy.close());process.on('SIGINT',()=>{child.kill();proxy.close();});
  });
  proxy.on('error',e=>{console.error(e.message);process.exitCode=1;});
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
