import type {Meal} from './nutrition';
import type {PlanResult} from './planner';

export type PlanContext={
 day:string;
 zone:string;
 revision:number;
 profileRevision:number;
 elapsedMeals:readonly Meal[];
};
export type RecordedPlan=PlanContext & {id:string;createdAt:string;result:PlanResult};

// A ledger revision alone cannot identify the plan after midnight, a change
// to a meal window, or a profile save from another tablet.
export function matchesPlan(saved:PlanContext, current:PlanContext){
 return saved.day===current.day&&saved.zone===current.zone&&
  saved.revision===current.revision&&saved.profileRevision===current.profileRevision&&
  saved.elapsedMeals.length===current.elapsedMeals.length&&
  saved.elapsedMeals.every((meal,index)=>meal===current.elapsedMeals[index]);
}

// Only a successfully projected ledger can support nutritional guidance.
// Defer local computation until needed, especially on large household histories.
export function displayedPlan(
 current:PlanContext,
 saved:RecordedPlan|null,
 state:{ready:boolean;blocked:boolean;offline:boolean;queued:number},
 preview:(previous:PlanResult['items']|undefined)=>PlanResult
){
 if(!state.ready||state.blocked||!current.day)return null;
 if(saved&&!state.offline&&!state.queued&&matchesPlan(saved,current))
  return {recorded:saved,result:saved.result};
 const previous=saved?.result.feasible&&saved.day===current.day&&saved.zone===current.zone&&
  saved.profileRevision===current.profileRevision?saved.result.items:undefined;
 return {recorded:null,result:preview(previous)};
}
