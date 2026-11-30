'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { LegalFooterLinks, openLegalHub } from './LegalAccessibilityHub';
import s from './SignupForm.module.css';
export default function SignupForm(){
  const [type,setType]=useState<'cpf'|'cnpj'>('cpf'),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [slug,setSlug]=useState(''),[name,setName]=useState('');
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(busy)return;setError('');setBusy(true);
    const form=new FormData(event.currentTarget);
    try{
      const response=await fetch('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({documentType:type,document:form.get('document'),companyName:name,adminName:form.get('adminName'),email:form.get('email'),slug,password:form.get('password'),confirmPassword:form.get('confirmPassword'),acceptTerms:form.get('acceptTerms')==='on'})});
      const result=await response.json();if(!response.ok)throw new Error(result.error || 'Não foi possível abrir sua conta.');
      localStorage.setItem(`gridstock-auth-token:${result.companySlug}`,'cookie');
      window.location.assign(`/empresa/${result.companySlug}`);
    }catch(e){setError(e instanceof Error?e.message:'Verifique sua conexão e tente novamente.');setBusy(false);}
  }
  return <main className={s.shell}><aside className={s.pitch}><Link href="/" className={s.brand}><img src="/gridstock-mark.svg" alt="" width="42" height="42"/>GRIDSTOCK.</Link><div><span className={s.eyebrow}>DA BASE AO CAMPO</span><h1>Abra sua conta.<br/>Coloque cada peça<br/>no seu radar.</h1><p>Veja o saldo, saiba com quem ficou o material e acompanhe onde ele foi usado.</p><ul><li>30 dias grátis com todos os recursos.</li><li>Sem cartão e sem cobrança automática ao fim do teste.</li><li>Seu ambiente é criado assim que concluir o cadastro.</li></ul></div><Link href="/" className={s.back}>← Voltar para conhecer o sistema</Link></aside>
    <section className={s.formPanel}><div className={s.top}><span>Já tem uma conta?</span><Link href="/login">Entrar no sistema →</Link></div><span className={s.eyebrow}>COMECE SEUS 30 DIAS GRÁTIS</span><h2>Abra sua conta</h2><p className={s.intro}>Este será o acesso <strong>administrador da sua empresa</strong>: você poderá convidar a equipe, gerenciar os estoques e cuidar da assinatura.</p>
      <form onSubmit={submit} className={s.form} aria-busy={busy}>
        <fieldset disabled={busy} className={s.accountType}><legend>Como deseja abrir sua conta?</legend><label data-selected={type==='cpf'}><input type="radio" name="accountType" value="cpf" checked={type==='cpf'} onChange={()=>{setType('cpf');setError('');}}/>Com CPF<span>Pessoa física</span></label><label data-selected={type==='cnpj'}><input type="radio" name="accountType" value="cnpj" checked={type==='cnpj'} onChange={()=>{setType('cnpj');setError('');}}/>Com CNPJ<span>Pessoa jurídica</span></label></fieldset>
        <label>{type==='cpf'?'CPF':'CNPJ'} da conta<input key={type} name="document" required maxLength={type==='cpf'?14:18} inputMode={type==='cpf'?'numeric':'text'} placeholder={type==='cpf'?'000.000.000-00':'00.000.000/0000-00'} autoComplete="username" disabled={busy}/><small>Use este documento e sua senha para entrar depois.</small></label>
        <div className={s.grid}><label>Seu nome<input name="adminName" autoComplete="name" required minLength={2} maxLength={80} disabled={busy}/></label><label>Nome da empresa ou operação<input name="companyName" autoComplete="organization" required minLength={2} maxLength={80} value={name} onChange={e=>setName(e.target.value)} disabled={busy}/></label></div>
        <label>E-mail de contato<input name="email" type="email" autoComplete="email" required maxLength={254} disabled={busy}/><small>Informe um e-mail que você acompanha para comunicações da conta.</small></label>
        <label>Endereço da sua empresa no GridStock<div className={s.slug}><span>/empresa/</span><input name="slug" value={slug} onChange={e=>setSlug(e.target.value.toLowerCase())} required pattern="[a-z0-9][a-z0-9-]{2,39}" minLength={3} maxLength={40} placeholder="minha-empresa" autoCapitalize="none" autoCorrect="off" disabled={busy}/></div><small>De 3 a 40 letras minúsculas, números ou hífen. Você compartilhará esse endereço com a equipe.</small></label>
        <div className={s.grid}><label>Crie uma senha<input name="password" type="password" autoComplete="new-password" required minLength={10} maxLength={128} disabled={busy}/></label><label>Confirme a senha<input name="confirmPassword" type="password" autoComplete="new-password" required minLength={10} maxLength={128} disabled={busy}/></label></div><small>Use pelo menos 10 caracteres.</small>
        <div className={s.terms}><label><input name="acceptTerms" type="checkbox" required disabled={busy}/>Li e aceito os termos de uso e a política de privacidade.</label><div><button type="button" onClick={()=>openLegalHub('terms')}>Ler termos de uso</button><button type="button" onClick={()=>openLegalHub('privacy')}>Ler política de privacidade</button></div></div>
        {error && <p className={s.error} role="alert">{error}</p>}
        <button className={s.submit} disabled={busy}>{busy?'Criando seu ambiente…':'Abrir conta e testar por 30 dias →'}</button><p className={s.note}>O teste começa agora. Depois dos 30 dias, você escolhe uma assinatura para continuar. Seus dados de pagamento só serão solicitados se decidir assinar.</p>
      </form><LegalFooterLinks compact/>
    </section></main>;
}
