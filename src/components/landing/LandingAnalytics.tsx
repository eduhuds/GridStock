'use client';
import { useEffect, useState } from 'react';
export default function LandingAnalytics() {
  const [choice,setChoice]=useState<string|null>('loading');
  useEffect(()=>{try{setChoice(localStorage.getItem('gridstock-analytics-choice'));}catch{setChoice('no');}},[]);
  useEffect(()=>{
    if(choice!=='yes')return;
    if(navigator.doNotTrack==='1')return;
    let visitor:string;
    try {visitor=sessionStorage.getItem('gridstock-visit') || crypto.randomUUID();sessionStorage.setItem('gridstock-visit',visitor);}catch{return;}
    const sent=new Set<string>();
    const send=(event:string)=>{if(sent.has(event))return;sent.add(event);void fetch('/api/analytics',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({visitor,event}),keepalive:true}).catch(()=>{});};
    send('visit');
    const observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){const event=({demonstracao:'demo',recursos:'features',planos:'pricing'} as Record<string,string>)[entry.target.id];if(event)send(event);}},{threshold:0.15});
    for(const id of ['demonstracao','recursos','planos']){const el=document.getElementById(id);if(el)observer.observe(el);}
    const click=(e:MouseEvent)=>{const link=(e.target as Element)?.closest('a');if(link?.href.startsWith('https://wa.me/'))send('contact');if(link && new URL(link.href).origin===location.origin && new URL(link.href).pathname==='/cadastro')send('signup');};
    document.addEventListener('click',click);return()=>{observer.disconnect();document.removeEventListener('click',click);};
  },[choice]);
  function choose(value:string){try{localStorage.setItem('gridstock-analytics-choice',value);}catch{}setChoice(value);}
  return choice===null?<aside className="billing-analytics-choice" aria-label="Estatísticas opcionais"><p>Podemos medir quais seções desta página você visita? Usamos estatísticas próprias, sem dados de contato ou publicidade.</p><button type="button" onClick={()=>choose('yes')}>Permitir estatísticas</button><button type="button" onClick={()=>choose('no')}>Agora não</button></aside>:null;
}
