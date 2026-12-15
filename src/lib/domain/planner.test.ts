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
