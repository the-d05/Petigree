import {it,expect} from 'vitest';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Store} from './store';

const plan={id:'repeated',day:'2026-01-02',zone:'UTC',result:{feasible:true,items:[]},historicalField:'retained'};
const rows=[plan,{...plan,revision:2},{...plan,id:'other-day',day:'2026-01-01'},
 {...plan,id:'other-zone',zone:'America/New_York'},{...plan,id:'last',result:{feasible:false}}];

function legacy(rawBody:string,inspect:(path:string)=>void){
 const dir=mkdtempSync(join(tmpdir(),'petigree-legacy-')),path=join(dir,'synthetic.sqlite');
 try{
  new Store(path).close();
  const db=new DatabaseSync(path);
  try{
   db.exec('PRAGMA journal_mode=DELETE; DROP TABLE plan_archive; PRAGMA user_version=1');
   db.prepare("INSERT INTO settings VALUES('plan-snapshots',?)").run(rawBody);
  }finally{db.close();}
  inspect(path);
 }finally{rmSync(dir,{recursive:true,force:true});}
}

it('preserves plan order and duplicates after upgrade, selects the last feasible day and zone, and reopens once',()=>{
 legacy(JSON.stringify(rows),path=>{
  for(let i=0;i<2;i++){
   const upgraded=new Store(path);
   try{
    expect(upgraded.plans.all()).toEqual(rows);
    expect(upgraded.plans.ids()).toEqual(rows.map(row=>row.id));
    expect(upgraded.plans.latest()).toEqual(rows.at(-1));
    expect(upgraded.plans.feasible(plan.day,plan.zone)).toEqual(rows[1]);
    expect(upgraded.plans.feasible(plan.day,'Asia/Tokyo')).toBeUndefined();
    expect(upgraded.setting('plan-snapshots',null)).toBeNull();
   }finally{upgraded.close();}
  }
 });
});
it.each(['[','{}',JSON.stringify([plan,{...plan,result:{feasible:1}}])])('rolls back failed upgrades with untouched legacy history %#',body=>{
 legacy(body,path=>{
  const before=readFileSync(path);
  expect(()=>new Store(path)).toThrow(/archive/);
  expect(readFileSync(path)).toEqual(before);
 });
});
it('cannot adopt a second source of history or silently lose the feasibility index',()=>{
 legacy('[]',path=>{
  new Store(path).close();
  const db=new DatabaseSync(path);
  try{
   db.exec("INSERT INTO settings VALUES('plan-snapshots','[]')");
   expect(()=>new Store(path)).toThrow(/mixed/);
   db.exec("DELETE FROM settings WHERE key='plan-snapshots'; DROP INDEX plan_feasible_by_day");
   expect(()=>new Store(path)).toThrow(/archive/);
  }finally{db.close();}
 });
});
