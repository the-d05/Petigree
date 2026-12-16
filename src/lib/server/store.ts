import {PlanArchive} from './plan-archive';
import {initializeDatabase,verifyHistory} from './database';
import {maxBatch,includesCursor,maxDelta,type Cursor,type Delta} from '../domain/sync';
import {randomUUID} from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { emptyLedger, execute, reverseEvent, type Ledger, feedingSequence, type FeedingRequest } from '../domain/feeding';

export class Store {
 private db: DatabaseSync;
 readonly plans:PlanArchive;
 private rollbackEpoch=0;
 private settingWrites=new Map<string,number>();
 // Metadata may survive unrelated local writes. A rollback or any external
 // commit must invalidate it, even if an in-flight transaction populated it.
 settingVersion(key:string){
  const external=this.db.prepare('PRAGMA data_version').get()!.data_version;
  return [this.rollbackEpoch,external,this.settingWrites.get(key)??0].join(':');
 }
 constructor(path: string) {
  if(path!==':memory:') mkdirSync(dirname(path),{recursive:true,mode:0o700});
  this.db=new DatabaseSync(path);
  try{this.generationCache=initializeDatabase(this.db);this.plans=new PlanArchive(this.db);}
  catch(error){this.db.close();throw error;}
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
 // Avoid decoding years of records per health probe. Our own writes update
 // both representations atomically. An external commit requires a fresh check.
 private verifiedGeneration(){
  const external=Number(this.db.prepare('PRAGMA data_version').get()!.data_version);
  if(this.generationCache?.external!==external)this.generationCache=verifyHistory(this.db);
  return this.generationCache.generation;
 }
 checkHealth(){
  this.transaction(()=>{
   if(!Number.isSafeInteger(this.revision()))throw Error('Invalid ledger revision');
   this.verifiedGeneration();
  },'read');
 }
 changesSince(cursor:Cursor):Delta|undefined {
  this.db.exec('BEGIN');
  try{
   const revision=this.revision(),count=revision-cursor.revision;
   if(count<0||count>maxDelta)return;
   const anchor=this.db.prepare('SELECT event_id FROM event_log WHERE revision=?').get(cursor.revision);
   if(anchor?.event_id!==cursor.id)return;
   if(cursor.generation!==this.verifiedGeneration())return;
   const rows=this.db.prepare('SELECT body FROM event_log WHERE revision>? AND revision<=? ORDER BY revision').all(cursor.revision,revision);
   const events=rows.map(r=>JSON.parse(String(r.body)));
   if(events.length!==count||events.some((e,i)=>e.revision!==cursor.revision+i+1))return;
   return {from:cursor,revision,events};
  }finally{this.db.exec('ROLLBACK');}
 }
 snapshotJson():string {
  // The materialized body is already the complete public ledger representation.
  // May also be called within a plan or mutation transaction.
  this.db.exec('SAVEPOINT ledger_read');
  try{
   this.verifiedGeneration();
   return String(this.db.prepare('SELECT body FROM ledger_state WHERE id=1').get()!.body);
  }finally{this.db.exec('RELEASE ledger_read');}
 }
 read():Ledger {
  const state=JSON.parse(this.snapshotJson()) as Ledger;
  return {...state,records:Object.assign(Object.create(null),state.records)};
 }
 mutate(request:FeedingRequest,cursor?:Cursor):Ledger {
  return this.mutateBatch([request],cursor);
 }
 mutateBatch(requests:readonly FeedingRequest[],cursor?:Cursor):Ledger {
  if(!requests.length||requests.length>maxBatch||new Set(requests.map(r=>r.eventId)).size!==requests.length)
   throw Error('Invalid feeding batch');
  return this.transaction(()=>{
   const first=requests[0];
   if(first.expected!==this.revision()&&!this.db.prepare('SELECT 1 FROM event_log WHERE event_id=?').get(first.eventId))
    throw Error('Revision conflict');
   const prior=this.read();
   const divergent=cursor&&!includesCursor(prior,cursor);
   const received=new Date();
   const insert=this.db.prepare('INSERT INTO event_log VALUES(?,?,?,?)');
   const sequence=requests.length>1?feedingSequence(prior):undefined;
   let state=prior;
   for(const request of requests){
    if(request.generation!==prior.generation)throw Error('Feeding history generation conflict. Discard pre-reset pending entries.');
    const captured=Date.parse(request.at);
    if(!Number.isFinite(captured)||captured>received.getTime()+300_000)throw Error('Check device clock. Event time is invalid or more than five minutes ahead.');
    if(Boolean(request.action)===Boolean(request.reverse))throw Error('Specify exactly one action');
    let event;
    if(sequence)event=sequence.append(request);
    else{
     state=request.action?execute(prior,request.action,request.eventId,request.at,request.expected):reverseEvent(prior,request.reverse!,request.eventId,request.at,request.expected);
     if(state!==prior)event=state.events.at(-1);
    }
    // Identical retries are safe even after a lost response. Never extend a fork.
    if(!event)continue;
    if(divergent)throw Error('Feeding history cursor conflict');
    insert.run(event.revision,event.id,received.toISOString(),JSON.stringify(event));
   }
   if(sequence)state=sequence.finish();
   if(state!==prior)this.db.prepare('UPDATE ledger_state SET revision=?,body=? WHERE id=1').run(state.revision,JSON.stringify(state));
   return state;
  });
 }
 // The caller supplies a preview verifier, evaluated under the same write transaction.
 eraseFeedingHistory(verify:(prior:Ledger)=>boolean):boolean{
  return this.transaction(()=>{
   const prior=this.read();if(!verify(prior))return false;
   const plans=Number(this.db.prepare('SELECT count(*) AS n FROM plan_archive').get()!.n);
   const marks=this.setting<Record<string,unknown>>('complete-days',{});
   const next:Ledger={...emptyLedger(),revision:prior.revision+1,generation:randomUUID()};
   this.generationCache=undefined;
   this.db.prepare('DELETE FROM event_log').run();
   this.db.prepare('UPDATE ledger_state SET revision=?,body=? WHERE id=1').run(next.revision,JSON.stringify(next));
   this.setSetting('complete-days',{});
   this.db.exec('DELETE FROM plan_archive');
   const history=this.setting<unknown[]>('feeding-removals',[]);
   this.setSetting('feeding-removals',[...history,{deletedAt:new Date().toISOString(),records:Object.keys(prior.records).length,events:prior.events.length,plans,markedDays:Object.keys(marks).length}]);
   return true;
  });
 }
 setting<T>(key:string,fallback:T):T {
  const row=this.db.prepare('SELECT body FROM settings WHERE key=?').get(key);
  return row?JSON.parse(String(row.body)) as T:fallback;
 }
 setSetting(key:string,value:unknown){
  this.db.prepare('INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET body=excluded.body').run(key,JSON.stringify(value));
  this.settingWrites.set(key,(this.settingWrites.get(key)??0)+1);
 }
 // Capture multi-table exports under one snapshot. Never keep a transaction
 // open while the downstream client reads the response.
 exportBodies(){
  this.verifiedGeneration();
  const ledger=this.db.prepare('SELECT body,json_valid(body) AS valid FROM ledger_state WHERE id=1').get();
  const files=this.db.prepare("SELECT body,json_valid(body) AS valid FROM settings WHERE key='attachments'").get();
  if(!ledger?.valid||(files&&!files.valid))throw Error('Invalid stored export data');
  return {ledger:String(ledger.body),attachments:files?String(files.body):'[]'};
 }
 transaction<T>(work:()=>T,mode:'write'|'read'='write'):T {
  this.db.exec(mode==='write'?'BEGIN IMMEDIATE':'BEGIN');
  try{
   const result=work();
   this.db.exec('COMMIT');
   return result;
  }catch(error){this.rollbackEpoch++;this.db.exec('ROLLBACK');throw error;}
 }
 setSettings(entries:ReadonlyArray<readonly [string,unknown]>){
  this.transaction(()=>{for(const [key,value] of entries)this.setSetting(key,value);});
 }
 close(){this.db.close();}
}
