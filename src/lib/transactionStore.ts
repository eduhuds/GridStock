import { AsyncLocalStorage } from 'node:async_hooks';
import { defaultPermissions } from './permissions';
import { getDb } from './db';
import { exportPlatformRegistry, importPlatformRegistry, listCompanies, exportCompanySnapshot, importCompanySnapshot, type PlatformRegistrySnapshot, type CompanyDbSnapshot } from './companies';
import { getSupabaseAdminClient } from './supabaseStore';

// SQLite is a disposable execution cache. Postgres owns the entire committed version.
const context = new AsyncLocalStorage<boolean>();
export const rootTables = ['users','sessions','app_meta','warehouses','products','technicians','product_locations','stock_balances','movements','company_audit'] as const;
type Row = Record<string, string | number | null>;
export interface OperationalSnapshot {
  root: Record<string, Row[]>;
  registry: PlatformRegistrySnapshot;
  companies: Record<string, CompanyDbSnapshot>;
}
export function transactionalStorage() { return process.env.GRIDSTOCK_STORAGE_MODE === 'postgres'; }
export function insideTransaction() {
  if (!transactionalStorage()) return false;
  if (!context.getStore()) throw new Error('A persistência Postgres exige uma transação de requisição.');
  return true;
}
export function captureSnapshot(): OperationalSnapshot {
  const db = getDb();
  return {
    root: Object.fromEntries(rootTables.map(table => [table, db.prepare(`SELECT * FROM ${table}`).all() as Row[]])),
    registry: exportPlatformRegistry(),
    companies: Object.fromEntries(listCompanies().map(c => [c.id, exportCompanySnapshot(c.id)!])),
  };
}
export function restoreSnapshot(snapshot: OperationalSnapshot) {
  if (!snapshot?.root || !snapshot.registry || !snapshot.companies) throw new Error('Estado remoto inválido.');
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const table of rootTables) {
      const rows = snapshot.root[table];
      if (!Array.isArray(rows)) throw new Error('Tabela remota ausente.');
      db.exec(`DELETE FROM ${table}`);
      const columns = new Set((db.prepare(`PRAGMA table_info(${table})`).all() as {name:string}[]).map(c => c.name));
      for (const row of rows) {
        const keys = Object.keys(row).filter(k => columns.has(k));
        if (!keys.length) throw new Error('Registro remoto inválido.');
        db.prepare(`INSERT INTO ${table} (${keys.map(k => `"${k}"`).join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(...keys.map(k => row[k]));
      }
    }
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
  // Import must replace audit as well; otherwise an aborted request could leak into a later commit.
  importPlatformRegistry({...snapshot.registry, registrations:snapshot.registry.registrations || [], platformAdmins:snapshot.registry.platformAdmins || [], financeEntries:snapshot.registry.financeEntries || []});
  for (const company of listCompanies()) {
    const tenant = snapshot.companies[company.id];
    if (!tenant) throw new Error('Dados remotos da empresa ausentes.');
    // Older snapshots may predate explicit policies/audit. Rebuild defaults from
    // their users, never from leftovers of an aborted request in this cache.
    const users = [...tenant.users].sort((a,b) => Number(a.created_at)-Number(b.created_at) || String(a.id).localeCompare(String(b.id)));
    const owner = users.find(u => u.role === 'ops')?.id;
    const accessPolicies = tenant.accessPolicies ?? Object.fromEntries(users.map(u => [String(u.id), {
      companyAdmin:u.id === owner, permissions:defaultPermissions(u.role === 'tech' ? 'tech' : 'ops'),
    }]));
    importCompanySnapshot(company.id, {...tenant, accessPolicies, companyAudit:tenant.companyAudit || []});
  }
}
export async function withOperationalTransaction(work: () => Promise<Response>): Promise<Response> {
  if (!transactionalStorage()) return work();
  const sb = getSupabaseAdminClient();
  if (!sb) throw new Error('Configure o Postgres antes de receber requisições.');
  const {data,error} = await sb.rpc('gridstock_read_state');
  if (error || !data) throw new Error('Não foi possível carregar o estado persistente.');
  restoreSnapshot(data.state);
  const before = JSON.stringify(captureSnapshot());
  return context.run(true, async () => {
    const response = await work();
    if (!response.ok) return response;
    const next = captureSnapshot();
    if (JSON.stringify(next) === before) return response;
    const result = await sb.rpc('gridstock_commit_state', {expected_revision:data.revision, next_state:next});
    if (result.error) throw new Error('Não foi possível confirmar a gravação.');
    if (result.data !== true) return Response.json({error:'Os dados foram atualizados em outra sessão. Atualize a tela e tente novamente.',code:'WRITE_CONFLICT'},{status:409});
    return response;
  });
}
