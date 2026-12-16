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

describe('planning boundaries and review-only projections',()=>{
 const day='2026-01-08';
 const input={foods,day,history:[],treatLimit:2,target:{min:138,max:138}};
 it.each([[32.1,138.3],[32.2,138.6]])('accepts an exact decimal boundary with %s kcal per wet serving',(energy,limit)=>{
  const decimalFoods={...foods,pate:{...foods.pate,kcalPerServing:energy}};
  const target={min:limit,max:limit};
  const result=plan({...input,foods:decimalFoods,target});
  expect(result).toMatchObject({feasible:true,kcal:limit});
  expect(result.items.filter(item=>item.category==='chase')).toHaveLength(2);
  // A real difference smaller than the display increment still matters.
  const below=plan({...input,foods:decimalFoods,target:{min:limit+.001,max:limit+.001}});
  expect(below.feasible).toBe(false);
  expect(below.reasons.join(' ')).toContain('below the configured minimum');
  const above=plan({...input,foods:decimalFoods,target:{min:limit-.001,max:limit-.001}});
  expect(above.feasible).toBe(false);
  expect(above.reasons.join(' ')).toContain('exceeds the configured maximum');
 });
 it('reports a supplemental conflict even when projected energy is within range',()=>{
  const rich={...foods,chase:{...foods.chase,kcalPerServing:10}};
  const p=plan({...input,foods:rich,target:{min:156,max:156}});
  expect(p).toMatchObject({feasible:false,kcal:156});
  expect(p.reasons.join(' ')).toContain('Supplemental energy exceeds');
  expect(p.reasons.join(' ')).not.toContain('configured maximum');
 });
 it('never reports a fraction when no energy is projected',()=>{
  expect(plan({...input,elapsedMeals:['breakfast','lunch','dinner','fourth']})).toMatchObject({
   kcal:0,supplementalFraction:null,feasible:false,items:[]
  });
 });
 it('suppresses non-finite projections before serialization',()=>{
  const huge={...foods,pate:{...foods.pate,kcalPerServing:Number.MAX_VALUE}};
  expect(plan({...input,foods:huge})).toMatchObject({items:[],kcal:null,supplementalFraction:null,feasible:false});
 });
 it('uses only seven distinct reliable dates for composition ranking and preserves play sessions',()=>{
  const history=Array.from({length:7},(_,i)=>({day:'2026-01-0'+(i+1),completeLog:true,reliable:true,kcal:100,supplemental:20}));
  const current={...input,treatLimit:10,target:{min:138,max:146}};
  const baseline=plan(current);
  const high=plan({...current,history});
  const sessions=(result:typeof high)=>result.items.filter(i=>i.category==='chase').map(i=>i.quantity);
  expect(sessions(baseline)).toEqual([5,5]);
  expect(sessions(high)).toEqual([1,1]);
  expect(high.feasible).toBe(true);
  expect(plan({...current,history:[...history,history[0]]})).toEqual(baseline);
  const boundary=plan({...current,history:history.map(h=>({...h,kcal:31,supplemental:3.1}))});
  expect(sessions(boundary)).toEqual(sessions(baseline));
  expect(boundary.reasons.join(' ')).not.toContain('recent supplemental intake exceeds');
  expect(plan({...current,history:[...history.slice(0,6),{...history[6],reliable:false}]})).toEqual(baseline);
 });
});
