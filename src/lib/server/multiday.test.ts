import {it,expect} from 'vitest';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Store} from './store';
import {dailyHistory} from '../domain/history';
import {summarize} from '../domain/nutrition';
import {eventRequest} from './request';

it('reopens across midnight, attributes grazing once and preserves capture versus receipt',()=>{
 const dir=mkdtempSync(join(tmpdir(),'petigree-days-')),path=join(dir,'test.sqlite');
 let store=new Store(path);
 try{
  const first={eventId:'a',expected:0,at:'2024-03-10T04:55:00Z',action:{type:'serve' as const,id:'old',petId:'default',meal:'fourth' as const,food:{id:'dry',category:'dry' as const,kcalPerServing:40,adequacy:'complete' as const,verified:true},offered:1,dryMode:'top-up' as const}};
  store.mutate(first);
  store.close();store=new Store(path);
  const top={...first,eventId:'b',expected:1,at:'2024-03-10T07:05:00Z',action:{...first.action,id:'new',meal:'breakfast' as const}};
  const carried=store.mutate(top);
  expect(Object.keys(carried.records)).toEqual(['old','new']);
  expect(summarize(Object.values(carried.records)).outstanding).toBe(80);
  const state=store.mutate({eventId:'c',expected:2,at:'2024-03-10T07:06:00Z',action:{type:'observe',id:'old',consumed:1}});
  const history=dailyHistory(Object.values(state.records),['2024-03-09'],'America/New_York','2024-03-11',2);
  expect(history.map(h=>h.kcal)).toEqual([40,0]);
  expect(history[1].reliable).toBe(false);
  const reader=new DatabaseSync(path,{readOnly:true});
  try{
   const row=reader.prepare('SELECT received_at,body FROM event_log WHERE revision=1').get()!;
   expect(JSON.parse(String(row.body)).at).toBe(first.at);
   expect(Date.parse(String(row.received_at))).toBeGreaterThan(Date.parse(first.at));
  }finally{reader.close();}
  expect(eventRequest.safeParse({...first,action:{...first.action,food:{...first.action.food,category:'chase'},meal:'lunch',offered:1.5,dryMode:undefined}}).success).toBe(false);
 }finally{store.close();rmSync(dir,{recursive:true,force:true});}
});
