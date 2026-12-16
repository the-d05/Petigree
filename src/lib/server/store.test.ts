import {describe,it,expect} from 'vitest';
import {Store} from './store';
describe('SQLite persistence',()=>{
 it('commits events atomically and accepts identical retry',()=>{
  const db=new Store(':memory:');
  try {
   const request={eventId:'e1',at:'2026-01-01T12:00:00Z',expected:0,action:{type:'serve' as const,id:'s1',petId:'demo',meal:'breakfast' as const,offered:1,food:{id:'v1',category:'pate' as const,kcalPerServing:32,adequacy:'complete' as const,verified:true}}};
   expect(db.mutate(request).revision).toBe(1);
   expect(db.mutate(request).revision).toBe(1);
   expect(()=>db.mutate({...request,eventId:'e2',expected:0})).toThrow();
   expect(db.read().revision).toBe(1);
  }finally{db.close();}
 });
});

import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
describe('schema migration',()=>{
 it('adopts a populated unversioned database without losing records',()=>{
  const dir=mkdtempSync(join(tmpdir(),'petigree-migrate-')),path=join(dir,'legacy.sqlite');
  try{
   const legacy=new Store(path);
   legacy.setSetting('migration-marker',{value:'retained'});
   const original=legacy.mutate({eventId:'legacy',at:'2020-01-01T12:00:00Z',expected:0,action:{type:'serve',id:'meal',petId:'demo',meal:'breakfast',offered:1,food:{id:'v1',category:'pate',kcalPerServing:32,adequacy:'complete',verified:true}}});
   legacy.close();
   const raw=new DatabaseSync(path);raw.exec('DROP TABLE plan_archive; PRAGMA user_version=0');raw.close();
   const migrated=new Store(path);
   try{
    expect(migrated.read()).toEqual(original);
    expect(migrated.mutate({eventId:'undo',at:'2020-01-02T12:00:00Z',expected:1,reverse:'legacy'}).revision).toBe(2);
    expect(migrated.setting('migration-marker',null)).toEqual({value:'retained'});}finally{migrated.close();}
   const check=new DatabaseSync(path);
   try{
    expect(check.prepare('SELECT count(*) AS n FROM event_log').get()!.n).toBe(2);
    expect(check.prepare('PRAGMA user_version').get()!.user_version).toBe(2);}finally{check.close();}
  }finally{rmSync(dir,{recursive:true,force:true});}
 });
 it('refuses an unsupported future schema',()=>{
  const dir=mkdtempSync(join(tmpdir(),'petigree-future-')),path=join(dir,'future.sqlite');
  try{const raw=new DatabaseSync(path);raw.exec('PRAGMA user_version=99');raw.close();expect(()=>new Store(path)).toThrow('newer than this application');}
  finally{rmSync(dir,{recursive:true,force:true});}
 });
});

describe('migration refusal',()=>{
 it.each([
  ['foreign','CREATE TABLE other(id INTEGER PRIMARY KEY)',0],
  ['incomplete','DROP TABLE settings',0],
  ['missing uniqueness','DROP TABLE event_log; CREATE TABLE event_log(revision INTEGER PRIMARY KEY,event_id TEXT,received_at TEXT,body TEXT)',1],
  ['missing state','DELETE FROM ledger_state',0],
  ['missing event','DELETE FROM event_log',0],
  ['different event',"UPDATE event_log SET body='{}'",0],
  ['missing records',`UPDATE ledger_state SET body=json_set(body,'$.records',json('{}'))`,0],
  ['incomplete current','DROP TABLE event_log',1],
  ['current missing event','DELETE FROM event_log',2],
  ['current altered event',"UPDATE event_log SET body='{}'",2],
  ['current divergent records',`UPDATE ledger_state SET body=json_set(body,'$.records',json('{}'))`,2],
  ['current invalid JSON',"UPDATE ledger_state SET body='broken'",2],
  ['future','SELECT 1',99],
  ['negative','SELECT 1',-1]
 ] as const)('preserves file contents and journal mode for %s', (kind,damage,version)=>{
  const dir=mkdtempSync(join(tmpdir(),'petigree-refuse-')),path=join(dir,'synthetic.sqlite');
  try {
   if(kind!=='foreign'){
    const db=new Store(path);
    try {
     db.mutate({eventId:'event',expected:0,at:'2025-01-01T12:00:00Z',action:{type:'serve',id:'meal',petId:'demo',meal:'breakfast',offered:1,food:{id:'v1',category:'pate',kcalPerServing:32,adequacy:'complete',verified:true}}});
    }finally{db.close();}
   }
   const raw=new DatabaseSync(path);
   try{raw.exec(`PRAGMA journal_mode=DELETE; PRAGMA user_version=${version}; ${damage}`);}finally{raw.close();}
   const before=readFileSync(path);
   expect(()=>new Store(path)).toThrow();
   expect(readFileSync(path)).toEqual(before);
  }finally{rmSync(dir,{recursive:true,force:true});}
 });
});


it('detects external history damage until repaired and protects writes and exports',()=>{
 const dir=mkdtempSync(join(tmpdir(),'petigree-external-')),path=join(dir,'synthetic.sqlite');
 const db=new Store(path),writer=new DatabaseSync(path);
 try{
  const at='2025-01-01T12:00:00Z';
  db.mutate({eventId:'first',expected:0,at,action:{type:'serve',id:'meal',petId:'default',meal:'breakfast',offered:1,food:{id:'v1',category:'pate',kcalPerServing:32,adequacy:'complete',verified:true}}});
  db.checkHealth();
  const saved=writer.prepare('SELECT body FROM event_log WHERE revision=1').get()!.body;
  writer.exec("UPDATE event_log SET body='synthetic invalid event'");
  const next={eventId:'undo',reverse:'first',expected:1,at};
  for(const read of [()=>db.checkHealth(),()=>db.changesSince({id:'first',revision:1}),
    ()=>db.snapshotJson(),()=>db.mutate(next),()=>db.transaction(()=>db.exportBodies(),'read')]){
   expect(read).toThrow('Inconsistent Petigree ledger');
  }
  expect(db.revision()).toBe(1);
  writer.prepare('UPDATE event_log SET body=?').run(saved);
  db.checkHealth();
  expect(db.mutate(next).revision).toBe(2);
  expect(db.eraseFeedingHistory(()=>true)).toBe(true);
  db.checkHealth();
  expect(db.read().events).toEqual([]);
 }finally{writer.close();db.close();rmSync(dir,{recursive:true,force:true});}
});
