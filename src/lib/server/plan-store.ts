import {createHash} from 'node:crypto';
import {database} from './db';
import {getProfile} from './profile';
import {validMarks} from './completeness';
import {localDay} from '#lib/domain/calendar';
import {dryCarryover} from '#lib/domain/history';
import {dailyHistory} from '#lib/domain/history';
import {plan,type PlanResult} from '#lib/domain/planner';
import {elapsedAt} from '#lib/domain/meal-windows';
import type {Meal} from '#lib/domain/nutrition';
export type PlanSnapshot={preference?:ReturnType<typeof getProfile>['preference'];inputKey?:string;previousId?:string;id:string;day:string;createdAt:string;revision:number;zone:string;elapsedMeals:Meal[];foodVersions:Record<string,string>;target:ReturnType<typeof getProfile>['target'];treatLimit:number;result:PlanResult};
export function planSnapshots(){return database().setting<PlanSnapshot[]>('plan-snapshots',[]);}
export function currentPlan(now=new Date()){
 const profile=getProfile(),ledger=database().read(),day=localDay(now.toISOString(),profile.zone);
 const parts=new Intl.DateTimeFormat('en-GB',{timeZone:profile.zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now);
 const minute=Number(parts.find(p=>p.type==='hour')?.value)*60+Number(parts.find(p=>p.type==='minute')?.value);
 const elapsedMeals:Meal[]=elapsedAt(minute,profile.mealWindows);
 const records=Object.values(ledger.records),served=records.filter(r=>localDay(r.servedAt,profile.zone)===day),history=dailyHistory(records,validMarks(),profile.zone,day,7);
 const foodVersions=Object.fromEntries(Object.entries(profile.foods).map(([key,p])=>[key,p.id]));
 const inputs={carryover:dryCarryover(records,profile.zone,day),preference:profile.preference,foods:profile.foods,target:profile.target?.source?profile.target:null,history,day,treatLimit:profile.treatLimit,served,elapsedMeals};
 const inputKey=createHash('sha256').update(JSON.stringify({algorithm:4,zone:profile.zone,revision:ledger.revision,windows:profile.mealWindows,inputs})).digest('hex');
 const snapshots=planSnapshots(),prior=snapshots.at(-1);if(prior?.inputKey===inputKey)return prior;
 const previous=snapshots.findLast(s=>s.day===day&&s.zone===profile.zone&&s.result.feasible);
 const id=createHash("sha256").update(inputKey+(previous?.id??"")).digest("hex");
 const snapshot:PlanSnapshot={preference:profile.preference,inputKey,previousId:previous?.id,id,day,createdAt:now.toISOString(),revision:ledger.revision,zone:profile.zone,elapsedMeals,foodVersions,target:profile.target,treatLimit:profile.treatLimit,result:plan({...inputs,previous:previous?.result.items})};
 database().setSetting('plan-snapshots',[...snapshots,snapshot]);return snapshot;
}
