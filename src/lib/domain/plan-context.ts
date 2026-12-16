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
