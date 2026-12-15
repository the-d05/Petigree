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
import {mkdtempSync,rmSync} from 'node:fs';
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
   const raw=new DatabaseSync(path);raw.exec('PRAGMA user_version=0');raw.close();
   const migrated=new Store(path);
   try{
    expect(migrated.read()).toEqual(original);
    expect(migrated.mutate({eventId:'undo',at:'2020-01-02T12:00:00Z',expected:1,reverse:'legacy'}).revision).toBe(2);
    expect(migrated.setting('migration-marker',null)).toEqual({value:'retained'});}finally{migrated.close();}
   const check=new DatabaseSync(path);
   try{
    expect(check.prepare('SELECT count(*) AS n FROM event_log').get()!.n).toBe(2);
    expect(check.prepare('PRAGMA user_version').get()!.user_version).toBe(1);}finally{check.close();}
  }finally{rmSync(dir,{recursive:true,force:true});}
 });
 it('refuses an unsupported future schema',()=>{
  const dir=mkdtempSync(join(tmpdir(),'petigree-future-')),path=join(dir,'future.sqlite');
  try{const raw=new DatabaseSync(path);raw.exec('PRAGMA user_version=99');raw.close();expect(()=>new Store(path)).toThrow('newer than this application');}
  finally{rmSync(dir,{recursive:true,force:true});}
 });
});
