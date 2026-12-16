import type {DatabaseSync} from 'node:sqlite';
import {migratePlans} from './plan-archive';
import {emptyLedger} from '../domain/feeding';
import {verifyLedger,checkPlanLayout} from '../../../scripts/verify-ledger.mjs';

function createSchema(db: DatabaseSync) {
 db.exec(`CREATE TABLE ledger_state (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, body TEXT NOT NULL);
  CREATE TABLE event_log (revision INTEGER PRIMARY KEY, event_id TEXT NOT NULL UNIQUE, received_at TEXT NOT NULL, body TEXT NOT NULL);
  CREATE TABLE settings (key TEXT PRIMARY KEY, body TEXT NOT NULL);`);
 db.prepare('INSERT INTO ledger_state VALUES(1,0,?)').run(JSON.stringify(emptyLedger()));
}

function checkLayout(db: DatabaseSync) {
 for (const [name, columns] of Object.entries({
  ledger_state: ['id','revision','body'],
  event_log: ['revision','event_id','received_at','body'],
  settings: ['key','body']
 })) {
  const schema=db.prepare('SELECT name,pk FROM pragma_table_info(?) ORDER BY cid').all(name);
  if (schema.length!==columns.length || schema.some((row,i)=>row.name!==columns[i] || row.pk!==(i===0?1:0)))
   throw Error('Incompatible Petigree table layout');
 }
 const unique=db.prepare(`SELECT 1 FROM pragma_index_list('event_log') AS idx
  WHERE idx."unique"=1 AND idx.partial=0
  AND (SELECT count(*) FROM pragma_index_info(idx.name))=1
  AND (SELECT name FROM pragma_index_info(idx.name) LIMIT 1)='event_id'`).get();
 if (!unique) throw Error('Missing unique event identity');
 const row=db.prepare('SELECT id,revision FROM ledger_state LIMIT 2').all();
 if (row.length!==1 || row[0].id!==1 || !Number.isSafeInteger(row[0].revision))
  throw Error('Missing or invalid ledger header');
}

export function initializeDatabase(db: DatabaseSync) {
 db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; BEGIN IMMEDIATE');
 let verified;
 try {
  const version=Number(db.prepare('PRAGMA user_version').get()!.user_version);
  if (version>2) throw Error('Database schema is newer than this application');
  if (version<0) throw Error('Invalid database schema version');
  if (version===0) {
   const objects=db.prepare("SELECT 1 FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*' LIMIT 1").get();
   if (!objects) createSchema(db);
  }
  checkLayout(db);
  // Current databases need the same replay check as migration candidates.
  // Retain only the generation and the connection's external commit counter.
  verified=verifyHistory(db);
  if(version<2){
   migratePlans(db);
   db.exec('PRAGMA user_version=2');
  }
  checkPlanLayout(db);
  db.exec('COMMIT');
 } catch(error) {
  db.exec('ROLLBACK');
  throw error;
 }
 // Avoid changing persistent journal mode on a refused file.
 db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL');
 return verified;
}

// Caller holds a read snapshot or write transaction.
export function verifyHistory(db:DatabaseSync){
 const external=Number(db.prepare('PRAGMA data_version').get()!.data_version);
 return {external,generation:verifyLedger(db)};
}
