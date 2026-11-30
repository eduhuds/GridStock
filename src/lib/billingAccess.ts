import { databaseForRequest, findCompany } from './companies';
import { getUserFromRequest } from './db';
import { refreshAccessPolicy } from './accessPolicySync';
import { ensureSupabaseSynced, pullPlatformFromSupabase } from './supabaseStore';
import { readBilling } from './billingStore';
import { billingSummary } from './billingPlans';
export async function billingContext(req:Request, adminOnly=false) {
  await pullPlatformFromSupabase();
  const company=findCompany(req.headers.get('x-gridstock-company') || '');
  if (!company?.active) throw new Error('Empresa indisponível.');
  const db=databaseForRequest(req);
  await ensureSupabaseSynced(db); await refreshAccessPolicy(db);
  const user=getUserFromRequest(req,db);
  if (!user || (adminOnly && !user.companyAdmin)) throw new Error('Acesso exclusivo do administrador da empresa.');
  return {company,user,account:await readBilling(company)};
}
export async function billingForSlug(slug:string) {
  const company=findCompany(slug);
  return company ? billingSummary(await readBilling(company)) : null;
}
