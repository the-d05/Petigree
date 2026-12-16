import {expect,it,vi} from 'vitest';
import {displayedPlan,type RecordedPlan} from './plan-context';
import type {PlanResult} from './planner';

const current={day:'2026-10-01',zone:'UTC',revision:3,profileRevision:7,elapsedMeals:[]};
const status={ready:true,blocked:false,offline:false,queued:0};
const result:PlanResult={feasible:true,kcal:190,supplementalFraction:0,items:[{meal:'dinner',category:'pate',quantity:1}],reasons:[]};
const saved:RecordedPlan={...current,id:'fixture',createdAt:'2026-10-01T12:00:00Z',result};

it('withholds recorded and preview suggestions until feeding history can be projected',()=>{
 const preview=vi.fn(()=>result);
 for(const flags of [{ready:false},{blocked:true},{blocked:true,queued:1,offline:true}]){
  expect(displayedPlan(current,saved,{...status,...flags},preview)).toBeNull();
 }
 expect(displayedPlan(current,saved,status,preview)?.recorded).toBe(saved);
 expect(preview).not.toHaveBeenCalled();
});

it('previews valid offline projections without carrying a preference across a profile change',()=>{
 const preview=vi.fn(()=>result);
 for(const flags of [{offline:true},{queued:1}]){
  expect(displayedPlan(current,saved,{...status,...flags},preview)?.recorded).toBeNull();
  expect(preview).toHaveBeenLastCalledWith(result.items);
 }
 displayedPlan({...current,profileRevision:8},saved,status,preview);
 expect(preview).toHaveBeenLastCalledWith(undefined);
});
