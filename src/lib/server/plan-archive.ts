import type { DatabaseSync } from 'node:sqlite';
import type { PlanSnapshot } from './plan-store';
import { validatePlanSnapshot } from '../../../scripts/verify-ledger.mjs';

// Invoked inside initializeDatabase's transaction. Legacy ordering, repeated
// IDs, optional fields and the original planner outputs must all survive.
export function migratePlans(db:DatabaseSync){
 db.exec(`CREATE TABLE plan_archive (
   seq INTEGER PRIMARY KEY,
   body TEXT NOT NULL CHECK(json_valid(body))
  );
  CREATE INDEX plan_feasible_by_day
  ON plan_archive(json_extract(body,'$.day'),json_extract(body,'$.zone'),seq DESC)
  WHERE json_extract(body,'$.result.feasible')=1`);
 const old=db.prepare("SELECT body FROM settings WHERE key='plan-snapshots'").get();
 if(!old)return;
 let rows:unknown;
 try{rows=JSON.parse(String(old.body));}catch{throw Error('Unreadable plan archive');}
 if(!Array.isArray(rows))throw Error('Expected an ordered plan archive');
 const insert=db.prepare('INSERT INTO plan_archive(body) VALUES(?)');
 for(const row of rows){
  validatePlanSnapshot(row);
  insert.run(JSON.stringify(row));
 }
 db.exec("DELETE FROM settings WHERE key='plan-snapshots'");
}

function decode(row:Record<string,unknown>|undefined):PlanSnapshot|undefined{
 if(!row)return;
 const value=JSON.parse(String(row.body));
 validatePlanSnapshot(value);
 return value;
}

export class PlanArchive {
 constructor(private readonly db:DatabaseSync){}
 latest(){
  return decode(this.db.prepare('SELECT body FROM plan_archive ORDER BY seq DESC LIMIT 1').get());
 }
 feasible(day:string,zone:string){
  return decode(this.db.prepare(`SELECT body FROM plan_archive
   WHERE json_extract(body,'$.day')=? AND json_extract(body,'$.zone')=?
    AND json_extract(body,'$.result.feasible')=1 ORDER BY seq DESC LIMIT 1`).get(day,zone));
 }
 append(snapshot:PlanSnapshot){
  validatePlanSnapshot(snapshot);
  this.db.prepare('INSERT INTO plan_archive(body) VALUES(?)').run(JSON.stringify(snapshot));
 }
 ids(){
  return this.db.prepare("SELECT json_extract(body,'$.id') AS id FROM plan_archive ORDER BY seq").all().map(row=>String(row.id));
 }
 // Collect validated, ordered chunks for export without retaining all parsed
 // snapshots or creating a second serialized copy of the entire archive.
 exportParts(){
  const parts:string[]=[];
  let buffer='[';
  for(const row of this.db.prepare('SELECT body FROM plan_archive ORDER BY seq').iterate()){
   decode(row);
   if(parts.length||buffer.length>1)buffer+=',';
   buffer+=String(row.body);
   if(buffer.length>=262144){parts.push(buffer);buffer='';}
  }
  parts.push(buffer+']');
  return parts;
 }
 all(){
  return this.db.prepare('SELECT body FROM plan_archive ORDER BY seq').all().map(row=>decode(row)!);
 }
}
