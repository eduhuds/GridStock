import crypto from 'node:crypto';
import { getDb } from './db';
import { getSupabaseAdminClient } from './supabaseStore';
export const funnelEvents=['visit','demo','features','pricing','signup','contact'] as const;
function local() {const db=getDb();db.exec('CREATE TABLE IF NOT EXISTS landing_events (day TEXT NOT NULL,visitor TEXT NOT NULL,event TEXT NOT NULL,PRIMARY KEY(day,visitor,event))');return db;}
export async function recordLandingEvent(visitor:string,event:string) {
  if (!/^[a-f0-9-]{36}$/.test(visitor) || !funnelEvents.includes(event as typeof funnelEvents[number])) throw new Error('Evento inválido.');
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo'}).format(new Date());
  // No IP, CPF, email, URL query or advertising identifiers are stored.
  const hashed=crypto.createHash('sha256').update(`${day}:${visitor}`).digest('hex');
  const sb=getSupabaseAdminClient();
  if(sb) {const {error}=await sb.from('landing_events').upsert({day,visitor:hashed,event},{onConflict:'day,visitor,event',ignoreDuplicates:true});if(error)throw error;}
  else local().prepare('INSERT OR IGNORE INTO landing_events VALUES (?,?,?)').run(day,hashed,event);
}
export async function landingFunnel() {
  const since=new Date(Date.now()-29*86400000).toISOString().slice(0,10);
  const sb=getSupabaseAdminClient();
  if(sb) {
    const entries=await Promise.all(funnelEvents.map(async event=>{
      const {count,error}=await sb.from('landing_events').select('*',{count:'exact',head:true}).gte('day',since).eq('event',event);
      if(error)throw error; return [event,count || 0];
    }));return Object.fromEntries(entries) as Record<string,number>;
  }
  return Object.fromEntries(funnelEvents.map(event=>[event,(local().prepare('SELECT COUNT(*) AS n FROM landing_events WHERE day>=? AND event=?').get(since,event) as {n:number}).n]));
}
