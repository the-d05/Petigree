import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {Store} from './store';
import {getProfile,saveProfile} from './profile';
import {currentPlan} from './plan-store';
import {plan} from '../domain/planner';
import {GET,POST} from '../../routes/api/history/+server';

let db:Store;
vi.mock('./db',()=>({database:()=>db}));
beforeEach(()=>{db=new Store(':memory:');});
afterEach(()=>db.close());

const day='2024-01-02';
const offer={at:day+'T12:00:00Z',eventId:'offer',expected:0,action:{type:'serve' as const,
 id:'serving',petId:'default',meal:'breakfast' as const,offered:1,
 food:{id:'pate',category:'pate' as const,kcalPerServing:30,adequacy:'complete' as const,verified:true}}};
const read=()=>GET({} as Parameters<typeof GET>[0]);
const write=(complete:boolean,stamp:string|null,date=day)=>POST({request:new Request('https://trial.invalid/api/history',{
 method:'POST',headers:{'content-type':'application/json',...(stamp?{'x-petigree-history':stamp}:{})},
 body:JSON.stringify({day:date,complete})
})} as Parameters<typeof POST>[0]);
const stamp=async()=>(await read()).headers.get('x-petigree-history');

it('rejects confirmation of an unseen correction by another client',async()=>{
 db.mutate(offer);
 const prior=await stamp();
 db.mutate({at:day+'T13:00:00Z',eventId:'correct',expected:1,action:{type:'observe',id:'serving',consumed:.5}});
 expect((await write(true,prior)).status).toBe(409);
 expect(await (await read()).json()).toEqual([]);
 expect(db.setting('complete-days',{})).toEqual({});
});

it('keeps the server plan consistent with a fresh preview after settings change',()=>{
 const now=new Date(day+'T07:00:00Z');
 const p=getProfile();
 const foods=Object.fromEntries(Object.entries(p.foods).map(([key,food])=>[key,{
  ...food,source:'Synthetic',verified:true,adequacy:key==='chase'?'supplemental':'complete',
  kcalPerServing:({pate:32,dry:40,chase:1,lickable:11} as Record<string,number>)[key]
 }]));
 const before=saveProfile({...p,foods,target:{min:138,max:155,source:'Synthetic'},treatLimit:4});
 const archived=currentPlan(now);
 expect(archived.result.feasible).toBe(true);
 const after=saveProfile({...before,treatLimit:20});
 const fresh=plan({...after,history:[],day});
 expect(fresh.items).not.toEqual(archived.result.items);
 const updated=currentPlan(now);
 expect(updated.result.items).toEqual(fresh.items);
 expect(updated.previousId).toBeUndefined();
 expect(currentPlan(now).id).toBe(updated.id);
 expect(db.plans.all()).toEqual([archived,updated]);
});

it('requires the reviewed profile, even when the household changes zones and back',async()=>{
 db.mutate(offer);
 const first=await stamp();
 expect(first).toBeTruthy();
 const initial=getProfile();
 const changed=saveProfile({...initial,zone:'UTC'});
 saveProfile({...changed,zone:initial.zone});
 expect((await write(true,first)).status).toBe(409);
 expect(await (await read()).json()).toEqual([]);
 expect((await write(true,await stamp())).status).toBe(200);
});

it('preserves a competing confirmation and rejects stale clears after an intervening edit',async()=>{
 db.mutate(offer);
 const original=await stamp();
 const marked=await write(true,original);
 expect(marked.status).toBe(200);
 expect(await marked.json()).toEqual([day]);
 const prior=await stamp();
 expect(prior).not.toBe(original);
 expect((await write(false,original)).status).toBe(409);
 expect((await write(false,prior)).status).toBe(200);
 expect((await write(true,await stamp())).status).toBe(200);
 expect((await write(false,prior)).status).toBe(409);
 expect(await (await read()).json()).toEqual([day]);
});

it('rejects outdated clients, erased history, empty days and invalid dates without changing marks',async()=>{
 db.mutate(offer);
 const first=await stamp();
 for(const value of [null,'invalid']){
  expect((await write(true,value)).status).toBe(409);
 }
 for(const date of ['2024-01-01','2024-02-30','2999-01-01']){
  expect((await write(true,first,date)).status).toBe(400);
 }
 expect(await stamp()).toBe(first);
 db.eraseFeedingHistory(()=>true);
 expect((await write(true,first)).status).toBe(409);
 expect(await (await read()).json()).toEqual([]);
});

it('uses a compatible prior plan only within the same profile and algorithm',()=>{
 const p=getProfile();
 const foods=Object.fromEntries(Object.entries(p.foods).map(([key,food])=>[key,{
  ...food,source:'Synthetic',verified:true,adequacy:key==='chase'?'supplemental':'complete',
  kcalPerServing:({pate:32,dry:40,chase:1,lickable:11} as Record<string,number>)[key]
 }]));
 saveProfile({...p,foods,target:{min:138,max:155,source:'Synthetic'},treatLimit:4});
 const now=new Date(day+'T07:00:00Z');
 const first=currentPlan(now);
 const legacy={...first,id:'legacy',algorithm:undefined,inputKey:'old'};
 db.plans.append(legacy);
 const fresh=currentPlan(now);
 expect(fresh.previousId).toBeUndefined();
 db.mutate(offer);
 expect(currentPlan(now).previousId).toBe(fresh.id);
 expect(db.plans.all()[1]).toEqual(legacy);
});

it('orders successful day confirmations independently of profile and ledger revisions',async()=>{
 db.mutate(offer);
 const order='x-petigree-history-sequence';
 expect((await read()).headers.get(order)).toBe('0');
 const first=await stamp();
 const marked=await write(true,first);
 expect(marked.headers.get(order)).toBe('1');
 expect((await write(false,first)).status).toBe(409);
 expect((await read()).headers.get(order)).toBe('1');
 const cleared=await write(false,await stamp());
 expect(cleared.headers.get(order)).toBe('2');
 expect(db.revision()).toBe(1);
 expect(await (await read()).json()).toEqual([]);
});

it('decodes the ledger just once across a first confirmation and final clear',async()=>{
 db.mutate(offer);
 const decode=vi.spyOn(db,'read');
 const first=await stamp();
 expect(decode).not.toHaveBeenCalled();
 const marked=await write(true,first);
 expect(await marked.json()).toEqual([day]);
 expect(await (await write(false,marked.headers.get('x-petigree-history'))).json()).toEqual([]);
 expect(decode).toHaveBeenCalledTimes(1);
});
