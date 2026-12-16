import {createHash} from 'node:crypto';
import {database} from './db';
import {getProfile} from './profile';
import {validMarks} from './completeness';
import {localDay} from '#lib/domain/calendar';
import {dryCarryover,dailyHistory} from '#lib/domain/history';
import {plan,type PlanResult} from '#lib/domain/planner';
import {elapsedAt} from '#lib/domain/meal-windows';
import type {Meal} from '#lib/domain/nutrition';
const algorithm=7;
export type PlanSnapshot={algorithm?:number;profileRevision?:number;preference?:ReturnType<typeof getProfile>['preference'];inputKey?:string;previousId?:string;id:string;day:string;createdAt:string;revision:number;zone:string;elapsedMeals:Meal[];foodVersions:Record<string,string>;target:ReturnType<typeof getProfile>['target'];treatLimit:number;result:PlanResult};
export function planSnapshots(){return database().plans.all();}
const cache=new WeakMap<ReturnType<typeof database>,{key:string;snapshot:PlanSnapshot}>();
// Compute the key, consult history and publish under the same SQLite lock.
// A concurrent erase cannot leave a plan derived from pre-erase records.
export function currentPlan(now=new Date()){
 return database().transaction(()=>planAt(now));
}
function planAt(now:Date){
 const db=database();
 const profile=getProfile(),day=localDay(now.toISOString(),profile.zone);
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:profile.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const minute=Number(parts.find(p=>p.type==='hour')?.value)*60+Number(parts.find(p=>p.type==='minute')?.value);
 const elapsedMeals:Meal[]=elapsedAt(minute,profile.mealWindows);
 const key=()=>JSON.stringify([db.version(),day,elapsedMeals]);
 const before=key(),cached=cache.get(db);
 if(cached?.key===before)return cached.snapshot;
 const ledger=db.read();
 const records=Object.values(ledger.records),served=records.filter(r=>localDay(r.servedAt,profile.zone)===day),history=dailyHistory(records,validMarks(ledger),profile.zone,day,7);
 const foodVersions=Object.fromEntries(Object.entries(profile.foods).map(([key,p])=>[key,p.id]));
 const inputs={carryover:dryCarryover(records,profile.zone,day),preference:profile.preference,foods:profile.foods,target:profile.target?.source?profile.target:null,history,day,treatLimit:profile.treatLimit,served,elapsedMeals};
 const inputKey=createHash('sha256').update(JSON.stringify({algorithm,profileRevision:profile.revision,zone:profile.zone,revision:ledger.revision,windows:profile.mealWindows,inputs})).digest('hex');
 const prior=db.plans.latest();if(prior?.inputKey===inputKey){cache.set(db,{key:before,snapshot:prior});return prior;}
 // Match the browser's fresh preview after a settings change. An archived
 // plan created under older rules must not carry a stale preference forward.
 const candidate=db.plans.feasible(day,profile.zone);
 const previous=candidate?.algorithm===algorithm&&candidate.profileRevision===profile.revision?candidate:undefined;
 const id=createHash("sha256").update(inputKey+(previous?.id??"")).digest("hex");
 const snapshot:PlanSnapshot={algorithm,profileRevision:profile.revision,preference:profile.preference,inputKey,previousId:previous?.id,id,day,createdAt:now.toISOString(),revision:ledger.revision,zone:profile.zone,elapsedMeals,foodVersions,target:profile.target,treatLimit:profile.treatLimit,result:plan({...inputs,previous:previous?.result.items})};
 db.plans.append(snapshot);
 cache.set(db,{key:key(),snapshot});
 return snapshot;
}
