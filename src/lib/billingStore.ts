import { getDb } from './db';
import { getSupabaseAdminClient } from './supabaseStore';
import { initialBilling, type BillingAccount } from './billingPlans';
type CompanyIdentity = { id: string; createdAt: number };
type Row = { state: BillingAccount; revision: number };
function local() {
  const db = getDb();
  db.exec('CREATE TABLE IF NOT EXISTS billing_accounts (company_id TEXT PRIMARY KEY, state TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 0)');
  return db;
}
async function read(company: CompanyIdentity): Promise<Row> {
  const sb = getSupabaseAdminClient();
  if (sb) {
    const { error: insertError } = await sb.from('billing_accounts').upsert({company_id: company.id, state: initialBilling(company), revision: 0}, {onConflict:'company_id', ignoreDuplicates:true});
    if (insertError) throw new Error('Armazenamento de cobrança indisponível. Aplique a migração de billing.');
    const { data, error } = await sb.from('billing_accounts').select('state,revision').eq('company_id', company.id).single();
    if (error || !data) throw new Error('Não foi possível consultar a assinatura.');
    return data as Row;
  }
  if (process.env.VERCEL) throw new Error('Cobrança exige armazenamento persistente.');
  const db = local();
  db.prepare('INSERT OR IGNORE INTO billing_accounts (company_id,state) VALUES (?,?)').run(company.id, JSON.stringify(initialBilling(company)));
  const row = db.prepare('SELECT state,revision FROM billing_accounts WHERE company_id=?').get(company.id) as {state:string;revision:number};
  return {state:JSON.parse(row.state), revision:row.revision};
}
export async function readBilling(company: CompanyIdentity) { return (await read(company)).state; }
// Compare-and-swap is also enforced by Postgres across serverless instances. Never put billing in the legacy snapshots.
export async function changeBilling(company: CompanyIdentity, change: (state: BillingAccount) => void) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const row = await read(company);
    change(row.state);
    const sb = getSupabaseAdminClient();
    if (sb) {
      const {data,error} = await sb.from('billing_accounts').update({state:row.state, revision:row.revision+1}).eq('company_id',company.id).eq('revision',row.revision).select('revision');
      if (error) throw new Error('Não foi possível salvar a assinatura.');
      if (data?.length) return row.state;
    } else {
      const result = local().prepare('UPDATE billing_accounts SET state=?,revision=revision+1 WHERE company_id=? AND revision=?').run(JSON.stringify(row.state),company.id,row.revision);
      if (result.changes) return row.state;
    }
  }
  throw new Error('Assinatura em atualização. Tente novamente.');
}
