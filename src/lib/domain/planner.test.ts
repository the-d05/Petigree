import {describe,it,expect} from 'vitest';
import {plan} from './planner';
import type {Category,FoodVersion} from './nutrition';
const foods=Object.fromEntries((['pate','dry','chase','lickable'] as Category[]).map((category,i)=>[category,{id:category,category,verified:true,kcalPerServing:[32,40,1,11][i],adequacy:category==='chase'?'supplemental':'complete'}])) as Record<Category,FoodVersion>;
describe('planner',()=>{
 it('does not generate nutrition advice without verified reference',()=>expect(plan({foods,target:null,history:[],day:'2026-01-08',treatLimit:50}).feasible).toBe(false));
 it('preserves primary meals and both chase sessions',()=>{const p=plan({foods,target:{min:180,max:200},history:[],day:'2026-01-08',treatLimit:20});expect(p.items.filter(x=>x.category==='pate').length).toBeGreaterThanOrEqual(3);expect(p.items.filter(x=>x.category==='chase')).toHaveLength(2);expect(p.kcal).toBeGreaterThanOrEqual(180);expect(p.kcal).toBeLessThanOrEqual(200);});
 it('reports infeasible energy range rather than dropping meals',()=>expect(plan({foods,target:{min:20,max:40},history:[],day:'2026-01-08',treatLimit:20}).feasible).toBe(false));
});

it('does not inflate the supplemental budget by adding energy above the minimum reference',()=>{
 const p=plan({foods,target:{min:150,max:300},history:[],day:'2026-01-08',treatLimit:50});
 const count=p.items.filter(x=>x.category==='chase').reduce((s,x)=>s+x.quantity,0);
 expect(p.feasible).toBe(true);expect(count).toBeLessThanOrEqual(15);
});

it('excludes already served meal categories and reserves offered energy',()=>{
 const served=[{id:'breakfast',food:foods.pate,meal:'breakfast' as const,servedAt:'2026-01-08T09:00:00Z',offered:1,consumed:null,discarded:0}];
 const p=plan({foods,target:{min:180,max:200},history:[],day:'2026-01-08',treatLimit:20,served});
 expect(p.items.some(i=>i.meal==='breakfast'&&i.category==='pate')).toBe(false);
 expect(p.kcal).toBe(32+p.items.reduce((sum,i)=>sum+foods[i.category].kcalPerServing!*i.quantity,0));
});

describe('protected limits and stability',()=>{
 const input={foods,target:{min:138,max:155},day:'2026-01-08',history:[],treatLimit:20};
 it('rejects impossible protected routines instead of silently exceeding a product limit',()=>{
  for(const category of ['chase','pate','dry'] as const){
   const result=plan({...input,foods:{...foods,[category]:{...foods[category],dailyLimit:0}}});
   expect(result.feasible).toBe(false);
   expect(result.items).toEqual([]);
   expect(result.reasons.join(' ')).toContain('limit');
  }
 });
 it('reserves previous offers across versions even when discarded',()=>{
  const served=[{id:'a',meal:'bonus' as const,food:{...foods.chase,id:'old'},servedAt:'2026-01-08T04:00:00Z',offered:4,discarded:4,consumed:0}];
  const result=plan({...input,served,foods:{...foods,chase:{...foods.chase,dailyLimit:6},lickable:{...foods.lickable,dailyLimit:0}}});
  expect(result.feasible).toBe(true);
  expect(result.items.filter(i=>i.category==='chase').map(i=>i.quantity)).toEqual([1,1]);
  expect(result.items.some(i=>i.category==='lickable')).toBe(false);
 });
 it('preserves compatible plans deterministically without overriding new limits',()=>{
  const previous=plan({...input,treatLimit:4}).items;
  expect(plan(input).items).not.toEqual(previous);
  expect(plan({...input,previous}).items).toEqual(previous);
  expect(plan({...input,previous,treatLimit:2}).items).toEqual(plan({...input,treatLimit:2}).items);
 });
});
it('honors an independent energy preference without changing the clinical range',()=>{
 const target=Object.freeze({min:138,max:180});
 const input={foods,target,history:[],day:'2026-01-08',treatLimit:2};
 expect(plan({...input,preference:{kcal:170}}).kcal).toBe(170);
 expect(plan({...input,preference:{kcal:138}}).kcal).toBe(138);
 expect(plan({...input,preference:{kcal:181}}).feasible).toBe(false);
 expect(plan({...input,target:null,preference:{kcal:170}}).items).toEqual([]);
});
it('breaks equal energy ties with the household moisture choice',()=>{
 const input={foods:{...foods,lickable:{...foods.lickable,kcalPerServing:32}},target:{min:170,max:170},history:[],day:'2026-01-08',treatLimit:2};
 for(const moistureChoice of ['pate','lickable'] as const){
  const p=plan({...input,preference:{moistureChoice}});
  expect(p.kcal).toBe(170);
  expect(p.items.filter(i=>i.category==='pate')).toHaveLength(moistureChoice==='pate'?4:3);
 }
});

it('does not offset assumed intake against the next day',()=>{
 const input={foods,target:{min:180,max:200},day:'2026-01-08',treatLimit:20};
 const history=Array.from({length:7},(_,i)=>({day:'2026-01-0'+(i+1),kcal:350,supplemental:180,completeLog:true,reliable:false}));
 expect(plan({...input,history})).toEqual(plan({...input,history:[]}));
});
