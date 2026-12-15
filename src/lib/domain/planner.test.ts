import {describe,it,expect} from 'vitest';
import {plan} from './planner';
import type {Category,FoodVersion} from './nutrition';
const foods=Object.fromEntries((['pate','dry','chase','lickable'] as Category[]).map((category,i)=>[category,{id:category,category,verified:true,kcalPerServing:[32,40,1,11][i],adequacy:category==='chase'?'supplemental':'complete'}])) as Record<Category,FoodVersion>;
describe('planner',()=>{
 it('does not generate nutrition advice without verified reference',()=>expect(plan({foods,target:null,history:[],day:'2026-01-08',treatLimit:50}).feasible).toBe(false));
 it('preserves primary meals and both chase sessions',()=>{const p=plan({foods,target:{min:180,max:200},history:[],day:'2026-01-08',treatLimit:20});expect(p.items.filter(x=>x.category==='pate').length).toBeGreaterThanOrEqual(3);expect(p.items.filter(x=>x.category==='chase')).toHaveLength(2);expect(p.kcal).toBeGreaterThanOrEqual(180);expect(p.kcal).toBeLessThanOrEqual(200);});
 it('reports infeasible energy range rather than dropping meals',()=>expect(plan({foods,target:{min:20,max:40},history:[],day:'2026-01-08',treatLimit:20}).feasible).toBe(false));
});
