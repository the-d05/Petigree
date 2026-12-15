import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { emptyLedger, execute, reverseEvent, type Ledger, type Action } from '../domain/feeding';

export class Store {
 private db: DatabaseSync;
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
 read():Ledger {
  const row=this.db.prepare('SELECT body FROM ledger_state WHERE id=1').get()!;
  const state=JSON.parse(String(row.body)) as Ledger;
  return {...state,records:Object.assign(Object.create(null),state.records)};
 }
 mutate(request:{eventId:string;at:string;expected:number;action?:Action;reverse?:string}):Ledger {
  this.db.exec('BEGIN IMMEDIATE');
  try {
   const prior=this.read();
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
  } catch(error){this.db.exec('ROLLBACK');throw error;}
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
  }catch(error){this.db.exec('ROLLBACK');throw error;}
 }
 setSettings(entries:ReadonlyArray<readonly [string,unknown]>){
  this.db.exec('BEGIN IMMEDIATE');try{for(const [key,value] of entries)this.setSetting(key,value);this.db.exec('COMMIT');}catch(e){this.db.exec('ROLLBACK');throw e;}
 }
 close(){this.db.close();}
}
