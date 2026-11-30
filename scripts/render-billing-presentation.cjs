const path=require('path'),fs=require('fs');const {pathToFileURL}=require('url');
const {chromium}=require(process.env.GRIDSTOCK_PLAYWRIGHT_PATH);
(async()=>{
const dir=path.resolve('docs/presentation');const browser=await chromium.launch({executablePath:'C:/Program Files/BraveSoftware/Brave-Browser/Application/brave.exe',headless:true});
const page=await browser.newPage({viewport:{width:1600,height:900}});await page.goto(pathToFileURL(path.join(dir,'GridStock-apresentacao.html')).href);await page.evaluate(()=>document.fonts.ready);
const overflow=await page.locator('.slide').evaluateAll(nodes=>nodes.map((el,i)=>({slide:i+1,bottom:Math.max(...Array.from(el.children).filter(e=>!e.classList.contains('footer')).map(c=>c.getBoundingClientRect().bottom-el.getBoundingClientRect().top))})).filter(s=>s.bottom>840));
if(overflow.length)throw Error('Conteúdo ultrapassa rodapé: '+JSON.stringify(overflow));
await page.pdf({path:path.join(dir,'GridStock-guia-e-precos.pdf'),printBackground:true,preferCSSPageSize:true});
for(const n of [0,3,8,10,12,19])await page.locator('.slide').nth(n).screenshot({path:path.join(dir,`preview-${String(n+1).padStart(2,'0')}.png`)});
console.log('PDF gerado; nenhum slide ultrapassa o rodapé.');await browser.close();
})().catch(e=>{console.error(e);process.exit(1);});
