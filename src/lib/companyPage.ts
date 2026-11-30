import { findCompany, type Company } from './companies';
import { parseCompanyConfig } from './companyConfig';
import { getSupabaseAdminClient, pullPlatformFromSupabase } from './supabaseStore';
import { transactionalStorage } from './transactionStore';

// Server rendering must not hydrate the shared SQLite cache while an API request runs.
export async function companyForPage(slug: string): Promise<Company | undefined> {
  if (!transactionalStorage()) {
    await pullPlatformFromSupabase();
    return findCompany(slug);
  }
  const sb = getSupabaseAdminClient();
  if (!sb) throw new Error('Armazenamento indisponível.');
  const {data,error} = await sb.rpc('gridstock_read_state');
  if (error || !data) throw new Error('Armazenamento indisponível.');
  const row = data.state.registry.companies.find((c: Record<string,unknown>) => c.slug === slug);
  if (!row) return undefined;
  return {
    id:String(row.id), slug:String(row.slug), name:String(row.name), tagline:String(row.tagline || ''),
    color:String(row.color), active:!!row.active, createdAt:Number(row.createdAt),
    config:parseCompanyConfig(typeof row.config === 'string' ? JSON.parse(row.config) : row.config),
  };
}
