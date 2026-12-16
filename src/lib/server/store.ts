import {maxDelta,type Cursor,type Delta} from '../domain/sync';
import {randomUUID} from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { emptyLedger, execute, reverseEvent, type Ledger, type Action } from '../domain/feeding';

export class Store {
 private db: DatabaseSync;
 private rollbackEpoch=0;
 constructor(path: string) {
  if(path!==':memory:') mkdirSync(dirname(path),{recursive:true,mode:0o700});
  this.db=new DatabaseSync(path);
  this.db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
  const version=Number(this.db.prepare('PRAGMA user_version').get()!.user_version);
  if(version>1){this.db.close();throw Error('Database schema is newer than this application');}
  if(version===0){this.db.exec('BEGIN IMMEDIATE');try{
  this.db.exec(`CREATE TABLE IF NOT EXISTS ledger_state (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, body TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS event_log (revision INTEGER PRIMARY KEY, event_id TEXT NOT NULL UNIQUE, received_at TEXT NOT NULL, body TEXT NOT NULL);
   CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, body TEXT NOT NULL);`);
  this.db.prepare('INSERT OR IGNORE INTO ledger_state VALUES(1,0,?)').run(JSON.stringify(emptyLedger()));
  this.db.exec('PRAGMA user_version=1; COMMIT');
  }catch(e){this.db.exec('ROLLBACK');this.db.close();throw e;}}
 }
 revision():number {
  return Number(this.db.prepare('SELECT revision FROM ledger_state WHERE id=1').get()!.revision);
 }
 // Pair SQLite's external-commit counter with this connection's write count.
 version():string {
  const external=this.db.prepare('PRAGMA data_version').get()!.data_version;
  return this.rollbackEpoch+':'+String(external)+':'+String(this.db.prepare('SELECT total_changes() AS n').get()!.n);
 }
 private generationCache?:{external:number;generation?:string};
 changesSince(cursor:Cursor):Delta|undefined {
  this.db.exec('BEGIN');
  try{
   const revision=this.revision(),count=revision-cursor.revision;
   if(count<0||count>maxDelta)return;
   const anchor=this.db.prepare('SELECT event_id FROM event_log WHERE revision=?').get(cursor.revision);
   if(anchor?.event_id!==cursor.id)return;
   // Local generation changes only on erase. Recheck after external writes.
   const external=Number(this.db.prepare('PRAGMA data_version').get()!.data_version);
   if(this.generationCache?.external!==external){
    const row=this.db.prepare("SELECT json_extract(body,'$.generation') AS generation FROM ledger_state WHERE id=1").get()!;
    this.generationCache={external,generation:row.generation===null?undefined:String(row.generation)};
   }
   if(cursor.generation!==this.generationCache.generation)return;
   const rows=this.db.prepare('SELECT body FROM event_log WHERE revision>? AND revision<=? ORDER BY revision').all(cursor.revision,revision);
   const events=rows.map(r=>JSON.parse(String(r.body)));
   if(events.length!==count||events.some((e,i)=>e.revision!==cursor.revision+i+1))return;
   return {from:cursor,revision,events};
  }finally{this.db.exec('ROLLBACK');}
 }
 snapshotJson():string {
  // The materialized body is already the complete public ledger representation.
  const row=this.db.prepare('SELECT body FROM ledger_state WHERE id=1').get()!;
  return String(row.body);
 }
 read():Ledger {
  const state=JSON.parse(this.snapshotJson()) as Ledger;
  return {...state,records:Object.assign(Object.create(null),state.records)};
 }
 mutate(request:{generation?:string;eventId:string;at:string;expected:number;action?:Action;reverse?:string}):Ledger {
  this.db.exec('BEGIN IMMEDIATE');
  try {
   // A previously committed ID must still reach the fingerprint check.
   if(request.expected!==this.revision()&&!this.db.prepare('SELECT 1 FROM event_log WHERE event_id=?').get(request.eventId))
    throw Error('Revision conflict');
   const prior=this.read();
   if(request.generation!==prior.generation)throw Error('Feeding history generation conflict. Discard pre-reset pending entries.');
   const received=new Date();
   const captured=Date.parse(request.at);
   if(!Number.isFinite(captured)||captured>received.getTime()+300_000) throw Error("Check device clock. Event time is invalid or more than five minutes ahead.");
   if(Boolean(request.action)===Boolean(request.reverse)) throw new Error('Specify exactly one action');
   const next=request.action?execute(prior,request.action,request.eventId,request.at,request.expected):reverseEvent(prior,request.reverse!,request.eventId,request.at,request.expected);
   if(next!==prior){
    const event=next.events.at(-1)!;
    this.db.prepare('INSERT INTO event_log VALUES(?,?,?,?)').run(event.revision,event.id,received.toISOString(),JSON.stringify(event));
    this.db.prepare('UPDATE ledger_state SET revision=?,body=? WHERE id=1').run(next.revision,JSON.stringify(next));
   }
   this.db.exec('COMMIT');return next;
  } catch(error){this.rollbackEpoch++;this.db.exec('ROLLBACK');throw error;}
 }
 // The caller supplies a preview verifier, evaluated under the same write transaction.
 eraseFeedingHistory(verify:(prior:Ledger)=>boolean):boolean{
  return this.transaction(()=>{
   const prior=this.read();if(!verify(prior))return false;
   const plans=this.setting<unknown[]>('plan-snapshots',[]);
   const marks=this.setting<Record<string,unknown>>('complete-days',{});
   const next:Ledger={...emptyLedger(),revision:prior.revision+1,generation:randomUUID()};
   this.generationCache=undefined;
   this.db.prepare('DELETE FROM event_log').run();
   this.db.prepare('UPDATE ledger_state SET revision=?,body=? WHERE id=1').run(next.revision,JSON.stringify(next));
   this.setSetting('complete-days',{});
   this.setSetting('plan-snapshots',[]);
   const history=this.setting<unknown[]>('feeding-removals',[]);
   this.setSetting('feeding-removals',[...history,{deletedAt:new Date().toISOString(),records:Object.keys(prior.records).length,events:prior.events.length,plans:plans.length,markedDays:Object.keys(marks).length}]);
   return true;
  });
 }
 setting<T>(key:string,fallback:T):T {
  const row=this.db.prepare('SELECT body FROM settings WHERE key=?').get(key);
  return row?JSON.parse(String(row.body)) as T:fallback;
 }
 setSetting(key:string,value:unknown){
  this.db.prepare('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET body=excluded.body').run(key,JSON.stringify(value));
 }
 transaction<T>(work:()=>T):T {
  this.db.exec('BEGIN IMMEDIATE');
  try{
   const result=work();
   this.db.exec('COMMIT');
   return result;
  }catch(error){this.rollbackEpoch++;this.db.exec('ROLLBACK');throw error;}
 }
 setSettings(entries:ReadonlyArray<readonly [string,unknown]>){
  this.db.exec('BEGIN IMMEDIATE');try{for(const [key,value] of entries)this.setSetting(key,value);this.db.exec('COMMIT');}catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 close(){this.db.close();}
}
