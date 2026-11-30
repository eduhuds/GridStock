import { secureRoute } from '@/lib/apiSecurity';
import { registerCompany } from '@/lib/companies';
import { getSupabaseAdminClient, pullPlatformFromSupabase, pushPlatformToSupabase } from '@/lib/supabaseStore';
import { readBilling } from '@/lib/billingStore';
import { billingSummary } from '@/lib/billingPlans';
export const dynamic='force-dynamic';
export const POST=secureRoute(async(req:Request)=>{
  try {
    await pullPlatformFromSupabase(true);
    const result=registerCompany(await req.json());
    const billing=billingSummary(await readBilling(result.company));
    if(getSupabaseAdminClient() && !await pushPlatformToSupabase(result.company.id))return Response.json({error:'Sua conta foi criada, mas a sincronização não concluiu. Tente entrar com o documento e a senha cadastrados; não crie outra conta.'},{status:503});
    return Response.json({token:result.token,user:result.user,companySlug:result.company.slug,billing},{status:201});
  } catch(error) {
    const message=error instanceof Error?error.message:'';
    const validation=/^(Informe|O documento|Use uma senha|As senhas|Leia e aceite|Já existe|Escolha um endereço|Este CPF|Este endereço)/.test(message);
    return Response.json({error:validation?message:'Não foi possível criar a conta neste momento. Tente novamente.'},{status:validation?400:503});
  }
});
